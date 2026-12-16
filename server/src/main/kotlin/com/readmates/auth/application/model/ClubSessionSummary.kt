package com.readmates.auth.application.model

data class ClubSessionSummary(
    val bookTitle: String,
    val bookAuthor: String,
    val bookImageUrl: String?,
    val date: String,
    val startTime: String,
    val myRsvpStatus: String?,
)
