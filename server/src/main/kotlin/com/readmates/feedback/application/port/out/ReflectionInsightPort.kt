package com.readmates.feedback.application.port.out

import com.readmates.feedback.application.model.ReflectionInterpretation

interface ReflectionInsightPort {
    val enabled: Boolean

    fun generate(
        firstQuote: String,
        secondQuote: String,
    ): ReflectionInterpretation?
}
