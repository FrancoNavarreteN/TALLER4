"use client";

/**
 * Envía un evento de auditoría desde el frontend hacia la API interna (`POST /api/logs`).
 * Se ejecuta de forma asíncrona sin bloquear la interfaz de usuario.
 *
 * @param {string} action Nombre de la acción ejecutada (ej. "TIMER_START", "OPEN_METRICS").
 * @param {string} [entity="app"] Entidad afectada (ej. "timer", "goal:123").
 * @param {string|object} [details=""] Información adicional del evento.
 * @returns {Promise<void>} Promesa que resuelve al completar o silenciar un error de red.
 */
export async function logFrontendAction(action, entity = "app", details = "") {
  try {
    await fetch("/api/logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, entity, details }),
    });
  } catch (err) {
    console.warn("No se pudo registrar el log en el servidor:", err);
  }
}
