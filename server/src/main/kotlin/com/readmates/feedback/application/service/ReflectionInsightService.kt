package com.readmates.feedback.application.service

import com.readmates.feedback.application.model.InsightBusy
import com.readmates.feedback.application.model.InsightUnavailable
import com.readmates.feedback.application.model.InvalidInsight
import com.readmates.feedback.application.model.ReflectionConflict
import com.readmates.feedback.application.model.ReflectionInterpretation
import com.readmates.feedback.application.model.RequestInsight
import com.readmates.feedback.application.port.`in`.ReflectionInsightUseCase
import com.readmates.feedback.application.port.`in`.ReflectionQuoteReader
import com.readmates.feedback.application.port.out.ReflectionInsightPort
import com.readmates.shared.security.CurrentMember
import org.springframework.stereotype.Service
import java.util.concurrent.Semaphore

private const val MAX_QUOTE = 2000
private const val MAX_TITLE = 50
private const val MIN_OBSERVATION = 10
private const val MAX_OBSERVATION = 450
private const val MAX_EVIDENCE = 200
private val korean = Regex("[가-힣]")

@Service
class ReflectionInsightService(
    private val reader: ReflectionQuoteReader,
    private val model: ReflectionInsightPort,
) : ReflectionInsightUseCase {
    private val slot = Semaphore(1)

    override fun analyze(
        member: CurrentMember,
        request: RequestInsight,
    ): ReflectionInterpretation {
        if (!request.consent || request.firstId == request.secondId) throw InvalidInsight()
        if (!model.enabled) throw InsightUnavailable()
        if (!slot.tryAcquire()) throw InsightBusy()
        try {
            return interpret(member, request)
        } finally {
            slot.release()
        }
    }

    private fun interpret(
        member: CurrentMember,
        request: RequestInsight,
    ): ReflectionInterpretation {
        // Two separate transactions keep membership and document locks out of model inference.
        val source = reader.quotes(member, request)
        if (source.toList().any { it.isBlank() || it.length !in 2..MAX_QUOTE }) throw InvalidInsight()
        val answer = model.generate(source.first, source.second)
        if (reader.quotes(member, request) != source) throw ReflectionConflict()
        return answer?.takeIf { it.groundedIn(source) } ?: throw InsightUnavailable()
    }

    private fun ReflectionInterpretation.groundedIn(source: Pair<String, String>) =
        title.length in 1..MAX_TITLE &&
            title.contains(korean) &&
            observation.length in MIN_OBSERVATION..MAX_OBSERVATION &&
            observation.contains(korean) &&
            source.first.supports(firstEvidence) &&
            source.second.supports(secondEvidence)

    private fun String.supports(evidence: String) = evidence.trim().length >= 2 && evidence.length <= MAX_EVIDENCE && contains(evidence)
}
