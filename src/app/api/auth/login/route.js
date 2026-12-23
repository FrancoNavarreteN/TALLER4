import { NextResponse } from "next/server";
import {
  clearAttempts, clientIp, createSession, limitAttempts, parseCredentials,
} from "../../../../lib/auth";
import { verifyPassword } from "../../../../lib/password.mjs";
import { HttpError, readBody, route } from "../../../../lib/api";
import { query } from "../../../../lib/db";

export const POST = route(async (request) => {
  const { username, password } = parseCredentials(await readBody(request));
  const ip = clientIp(request);
  const attemptKey = `login:${username}:${ip}`;
  await limitAttempts(`login-ip:${ip}`, 100, 15); // amplio: una universidad comparte IP
  await limitAttempts(attemptKey, 5, 15);

  const { rows } = await query("SELECT id, username, password_hash FROM users WHERE username = $1", [username]);
  if (!(await verifyPassword(password, rows[0]?.password_hash))) {
    throw new HttpError(401, "Usuario o contraseña incorrectos.");
  }

  await clearAttempts(attemptKey);
  await createSession(rows[0].id);
  return NextResponse.json({ user: { id: rows[0].id, username: rows[0].username } });
});
