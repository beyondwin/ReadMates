alter table admin_operation_case_events
  drop check admin_operation_case_events_reason_v61_check,
  add constraint admin_operation_case_events_reason_v63_check check (
    reason_code in (
      'OPERATOR_ACKNOWLEDGED', 'OPERATOR_SNOOZED', 'OPERATOR_RESOLVED',
      'SIGNAL_OPENED', 'SIGNAL_REOPENED', 'SIGNAL_CLEARED', 'CLOSING_OUT_OF_SCOPE', 'CLOSING_CLUB_SUSPENDED'
    )
  );
