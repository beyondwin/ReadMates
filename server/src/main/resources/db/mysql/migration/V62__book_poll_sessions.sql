create table book_poll_sessions (
  poll_id char(36) primary key,
  club_id char(36) not null,
  session_id char(36) not null unique,
  constraint linked_poll foreign key (poll_id, club_id) references book_polls(id, club_id) on delete cascade,
  constraint linked_session foreign key (session_id, club_id) references sessions(id, club_id) on delete cascade
);
