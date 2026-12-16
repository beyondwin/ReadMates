package com.readmates.feedback.application.service

import com.readmates.auth.domain.MembershipRole
import com.readmates.feedback.application.model.InsightBusy
import com.readmates.feedback.application.model.InsightUnavailable
import com.readmates.feedback.application.model.InvalidInsight
import com.readmates.feedback.application.model.ReflectionConflict
import com.readmates.feedback.application.model.ReflectionInterpretation
import com.readmates.feedback.application.model.RequestInsight
import com.readmates.feedback.application.port.`in`.ReflectionQuoteReader
import com.readmates.feedback.application.port.out.ReflectionInsightPort
import com.readmates.shared.security.CurrentMember
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import java.util.UUID

class ReflectionInsightServiceTest {
    private val member =
        CurrentMember(
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            "club",
            "reader@example.com",
            "독자",
            "reader",
            MembershipRole.MEMBER,
        )
    private val request = RequestInsight(UUID.randomUUID(), UUID.randomUUID(), true)
    private val first = "한가한 아침에는 무엇을 할까요?"
    private val second = "어릴 적 식탁이 기억나요."
    private val valid = ReflectionInterpretation("아침과 기억", "여유를 묻다가 구체적인 기억을 떠올렸어요.", "한가한 아침", "어릴 적 식탁")
    private var reads = 0
    private var calls = 0
    private var active = true
    private var quotes = first to second
    private var generate: () -> ReflectionInterpretation? = { valid }
    private val service =
        ReflectionInsightService(
            ReflectionQuoteReader { actor, command ->
                assertThat(actor).isEqualTo(member)
                assertThat(command).isEqualTo(request)
                reads++
                quotes
            },
            object : ReflectionInsightPort {
                override val enabled get() = active

                override fun generate(
                    firstQuote: String,
                    secondQuote: String,
                ): ReflectionInterpretation? {
                    calls++
                    assertThat(firstQuote).isEqualTo(first)
                    assertThat(secondQuote).isEqualTo(second)
                    return generate()
                }
            },
        )

    @Test
    fun `requires consent and different links without inference`() {
        assertThrows<InvalidInsight> { service.analyze(member, request.copy(consent = false)) }
        assertThrows<InvalidInsight> { service.analyze(member, request.copy(firstId = request.secondId)) }
        assertThat(calls).isZero()
        assertThat(reads).isZero()
    }

    @Test
    fun `does not send blank oversized or disabled inputs`() {
        active = false
        assertThrows<InsightUnavailable> { service.analyze(member, request) }
        active = true
        for (invalid in listOf("", "    ", "가".repeat(2001))) {
            quotes = first to invalid
            assertThrows<InvalidInsight> { service.analyze(member, request) }
        }
        assertThat(calls).isZero()
    }

    @Test
    fun `returns only an interpretation grounded in both selected quotes`() {
        assertThat(service.analyze(member, request)).isEqualTo(valid)
        assertThat(reads).isEqualTo(2)
        assertThat(calls).isOne()
    }

    @Test
    fun `rejects invented or swapped evidence and malformed output then releases the slot`() {
        val failures =
            listOf(
                null,
                valid.copy(firstEvidence = "저녁"),
                valid.copy(secondEvidence = "한가한 아침"),
                valid.copy(title = "wrong"),
                valid.copy(observation = "가".repeat(451)),
            )
        for (bad in failures) {
            generate = { bad }
            assertThrows<InsightUnavailable> { service.analyze(member, request) }
        }
        generate = { valid }
        assertThat(service.analyze(member, request)).isEqualTo(valid)
    }

    @Test
    fun `drops the answer if the source changes during inference`() {
        generate = {
            quotes = first to "다른 발언"
            valid
        }
        assertThrows<ReflectionConflict> { service.analyze(member, request) }
    }

    @Test
    fun `limits concurrent work without queuing another copy of the quotes`() {
        generate = {
            assertThrows<InsightBusy> { service.analyze(member, request) }
            valid
        }
        assertThat(service.analyze(member, request)).isEqualTo(valid)
        assertThat(calls).isOne()
    }
}
