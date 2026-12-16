package com.readmates.feedback.application.model

import java.time.LocalDate
import java.util.UUID

data class ReflectionSource(
    val linkId: UUID,
    val sessionId: UUID,
    val sessionNumber: Int,
    val bookTitle: String,
    val date: LocalDate,
    val documentId: UUID,
    val blockKey: UUID,
    val source: String,
)

data class ReflectionEntry(
    val linkId: UUID,
    val sessionId: UUID,
    val sessionNumber: Int,
    val bookTitle: String,
    val date: LocalDate,
    val quote: String?,
    val observation: String?,
    val nextStep: String?,
)

data class ReflectionNote(
    val firstId: UUID,
    val secondId: UUID,
    val body: String,
    val version: UUID,
)

data class ReflectionSheet(
    val entries: List<ReflectionEntry>,
    val notes: List<ReflectionNote>,
    val analysisAvailable: Boolean,
)

data class WriteReflection(
    val firstId: UUID,
    val secondId: UUID,
    val body: String,
    val version: UUID?,
)

class InvalidReflection : RuntimeException("Invalid reflection")

class ReflectionConflict : RuntimeException("Reflection changed")
