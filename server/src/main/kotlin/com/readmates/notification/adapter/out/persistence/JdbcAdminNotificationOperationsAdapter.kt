package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.config.NotificationRuntimeProperties
import com.readmates.notification.application.model.AdminNotificationClubHealth
import com.readmates.notification.application.model.AdminNotificationClubRef
import com.readmates.notification.application.model.AdminNotificationDelivery
import com.readmates.notification.application.model.AdminNotificationFailureCluster
import com.readmates.notification.application.model.AdminNotificationFilter
import com.readmates.notification.application.model.AdminNotificationIssue
import com.readmates.notification.application.model.AdminNotificationManualDispatchMetadata
import com.readmates.notification.application.model.AdminNotificationManualDispatchSummary
import com.readmates.notification.application.model.AdminNotificationOperationsSnapshot
import com.readmates.notification.application.model.AdminNotificationOutboxEvent
import com.readmates.notification.application.model.AdminNotificationRelaySummary
import com.readmates.notification.application.model.AdminNotificationStatusSummary
import com.readmates.notification.application.model.MailHandoff
import com.readmates.notification.application.model.NotificationDispatchSource
import com.readmates.notification.application.port.out.AdminNotificationOperationsReadPort
import com.readmates.notification.domain.NotificationChannel
import com.readmates.notification.domain.NotificationDeliveryStatus
import com.readmates.notification.domain.NotificationEventOutboxStatus
import com.readmates.notification.domain.NotificationEventType
import com.readmates.shared.db.dbString
import com.readmates.shared.db.toUtcLocalDateTime
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.utcOffsetDateTimeOrNull
import com.readmates.shared.db.uuid
import com.readmates.shared.db.uuidOrNull
import com.readmates.shared.paging.CursorCodec
import com.readmates.shared.paging.CursorPage
import com.readmates.shared.paging.PageRequest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.PreparedStatementSetter
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import java.sql.ResultSet
import java.time.Duration
import java.time.OffsetDateTime
import java.util.UUID

