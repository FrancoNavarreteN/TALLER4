"use client";

import { useSyncExternalStore, useMemo, useCallback, useEffect } from "react";
import { normalizeTags } from "./tags";
import { currentUserId, isGuest, newId, readPending, rememberUser, writePending } from "./cuenta";

const listeners = new Set();

const INITIAL_STATE = {
  user: null,
  guest: false,
  completedCount: 0,
  goals: [],
  logs: [],
  loading: true,
  error: null,
  initialized: false,
};

let storeState = INITIAL_STATE;

let inflightFetch = null;

function notify() {
  listeners.forEach((l) => l());
}

function setStoreState(partial) {
  storeState = { ...storeState, ...partial };
  notify();
}

function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot() {
  return storeState;
}

function getServerSnapshot() {
  return INITIAL_STATE;
}

/**
 * Consulta `GET /api/goals` en la API interna y actualiza el estado compartido del cliente.
 *
 * @param {boolean} [force=false] Si es true, fuerza una nueva consulta aunque ya exista una inicialización previa.
 * @returns {Promise<void>}
 * @throws {Error} Propaga o almacena en estado cualquier error de red o respuesta no exitosa del servidor.
 */
export async function refreshMetasFromApi(force = false) {
  if (inflightFetch && !force) return inflightFetch;

  inflightFetch = (async () => {
    try {
      const res = await fetch("/api/goals", { cache: "no-store" });
      if (res.status === 401) {
        if (isGuest()) {
          setStoreState({ ...INITIAL_STATE, guest: true, loading: false, initialized: true });
        } else {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa: descarta datos en memoria
          window.location.assign("/login");
        }
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al cargar metas desde el servidor.");
      }
      rememberUser(data.user.id);
      setStoreState({
        user: data.user,
        completedCount: data.completedCount,
        goals: Array.isArray(data.goals) ? data.goals : [],
        logs: Array.isArray(data.logs) ? data.logs : [],
        loading: false,
        error: null,
        initialized: true,
      });
    } catch (err) {
      setStoreState({
        loading: false,
        error: err.message || "No se pudo conectar con la API interna.",
        initialized: true,
      });
    } finally {
      inflightFetch = null;
    }
  })();

  return inflightFetch;
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const postLog = (log) =>
  fetch("/api/study-logs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...log, timeZone: log.timeZone ?? timeZone() }),
  });

/**
 * Envía los bloques pendientes de la cuenta actual. Los que fallan por red, sesión caducada o error
 * del servidor quedan guardados para el próximo intento; los que el servidor rechaza se descartan.
 *
 * @returns {Promise<string|null>} Mensaje del último rechazo o fallo, o null si todo se envió.
 */
export async function flushPending() {
  const userId = currentUserId();
  let problem = null;
  let sent = false;
  for (const log of readPending().filter((l) => userId && l.userId === userId)) {
    let res;
    try {
      res = await postLog(log);
    } catch {
      problem = "Sin conexión. El bloque se guardará cuando vuelva internet.";
      break;
    }
    if (res.status === 401) {
      problem = "Tu sesión caducó. Recarga e inicia sesión para guardar el bloque.";
      break;
    }
    if (res.status === 429 || res.status >= 500) {
      problem = "No se pudo guardar todavía. Se reintentará al recargar.";
      break;
    }
    if (res.ok) sent = true;
    else problem = (await res.json().catch(() => ({}))).error || "No se pudo guardar el bloque.";
    writePending(readPending().filter((l) => l.id !== log.id));
  }
  if (sent) await refreshMetasFromApi(true);
  return problem;
}

/** Guarda un bloque del temporizador: primero en el navegador, luego en el servidor. */
export function saveBlock(block) {
  writePending([...readPending().filter((l) => l.id !== block.id), { ...block, timeZone: timeZone() }]);
  return flushPending();
}

