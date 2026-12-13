-- Existing invitations have no reliable delivery evidence. Never infer a failure from null.
alter table invitations
  add column host_delivery_status varchar(16) null,
  add constraint invitations_host_delivery_check check (
    host_delivery_status is null or
    (role = 'HOST' and host_delivery_status in ('SENT', 'FAILED', 'SKIPPED'))
  );