@Repository
class JdbcAdminNotificationOperationsAdapter(
    private val jdbcTemplate: JdbcTemplate,
    runtimeProperties: NotificationRuntimeProperties,
) : AdminNotificationOperationsReadPort {
    private val snapshotQueries =
        AdminNotificationSnapshotQueries(
            jdbcTemplate = jdbcTemplate,
            claimLeaseMicroseconds = runtimeProperties.worker.claimLeaseMicroseconds,
            interval = runtimeProperties.worker.fixedDelay,
        )

    override fun issues(): List<AdminNotificationIssue> = snapshotQueries.issues()

    override fun snapshot(): AdminNotificationOperationsSnapshot = snapshotQueries.snapshot()

    override fun listEvents(
        filter: AdminNotificationFilter,
        pageRequest: PageRequest,
    ): CursorPage<AdminNotificationOutboxEvent> {
        val predicates = mutableListOf<String>()
        val args = mutableListOf<Any>()
        filter.clubId?.let {
            predicates += "notification_event_outbox.club_id = ?"
            args += it.dbString()
        }
        filter.eventId?.let {
            predicates += "notification_event_outbox.id = ?"
            args += it.dbString()
        }
        filter.eventStatus?.let {
            predicates += "notification_event_outbox.status = ?"
            args += it.name
        }
        if (filter.waitingOnly) predicates += MANUAL_DELIVERY_WAIT
        val direction = if (filter.waitingOnly) "asc" else "desc"
        appendCursorPredicate("notification_event_outbox", pageRequest, predicates, args, filter.waitingOnly)
        args += pageRequest.limit + 1

        val whereClause = predicates.whereClause()
        val rows =
            JdbcArguments.query(
                jdbcTemplate,
                """
                select
                  notification_event_outbox.id,
                  sessions.number as session_number,
                  notification_event_outbox.event_type,
                  notification_event_outbox.status,
                  notification_event_outbox.attempt_count,
                  notification_event_outbox.next_attempt_at,
                  notification_event_outbox.created_at,
                  notification_event_outbox.updated_at,
                  notification_event_outbox.last_error,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  case when $MANUAL_DELIVERY_WAIT
                    then greatest(0, timestampdiff(second, notification_event_outbox.published_at, utc_timestamp(6)))
                  end as waiting_seconds,
                  notification_manual_dispatches.id as manual_dispatch_id,
                  host_action_notification_decisions.id as host_decision_id,
                  notification_manual_dispatches.target_count as manual_target_count,
                  notification_manual_dispatches.expected_in_app_count as manual_expected_app,
                  notification_manual_dispatches.expected_email_count as manual_expected_email,
                  users.email as requested_by_email
                from notification_event_outbox
                join clubs on clubs.id = notification_event_outbox.club_id
                left join sessions on notification_event_outbox.aggregate_type = 'SESSION'
                  and sessions.id = notification_event_outbox.aggregate_id
                  and sessions.club_id = notification_event_outbox.club_id
                left join notification_manual_dispatches on notification_manual_dispatches.event_id = notification_event_outbox.id
                  and notification_manual_dispatches.club_id = notification_event_outbox.club_id
                left join host_action_notification_decisions on host_action_notification_decisions.event_id = notification_event_outbox.id
                  and host_action_notification_decisions.club_id = notification_event_outbox.club_id
                left join memberships on memberships.id = notification_manual_dispatches.requested_by_membership_id
                  and memberships.club_id = notification_manual_dispatches.club_id
                left join users on users.id = memberships.user_id
                $whereClause
                order by notification_event_outbox.updated_at $direction, notification_event_outbox.created_at $direction,
                  notification_event_outbox.id $direction
                limit ?
                """.trimIndent(),
                args,
                { resultSet, _ -> resultSet.toAdminNotificationOutboxEvent() },
            )
        return pageFromRows(rows, pageRequest.limit) { row ->
            updatedAtCursor(row.updatedAt, row.createdAt, row.eventId.toString())
        }
    }

    override fun listDeliveries(
        filter: AdminNotificationFilter,
        pageRequest: PageRequest,
    ): CursorPage<AdminNotificationDelivery> {
        val predicates = mutableListOf<String>()
        val args = mutableListOf<Any>()
        filter.clubId?.let {
            predicates += "notification_deliveries.club_id = ?"
            args += it.dbString()
        }
        filter.eventId?.let {
            predicates += "notification_deliveries.event_id = ?"
            args += it.dbString()
        }
        filter.deliveryStatus?.let {
            predicates += "notification_deliveries.status = ?"
            args += it.name
        }
        filter.channel?.let {
            predicates += "notification_deliveries.channel = ?"
            args += it.name
        }
        if (filter.heldOnly) predicates += HELD_MAIL
        if (filter.ownerReviewOnly) predicates += "($OWNER_REASON) is not null"
        if (filter.unassignedOnly) predicates += "activity.assignee_id is null"
        val direction = if (filter.heldOnly) "asc" else "desc"
        appendCursorPredicate("notification_deliveries", pageRequest, predicates, args, filter.heldOnly)
        args += pageRequest.limit + 1

        val rows =
            JdbcArguments.query(
                jdbcTemplate,
                """
                select
                  notification_deliveries.id,
                  notification_deliveries.event_id,
                  notification_event_outbox.event_type,
                  sessions.number as session_number,
                  notification_deliveries.channel,
                  notification_deliveries.status,
                  notification_deliveries.attempt_count,
                  notification_deliveries.created_at,
                  notification_deliveries.updated_at,
                  notification_deliveries.last_error,
                  case when notification_deliveries.last_error = 'MAIL_AMBIGUOUS' or notification_deliveries.smtp_decision is not null
                       then right(notification_deliveries.smtp_attempt_id, 8) end as attempt_suffix,
                  notification_deliveries.smtp_decision, notification_deliveries.smtp_review_id,
                  case when $HELD_MAIL then $HOLD_KEY end as hold_key,
                  activity.version, activity.assignee_id, activity.last_check, activity.checked_at, activity.occurred_at,
                  closing.id as closing_case_id, $OWNER_REASON as owner_reason,
                  case when $HELD_MAIL
                       then greatest(0, timestampdiff(minute, notification_deliveries.updated_at, utc_timestamp(6))) end as held_minutes,
                  clubs.id as club_id,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  case when notification_deliveries.channel = 'EMAIL' then users.email else null end as recipient_email
                from notification_deliveries
                join notification_event_outbox on notification_event_outbox.id = notification_deliveries.event_id
                  and notification_event_outbox.club_id = notification_deliveries.club_id
                left join sessions on notification_event_outbox.aggregate_type = 'SESSION'
                  and sessions.id = notification_event_outbox.aggregate_id
                  and sessions.club_id = notification_event_outbox.club_id
                join clubs on clubs.id = notification_deliveries.club_id
                join memberships on memberships.id = notification_deliveries.recipient_membership_id
                  and memberships.club_id = notification_deliveries.club_id
                join users on users.id = memberships.user_id
                left join lateral (
                    select version, assignee_id, last_check, checked_at, occurred_at
                    from notification_mail_hold_activity
                    where $HELD_MAIL and delivery_id = notification_deliveries.id and hold_key = $HOLD_KEY
                    order by version desc limit 1
                ) activity on true
                left join platform_admins investigator on investigator.user_id = activity.assignee_id
                  and investigator.status = 'ACTIVE' and investigator.role in ('OWNER', 'OPERATOR')
                left join admin_operation_cases closing on closing.club_id = sessions.club_id and $HELD_MAIL
                  and closing.source_type = 'CLOSING_RISK' and closing.source_key = concat('CLOSING_RISK:', sessions.id)
                  and closing.state <> 'RESOLVED'
                ${predicates.whereClause()}
                order by notification_deliveries.updated_at $direction, notification_deliveries.created_at $direction,
                         notification_deliveries.id $direction
                limit ?
                """.trimIndent(),
                args,
                { resultSet, _ -> resultSet.toAdminNotificationDelivery() },
            )
        return pageFromRows(rows, pageRequest.limit) { row ->
            updatedAtCursor(row.updatedAt, row.createdAt, row.deliveryId.toString())
        }
    }
}

