package com.readmates.shared.db

/** Shared by club operations and host closing. e is the outbox event, m its optional manual dispatch. */
internal const val CLOSING_EVENT_TYPES = "('FEEDBACK_DOCUMENT_PUBLISHED', 'SESSION_RECORD_UPDATED')"

internal const val CLOSING_REPLAY_SKIP = """
d.channel = 'EMAIL' and d.status = 'SKIPPED' and d.last_replay_preview_id is not null
and d.skip_reason = 'REPLAY_INELIGIBLE'
"""

internal const val CLOSING_SEND_SKIP = """
d.channel = 'EMAIL' and d.status = 'SKIPPED' and d.skip_reason = 'SEND_INELIGIBLE'
"""

internal const val CLOSING_DELIVERY_STATUS = """
case when e.status <> 'PUBLISHED' then e.status
else (
  select case
    when sum(d.status = 'DEAD') > 0 then 'DEAD'
    when sum(d.status = 'FAILED') > 0 then 'FAILED'
    when count(*) = 0 or sum(d.status not in ('SENT', 'SKIPPED')) > 0 then 'PENDING'
    when sum(d.status = 'SKIPPED' and d.skip_reason in ('REPLAY_SOURCE_UNAVAILABLE', 'SEND_SOURCE_UNAVAILABLE')) > 0 then 'SOURCE_UNAVAILABLE'
    when m.id is not null and (
      sum(d.channel = 'IN_APP' and d.status = 'SENT') <> m.expected_in_app_count
      or sum(d.channel = 'EMAIL' and d.status = 'SENT')
        + count(case when ($CLOSING_REPLAY_SKIP) or ($CLOSING_SEND_SKIP) then 1 end) <> m.expected_email_count
    ) then 'PENDING'
    when sum(d.status = 'SENT') = 0 then 'NO_DELIVERY'
    else 'SENT'
  end
  from notification_deliveries d force index (notification_deliveries_event_club_idx)
  where d.event_id = e.id and d.club_id = e.club_id
) end
"""

internal const val LATEST_CLOSING_DELIVERY_JOIN = """
left join lateral (
  select e.id, e.club_id, e.status as relay_status, $CLOSING_DELIVERY_STATUS as delivery_status
  from notification_event_outbox e
  left join notification_manual_dispatches m on m.event_id = e.id and m.club_id = e.club_id
  where e.club_id = sessions.club_id and e.aggregate_id = sessions.id
    and e.event_type in $CLOSING_EVENT_TYPES
  order by e.created_at desc, e.id desc
  limit 1
) latest_notice on true
"""
