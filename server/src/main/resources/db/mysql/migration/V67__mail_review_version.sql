alter table notification_deliveries
    add column smtp_review_id char(36) null;

update notification_deliveries
set smtp_review_id = uuid()
where smtp_decision is not null and smtp_attempt_id is not null;