private class AdminNotificationSnapshotQueries(
    private val jdbcTemplate: JdbcTemplate,
    private val claimLeaseMicroseconds: Long,
    private val interval: Duration,
) {
    fun issues(): List<AdminNotificationIssue> =
        jdbcTemplate.query(
            """
            select club_id, count(*) as issue_count, max(status = 'DEAD') as has_dead
            from notification_deliveries
            where status in ('FAILED', 'DEAD')
               or (status in ('PENDING', 'SENDING') and last_replay_preview_id is not null)
               or (status = 'SENDING' and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE)
            group by club_id
            union all
            select null, count(*), max(status = 'DEAD')
            from notification_event_outbox
            where status in ('FAILED', 'DEAD')
               or (status = 'PUBLISHING' and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE)
            having count(*) > 0
            """.trimIndent(),
            { rs, _ ->
                AdminNotificationIssue(
                    clubId = rs.getString("club_id")?.let(UUID::fromString),
                    count = rs.getLong("issue_count"),
                    hasDead = rs.getBoolean("has_dead"),
                )
            },
            -claimLeaseMicroseconds,
            -claimLeaseMicroseconds,
        )

    fun snapshot(): AdminNotificationOperationsSnapshot {
        val (observedAt, worker) = jdbcTemplate.mailWorkerObservation(interval)
        return AdminNotificationOperationsSnapshot(
            generatedAt = observedAt,
            mailWorker = worker,
            outboxSummary = outboxSummary(),
            deliverySummary = deliverySummary(),
            relaySummary = relaySummary(),
            failureClusters = failureClusters(),
            clubHealth = clubHealth(),
            recentManualDispatches = recentManualDispatches(),
        )
    }

    private fun outboxSummary(): AdminNotificationStatusSummary =
        AdminNotificationStatusSummary(
            waitingOverTwoMinutes =
                jdbcTemplate.queryForObject(
                    """
                    select count(*) from notification_manual_dispatches
                    join notification_event_outbox on notification_event_outbox.id = notification_manual_dispatches.event_id
                      and notification_event_outbox.club_id = notification_manual_dispatches.club_id
                    where $MANUAL_DELIVERY_WAIT
                      and notification_event_outbox.published_at <= utc_timestamp(6) - interval 2 minute
                    """.trimIndent(),
                    Int::class.java,
                ) ?: 0,
            pending = countOutbox("PENDING"),
            active = countOutbox("PUBLISHING"),
            failed = countOutbox("FAILED"),
            dead = countOutbox("DEAD"),
            sentOrPublishedLast24h =
                jdbcTemplate.queryForObject(
                    """
                    select count(*)
                    from notification_event_outbox
                    where status = 'PUBLISHED'
                      and published_at >= timestampadd(HOUR, -24, utc_timestamp(6))
                    """.trimIndent(),
                    Int::class.java,
                ) ?: 0,
        )

    private fun deliverySummary(): AdminNotificationStatusSummary {
        val stopped =
            jdbcTemplate.queryForObject(
                """
                select count(*) as total, count(case when $HELD_MAIL then 1 end) as held,
                       count(case when $HELD_MAIL and updated_at <= utc_timestamp(6) - interval 24 hour then 1 end) as long_held
                from notification_deliveries where status = 'DEAD'
                """.trimIndent(),
                { row, _ -> StoppedMailCounts(row.getInt("total"), row.getInt("held"), row.getInt("long_held")) },
            )
        return AdminNotificationStatusSummary(
            pending = countDelivery("PENDING"),
            active = countDelivery("SENDING"),
            failed = countDelivery("FAILED"),
            dead = requireNotNull(stopped).total,
            held = stopped.held,
            heldOverDay = stopped.longHeld,
            sentOrPublishedLast24h =
                jdbcTemplate.queryForObject(
                    """
                    select count(*)
                    from notification_deliveries
                    where status = 'SENT'
                      and sent_at >= timestampadd(HOUR, -24, utc_timestamp(6))
                    """.trimIndent(),
                    Int::class.java,
                ) ?: 0,
        )
    }

    private fun relaySummary(): AdminNotificationRelaySummary =
        AdminNotificationRelaySummary(
            replaying =
                jdbcTemplate.queryForObject(
                    """
                    select count(*) from notification_deliveries where last_replay_preview_id is not null
                      and (status = 'PENDING' or (status = 'SENDING' and
                        (locked_at is null or not ($NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE))))
                    """.trimIndent(),
                    Int::class.java,
                    -claimLeaseMicroseconds,
                ) ?: 0,
            publishing = countOutbox("PUBLISHING"),
            sending = countDelivery("SENDING"),
            stalePublishing =
                jdbcTemplate.queryForObject(
                    """
                    select count(*)
                    from notification_event_outbox
                    where status = 'PUBLISHING'
                      and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
                    """.trimIndent(),
                    Int::class.java,
                    -claimLeaseMicroseconds,
                ) ?: 0,
            staleSending =
                jdbcTemplate.queryForObject(
                    """
                    select count(*)
                    from notification_deliveries
                    where status = 'SENDING'
                      and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
                    """.trimIndent(),
                    Int::class.java,
                    -claimLeaseMicroseconds,
                ) ?: 0,
        )

    private fun failureClusters(): List<AdminNotificationFailureCluster> {
        val rows =
            jdbcTemplate.query(
                """
                select coalesce(nullif(last_error, ''), 'unknown') as raw_error, status, updated_at
                from notification_event_outbox
                where status in ('FAILED', 'DEAD')
                union all
                select coalesce(nullif(last_error, ''), 'unknown') as raw_error, status, updated_at
                from notification_deliveries
                where status in ('FAILED', 'DEAD')
                """.trimIndent(),
            ) { resultSet, _ ->
                FailureClusterSeed(
                    safeErrorCode = safeFailureCode(resultSet.getString("raw_error")),
                    status = resultSet.getString("status"),
                    updatedAt = resultSet.utcOffsetDateTime("updated_at"),
                )
            }
        return rows
            .groupBy { it.safeErrorCode to it.status }
            .map { (key, grouped) ->
                AdminNotificationFailureCluster(
                    safeErrorCode = key.first,
                    status = key.second,
                    count = grouped.size,
                    latestAt = grouped.maxOfOrNull { it.updatedAt },
                )
            }.sortedWith(
                compareByDescending<AdminNotificationFailureCluster> { it.count }
                    .thenBy { it.safeErrorCode },
            ).take(FAILURE_CLUSTER_LIMIT)
    }

    private fun clubHealth(): List<AdminNotificationClubHealth> =
        jdbcTemplate.query(
            """
            select
              clubs.id as club_id,
              clubs.slug as club_slug,
              clubs.name as club_name,
              sum(case when notification_deliveries.status in ('PENDING', 'SENDING') then 1 else 0 end) as pending,
              sum(case when notification_deliveries.status = 'FAILED' then 1 else 0 end) as failed,
              sum(case when notification_deliveries.status = 'DEAD' then 1 else 0 end) as dead,
              sum(case when notification_deliveries.status in ('PENDING', 'SENDING')
                    and notification_deliveries.last_replay_preview_id is not null then 1 else 0 end) as replaying,
              max(notification_deliveries.sent_at) as last_success_at
            from notification_deliveries
            join clubs on clubs.id = notification_deliveries.club_id
            group by clubs.id, clubs.slug, clubs.name
            having pending > 0 or failed > 0 or dead > 0 or last_success_at is not null
            order by dead desc, failed desc, replaying desc, pending desc, clubs.slug
            limit 25
            """.trimIndent(),
        ) { resultSet, _ ->
            AdminNotificationClubHealth(
                clubId = resultSet.uuid("club_id"),
                slug = resultSet.getString("club_slug"),
                name = resultSet.getString("club_name"),
                pending = resultSet.getInt("pending"),
                failed = resultSet.getInt("failed"),
                dead = resultSet.getInt("dead"),
                lastSuccessAt = resultSet.utcOffsetDateTimeOrNull("last_success_at"),
                replaying = resultSet.getInt("replaying"),
            )
        }

    private fun recentManualDispatches(): List<AdminNotificationManualDispatchSummary> =
        jdbcTemplate.query(
            """
            select
              notification_manual_dispatches.id,
              notification_manual_dispatches.event_id,
              notification_manual_dispatches.club_id,
              clubs.name as club_name,
              notification_manual_dispatches.event_type,
              notification_event_outbox.status as event_status,
              notification_manual_dispatches.target_count,
              notification_manual_dispatches.created_at
            from notification_manual_dispatches
            join notification_event_outbox on notification_event_outbox.id = notification_manual_dispatches.event_id
              and notification_event_outbox.club_id = notification_manual_dispatches.club_id
            join clubs on clubs.id = notification_manual_dispatches.club_id
            order by notification_manual_dispatches.created_at desc, notification_manual_dispatches.id desc
            limit 10
            """.trimIndent(),
        ) { resultSet, _ ->
            AdminNotificationManualDispatchSummary(
                manualDispatchId = resultSet.uuid("id"),
                eventId = resultSet.uuid("event_id"),
                clubId = resultSet.uuid("club_id"),
                clubName = resultSet.getString("club_name"),
                eventType = NotificationEventType.valueOf(resultSet.getString("event_type")),
                eventStatus = NotificationEventOutboxStatus.valueOf(resultSet.getString("event_status")),
                targetCount = resultSet.getInt("target_count"),
                createdAt = resultSet.utcOffsetDateTime("created_at"),
            )
        }

    private fun countOutbox(status: String): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from notification_event_outbox where status = ?",
            Int::class.java,
            status,
        ) ?: 0

    private fun countDelivery(status: String): Int =
        jdbcTemplate.queryForObject(
            "select count(*) from notification_deliveries where status = ?",
            Int::class.java,
            status,
        ) ?: 0
}

