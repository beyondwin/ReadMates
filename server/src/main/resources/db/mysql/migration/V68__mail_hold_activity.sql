create table notification_mail_hold_activity (
    delivery_id char(36) not null,
    hold_key char(64) not null,
    version bigint not null,
    actor_id char(36) not null,
    action varchar(24) not null,
    assignee_id char(36),
    last_check varchar(24),
    checked_at datetime(6),
    occurred_at datetime(6) not null default (utc_timestamp(6)),
    primary key (delivery_id, hold_key, version),
    constraint mail_hold_delivery_fk foreign key (delivery_id) references notification_deliveries(id) on delete cascade,
    constraint mail_hold_action_ck check (action in ('TAKE', 'RELEASE', 'WAITING_LOG', 'NO_REFERENCE', 'OWNER_REVIEW')),
    constraint mail_hold_check_ck check (last_check is null or last_check in ('WAITING_LOG', 'NO_REFERENCE', 'OWNER_REVIEW')),
    constraint mail_hold_checked_at_ck check ((last_check is null) = (checked_at is null)),
    constraint mail_hold_assignment_ck check ((action = 'RELEASE') = (assignee_id is null))
) default character set utf8mb4 collate utf8mb4_0900_ai_ci;
