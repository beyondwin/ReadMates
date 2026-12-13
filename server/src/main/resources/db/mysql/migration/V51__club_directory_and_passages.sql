alter table clubs
  add column directory_consent boolean not null default false,
  add column stewardship_version bigint not null default 0;

create table reading_passages (
  id char(36) primary key,
  club_id char(36) not null,
  membership_id char(36) not null,
  session_id char(36) not null,
  page_number int not null,
  passage_text varchar(1000) not null,
  revision int not null default 1,
  created_at datetime(6) not null default current_timestamp(6),
  constraint passages_owner foreign key (membership_id, club_id) references memberships(id, club_id) on delete cascade,
  constraint passages_session foreign key (session_id, club_id) references sessions(id, club_id) on delete cascade,
  constraint passages_page check (page_number between 1 and 99999),
  constraint passages_text check (length(trim(passage_text)) > 0),
  index passages_by_reader (club_id, membership_id, session_id, page_number)
);