internal object JdbcArguments {
    fun <T> query(
        jdbcTemplate: JdbcTemplate,
        sql: String,
        args: List<Any>,
        mapper: (ResultSet, Int) -> T,
    ): List<T> =
        jdbcTemplate.query(
            sql,
            PreparedStatementSetter { statement -> bind(statement, args) },
            RowMapper { resultSet, rowNum -> mapper(resultSet, rowNum) },
        )

    fun update(
        jdbcTemplate: JdbcTemplate,
        sql: String,
        args: List<Any>,
    ): Int =
        jdbcTemplate.update(
            sql,
            PreparedStatementSetter { statement -> bind(statement, args) },
        )

    private fun bind(
        statement: java.sql.PreparedStatement,
        args: List<Any>,
    ) {
        args.forEachIndexed { index, arg ->
            statement.setObject(index + 1, arg)
        }
    }
}

private data class FailureClusterSeed(
    val safeErrorCode: String,
    val status: String,
    val updatedAt: OffsetDateTime,
)

private fun ResultSet.toAdminNotificationOutboxEvent(): AdminNotificationOutboxEvent =
    AdminNotificationOutboxEvent(
        eventId = uuid("id"),
        sessionNumber = getString("session_number")?.toInt(),
        waitingSeconds = getLong("waiting_seconds").takeUnless { wasNull() },
        club = adminClubRef(),
        eventType = NotificationEventType.valueOf(getString("event_type")),
        source =
            when {
                getString("manual_dispatch_id") != null -> NotificationDispatchSource.MANUAL
                getString("host_decision_id") != null -> NotificationDispatchSource.HOST_CONFIRMED
                else -> NotificationDispatchSource.AUTOMATIC
            },
        status = NotificationEventOutboxStatus.valueOf(getString("status")),
        attemptCount = getInt("attempt_count"),
        nextAttemptAt = utcOffsetDateTimeOrNull("next_attempt_at"),
        createdAt = utcOffsetDateTime("created_at"),
        updatedAt = utcOffsetDateTime("updated_at"),
        safeErrorCode = getString("last_error")?.let(::safeFailureCode),
        manualDispatch =
            getString("manual_dispatch_id")?.let {
                AdminNotificationManualDispatchMetadata(
                    manualDispatchId = UUID.fromString(it),
                    requestedBy = maskEmailForAdmin(getString("requested_by_email")),
                    targetCount = getInt("manual_target_count"),
                    expectedInAppCount = getInt("manual_expected_app").takeUnless { wasNull() },
                    expectedEmailCount = getInt("manual_expected_email").takeUnless { wasNull() },
                )
            },
    )

