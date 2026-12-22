alter table admin_operation_cases
  add column closing_session_number int null,
  add constraint admin_operation_closing_number_check check (
    closing_session_number is null or (source_type = 'CLOSING_RISK' and closing_session_number > 0)
  );
