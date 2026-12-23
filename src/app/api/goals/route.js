import { NextResponse } from "next/server";
import { readSheetRows, appendSheetRow, recordActionLog } from "../../../lib/sheets";

/**
 * Convierte filas crudas de la pestaña `goals` en objetos tipados.
 *
 * @param {string[][]} rows Filas de la pestaña `goals`.
 * @returns {Array<{ id: string, name: string, goalHours: number, created: string, deadline: string|null }>} Lista de metas.
 */
function mapGoals(rows) {
  return rows
    .filter((r) => r[0])
    .map((r) => ({
      id: String(r[0]),
      name: String(r[1] || ""),
      goalHours: Number(r[2]) || 0.5,
      created: String(r[3] || new Date().toISOString()),
      deadline: r[4] ? String(r[4]) : null,
    }));
}

/**
 * Convierte filas crudas de la pestaña `study_logs` en objetos tipados.
 *
 * @param {string[][]} rows Filas de la pestaña `study_logs`.
 * @returns {Array<{ id: string, goalId: string, date: string, hours: number }>} Lista de registros de estudio.
 */
function mapStudyLogs(rows) {
  return rows
    .filter((r) => r[0])
    .map((r) => ({
      id: String(r[0]),
      goalId: String(r[1] || "general"),
      date: String(r[2] || ""),
      hours: Number(r[3]) || 0,
    }));
}

/**
 * Obtiene todas las metas y sus registros de estudio desde Google Sheets.
 *
 * @returns {Promise<NextResponse>} JSON con `{ goals, logs }` o `{ error }` en caso de falla.
 */
export async function GET() {
  try {
    const [goalRows, logRows] = await Promise.all([
      readSheetRows("goals"),
      readSheetRows("study_logs"),
    ]);

    return NextResponse.json({
      goals: mapGoals(goalRows),
      logs: mapStudyLogs(logRows),
    });
  } catch (err) {
    console.error("GET /api/goals error:", err);
    return NextResponse.json(
      { error: err.message || "Error al obtener metas desde Google Sheets." },
      { status: 500 }
    );
  }
}

/**
 * Crea una nueva meta de estudio en Google Sheets y registra el evento en `action_logs`.
 *
 * @param {Request} request Solicitud HTTP con `{ name, goalHours, deadline }`.
 * @returns {Promise<NextResponse>} JSON con `{ goal }` (201) o `{ error }` (400/500).
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const parsedHours = Number(body.goalHours);
    const deadline = body.deadline ? String(body.deadline) : null;

    if (!name) {
      return NextResponse.json({ error: "El nombre de la meta es obligatorio." }, { status: 400 });
    }
    if (!Number.isFinite(parsedHours) || parsedHours < 0.5 || parsedHours > 1000) {
      return NextResponse.json(
        { error: "Las horas objetivo deben estar entre 0.5 y 1000." },
        { status: 400 }
      );
    }

    const goal = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      goalHours: Math.min(1000, Math.max(0.5, parsedHours)),
      created: new Date().toISOString(),
      deadline,
    };

    await appendSheetRow("goals", [
      goal.id,
      goal.name,
      String(goal.goalHours),
      goal.created,
      goal.deadline || "",
    ]);

    await recordActionLog({
      action: "CREATE_GOAL",
      entity: `goal:${goal.id}`,
      details: { name: goal.name, goalHours: goal.goalHours, deadline: goal.deadline },
    });

    return NextResponse.json({ goal }, { status: 201 });
  } catch (err) {
    console.error("POST /api/goals error:", err);
    return NextResponse.json(
      { error: err.message || "Error al crear la meta." },
      { status: 500 }
    );
  }
}
