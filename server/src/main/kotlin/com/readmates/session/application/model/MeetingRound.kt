package com.readmates.session.application.model

import java.util.UUID

enum class RoundPhase { READY, LIVE, ENDED }

enum class RoundStatus { PENDING, DISCUSSED, DEFERRED }

enum class RoundAction { START, SELECT, DISCUSS, DEFER, RESET, END, RESUME }

class RoundConflict : RuntimeException("Meeting round changed")

data class RoundScope(
    val clubId: UUID,
    val sessionId: UUID,
)

data class RoundCommand(
    val requestId: UUID,
    val expectedVersion: Long,
    val action: RoundAction,
    val questionId: UUID? = null,
    val questionVersion: Long? = null,
) {
    fun key(actor: UUID) = listOf(actor, expectedVersion, action, questionId, questionVersion).joinToString("/")
}

data class RoundQuestion(
    val questionId: UUID,
    val questionVersion: Long,
    val text: String,
    val draftThought: String?,
    val authorName: String,
    val avatarKey: String,
)

data class RoundMark(
    val id: UUID,
    val version: Long,
    val status: RoundStatus = RoundStatus.PENDING,
)

data class RoundView(
    val sessionId: UUID,
    val phase: RoundPhase,
    val version: Long,
    val current: RoundQuestion?,
)

data class RoundBoard(
    val view: RoundView,
    val items: List<Pair<RoundQuestion, RoundStatus>>,
)

data class MeetingRound(
    val phase: RoundPhase = RoundPhase.READY,
    val version: Long = 0,
    val currentId: UUID? = null,
    val items: List<RoundMark> = emptyList(),
) {
    // Preserve the original speaking order. Only genuinely new IDs join at the end.
    fun align(visible: List<RoundQuestion>): MeetingRound {
        val available = visible.associateBy { it.questionId }.toMutableMap()
        val retained =
            items.mapNotNull { item ->
                available.remove(item.id)?.let { q ->
                    if (q.questionVersion == item.version) item else RoundMark(item.id, q.questionVersion)
                }
            }
        val updated = retained + available.values.map { RoundMark(it.questionId, it.questionVersion) }
        if (items == updated) return this
        val current =
            if (updated.any { it.id == currentId }) {
                currentId
            } else {
                val before = items.takeWhile { it.id != currentId }.map { it.id }.toSet()
                val next = updated.filterNot { it.id in before } + updated.filter { it.id in before }
                next.firstOrNull { it.status == RoundStatus.PENDING }?.id ?: next.firstOrNull()?.id
            }
        return copy(items = updated, currentId = current, version = if (phase == RoundPhase.READY) 0 else version + 1)
    }

    fun apply(command: RoundCommand): MeetingRound {
        if (command.expectedVersion != version) throw RoundConflict()
        val next =
            when (command.action) {
                RoundAction.START -> changePhase(command, RoundPhase.READY, RoundPhase.LIVE)
                RoundAction.RESUME -> changePhase(command, RoundPhase.ENDED, RoundPhase.LIVE)
                RoundAction.END -> changePhase(command, RoundPhase.LIVE, RoundPhase.ENDED)
                else -> changeQuestion(command)
            }
        return next.copy(version = version + 1)
    }

    private fun changePhase(
        command: RoundCommand,
        from: RoundPhase,
        to: RoundPhase,
    ): MeetingRound {
        if (phase != from || command.questionId != null || command.questionVersion != null) throw RoundConflict()
        if (to == RoundPhase.LIVE && items.isEmpty()) throw RoundConflict()
        return copy(phase = to)
    }

    private fun changeQuestion(command: RoundCommand): MeetingRound {
        if (phase != RoundPhase.LIVE) throw RoundConflict()
        val index = items.indexOfFirst { it.id == command.questionId && it.version == command.questionVersion }
        if (index < 0) throw RoundConflict()
        val selected = items[index]
        if (command.action == RoundAction.SELECT) return copy(currentId = selected.id)
        if (currentId != selected.id) throw RoundConflict()
        val status =
            when (command.action) {
                RoundAction.DISCUSS -> RoundStatus.DISCUSSED
                RoundAction.DEFER -> RoundStatus.DEFERRED
                RoundAction.RESET -> RoundStatus.PENDING
                else -> throw RoundConflict()
            }
        val updated = items.toMutableList().also { it[index] = selected.copy(status = status) }
        val next =
            if (status == RoundStatus.PENDING) {
                selected.id
            } else {
                (updated.drop(index + 1) + updated.take(index)).firstOrNull { it.status == RoundStatus.PENDING }?.id ?: selected.id
            }
        return copy(currentId = next, items = updated)
    }

    fun board(
        sessionId: UUID,
        visible: List<RoundQuestion>,
    ): RoundBoard {
        val questions = visible.associateBy { it.questionId }
        val current = if (phase == RoundPhase.LIVE) questions[currentId] else null
        return RoundBoard(
            RoundView(sessionId, phase, version, current),
            items.map { questions.getValue(it.id) to it.status },
        )
    }
}
