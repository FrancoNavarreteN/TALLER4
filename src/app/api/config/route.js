import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/auth";
import { readBody, route } from "../../../lib/api";
import { query } from "../../../lib/db";

const FIELDS = 'study_time AS "studyTime", break_time AS "breakTime", cycles';

export const GET = route(async () => {
  const user = await requireUser();
  const { rows } = await query(`SELECT ${FIELDS} FROM users WHERE id = $1`, [user.id]);
  return NextResponse.json(rows[0]);
});

// Entero dentro del rango, o null para conservar el valor guardado
const clamp = (value, max) =>
  Number.isFinite(value) ? Math.min(max, Math.max(1, Math.round(value))) : null;

export const PUT = route(async (request) => {
  const user = await requireUser();
  const body = await readBody(request);
  const { rows } = await query(
    `UPDATE users SET study_time = COALESCE($2, study_time),
       break_time = COALESCE($3, break_time), cycles = COALESCE($4, cycles)
     WHERE id = $1 RETURNING ${FIELDS}`,
    [user.id, clamp(body.studyTime, 180), clamp(body.breakTime, 60), clamp(body.cycles, 12)]
  );
  return NextResponse.json(rows[0]);
});
