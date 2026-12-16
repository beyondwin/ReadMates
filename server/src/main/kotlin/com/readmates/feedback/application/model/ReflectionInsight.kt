package com.readmates.feedback.application.model

import java.util.UUID

data class RequestInsight(
    val firstId: UUID,
    val secondId: UUID,
    val consent: Boolean = false,
)

data class ReflectionInterpretation(
    val title: String,
    val observation: String,
    val firstEvidence: String,
    val secondEvidence: String,
)

class InvalidInsight : RuntimeException("Invalid insight request")

class InsightUnavailable : RuntimeException("Insight unavailable")

class InsightBusy : RuntimeException("Insight busy")