private fun ResultSet.toAdminNotificationDelivery(): AdminNotificationDelivery =
    AdminNotificationDelivery(
        deliveryId = uuid("id"),
        attemptSuffix = getString("attempt_suffix"),
        providerDecision = getString("smtp_decision"),
        reviewId = getString("smtp_review_id"),
        heldMinutes = getLong("held_minutes").takeUnless { wasNull() },
        handoff =
            getString("hold_key")?.let {
                MailHandoff(
                    it,
                    getLong("version"),
                    uuidOrNull("assignee_id"),
                    getString("last_check"),
                    utcOffsetDateTimeOrNull("checked_at"),
                    utcOffsetDateTimeOrNull("occurred_at"),
                    uuidOrNull("closing_case_id"),
                    getString("owner_reason"),
                )
            },
        eventType = NotificationEventType.valueOf(getString("event_type")),
        sessionNumber = getString("session_number")?.toInt(),
        eventId = uuid("event_id"),
        club = adminClubRef(),
        channel = NotificationChannel.valueOf(getString("channel")),
        status = NotificationDeliveryStatus.valueOf(getString("status")),
        maskedRecipient = getString("recipient_email")?.let(::maskEmailForAdmin),
        attemptCount = getInt("attempt_count"),
        createdAt = utcOffsetDateTime("created_at"),
        updatedAt = utcOffsetDateTime("updated_at"),
        safeErrorCode = getString("last_error")?.let(::safeFailureCode),
    )

