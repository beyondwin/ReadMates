package com.readmates.notification.adapter.out.mail

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.port.out.MailDeliveryCommand
import jakarta.mail.internet.AddressException
import jakarta.mail.internet.InternetAddress
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.mail.javamail.JavaMailSenderImpl

@EnabledIfEnvironmentVariable(named = "READMATES_SMTP_LIVE_CONTRACT", matches = "true")
class SmtpLiveContractTest {
    @Test
    fun `provider accepts a synthetic message to the configured sender over STARTTLS`() {
        val address = smtpContractAddress(required("READMATES_NOTIFICATION_SENDER_EMAIL"))
        val config = NotificationRuntimeProperties(senderEmail = address, senderName = "ReadMates")
        val sender =
            smtpContractSender(
                required("SPRING_MAIL_HOST"),
                smtpContractPort(required("SPRING_MAIL_PORT")),
                required("SPRING_MAIL_USERNAME"),
                required("SPRING_MAIL_PASSWORD"),
            )
        SmtpMailDeliveryAdapter(sender, config).send(
            MailDeliveryCommand(address, "ReadMates 발송 확인", "메일 연결을 확인하는 테스트입니다."),
        )
    }

    private fun required(name: String) = requireNotNull(System.getenv(name)?.takeIf { it.isNotBlank() }) { "Missing $name" }
}

internal fun smtpContractAddress(raw: String): String {
    val valid =
        try {
            val mailbox = InternetAddress(raw, true)
            !mailbox.isGroup && mailbox.address == raw && !raw.contains('\r') && !raw.contains('\n')
        } catch (_: AddressException) {
            false
        }
    require(valid) { "Invalid READMATES_NOTIFICATION_SENDER_EMAIL" }
    return raw
}

internal fun smtpContractPort(raw: String): Int =
    requireNotNull(raw.toIntOrNull()?.takeIf { it in 1..65535 }) { "Invalid SPRING_MAIL_PORT" }

internal fun smtpContractSender(
    host: String,
    port: Int,
    username: String,
    password: String,
): JavaMailSenderImpl =
    JavaMailSenderImpl().apply {
        this.host = host
        this.port = port
        this.username = username
        this.password = password
        javaMailProperties.apply {
            setProperty("mail.smtp.auth", "true")
            setProperty("mail.smtp.starttls.enable", "true")
            setProperty("mail.smtp.starttls.required", "true")
            setProperty("mail.smtp.ssl.checkserveridentity", "true")
            setProperty("mail.smtp.connectiontimeout", "10000")
            setProperty("mail.smtp.timeout", "15000")
            setProperty("mail.smtp.writetimeout", "15000")
        }
    }
