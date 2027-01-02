-- The end date a "your Plus pass ends soon" reminder was last sent for. A new pass moves
-- plan_expires_at, so the next reminder is for the new end date; the same end date is
-- never reminded twice.
alter table users add column plan_reminder_sent_for date;
