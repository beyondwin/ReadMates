alter table session_participants
  add column question_submission_version bigint not null default 0,
  add column question_draft_version bigint not null default 0;

alter table questions
  add column question_version bigint not null default 1;
