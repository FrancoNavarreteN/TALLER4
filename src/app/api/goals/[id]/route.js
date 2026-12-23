import { NextResponse } from "next/server";
import { readSheetRows, replaceSheetRows, recordActionLog } from "../../../../lib/sheets";

/**
 * Actualiza los campos de una meta existente en Google Sheets y registra el evento en `action_logs`.
 *
 * @param {Request} request Solicitud HTTP con `{ name?, goalHours?, deadline? }`.
 * @param {{ params: Promise<{ id: string }> }} context Contexto de ruta con el parámetro `id`.
 * @returns {Promise<NextResponse>} JSON con `{ goal }` (200) o `{ error }` (400/404/500).
 */
export async function PATCH(request, context) {
  try {
    const { id } = await context.params;
    const updates = await request.json();
    const rows = await readSheetRows("goals");

    let updatedGoal = null;
    const nextRows = rows
      .filter((r) => r[0])
      .map((r) => {
        if (String(r[0]) !== String(id)) return r;

        const nextName =
          typeof updates.name === "string" && updates.name.trim()
            ? updates.name.trim()
            : String(r[1] || "");
        const nextHours =
          updates.goalHours !== undefined
            ? Math.min(1000, Math.max(0.5, Number(updates.goalHours) || 0.5))
            : Number(r[2]) || 0.5;
        const nextDeadline =
          updates.deadline !== undefined ? updates.deadline || "" : r[4] || "";

        updatedGoal = {
          id: String(r[0]),
          name: nextName,
          goalHours: nextHours,
          created: String(r[3] || ""),
          deadline: nextDeadline || null,
        };

        return [
          updatedGoal.id,
          updatedGoal.name,
          String(updatedGoal.goalHours),
          updatedGoal.created,
          nextDeadline,
        ];
      });

    if (!updatedGoal) {
      return NextResponse.json({ error: "Meta no encontrada." }, { status: 404 });
    }

    await replaceSheetRows("goals", nextRows);
    await recordActionLog({
      action: "UPDATE_GOAL",
      entity: `goal:${id}`,
      details: { name: updatedGoal.name, goalHours: updatedGoal.goalHours, deadline: updatedGoal.deadline },
    });

    return NextResponse.json({ goal: updatedGoal });
  } catch (err) {
    console.error("PATCH /api/goals/[id] error:", err);
    return NextResponse.json(
      { error: err.message || "Error al actualizar la meta." },
      { status: 500 }
    );
  }
}

/**
 * Elimina una meta de Google Sheets, reasigna sus registros de estudio a `general`
 * para no perder historial y registra la acción en `action_logs`.
 *
 * @param {Request} _request Solicitud HTTP.
 * @param {{ params: Promise<{ id: string }> }} context Contexto de ruta con el parámetro `id`.
 * @returns {Promise<NextResponse>} JSON con `{ ok: true }` o `{ error }`.
 */
export async function DELETE(_request, context) {
  try {
    const { id } = await context.params;
    const [goalRows, logRows] = await Promise.all([
      readSheetRows("goals"),
      readSheetRows("study_logs"),
    ]);

    const exists = goalRows.some((r) => String(r[0]) === String(id));
    if (!exists) {
      return NextResponse.json({ error: "Meta no encontrada." }, { status: 404 });
    }

    const nextGoalRows = goalRows.filter((r) => r[0] && String(r[0]) !== String(id));
    const nextLogRows = logRows
      .filter((r) => r[0])
      .map((r) => (String(r[1]) === String(id) ? [r[0], "general", r[2], r[3]] : r));

    await Promise.all([
      replaceSheetRows("goals", nextGoalRows),
      replaceSheetRows("study_logs", nextLogRows),
    ]);

    await recordActionLog({
      action: "DELETE_GOAL",
      entity: `goal:${id}`,
      details: "Meta eliminada; horas históricas preservadas en estudio general.",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/goals/[id] error:", err);
    return NextResponse.json(
      { error: err.message || "Error al eliminar la meta." },
      { status: 500 }
    );
  }
}
