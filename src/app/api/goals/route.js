import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/auth";
import { HttpError, readBody, route } from "../../../lib/api";
import { query } from "../../../lib/db";
import { GOAL_FIELDS, parseGoal } from "../../../lib/goals";

/** Metas del usuario y su tiempo agrupado por meta y día. */
export const GET = route(async () => {
  const user = await requireUser();
  const [goals, logs, completed] = await Promise.all([
    query(`SELECT ${GOAL_FIELDS} FROM goals WHERE user_id = $1 ORDER BY created_at`, [user.id]),
    query(
      `SELECT COALESCE(goal_id::text, 'general') AS "goalId", local_date::text AS date,
         SUM(focused_seconds)::int AS seconds,
         COALESCE(SUM(focused_seconds) FILTER (WHERE kind = 'manual'), 0)::int AS "manualSeconds"
       FROM focus_sessions WHERE user_id = $1 GROUP BY goal_id, local_date`,
      [user.id]
    ),
    query("SELECT COUNT(*)::int AS n FROM focus_sessions WHERE user_id = $1 AND kind = 'completed'", [user.id]),
  ]);
  return NextResponse.json({ user, goals: goals.rows, logs: logs.rows, completedCount: completed.rows[0].n });
});

export const POST = route(async (request) => {
  const user = await requireUser();
  const goal = parseGoal(await readBody(request));
  if (!goal.name || !goal.goalHours) throw new HttpError(400, "El nombre y las horas objetivo son obligatorios.");
  const { rows } = await query(
    `INSERT INTO goals (user_id, name, goal_hours, deadline, tags)
     VALUES ($1, $2, $3, $4, $5) RETURNING ${GOAL_FIELDS}`,
    [user.id, goal.name, goal.goalHours, goal.deadline ?? null, goal.tags ?? []]
  );
  return NextResponse.json({ goal: rows[0] }, { status: 201 });
});
