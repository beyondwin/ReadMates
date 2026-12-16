create table preparation_drafts (
  club_id char(36) not null,
  session_id char(36) not null,
  membership_id char(36) not null,
  base_submission_version bigint not null,
  questions_json json not null,
  updated_at datetime(6) not null,
  primary key (club_id, session_id, membership_id),
  constraint draft_participant foreign key (session_id, membership_id)
    references session_participants(session_id, membership_id) on delete cascade,
  constraint draft_session foreign key (session_id, club_id) references sessions(id, club_id) on delete cascade,
  constraint draft_membership foreign key (membership_id, club_id) references memberships(id, club_id) on delete cascade,
  constraint draft_rows check (json_type(questions_json) = 'ARRAY' and json_length(questions_json) between 1 and 5),
  index drafts_by_expiry (updated_at)
);
