import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/auth";
import { HttpError, isUuid, readBody, route } from "../../../lib/api";
import { query, transaction } from "../../../lib/db";

const DAY_MS = 86_400_000;

/** Día `YYYY-MM-DD` de un instante en la zona horaria del dispositivo. */
function localDate(ms, timeZone) {
  try {
    if (typeof timeZone !== "string") throw new RangeError();
    return new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(ms);
  } catch {
    throw new HttpError(400, "Zona horaria no válida.");
  }
}

function parseLog(body) {
  const { id, kind, timeZone } = body;
  const seconds = Math.round(Number(body.focusedSeconds));
  const invalid = (message) => new HttpError(400, message);
  if (typeof id !== "string" || !/^[\w-]{8,64}$/.test(id)) throw invalid("Identificador no válido.");

  if (kind === "manual") {
    if (!(seconds >= 60 && seconds <= 86400)) throw invalid("Las horas deben estar entre 1 minuto y 24 horas.");
    return { id, kind, seconds, start: null, end: null, date: localDate(Date.now(), timeZone) };
  }

  if (kind !== "completed" && kind !== "interrupted") throw invalid("Tipo de registro no válido.");
  const start = Number(body.startedAt);
  const end = Number(body.endedAt);
  const now = Date.now();
  // 5 minutos de margen por relojes desajustados; 30 días para envíos que quedaron pendientes
  if (!(start < end && end <= now + 5 * 60_000 && start > now - 60 * DAY_MS && end > now - 30 * DAY_MS)) {
    throw invalid("Las fechas del bloque no son válidas.");
  }
  if (!(seconds >= 60 && seconds <= 180 * 60 && seconds <= (end - start) / 1000 + 5)) {
    throw invalid("La duración del bloque no es válida.");
  }
  return { id, kind, seconds, start: new Date(start), end: new Date(end), date: localDate(end, timeZone) };
}

/** Guarda un bloque o un registro manual. Repetir el mismo `id` no lo duplica. */
export const POST = route(async (request) => {
  const user = await requireUser();
  const body = await readBody(request);
  const log = parseLog(body);

  return transaction(async (db) => {
    // Bloquea al usuario: dos envíos simultáneos no pueden saltarse el máximo diario
    await db.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [user.id]);
    const existing = await db.query("SELECT 1 FROM focus_sessions WHERE user_id = $1 AND id = $2", [user.id, log.id]);
    if (existing.rowCount) return NextResponse.json({ ok: true, duplicate: true });

    let goalId = null;
    if (body.goalId && body.goalId !== "general") {
      const goal = isUuid(body.goalId)
        ? await db.query("SELECT id FROM goals WHERE id = $1 AND user_id = $2 FOR SHARE", [body.goalId, user.id])
        : { rows: [] };
      goalId = goal.rows[0]?.id ?? null;
      // Un bloque ya estudiado no se pierde si la meta se borró: queda en "Estudio general"
      if (!goalId && log.kind === "manual") throw new HttpError(404, "Meta no encontrada.");
    }

    const { rows } = await db.query(
      "SELECT COALESCE(SUM(focused_seconds), 0)::int AS total FROM focus_sessions WHERE user_id = $1 AND local_date = $2",
      [user.id, log.date]
    );
    if (rows[0].total + log.seconds > 86400) {
      throw new HttpError(400, "No puedes registrar más de 24 horas en un día.");
    }

    await db.query(
      `INSERT INTO focus_sessions (user_id, id, goal_id, kind, started_at, ended_at, focused_seconds, local_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [user.id, log.id, goalId, log.kind, log.start, log.end, log.seconds, log.date]
    );
    return NextResponse.json({ ok: true }, { status: 201 });
  });
});

/** "Deshacer hoy": borra solo los registros manuales del día; conserva los del temporizador. */
export const DELETE = route(async (request) => {
  const user = await requireUser();
  const params = request.nextUrl.searchParams;
  const goalId = params.get("goalId");
  if (!isUuid(goalId)) throw new HttpError(400, "Meta no válida.");
  await query(
    "DELETE FROM focus_sessions WHERE user_id = $1 AND goal_id = $2 AND kind = 'manual' AND local_date = $3",
    [user.id, goalId, localDate(Date.now(), params.get("timeZone"))]
  );
  return NextResponse.json({ ok: true });
});