private fun ResultSet.adminClubRef(): AdminNotificationClubRef =
    AdminNotificationClubRef(
        clubId = uuid("club_id"),
        slug = getString("club_slug"),
        name = getString("club_name"),
    )

private data class StoppedMailCounts(
    val total: Int,
    val held: Int,
    val longHeld: Int,
)

private fun appendCursorPredicate(
    table: String,
    pageRequest: PageRequest,
    predicates: MutableList<String>,
    args: MutableList<Any>,
    oldestFirst: Boolean = false,
) {
    val op = if (oldestFirst) ">" else "<"
    val cursor = UpdatedAtCursor.from(pageRequest.cursor) ?: return
    predicates +=
        """
        (
          $table.updated_at $op ?
          or ($table.updated_at = ? and $table.created_at $op ?)
          or ($table.updated_at = ? and $table.created_at = ? and $table.id $op ?)
        )
        """.trimIndent()
    args += cursor.updatedAt.toUtcLocalDateTime()
    args += cursor.updatedAt.toUtcLocalDateTime()
    args += cursor.createdAt.toUtcLocalDateTime()
    args += cursor.updatedAt.toUtcLocalDateTime()
    args += cursor.createdAt.toUtcLocalDateTime()
    args += cursor.id
}

private fun List<String>.whereClause(): String = if (isEmpty()) "" else "where ${joinToString(" and ")}"

