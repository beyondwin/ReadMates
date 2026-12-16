package com.readmates.notification.adapter.out.mail

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.port.out.MailDeliveryCommand
import com.readmates.notification.application.port.out.MailDeliveryFailure
import com.readmates.notification.application.port.out.MailDeliveryFailureKind
import jakarta.mail.Session
import jakarta.mail.internet.InternetAddress
import jakarta.mail.internet.MimeMessage
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.file.Path
import java.security.KeyStore
import java.util.Properties
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManagerFactory

class SmtpLoopbackContractTest {
    @Test
    fun `live SMTP accepts only one plain mailbox and reports only the invalid setting`() {
        assertThat(smtpContractAddress(ADDRESS)).isEqualTo(ADDRESS)
        for (address in listOf("reader", "$ADDRESS,other@example.test", "group:$ADDRESS;", "Reader <$ADDRESS>", "$ADDRESS\r\n")) {
            assertThatThrownBy { smtpContractAddress(address) }
                .isInstanceOf(IllegalArgumentException::class.java)
                .hasMessage("Invalid READMATES_NOTIFICATION_SENDER_EMAIL")
        }
    }

    @Test
    fun `live SMTP refuses default sentinel or malformed ports without echoing the value`() {
        assertThat(smtpContractPort("587")).isEqualTo(587)
        for (port in listOf("-1", "0", "65536", "bad-port")) {
            assertThatThrownBy { smtpContractPort(port) }
                .isInstanceOf(IllegalArgumentException::class.java)
                .hasMessage("Invalid SPRING_MAIL_PORT")
        }
    }

    @Test
    fun `the live transport upgrades to TLS before authenticating and delivers one UTF-8 message`(
        @TempDir directory: Path,
    ) {
        val tls = testTls(directory)
        val result = deliver(tls)
        assertThat(result.failure).isNull()
        val message = MimeMessage(Session.getInstance(Properties()), result.received.byteInputStream())
        assertThat(message.subject).isEqualTo(command.subject)
        assertThat((message.from.single() as InternetAddress).address).isEqualTo(ADDRESS)
        assertThat(message.allRecipients.single().toString()).isEqualTo(ADDRESS)
        assertThat(message.content.toString().trim()).isEqualTo(command.text)
    }

    @Test
    fun `a server without STARTTLS receives neither authentication nor a message`() {
        val result = deliver(null)
        assertThat(result.failure).isInstanceOf(MailDeliveryFailure::class.java)
        assertThat(result.received).isEmpty()
    }

    @Test
    fun `recipient refusal over TLS distinguishes a temporary failure from a permanent failure`(
        @TempDir directory: Path,
    ) {
        val tls = testTls(directory)
        listOf(450 to MailDeliveryFailureKind.RETRYABLE, 550 to MailDeliveryFailureKind.PERMANENT).forEach { (status, kind) ->
            val result = deliver(tls, status)
            assertThat(result.received).isEmpty()
            assertThat(result.failure).isInstanceOfSatisfying(MailDeliveryFailure::class.java) {
                assertThat(it.kind).isEqualTo(kind)
                assertThat(it.cause).isNull()
            }
        }
    }

    @Test
    fun `losing the final reply after DATA keeps delivery ambiguous instead of retrying a possible duplicate`(
        @TempDir directory: Path,
    ) {
        val result = deliver(testTls(directory), disconnectAfterData = true)
        assertThat(result.received).isNotEmpty()
        assertThat(result.failure).isInstanceOfSatisfying(MailDeliveryFailure::class.java) {
            assertThat(it.kind).isEqualTo(MailDeliveryFailureKind.AMBIGUOUS)
        }
    }

    private data class Result(
        val received: String,
        val failure: Throwable?,
    )

    private fun deliver(
        tls: SSLContext?,
        recipientCode: Int = 250,
        disconnectAfterData: Boolean = false,
    ): Result =
        ServerSocket(0, 1, InetAddress.getByName(LOOPBACK)).use { listener ->
            listener.soTimeout = 5000
            val sender = smtpContractSender(LOOPBACK, listener.localPort, "reader", UUID.randomUUID().toString())
            sender.javaMailProperties.apply {
                setProperty("mail.smtp.localhost", "localhost")
                if (tls != null) put("mail.smtp.ssl.socketFactory", tls.socketFactory)
            }
            val adapter = SmtpMailDeliveryAdapter(sender, NotificationRuntimeProperties(senderEmail = ADDRESS, senderName = "ReadMates"))
            Executors.newSingleThreadExecutor().use { worker ->
                val receipt =
                    worker.submit<String> {
                        listener.accept().use { socket ->
                            socket.soTimeout = 5000
                            receive(socket, tls, recipientCode, disconnectAfterData)
                        }
                    }
                val failure = runCatching { adapter.send(command) }.exceptionOrNull()
                Result(receipt.get(8, TimeUnit.SECONDS), failure)
            }
        }

