alter table notification_deliveries
    add column smtp_lease_at datetime(6) null;

-- Do not send legacy attempts whose outcome cannot be established.
update notification_deliveries
set status = 'DEAD', last_error = 'MAIL_AMBIGUOUS', locked_at = null, updated_at = utc_timestamp(6)
where channel = 'EMAIL'
  and (status = 'SENDING' or (status in ('PENDING', 'FAILED') and last_error = 'MAIL_AMBIGUOUS'));

create table notification_worker_activity (
    worker_name varchar(32) not null primary key,
    started_at datetime(6) null,
    completed_at datetime(6) null,
    failed_at datetime(6) null,
    processed_count int null
);

insert into notification_worker_activity (worker_name) values ('email');
