package com.readmates.notification.adapter.out.persistence

internal const val MANUAL_DELIVERY_WAIT = """
    notification_event_outbox.status = 'PUBLISHED'
    and notification_event_outbox.published_at is not null
    and (notification_manual_dispatches.expected_in_app_count > 0 or notification_manual_dispatches.expected_email_count > 0)
    and not exists (
        select 1 from notification_manual_dispatches newer
        where newer.club_id = notification_manual_dispatches.club_id
          and newer.session_id = notification_manual_dispatches.session_id
          and newer.event_type = notification_manual_dispatches.event_type
          and newer.event_type in ('SESSION_RECORD_UPDATED', 'FEEDBACK_DOCUMENT_PUBLISHED')
          and newer.content_revision = notification_manual_dispatches.content_revision
          and (newer.created_at, newer.id) > (notification_manual_dispatches.created_at, notification_manual_dispatches.id)
    )
    and not exists (
        select 1 from notification_deliveries seen
        where seen.club_id = notification_event_outbox.club_id and seen.event_id = notification_event_outbox.id
    )
"""

internal const val RESEND_AFTER = """
    case when $MANUAL_DELIVERY_WAIT
        and notification_event_outbox.published_at > utc_timestamp(6) - interval 5 minute
        then notification_event_outbox.published_at + interval 5 minute end
"""