/**
 * Obtiene la clave de fecha local en formato `YYYY-MM-DD`.
 *
 * @param {Date} [date=new Date()] Fecha a formatear.
 * @returns {string} Cadena de fecha en formato `YYYY-MM-DD`.
 */
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function keyToDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Calcula la diferencia entera en días entre dos claves de fecha `YYYY-MM-DD`.
 *
 * @param {string} fromKey Fecha inicial (`YYYY-MM-DD`).
 * @param {string} toKey Fecha final (`YYYY-MM-DD`).
 * @returns {number} Cantidad de días entre ambas fechas.
 */
export function daysBetween(fromKey, toKey) {
  return Math.round((keyToDate(toKey) - keyToDate(fromKey)) / 86400000);
}

/**
 * Genera la lista de los últimos `n` días calendario hasta hoy.
 *
 * @param {number} [n=7] Número de días hacia atrás a generar.
 * @returns {Array<{ key: string, label: string, date: Date }>} Arreglo ordenado cronológicamente.
 */
export function lastDays(n = 7) {
  const out = [];
  const today = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    out.push({
      key: dayKey(d),
      label: d.toLocaleDateString("es-CL", { weekday: "narrow" }).toUpperCase(),
      date: d,
    });
  }
  return out;
}

/**
 * Calcula los 7 días de la semana calendario actual (Lunes a Domingo) y su etiqueta de rango.
 *
 * @param {Date} [baseDate=new Date()] Fecha de referencia.
 * @returns {{ days: Array<object>, rangeLabel: string }} Días de la semana y etiqueta legible.
 */
export function currentWeekDates(baseDate = new Date()) {
  const date = new Date(baseDate);
  const dayOfWeek = (date.getDay() + 6) % 7;

  const monday = new Date(date);
  monday.setDate(date.getDate() - dayOfWeek);

  const days = [];
  const todayKey = dayKey(new Date());

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dayKey(d);
    const shortDay = d.toLocaleDateString("es-CL", { weekday: "short" }).replace(".", "").slice(0, 2).toUpperCase();
    days.push({
      key,
      dayNumber: d.getDate(),
      label: `${shortDay} ${d.getDate()}`,
      shortDay,
      isToday: key === todayKey,
      isFuture: key > todayKey,
      date: d,
    });
  }

  const startDay = days[0].date.getDate();
  const endDay = days[6].date.getDate();
  const startMonth = days[0].date.toLocaleDateString("es-CL", { month: "short" }).replace(".", "");
  const endMonth = days[6].date.toLocaleDateString("es-CL", { month: "short" }).replace(".", "");

  const rangeLabel = startMonth === endMonth
    ? `${startDay} - ${endDay} ${startMonth}`
    : `${startDay} ${startMonth} - ${endDay} ${endMonth}`;

  return { days, rangeLabel };
}

/**
 * Formatea una cantidad decimal de horas en formato compacto legible (ej. `"1h 15m"`, `"25m"`, `"0h"`).
 *
 * @param {number|null|undefined} h Cantidad de horas a formatear.
 * @returns {string} Representación legible del tiempo.
 */
