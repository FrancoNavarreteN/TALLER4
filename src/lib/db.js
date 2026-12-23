import { Pool } from "pg";

function getPool() {
  if (!process.env.DATABASE_URL) throw new Error("Falta la variable de entorno DATABASE_URL.");
  // En globalThis para que la recarga en caliente de desarrollo no abra un pool por cambio
  if (!globalThis.pgPool) {
    globalThis.pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
    globalThis.pgPool.on("error", (err) => console.error("Conexión inactiva perdida:", err.message));
  }
  return globalThis.pgPool;
}

export const query = (text, params) => getPool().query(text, params);

/** Ejecuta `fn(client)` en una transacción. */
export async function transaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
