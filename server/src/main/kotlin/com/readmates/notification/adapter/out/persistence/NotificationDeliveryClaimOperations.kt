package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.ClaimedNotificationDeliveryItem
import com.readmates.shared.db.dbString
import org.springframework.jdbc.core.JdbcTemplate
import java.util.UUID

internal class NotificationDeliveryClaimOperations(
    private val rowMappers: NotificationDeliveryRowMappers,
    private val claimLeaseMicroseconds: Long,
) {
    fun claimEmailDelivery(
        jdbcTemplate: JdbcTemplate,
        id: UUID,
    ): ClaimedNotificationDeliveryItem? {
        resetStaleSendingRows(jdbcTemplate)
        val selectedId =
            jdbcTemplate
                .query(
                    """
                    select id
                    from notification_deliveries
                    where id = ?
                      and channel = 'EMAIL'
                      and status in ('PENDING', 'FAILED')
                      and next_attempt_at <= utc_timestamp(6)
                    limit 1
                    for update skip locked
                    """.trimIndent(),
                    { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                    id.dbString(),
                ).firstOrNull() ?: return null

        val updated =
            jdbcTemplate.update(
                """
                update notification_deliveries
                set status = 'SENDING',
                    locked_at = utc_timestamp(6),
                    updated_at = utc_timestamp(6)
                where id = ?
                  and channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                """.trimIndent(),
                selectedId.dbString(),
            )
        if (updated == 0) {
            return null
        }

        return claimedDeliveryItems(jdbcTemplate, listOf(selectedId)).firstOrNull()
    }

    fun claimEmailDeliveries(
        jdbcTemplate: JdbcTemplate,
        limit: Int,
    ): List<ClaimedNotificationDeliveryItem> {
        if (limit <= 0) {
            return emptyList()
        }

        resetStaleSendingRows(jdbcTemplate)
        val ids =
            jdbcTemplate.query(
                """
                select id
                from notification_deliveries force index (notification_deliveries_retry_idx)
                where channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                  and next_attempt_at <= utc_timestamp(6)
                order by next_attempt_at, created_at
                limit ?
                for update skip locked
                """.trimIndent(),
                { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                limit,
            )
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        jdbcTemplate.update(
            """
            update notification_deliveries
            set status = 'SENDING',
                locked_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where id in ($placeholders)
              and channel = 'EMAIL'
              and status in ('PENDING', 'FAILED')
            """.trimIndent(),
            *ids.map { it.dbString() as Any }.toTypedArray(),
        )

        return claimedDeliveryItems(jdbcTemplate, ids)
    }

    fun claimEmailDeliveriesForClub(
        jdbcTemplate: JdbcTemplate,
        clubId: UUID,
        limit: Int,
    ): List<ClaimedNotificationDeliveryItem> {
        if (limit <= 0) {
            return emptyList()
        }

        resetStaleSendingRows(jdbcTemplate, clubId)
        val ids =
            jdbcTemplate.query(
                """
                select id
                from notification_deliveries
                where club_id = ?
                  and channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                  and next_attempt_at <= utc_timestamp(6)
                order by next_attempt_at, created_at
                limit ?
                for update skip locked
                """.trimIndent(),
                { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                clubId.dbString(),
                limit,
            )
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        jdbcTemplate.update(
            """
            update notification_deliveries
            set status = 'SENDING',
                locked_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where club_id = ?
              and id in ($placeholders)
              and channel = 'EMAIL'
              and status in ('PENDING', 'FAILED')
            """.trimIndent(),
            *(listOf(clubId.dbString() as Any) + ids.map { it.dbString() as Any }).toTypedArray(),
        )

        return claimedDeliveryItems(jdbcTemplate, ids)
    }

    fun claimHostEmailDelivery(
        jdbcTemplate: JdbcTemplate,
        clubId: UUID,
        id: UUID,
    ): ClaimedNotificationDeliveryItem? {
        resetStaleSendingRows(jdbcTemplate, clubId)
        val selectedId =
            jdbcTemplate
                .query(
                    """
                    select id
                    from notification_deliveries
                    where club_id = ?
                      and id = ?
                      and channel = 'EMAIL'
                      and status in ('PENDING', 'FAILED')
                      and next_attempt_at <= utc_timestamp(6)
                    limit 1
                    for update skip locked
                    """.trimIndent(),
                    { resultSet, _ -> resultSet.getString("id").let(UUID::fromString) },
                    clubId.dbString(),
                    id.dbString(),
                ).firstOrNull() ?: return null

        val updated =
            jdbcTemplate.update(
                """
                update notification_deliveries
                set status = 'SENDING',
                    locked_at = utc_timestamp(6),
                    updated_at = utc_timestamp(6)
                where club_id = ?
                  and id = ?
                  and channel = 'EMAIL'
                  and status in ('PENDING', 'FAILED')
                """.trimIndent(),
                clubId.dbString(),
                selectedId.dbString(),
            )
        if (updated == 0) {
            return null
        }

        return claimedDeliveryItems(jdbcTemplate, listOf(selectedId)).firstOrNull()
    }

    private fun claimedDeliveryItems(
        jdbcTemplate: JdbcTemplate,
        ids: List<UUID>,
    ): List<ClaimedNotificationDeliveryItem> {
        if (ids.isEmpty()) {
            return emptyList()
        }

        val placeholders = ids.joinToString(",") { "?" }
        val orderedArgs = (ids.map { it.dbString() as Any } + ids.map { it.dbString() as Any }).toTypedArray()
        val skipped = mutableListOf<UUID>()
        val claimed =
            jdbcTemplate.query(
                """
                select
                  notification_deliveries.id,
                  notification_deliveries.event_id,
                  notification_deliveries.club_id,
                  notification_deliveries.recipient_membership_id,
                  notification_deliveries.channel,
                  notification_deliveries.status,
                  notification_deliveries.attempt_count,
                  notification_deliveries.locked_at,
                  notification_deliveries.created_at,
                  notification_event_outbox.event_type,
                  notification_event_outbox.aggregate_id,
                  notification_event_outbox.payload_json,
                  clubs.slug as club_slug,
                  clubs.name as club_name,
                  users.email as recipient_email,
                  coalesce(memberships.short_name, users.name) as display_name,
                  case when notification_event_outbox.event_type = 'SESSION_REMINDER_DUE'
                           and notification_event_outbox.payload_json ->> '$.manualDispatch.audience' = 'RSVP_PENDING'
                    then memberships.status = 'ACTIVE' and clubs.status = 'ACTIVE'
                      and nullif(trim(users.email), '') is not null
                      and exists (
                        select 1 from session_participants p
                        join sessions s on s.club_id = p.club_id and s.id = p.session_id
                        left join notification_preferences pref on pref.membership_id = p.membership_id and pref.club_id = p.club_id
                        where p.club_id = memberships.club_id and p.membership_id = memberships.id
                          and p.session_id = notification_event_outbox.aggregate_id
                          and s.state = 'OPEN' and p.participation_status = 'ACTIVE' and p.rsvp_status = 'NO_RESPONSE'
                          and coalesce(pref.email_enabled, true) and coalesce(pref.session_reminder_due_enabled, true)
                      )
                    else true
                  end as still_eligible
                from notification_deliveries
                join notification_event_outbox on notification_event_outbox.id = notification_deliveries.event_id
                  and notification_event_outbox.club_id = notification_deliveries.club_id
                join clubs on clubs.id = notification_event_outbox.club_id
                join memberships on memberships.id = notification_deliveries.recipient_membership_id
                  and memberships.club_id = notification_deliveries.club_id
                join users on users.id = memberships.user_id
                where notification_deliveries.id in ($placeholders)
                order by field(notification_deliveries.id, $placeholders)
                """.trimIndent(),
                { resultSet, _ ->
                    if (resultSet.getBoolean("still_eligible")) {
                        with(rowMappers) { resultSet.toClaimedNotificationDeliveryItem() }
                    } else {
                        skipped.add(UUID.fromString(resultSet.getString("id")))
                        null
                    }
                },
                *orderedArgs,
            )
        if (skipped.isNotEmpty()) {
            jdbcTemplate.update(
                """
                update notification_deliveries
                set status = 'SKIPPED', skip_reason = 'RSVP_REMINDER_INELIGIBLE', locked_at = null,
                    updated_at = utc_timestamp(6)
                where status = 'SENDING' and id in (${skipped.joinToString(",") { "?" }})
                """.trimIndent(),
                *skipped.map { it.dbString() }.toTypedArray(),
            )
        }
        return claimed.filterNotNull()
    }

    private fun resetStaleSendingRows(
        jdbcTemplate: JdbcTemplate,
        clubId: UUID? = null,
    ) {
        val clubPredicate = if (clubId == null) "" else "and club_id = ?"
        val args = if (clubId == null) emptyArray() else arrayOf(clubId.dbString() as Any)
        jdbcTemplate.update(
            """
            update notification_deliveries
            set status = 'PENDING',
                locked_at = null,
                next_attempt_at = utc_timestamp(6),
                updated_at = utc_timestamp(6)
            where channel = 'EMAIL'
              and status = 'SENDING'
              and $NOTIFICATION_CLAIM_LEASE_EXPIRED_PREDICATE
              $clubPredicate
            """.trimIndent(),
            -claimLeaseMicroseconds,
            *args,
        )
    }
}
