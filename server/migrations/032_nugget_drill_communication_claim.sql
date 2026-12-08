-- One drill communication call at a time per session, and a limit on retries. The Review
-- tab polls while the feedback is pending, and each poll may start the call: the claim
-- (attempts + started_at) stops a second call while one is running, and stops retrying
-- after a couple of failures so the tab can stop waiting.
alter table interview_state
  add column if not exists drill_communication_attempts smallint not null default 0,
  add column if not exists drill_communication_started_at timestamptz;
