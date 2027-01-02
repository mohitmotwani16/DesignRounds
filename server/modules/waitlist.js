import express from "express";
import { query, queryOne } from "../db.js";
import { HttpError, route } from "../http.js";
import { requireAdmin, requireUser } from "./identity.js";

// The Plus early-access list from before checkout existed. It is closed: nobody new can
// join, and admins can still read who signed up.

const ADMIN_LIST_LIMIT = 5000;

export const waitlistRouter = express.Router();

waitlistRouter.get("/plus/waitlist", requireUser, route(async (req, res) => {
  const row = await queryOne("select created_at from plus_waitlist where email = $1", [req.user.email]);
  res.json({ joined: Boolean(row), joinedAt: row?.created_at ?? null });
}));

// The early-access form closed when checkout opened. The list of past sign-ups stays
// readable for admins below; nothing new is added and no more emails go out.
waitlistRouter.post("/plus/waitlist", route(async () => {
  throw new HttpError(410, "WAITLIST_CLOSED", "The Plus waitlist has closed. Plus passes are on sale on the Plus page.");
}));

waitlistRouter.get("/admin/plus-waitlist", requireAdmin, route(async (_req, res) => {
  const [rows, totals] = await Promise.all([
    query(
      `select w.email, w.created_at, w.notified_at, u.id as user_id, u.display_name, u.plan
         from plus_waitlist w
         left join users u on u.id = w.user_id or (w.user_id is null and u.email = w.email)
        order by w.created_at desc
        limit $1`,
      [ADMIN_LIST_LIMIT]
    ),
    queryOne(
      `select count(*)::int as total,
              count(*) filter (where created_at > now() - interval '7 days')::int as last_week
         from plus_waitlist`
    ),
  ]);
  res.json({
    total: totals.total,
    lastWeek: totals.last_week,
    entries: rows.map((row) => ({
      email: row.email,
      joinedAt: row.created_at,
      notifiedAt: row.notified_at,
      hasAccount: Boolean(row.user_id),
      displayName: row.display_name ?? null,
      plan: row.plan ?? null,
    })),
  });
}));
