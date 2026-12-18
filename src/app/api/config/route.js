import { NextResponse } from "next/server";
import { readSheetRows, replaceSheetRows, recordActionLog } from "../../../lib/sheets";

const DEFAULT_CONFIG = { studyTime: 25, breakTime: 5, cycles: 4 };

/**
 * Obtiene la configuración del temporizador Pomodoro desde la pestaña `config` de Google Sheets.
 *
 * @returns {Promise<NextResponse>} JSON con `{ studyTime, breakTime, cycles }` o `{ error }`.
 */
export async function GET() {
  try {
    const rows = await readSheetRows("config");
    const map = {};
    rows.forEach(([k, v]) => {
      if (k) map[k] = Number(v);
    });

    return NextResponse.json({
      studyTime: Number.isFinite(map.studyTime) && map.studyTime > 0 ? map.studyTime : DEFAULT_CONFIG.studyTime,
      breakTime: Number.isFinite(map.breakTime) && map.breakTime > 0 ? map.breakTime : DEFAULT_CONFIG.breakTime,
      cycles: Number.isFinite(map.cycles) && map.cycles > 0 ? map.cycles : DEFAULT_CONFIG.cycles,
    });
  } catch (err) {
    console.error("GET /api/config error:", err);
    return NextResponse.json(
      { error: err.message || "Error al leer configuración." },
      { status: 500 }
    );
  }
}

/**
 * Actualiza la configuración del temporizador en Google Sheets y registra el evento en `action_logs`.
 *
 * @param {Request} request Solicitud HTTP con `{ studyTime?, breakTime?, cycles? }`.
 * @returns {Promise<NextResponse>} JSON con la configuración actualizada o `{ error }`.
 */
export async function PUT(request) {
  try {
    const body = await request.json();
    const rows = await readSheetRows("config");
    const current = { ...DEFAULT_CONFIG };
    rows.forEach(([k, v]) => {
      if (k && Number.isFinite(Number(v))) {
        current[k] = Number(v);
      }
    });

    const next = {
      studyTime:
        body.studyTime !== undefined
          ? Math.min(180, Math.max(1, Number(body.studyTime) || DEFAULT_CONFIG.studyTime))
          : current.studyTime,
      breakTime:
        body.breakTime !== undefined
          ? Math.min(60, Math.max(1, Number(body.breakTime) || DEFAULT_CONFIG.breakTime))
          : current.breakTime,
      cycles:
        body.cycles !== undefined
          ? Math.min(12, Math.max(1, Number(body.cycles) || DEFAULT_CONFIG.cycles))
          : current.cycles,
    };

    await replaceSheetRows("config", [
      ["studyTime", String(next.studyTime)],
      ["breakTime", String(next.breakTime)],
      ["cycles", String(next.cycles)],
    ]);

    await recordActionLog({
      action: "UPDATE_CONFIG",
      entity: "config",
      details: next,
    });

    return NextResponse.json(next);
  } catch (err) {
    console.error("PUT /api/config error:", err);
    return NextResponse.json(
      { error: err.message || "Error al actualizar configuración." },
      { status: 500 }
    );
  }
}
