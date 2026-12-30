-- Operator sign-in is password-only. Remove the TOTP replay guard and any
-- pending enrolment state; no secret was ever saved.
delete from door.settings where key in ('operator_totp_secret', 'operator_totp_pending');
drop function if exists door.consume_operator_totp(uuid, bigint);
drop table if exists door.operator_totp_uses;

notify pgrst, 'reload schema';