export function formatHours(h) {
  if (h === null || h === undefined || isNaN(h)) return "0h";
  const num = Number(h);
  if (num <= 0) return "0h";
  const totalMinutes = Math.round(num * 60);
  if (totalMinutes === 0) return "0h";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/**
 * Hook de React para consumir y mutar metas y horas de estudio a través de la API interna.
 *
 * @returns {{
 *   user: { id: string, username: string }|null,
 *   guest: boolean,
 *   completedCount: number,
 *   goals: Array<object>,
 *   generalGoal: object,
 *   loading: boolean,
 *   error: string|null,
 *   addGoal: Function,
 *   updateGoal: Function,
 *   deleteGoal: Function,
 *   logHours: Function,
 *   undoToday: Function,
 *   updateTags: Function,
 *   refresh: Function
 * }} Estado y acciones sincronizadas con el backend.
 */
export function useMetas() {
  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!data.initialized) {
      refreshMetasFromApi().then(flushPending);
    }
  }, [data.initialized]);

  useEffect(() => {
    window.addEventListener("online", flushPending);
    return () => window.removeEventListener("online", flushPending);
  }, []);

  const addGoal = useCallback(async ({ name, goalHours, deadline, tags = [] }) => {
    const cleanHours = Math.min(1000, Math.max(0.5, Number(goalHours) || 0.5));
    const res = await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        goalHours: cleanHours,
        deadline: deadline || null,
        tags: normalizeTags(tags),
      }),
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || "Error al crear meta.");
    }
    await refreshMetasFromApi(true);
    return payload.goal;
  }, []);

  const updateGoal = useCallback(async (goalId, updates) => {
    const res = await fetch(`/api/goals/${encodeURIComponent(goalId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || "Error al actualizar meta.");
    }
    await refreshMetasFromApi(true);
    return payload.goal;
  }, []);

  const deleteGoal = useCallback(async (goalId) => {
    const res = await fetch(`/api/goals/${encodeURIComponent(goalId)}`, {
      method: "DELETE",
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || "Error al eliminar meta.");
    }
    await refreshMetasFromApi(true);
  }, []);

  const logHours = useCallback(async (goalId, hours) => {
    const value = Number(hours);
    if (!Number.isFinite(value) || value <= 0) return;

    const res = await postLog({ id: newId(), goalId, kind: "manual", focusedSeconds: value * 3600 });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || "Error al registrar horas.");
    }
    await refreshMetasFromApi(true);
  }, []);

  const undoToday = useCallback(async (goalId) => {
    const res = await fetch(
      `/api/study-logs?goalId=${encodeURIComponent(goalId)}&timeZone=${encodeURIComponent(timeZone())}`,
      { method: "DELETE" }
    );
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || "Error al deshacer registros de hoy.");
    }
    await refreshMetasFromApi(true);
  }, []);

  const updateTags = useCallback(
    async (goalId, tags) => {
      return updateGoal(goalId, { tags: normalizeTags(tags) });
    },
    [updateGoal]
  );

  const { goals, generalGoal } = useMemo(() => {
    const today = dayKey();
    const { days: weekDays } = currentWeekDates();
    const weekKeys = new Set(weekDays.map((d) => d.key));

    // Se suma en segundos y se convierte al final, para no arrastrar errores de redondeo
    const summarize = (id) => {
      const logs = data.logs.filter((l) => l.goalId === id);
      const hoursOf = (list) => list.reduce((sum, l) => sum + l.seconds, 0) / 3600;
      const byDay = Object.fromEntries(logs.map((l) => [l.date, l.seconds / 3600]));
      return {
        doneHours: hoursOf(logs),
        byDay,
        todayHours: byDay[today] || 0,
        todayManualHours: (logs.find((l) => l.date === today)?.manualSeconds || 0) / 3600,
        weekHours: hoursOf(logs.filter((l) => weekKeys.has(l.date))),
      };
    };

    const computedGoals = data.goals.map((goal) => {
      const summary = summarize(goal.id);
      const completed = summary.doneHours >= goal.goalHours;
      const overdue = !completed && goal.deadline && goal.deadline < today;
      return {
        ...goal,
        ...summary,
        state: completed ? "completada" : overdue ? "vencida" : "activa",
      };
    });

    const general = summarize("general");
    const computedGeneral = {
      ...general,
      id: "general",
      name: "Estudio general",
      goalHours: general.doneHours,
      state: "general",
      isGeneral: true,
    };

    return { goals: computedGoals, generalGoal: computedGeneral };
  }, [data.goals, data.logs]);

  return {
    user: data.user,
    guest: data.guest,
    completedCount: data.completedCount,
    goals,
    generalGoal,
    loading: data.loading,
    error: data.error,
    addGoal,
    updateGoal,
    deleteGoal,
    logHours,
    undoToday,
    updateTags,
    refresh: () => refreshMetasFromApi(true),
  };
}
