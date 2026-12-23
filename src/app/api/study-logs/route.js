import { NextResponse } from "next/server";
import { readSheetRows, replaceSheetRows, appendSheetRow, recordActionLog } from "../../../lib/sheets";

/**
 * Registra horas de estudio para una meta (o `general`) en una fecha dada,
 * respetando el límite físico de 24 horas diarias y registrando el evento en `action_logs`.
 *
 * @param {Request} request Solicitud HTTP con `{ goalId, hours, date }`.
 * @returns {Promise<NextResponse>} JSON con `{ ok: true, addedHours }` o `{ error }`.
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const goalId = String(body.goalId || "general");
    const hours = Number(body.hours);
    const date = String(body.date || new Date().toISOString().slice(0, 10));

    if (!Number.isFinite(hours) || hours <= 0) {
      return NextResponse.json({ error: "Las horas deben ser mayores a 0." }, { status: 400 });
    }

    const safeValue = Math.min(24, Math.max(0.01, Math.round(hours * 100) / 100));
    const rows = await readSheetRows("study_logs");

    const existingIdx = rows.findIndex(
      (r) => String(r[1]) === goalId && String(r[2]) === date
    );
    const currentDayHours = existingIdx >= 0 ? Number(rows[existingIdx][3]) || 0 : 0;
    const allowedToAdd = Math.max(0, 24 - currentDayHours);

    if (allowedToAdd <= 0) {
      return NextResponse.json(
        { error: "Ya alcanzaste el límite máximo de 24 horas para hoy en esta meta." },
        { status: 400 }
      );
    }

    const actualValue = Math.min(safeValue, allowedToAdd);

    if (existingIdx >= 0) {
      const nextRows = rows.map((r, idx) =>
        idx === existingIdx ? [r[0], r[1], r[2], String((Number(r[3]) || 0) + actualValue)] : r
      );
      await replaceSheetRows("study_logs", nextRows);
    } else {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await appendSheetRow("study_logs", [id, goalId, date, String(actualValue)]);
    }

    await recordActionLog({
      action: "LOG_STUDY_HOURS",
      entity: `goal:${goalId}`,
      details: { date, hours: actualValue },
    });

    return NextResponse.json({ ok: true, addedHours: actualValue }, { status: 201 });
  } catch (err) {
    console.error("POST /api/study-logs error:", err);
    return NextResponse.json(
      { error: err.message || "Error al registrar horas de estudio." },
      { status: 500 }
    );
  }
}

/**
 * Deshace los registros de estudio de una meta para una fecha específica (por defecto hoy)
 * y registra el evento en `action_logs`.
 *
 * @param {Request} request Solicitud HTTP con parámetros de query `goalId` y `date`.
 * @returns {Promise<NextResponse>} JSON con `{ ok: true }` o `{ error }`.
 */
export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const goalId = searchParams.get("goalId");
    const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);

    if (!goalId) {
      return NextResponse.json({ error: "El parámetro goalId es obligatorio." }, { status: 400 });
    }

    const rows = await readSheetRows("study_logs");
    const nextRows = rows.filter(
      (r) => r[0] && !(String(r[1]) === String(goalId) && String(r[2]) === String(date))
    );

    await replaceSheetRows("study_logs", nextRows);
    await recordActionLog({
      action: "UNDO_STUDY_HOURS",
      entity: `goal:${goalId}`,
      details: { date },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/study-logs error:", err);
    return NextResponse.json(
      { error: err.message || "Error al deshacer registros del día." },
      { status: 500 }
    );
  }
}
