package com.readmates.club.adapter.out.mail

import com.readmates.club.application.model.PlatformAdminEmailDeliveryStatus
import com.readmates.club.application.port.out.SendPlatformAdminHostInvitationEmailPort
import com.readmates.notification.application.port.out.MailDeliveryCommand
import com.readmates.notification.application.port.out.MailDeliveryPort
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component

@Component
class PlatformAdminHostInvitationMailAdapter(
    private val mailDeliveryPort: MailDeliveryPort,
    @param:Value("\${readmates.notifications.enabled:false}")
    private val enabled: Boolean,
) : SendPlatformAdminHostInvitationEmailPort {
    override fun send(
        to: String,
        clubName: String,
        acceptUrl: String,
    ): PlatformAdminEmailDeliveryStatus {
        if (!enabled) return PlatformAdminEmailDeliveryStatus.SKIPPED
        mailDeliveryPort.send(
            MailDeliveryCommand(
                to = to,
                subject = "[ReadMates] $clubName 첫 호스트 초대장",
                text = "$clubName 클럽의 첫 호스트로 초대합니다.\n\n초대 수락하기 $acceptUrl",
                html =
                    """
                    <p><strong>${clubName.escapeHtml()}</strong> 클럽의 첫 호스트로 초대합니다.</p>
                    <p><a href="${acceptUrl.escapeHtml()}">초대 수락하기</a></p>
                    """.trimIndent(),
            ),
        )
        return PlatformAdminEmailDeliveryStatus.SENT
    }

    private fun String.escapeHtml(): String =
        replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
}
