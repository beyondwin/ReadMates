package com.readmates.feedback.application.service

import java.util.UUID

// A document is append-only. The ordinal identifies a block inside it, never a member.
internal fun feedbackBlockKey(
    documentId: UUID,
    index: Int,
): UUID = UUID.nameUUIDFromBytes("feedback/$documentId/participant/$index".toByteArray())
