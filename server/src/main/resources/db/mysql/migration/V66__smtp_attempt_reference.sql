alter table notification_deliveries
    add column smtp_attempt_id char(36) null,
    add column smtp_decision varchar(12) null,
    add unique index notification_smtp_attempt_uk (smtp_attempt_id);
