create table book_polls (
  id char(36) primary key,
  club_id char(36) not null,
  reading_date date not null,
  deadline datetime(6) not null,
  created_at datetime(6) not null default (utc_timestamp(6)),
  closed_at datetime(6),
  selected_position int,
  selection_reason varchar(300),
  unresolved_club char(36) generated always as (if(selected_position is null,club_id,null)) stored,
  unique key book_polls_in_progress (unresolved_club),
  unique key book_poll_scope (id, club_id),
  index latest_book_poll (club_id, created_at, id),
  index overdue_book_polls (closed_at, deadline),
  constraint book_poll_club foreign key (club_id) references clubs(id),
  constraint book_poll_selection check (closed_at is not null or selected_position is null)
);

create table book_candidates (
  poll_id char(36) not null,
  club_id char(36) not null,
  ordinal int not null,
  title varchar(255) not null,
  author varchar(255) not null,
  final_votes int,
  primary key (poll_id, club_id, ordinal),
  constraint candidate_poll foreign key (poll_id, club_id) references book_polls(id, club_id) on delete cascade
);

create table book_votes (
  poll_id char(36) not null,
  club_id char(36) not null,
  membership_id char(36) not null,
  candidate int not null,
  primary key (poll_id, club_id, membership_id),
  constraint vote_candidate foreign key (poll_id, club_id, candidate)
    references book_candidates(poll_id, club_id, ordinal) on delete cascade,
  constraint voter_membership foreign key (membership_id, club_id) references memberships(id, club_id) on delete cascade
);
