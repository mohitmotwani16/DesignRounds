import express from "express";
import { z } from "zod";
import { query } from "../db.js";
import { parse, route } from "../http.js";
import { bootstrapAdminEmails, requireAdmin } from "./identity.js";
import { REVIEWABLE } from "../../src/data/review-rules.js";

// The practice funnel for admins: how far new learners get towards their first review,
// counted from our own tables (issue: activation). Browser analytics only see visitors
// who accepted cookies; these counts see every account, and never leave the admin page.
//
// The steps follow the path to the product's value: a review of a design you made.
// "Reviewable" is the smallest design the review accepts (src/data/review-rules.js), so a big drop there means people stop before they have enough to
// review, and a drop after "finished" means they finish but don't ask for a review.
// Admin accounts are left out, so our own testing doesn't inflate the numbers.

const WINDOWS = [7, 30, 90];
const queryBody = z.object({ days: z.coerce.number().int().refine((days) => WINDOWS.includes(days)).default(30) });

// Each round's furthest stage, so every step is a subset of the one before it:
// 0 started, 1 a component placed, 2 a reviewable design, 3 finished while reviewable,
// 4 reviewed. A reviewed round counts as reviewable and finished even if it was reopened
// or edited afterwards. Components are service nodes only, the count the review checks
// (ai/context.js). Admin accounts are left out.
const ROUNDS = `
  select *, case when reviewed then 4
                 when reviewable and status = 'completed' then 3
                 when reviewable then 2
                 when components > 0 then 1
                 else 0 end as stage
    from (
      select s.id, s.user_id, s.session_kind, s.status, s.created_at, sized.components,
             sized.components >= $3 and sized.connections >= $4 as reviewable,
             exists (select 1 from ai_reviews r where r.session_id = s.id and r.status = 'succeeded') as reviewed
        from practice_sessions s
        join users u on u.id = s.user_id
        cross join lateral (
          select (select count(*) from jsonb_array_elements(coalesce(s.diagram -> 'nodes', '[]'::jsonb)) as node
                   where coalesce(node ->> 'type', 'systemNode') = 'systemNode')::int as components,
                 jsonb_array_length(coalesce(s.diagram -> 'edges', '[]'::jsonb)) as connections
        ) as sized
       where u.role <> 'admin' and not (lower(u.email) = any($2::text[]))
    ) as sessions`;

// Learners who signed up in the window, by the furthest stage any of their full rounds
// reached. "Came back" is the retention check: got a review, and practised (a round or a
// drill) on two or more days.
const LEARNER_FUNNEL = `
  with cohort as (
    select id, onboarded_at from users
     where created_at >= now() - make_interval(days => $1)
       and role <> 'admin' and not (lower(email) = any($2::text[]))
  ),
  per_learner as (
    select c.id, c.onboarded_at,
           max(r.stage) filter (where r.session_kind = 'full') as stage,
           count(distinct r.created_at::date) as active_days,
           bool_or(r.session_kind = 'nugget') as drill_started,
           bool_or(r.session_kind = 'nugget' and r.status = 'completed') as drill_finished
      from cohort c
      left join (${ROUNDS}) r on r.user_id = c.id
     group by c.id, c.onboarded_at
  )
  select count(*)::int as signed_up,
         (count(*) filter (where onboarded_at is not null))::int as onboarded,
         (count(*) filter (where stage >= 0))::int as started_round,
         (count(*) filter (where stage >= 1))::int as placed_component,
         (count(*) filter (where stage >= 2))::int as reviewable_design,
         (count(*) filter (where stage >= 3))::int as finished_round,
         (count(*) filter (where stage >= 4))::int as got_review,
         (count(*) filter (where stage >= 4 and active_days >= 2))::int as came_back,
         (count(*) filter (where drill_started))::int as started_drill,
         (count(*) filter (where drill_finished))::int as finished_drill
    from per_learner`;

// Every full round started in the window, whoever started it, plus where finished rounds leak.
const ROUND_FUNNEL = `
  select count(*)::int as started,
         (count(*) filter (where stage >= 1))::int as placed_component,
         (count(*) filter (where stage >= 2))::int as reviewable_design,
         (count(*) filter (where stage >= 3))::int as finished,
         (count(*) filter (where stage >= 4))::int as reviewed,
         (count(*) filter (where stage = 3))::int as finished_not_reviewed,
         (count(*) filter (where status = 'completed' and stage < 2))::int as finished_too_small,
         (count(*) filter (where status = 'in_progress' and created_at < now() - interval '1 day'))::int as left_unfinished
    from (${ROUNDS}) as rounds
   where session_kind = 'full' and created_at >= now() - make_interval(days => $1)`;

export async function activationFunnel(days) {
  const params = [days, bootstrapAdminEmails(), REVIEWABLE.components, REVIEWABLE.connections];
  const [[learners], [rounds]] = await Promise.all([query(LEARNER_FUNNEL, params), query(ROUND_FUNNEL, params)]);
  return { days, learners, rounds };
}

export const activationRouter = express.Router();

activationRouter.get("/admin/activation", requireAdmin, route(async (req, res) => {
  const { days } = parse(queryBody, req.query);
  res.set("Cache-Control", "no-store");
  res.json(await activationFunnel(days));
}));
