import { NextResponse } from "next/server";
import { requireUser } from "../../../../lib/auth";
import { HttpError, isUuid, readBody, route } from "../../../../lib/api";
import { query } from "../../../../lib/db";
import { GOAL_FIELDS, parseGoal } from "../../../../lib/goals";

async function goalId(context) {
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, "Meta no encontrada.");
  return id;
}

export const PATCH = route(async (request, context) => {
  const user = await requireUser();
  const id = await goalId(context);
  const goal = parseGoal(await readBody(request));
  const { rows } = await query(
    `UPDATE goals SET name = COALESCE($3, name), goal_hours = COALESCE($4, goal_hours),
       deadline = CASE WHEN $5 THEN $6::date ELSE deadline END, tags = COALESCE($7, tags)
     WHERE id = $1 AND user_id = $2 RETURNING ${GOAL_FIELDS}`,
    [id, user.id, goal.name, goal.goalHours, goal.deadline !== undefined, goal.deadline, goal.tags]
  );
  if (!rows[0]) throw new HttpError(404, "Meta no encontrada.");
  return NextResponse.json({ goal: rows[0] });
});

/** Las horas de la meta eliminada pasan a "Estudio general" (ON DELETE SET NULL). */
export const DELETE = route(async (_request, context) => {
  const user = await requireUser();
  const { rowCount } = await query("DELETE FROM goals WHERE id = $1 AND user_id = $2", [
    await goalId(context),
    user.id,
  ]);
  if (!rowCount) throw new HttpError(404, "Meta no encontrada.");
  return NextResponse.json({ ok: true });
});
