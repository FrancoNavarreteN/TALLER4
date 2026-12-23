import { NextResponse } from "next/server";
import { clientIp, createSession, limitAttempts, parseCredentials } from "../../../../lib/auth";
import { hashPassword } from "../../../../lib/password.mjs";
import { HttpError, readBody, route } from "../../../../lib/api";
import { query } from "../../../../lib/db";

export const POST = route(async (request) => {
  const { username, password } = parseCredentials(await readBody(request));
  if (!/^[a-z0-9_-]{3,20}$/.test(username)) {
    throw new HttpError(400, "El usuario debe tener de 3 a 20 letras sin tilde, números, guiones o guiones bajos.");
  }
  if (password.length < 10 || password.length > 128) {
    throw new HttpError(400, "La contraseña debe tener entre 10 y 128 caracteres.");
  }
  await limitAttempts(`registro:${clientIp(request)}`, 30, 60);

  // "prueba" es la cuenta de demostración: db/seed-demo.mjs reemplaza sus datos
  if (username === "prueba") throw new HttpError(409, "Ese nombre de usuario ya está en uso.");

  const { rows } = await query(
    `INSERT INTO users (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING RETURNING id, username`,
    [username, await hashPassword(password)]
  );
  if (!rows[0]) throw new HttpError(409, "Ese nombre de usuario ya está en uso.");

  await createSession(rows[0].id);
  return NextResponse.json({ user: rows[0] }, { status: 201 });
});
