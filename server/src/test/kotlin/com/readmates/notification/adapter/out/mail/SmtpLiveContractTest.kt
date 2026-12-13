package com.readmates.notification.adapter.out.mail

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.port.out.MailDeliveryCommand
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.mail.javamail.JavaMailSenderImpl

@EnabledIfEnvironmentVariable(named = "READMATES_SMTP_LIVE_CONTRACT", matches = "true")
class SmtpLiveContractTest {
    @Test
    fun `provider accepts a synthetic message to the configured sender over STARTTLS`() {
        val address = required("READMATES_NOTIFICATION_SENDER_EMAIL")
        val config = NotificationRuntimeProperties(senderEmail = address, senderName = "ReadMates")
        val sender =
            JavaMailSenderImpl().apply {
                host = required("SPRING_MAIL_HOST")
                port = required("SPRING_MAIL_PORT").toInt()
                username = required("SPRING_MAIL_USERNAME")
                password = required("SPRING_MAIL_PASSWORD")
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
        SmtpMailDeliveryAdapter(sender, config).send(
            MailDeliveryCommand(address, "ReadMates 발송 확인", "메일 연결을 확인하는 테스트입니다."),
        )
    }

    private fun required(name: String) = requireNotNull(System.getenv(name)?.takeIf { it.isNotBlank() }) { "Missing $name" }
}
