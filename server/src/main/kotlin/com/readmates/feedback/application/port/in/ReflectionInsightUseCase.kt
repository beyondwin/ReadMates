@file:Suppress("ktlint:standard:package-name")

package com.readmates.feedback.application.port.`in`

import com.readmates.feedback.application.model.ReflectionInterpretation
import com.readmates.feedback.application.model.RequestInsight
import com.readmates.shared.security.CurrentMember

fun interface ReflectionQuoteReader {
    fun quotes(
        member: CurrentMember,
        request: RequestInsight,
    ): Pair<String, String>
}

fun interface ReflectionInsightUseCase {
    fun analyze(
        member: CurrentMember,
        request: RequestInsight,
    ): ReflectionInterpretation
}
