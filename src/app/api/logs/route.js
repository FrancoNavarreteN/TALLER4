import { NextResponse } from "next/server";
import { readSheetRows, recordActionLog } from "../../../lib/sheets";

/**
 * Consulta los registros de auditoría (`action_logs`) almacenados en Google Sheets.
 *
 * @param {Request} request Solicitud HTTP con parámetro opcional `?limit=50`.
 * @returns {Promise<NextResponse>} JSON con `{ logs }` ordenados del más reciente al más antiguo.
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit")) || 50));
    const rows = await readSheetRows("action_logs");

    const logs = rows
      .filter((r) => r[0])
      .map((r) => ({
        id: String(r[0]),
        timestamp: String(r[1] || ""),
        action: String(r[2] || ""),
        entity: String(r[3] || "app"),
        details: String(r[4] || ""),
      }))
      .reverse()
      .slice(0, limit);

    return NextResponse.json({ logs });
  } catch (err) {
    console.error("GET /api/logs error:", err);
    return NextResponse.json(
      { error: err.message || "Error al obtener logs." },
      { status: 500 }
    );
  }
}

/**
 * Registra una nueva acción del frontend en la pestaña `action_logs` de Google Sheets.
 *
 * @param {Request} request Solicitud HTTP con `{ action, entity?, details? }`.
 * @returns {Promise<NextResponse>} JSON con `{ log }` (201) o `{ error }` (400/500).
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const action = typeof body.action === "string" ? body.action.trim() : "";

    if (!action) {
      return NextResponse.json(
        { error: "El campo action es obligatorio." },
        { status: 400 }
      );
    }

    const log = await recordActionLog({
      action,
      entity: body.entity || "app",
      details: body.details ?? "",
    });

    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    console.error("POST /api/logs error:", err);
    return NextResponse.json(
      { error: err.message || "Error al registrar el log." },
      { status: 500 }
    );
  }
}
