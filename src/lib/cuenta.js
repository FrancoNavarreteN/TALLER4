// Estado de la cuenta guardado en este navegador. Los datos reales viven en el servidor.
export const TIMER_KEY = "pomodoro.timer.session.v2";
const USER_KEY = "pomodoro.user";
const PENDING_KEY = "pomodoro.pending.v1";

export const isDark = () => document.documentElement.dataset.theme === "dark";

/** Cambia el modo noche y lo recuerda en este navegador. layout.js lo aplica al cargar. */
export function setDark(dark) {
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("pomodoro.theme", theme);
  } catch {}
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

export function currentUserId() {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

/** Recuerda qué cuenta usa el navegador. Si cambia, descarta el bloque en curso de la anterior. */
export function rememberUser(userId) {
  try {
    if (currentUserId() === userId) return;
    localStorage.removeItem(TIMER_KEY);
    if (userId) localStorage.setItem(USER_KEY, userId);
    else localStorage.removeItem(USER_KEY);
  } catch {}
}

export const isGuest = () => /(^|; )guest=1/.test(document.cookie);

export function enterAsGuest() {
  rememberUser(null);
  document.cookie = "guest=1; path=/; SameSite=Lax";
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa: descarta datos en memoria
  window.location.assign("/");
}

export async function logout() {
  const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  if (!res?.ok) return false;
  rememberUser(null);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa: descarta datos en memoria
  window.location.assign("/login");
  return true;
}

export function readPending() {
  try {
    const list = JSON.parse(localStorage.getItem(PENDING_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function writePending(list) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  } catch {}
}
