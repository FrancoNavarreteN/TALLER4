import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { HttpError } from "./api";
import { query } from "./db";

const SESSION_COOKIE = "session";
const SESSION_DAYS = 30;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

/** Valida y normaliza las credenciales recibidas. */
export function parseCredentials({ username, password }) {
  return {
    username: typeof username === "string" ? username.trim().toLowerCase() : "",
    password: typeof password === "string" ? password.slice(0, 1000) : "",
  };
}

export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  await query("DELETE FROM auth_sessions WHERE expires_at < now()");
  await query(
    "INSERT INTO auth_sessions VALUES ($1, $2, now() + make_interval(days => $3))",
    [sha256(token), userId, SESSION_DAYS]
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  store.delete("guest");
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await query("DELETE FROM auth_sessions WHERE token_hash = $1", [sha256(token)]);
  store.delete(SESSION_COOKIE);
}

/** Usuario de la sesión actual, o error 401. Toda ruta con datos debe pasar por aquí. */
export async function requireUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const { rows } = token
    ? await query(
        `SELECT u.id, u.username FROM auth_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [sha256(token)]
      )
    : { rows: [] };
  if (!rows[0]) throw new HttpError(401, "Inicia sesión para continuar.");
  return rows[0];
}

// shortcut: confía en x-forwarded-for, válido en Vercel; revisar si se usa otro hosting.
export const clientIp = (request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

/** Cuenta un intento y falla con 429 si se supera `max` dentro de la ventana. */
export async function limitAttempts(key, max, minutes) {
  await query("DELETE FROM login_attempts WHERE window_start < now() - interval '1 day'");
  const { rows } = await query(
    `INSERT INTO login_attempts AS a (key, count) VALUES ($1, 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN a.window_start < now() - make_interval(mins => $2) THEN 1 ELSE a.count + 1 END,
       window_start = CASE WHEN a.window_start < now() - make_interval(mins => $2) THEN now() ELSE a.window_start END
     RETURNING count`,
    [sha256(key), minutes]
  );
  if (rows[0].count > max) {
    throw new HttpError(429, "Demasiados intentos. Espera unos minutos y vuelve a probar.");
  }
}

export const clearAttempts = (key) =>
  query("DELETE FROM login_attempts WHERE key = $1", [sha256(key)]);
