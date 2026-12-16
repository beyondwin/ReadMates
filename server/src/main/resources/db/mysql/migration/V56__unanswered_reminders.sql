alter table notification_manual_dispatches
  drop check notification_manual_dispatches_audience_check,
  add constraint notification_manual_dispatches_audience_check
    check (audience in ('ALL_ACTIVE_MEMBERS', 'SESSION_PARTICIPANTS', 'CONFIRMED_ATTENDEES', 'SELECTED_MEMBERS',
      'RSVP_PENDING'));