private val KNOWN_DELIVERY_FAILURES =
    setOf("mail_permanent", "mail_retryable", "mail_ambiguous", "delivery_expired", "delivery_content_invalid")

private fun safeFailureCode(raw: String?): String {
    val normalized = raw?.lowercase().orEmpty()
    return when {
        normalized.isBlank() -> "unknown"
        normalized in KNOWN_DELIVERY_FAILURES -> normalized
        "timeout" in normalized -> "provider_timeout"
        "mailbox" in normalized || "550" in normalized -> "mailbox_unavailable"
        "smtp" in normalized || "provider" in normalized -> "provider_delivery_error"
        "sql" in normalized || "exception" in normalized -> "delivery_state_error"
        else -> "delivery_failure"
    }
}

private fun maskEmailForAdmin(email: String?): String {
    val value = email?.trim().orEmpty()
    val at = value.indexOf('@')
    if (value.isBlank() || at <= 0 || at == value.lastIndex) {
        return "unknown"
    }
    return "${value.first()}***@${value.substring(at + 1)}"
}

private fun updatedAtCursor(
    updatedAt: OffsetDateTime,
    createdAt: OffsetDateTime,
    id: String,
): String? =
    CursorCodec.encode(
        mapOf(
            "updatedAt" to updatedAt.toString(),
            "createdAt" to createdAt.toString(),
            "id" to id,
        ),
    )

private fun <T> pageFromRows(
    rows: List<T>,
    limit: Int,
    cursorFor: (T) -> String?,
): CursorPage<T> {
    val visibleRows = rows.take(limit)
    return CursorPage(
        items = visibleRows,
        nextCursor = if (rows.size > limit) visibleRows.lastOrNull()?.let(cursorFor) else null,
    )
}

private data class UpdatedAtCursor(
    val updatedAt: OffsetDateTime,
    val createdAt: OffsetDateTime,
    val id: String,
) {
    companion object {
        fun from(cursor: Map<String, String>): UpdatedAtCursor? {
            val updatedAt = cursor["updatedAt"]?.parseOffsetDateTime()
            val createdAt = cursor["createdAt"]?.parseOffsetDateTime()
            val id = cursor["id"]?.takeIf { it.isNotBlank() }
            return if (updatedAt != null && createdAt != null && id != null) {
                UpdatedAtCursor(updatedAt, createdAt, id)
            } else {
                null
            }
        }

        @Suppress("ktlint:standard:function-expression-body")
        private fun String.parseOffsetDateTime(): OffsetDateTime? {
            return runCatching { OffsetDateTime.parse(this) }.getOrNull()
        }
    }
}

private const val FAILURE_CLUSTER_LIMIT = 12
