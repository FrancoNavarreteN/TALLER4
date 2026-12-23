import { HttpError } from "./api";
import { normalizeTags } from "./tags";

export const GOAL_FIELDS = `id, name, goal_hours AS "goalHours", deadline::text AS deadline, tags, created_at AS created`;

function isRealDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Valida solo los campos presentes en `body` y los devuelve listos para guardar. */
export function parseGoal(body) {
  const goal = {};
  if (body.name !== undefined) {
    goal.name = typeof body.name === "string" ? body.name.trim() : "";
    if (!goal.name || goal.name.length > 60) {
      throw new HttpError(400, "El nombre debe tener entre 1 y 60 caracteres.");
    }
  }
  if (body.goalHours !== undefined) {
    goal.goalHours = Number(body.goalHours);
    if (!(goal.goalHours >= 0.5 && goal.goalHours <= 1000)) {
      throw new HttpError(400, "Las horas objetivo deben estar entre 0.5 y 1000.");
    }
  }
  if (body.deadline !== undefined) {
    goal.deadline = body.deadline || null;
    if (goal.deadline && !isRealDate(goal.deadline)) throw new HttpError(400, "La fecha límite no es válida.");
  }
  if (body.tags !== undefined) goal.tags = normalizeTags(body.tags);
  return goal;
}
