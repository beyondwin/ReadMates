-- Keep the two retryable states in a single chronological range. LIMIT can
-- stop the locking scan without a filesort over the rest of the backlog.
alter table notification_event_outbox
  add column can_publish boolean generated always as
    (status in ('PENDING', 'FAILED')) virtual,
  add index notification_event_outbox_ready_idx (can_publish, next_attempt_at, created_at, id);
