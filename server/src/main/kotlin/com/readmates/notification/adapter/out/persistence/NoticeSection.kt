package com.readmates.notification.adapter.out.persistence

// Both queries select the two revisions for the same club and meeting. Only comparisons leave MySQL.
internal enum class NoticeSection(
    val path: String,
) {
    SUMMARY("publicationSummary"),
    HIGHLIGHTS("highlights"),
    REVIEWS("oneLineReviews"),
    FEEDBACK("feedbackDocument"),
    VISIBILITY("visibility"),
}

// A wildcard over an empty list yields SQL NULL. Compare it as an empty list.
private fun changed(path: String): String {
    fun value(row: String): String {
        val field = "json_extract($row.snapshot_json, '$.$path')"
        return if ("[*]" in path) "coalesce($field, json_array())" else field
    }
    return "${value("announced")} <> ${value("current_record")}"
}

private fun comparable(expression: String): String =
    """
    case when json_valid(announced.snapshot_json) and json_valid(current_record.snapshot_json)
         then case when announced.snapshot_json ->> '$.schema' = 'readmates-session-record:v1'
                    and current_record.snapshot_json ->> '$.schema' = 'readmates-session-record:v1'
                   then ($expression) end end
    """.trimIndent()

internal val hostNoticeSections =
    NoticeSection.entries.joinToString(",\n") { section ->
        comparable(changed(section.path)) + " as changed_" + section.name
    }

internal val memberFeedbackChanged = comparable(changed("feedbackDocument.title") + " or " + changed("feedbackDocument.markdown"))

internal val memberRecordChanged =
    comparable(
        listOf("publicationSummary", "highlights[*].text", "oneLineReviews[*].text").joinToString(" or ", transform = ::changed),
    )
