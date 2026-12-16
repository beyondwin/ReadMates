package com.readmates.note.adapter.`in`.web

import com.readmates.session.application.model.SaveCheckinCommand
import com.readmates.session.application.port.`in`.SaveCheckinUseCase
import com.readmates.shared.security.CurrentMember
import jakarta.validation.Valid
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

data class CheckinRequest(
    @field:Min(0) @field:Max(100) val readingProgress: Int,
    val sessionId: UUID? = null,
) {
    fun toCommand(member: CurrentMember): SaveCheckinCommand = SaveCheckinCommand(member, readingProgress, sessionId)
}

data class CheckinResponse(
    val readingProgress: Int,
)

@RestController
@RequestMapping("/api/sessions/current/checkin")
class CheckinController(
    private val saveCheckinUseCase: SaveCheckinUseCase,
) {
    @PutMapping
    fun update(
        @Valid @RequestBody request: CheckinRequest,
        member: CurrentMember,
    ): CheckinResponse {
        val result = saveCheckinUseCase.saveCheckin(request.toCommand(member))
        return CheckinResponse(result.readingProgress)
    }
}
