-- Both links belong to the same reader. Removing either one removes the private note.
alter table feedback_links add unique key feedback_link_reader (id, club_id, membership_id);

create table private_reflections (
    club_id char(36) not null,
    membership_id char(36) not null,
    first_id char(36) not null,
    second_id char(36) not null,
    version char(36) not null,
    body varchar(500) not null,
    primary key (club_id, membership_id, first_id, second_id),
    constraint reflection_first_link foreign key (first_id,club_id,membership_id)
        references feedback_links (id,club_id,membership_id) on delete cascade,
    constraint reflection_second_link foreign key (second_id,club_id,membership_id)
        references feedback_links (id,club_id,membership_id) on delete cascade,
    constraint reflection_body check (length(trim(body)) > 0)
);
