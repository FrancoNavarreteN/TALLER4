import { NextResponse } from "next/server";

/** Error cuyo mensaje se puede mostrar al usuario. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isSameOrigin(request) {
  try {
    return new URL(request.headers.get("origin")).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** Envuelve un handler: exige mismo origen al escribir y convierte los errores en JSON. */
export function route(handler) {
  return async (request, context) => {
    try {
      if (request.method !== "GET" && !isSameOrigin(request)) {
        throw new HttpError(403, "Origen no permitido.");
      }
      return await handler(request, context);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      console.error(`${request.method} ${request.nextUrl.pathname}:`, err);
      return NextResponse.json({ error: "Error interno. Inténtalo de nuevo." }, { status: 500 });
    }
  };
}

export async function readBody(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") throw new HttpError(400, "Solicitud no válida.");
  return body;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value) => typeof value === "string" && UUID.test(value);
