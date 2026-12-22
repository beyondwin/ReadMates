alter table sessions
  drop check sessions_visibility_check,
  drop check sessions_published_visibility_check,
  drop check sessions_access_scope_check;

alter table sessions
  add constraint sessions_published_visibility_check
    check (state <> 'PUBLISHED' or visibility in ('MEMBER', 'MEMBER_ONLY', 'PUBLIC')),
  add constraint sessions_visibility_check
    check (visibility in ('HOST_ONLY', 'MEMBER', 'MEMBER_ONLY', 'PUBLIC')),
  add constraint sessions_access_scope_check
    check (access_scope in ('HOST_ONLY', 'MEMBER_ONLY', 'GUEST_READABLE')),
  add constraint sessions_member_record_state_check
    check (
      (access_scope <> 'MEMBER_ONLY' and visibility <> 'MEMBER_ONLY')
      or (access_scope = 'MEMBER_ONLY' and visibility = 'MEMBER_ONLY' and state in ('CLOSED', 'PUBLISHED'))
    );
