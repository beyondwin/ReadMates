-- Request receipts contain no membership or speaker. A retry must never revive a deleted proposal.
create table feedback_link_requests (
  document_id char(36) not null,
  request_id char(36) not null,
  primary key (document_id, request_id),
  constraint feedback_request_document foreign key (document_id) references session_feedback_documents(id) on delete cascade
);

create table feedback_links (
  id char(36) not null primary key,
  club_id char(36) not null,
  session_id char(36) not null,
  membership_id char(36) not null,
  document_id char(36) not null,
  request_id char(36) not null,
  block_key char(36) not null,
  status varchar(12) not null,
  version bigint not null,
  proposed_at datetime(6) not null default (utc_timestamp(6)),
  expires_at datetime(6),
  unique key feedback_link_request (document_id, request_id),
  unique key feedback_link_member (document_id, membership_id),
  unique key feedback_link_block (document_id, block_key),
  index feedback_links_expiry (expires_at),
  constraint feedback_link_receipt foreign key (document_id, request_id)
    references feedback_link_requests(document_id, request_id) on delete cascade,
  constraint feedback_link_session foreign key (session_id, club_id) references sessions(id, club_id) on delete cascade,
  constraint feedback_link_member_scope foreign key (membership_id, club_id)
    references memberships(id, club_id) on delete cascade,
  constraint feedback_link_attendee foreign key (session_id, membership_id)
    references session_participants(session_id, membership_id) on delete cascade,
  constraint feedback_link_state check (
    (status = 'PENDING' and version = 1 and expires_at is not null)
    or (status = 'ACCEPTED' and version = 2 and expires_at is null)
  )
);