    private fun receive(
        socket: Socket,
        tls: SSLContext?,
        recipientCode: Int,
        disconnectAfterData: Boolean,
    ): String {
        val plain = Exchange(socket)
        plain.reply("220 localhost")
        plain.expect("EHLO localhost")
        if (tls == null) {
            plain.reply("250-localhost", "250 AUTH PLAIN")
            plain.finish()
            return ""
        }
        plain.reply("250-localhost", "250 STARTTLS")
        plain.expect("STARTTLS")
        plain.reply("220 Upgrade ready")
        val secure = tls.socketFactory.createSocket(socket, LOOPBACK, socket.port, true) as SSLSocket
        return secure.use {
            it.useClientMode = false
            it.soTimeout = 5000
            it.startHandshake()
            val transport = Exchange(it)
            transport.expect("EHLO localhost")
            transport.reply("250-localhost", "250 AUTH PLAIN")
            transport.expectAuthentication()
            transport.reply("235 Authenticated")
            transport.expect("MAIL FROM:<$ADDRESS>")
            transport.reply("250 Sender accepted")
            transport.expect("RCPT TO:<$ADDRESS>")
            transport.reply("$recipientCode Recipient response")
            val body = if (recipientCode == 250) transport.readMessage() else ""
            if (disconnectAfterData) return@use body
            if (recipientCode == 250) transport.reply("250 Queued locally")
            transport.finish()
            body
        }
    }

    private class Exchange(
        socket: Socket,
    ) {
        private val input = socket.getInputStream().bufferedReader(Charsets.US_ASCII)
        private val output = socket.getOutputStream().bufferedWriter(Charsets.US_ASCII)

        fun reply(vararg lines: String) {
            lines.forEach { output.write(it + "\r\n") }
            output.flush()
        }

        fun expect(command: String) {
            check(input.readLine() == command) { "Expected SMTP $command" }
        }

        fun expectAuthentication() {
            check(input.readLine()?.startsWith("AUTH PLAIN ") == true)
        }

        fun readMessage(): String {
            expect("DATA")
            reply("354 Send message")
            val message =
                buildString {
                    while (true) {
                        val line = checkNotNull(input.readLine())
                        if (line == ".") break
                        append(line.removePrefix(".")).append("\r\n")
                    }
                }
            return message
        }

        fun finish() {
            var line = input.readLine()
            if (line == "RSET") {
                reply("250 Reset")
                line = input.readLine()
            }
            check(line == null || line == "QUIT") { "Unexpected command after completion" }
            if (line != null) reply("221 Goodbye")
        }
    }

    // Trust the short-lived loopback certificate only in this sender. No JVM-wide trust store changes.
    private fun testTls(directory: Path): SSLContext {
        val path = directory.resolve("local.p12")
        val passphrase = UUID.randomUUID().toString()
        val tool =
            ProcessBuilder(
                Path.of(System.getProperty("java.home"), "bin", "keytool").toString(),
                "-genkeypair",
                "-alias",
                "local",
                "-keyalg",
                "EC",
                "-dname",
                "CN=localhost",
                "-ext",
                "SAN=IP:$LOOPBACK",
                "-validity",
                "1",
                "-storetype",
                "PKCS12",
                "-keystore",
                path.toString(),
                "-storepass:env",
                "LOCAL_STORE",
            ).apply {
                environment().clear()
                environment()["LOCAL_STORE"] = passphrase
                redirectOutput(ProcessBuilder.Redirect.DISCARD)
                redirectError(ProcessBuilder.Redirect.DISCARD)
            }.start()
        if (!tool.waitFor(20, TimeUnit.SECONDS)) {
            tool.destroyForcibly()
            error("Failed to generate the loopback certificate in time")
        }
        check(tool.exitValue() == 0) { "Could not create loopback certificate" }
        val store = KeyStore.getInstance(path.toFile(), passphrase.toCharArray())
        val keys = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm())
        keys.init(store, passphrase.toCharArray())
        val trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
        trust.init(store)
        return SSLContext.getInstance("TLS").apply { init(keys.keyManagers, trust.trustManagers, null) }
    }

    private companion object {
        const val LOOPBACK = "127.0.0.1"
        const val ADDRESS = "reader@example.test"
        val command = MailDeliveryCommand(ADDRESS, "ReadMates 발송 확인", "메일 연결을 확인하는 테스트입니다.")
    }
}
