import { query, queryOne } from "../../db.js";
import { deliveryMode, sendPlusEndingEmail } from "../../email.js";
import { indiaDate } from "./invoices.js";

// How many days before the end of a pass the reminder goes out.
export const REMINDER_DAYS = 7;

// Emails members whose Plus ends within REMINDER_DAYS (India time), once per end date.
// Run by the daily payments sweep. Each member is claimed before the email is sent, so
// overlapping runs can't send twice; a failed send releases the claim for the next run.
export async function sendPlanEndingReminders({ now = new Date(), limit = 200 } = {}) {
  if (deliveryMode() === "unconfigured") return { sent: 0, skipped: "email_not_configured" };
  const today = indiaDate(now);
  const due = await query(
    `select id, email, display_name, plan_expires_at::text as ends_on
       from users
      where plan = 'plus'
        and plan_expires_at >= $1::date
        and plan_expires_at <= $1::date + $2::int
        and plan_reminder_sent_for is distinct from plan_expires_at
      order by plan_expires_at
      limit $3`,
    [today, REMINDER_DAYS, limit]
  );
  let sent = 0;
  let failed = 0;
  for (const member of due) {
    const claimed = await queryOne(
      `update users set plan_reminder_sent_for = plan_expires_at
        where id = $1 and plan = 'plus' and plan_expires_at = $2::date
          and plan_reminder_sent_for is distinct from plan_expires_at
        returning id`,
      [member.id, member.ends_on]
    );
    if (!claimed) continue;
    try {
      await sendPlusEndingEmail(member.email, member.display_name, member.ends_on);
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error("[payments] Plus ending reminder failed for a member:", error?.message ?? error);
      await query("update users set plan_reminder_sent_for = null where id = $1 and plan_reminder_sent_for = $2::date", [member.id, member.ends_on]);
    }
  }
  return { sent, failed };
}
