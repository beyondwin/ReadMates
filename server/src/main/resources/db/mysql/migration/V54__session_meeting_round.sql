create table meeting_rounds (
  club_id char(36) not null,
  session_id char(36) not null,
  phase varchar(12) not null,
  current_question_id char(36),
  version bigint not null,
  started_at datetime(6) not null default current_timestamp(6),
  ended_at datetime(6),
  primary key (club_id, session_id),
  constraint round_phase check (phase in ('LIVE', 'ENDED')),
  constraint round_session foreign key (session_id, club_id) references sessions(id, club_id) on delete cascade
);

-- A reorder replaces the author's SQL rows atomically. Stable question IDs
-- survive that operation, so these references do not cascade on row rebuild.
create table meeting_round_items (
  club_id char(36) not null,
  session_id char(36) not null,
  question_id char(36) not null,
  question_version bigint not null,
  position_index int not null,
  status varchar(12) not null,
  primary key (club_id, session_id, question_id),
  unique (club_id, session_id, position_index),
  constraint round_item_status check (status in ('PENDING', 'DISCUSSED', 'DEFERRED')),
  constraint round_item_parent foreign key (club_id, session_id) references meeting_rounds(club_id, session_id) on delete cascade
);

create table meeting_round_commands (
  club_id char(36) not null,
  session_id char(36) not null,
  request_id char(36) not null,
  command_key varchar(160) not null,
  primary key (club_id, session_id, request_id),
  constraint round_command_parent foreign key (club_id, session_id) references meeting_rounds(club_id, session_id) on delete cascade
);
