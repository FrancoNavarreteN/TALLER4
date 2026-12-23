// Crea o restablece la cuenta "prueba" con 6 meses de historial ficticio. No toca otras cuentas.
import { randomBytes } from "node:crypto";
import pg from "pg";
import { hashPassword } from "../src/lib/password.mjs";

const DAYS = 180;
const DAY_MS = 86_400_000;
if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL.");
const password = process.env.DEMO_PASSWORD || randomBytes(9).toString("base64url");
if (password.length < 10) throw new Error("DEMO_PASSWORD debe tener al menos 10 caracteres.");

// Aleatorio con semilla fija: siempre genera el mismo historial
let state = 42;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const pick = (list) => list[Math.floor(random() * list.length)];

const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
const today = Date.parse(`${todayKey}T00:00:00Z`);
const dayKey = (daysAgo) => new Date(today - daysAgo * DAY_MS).toISOString().slice(0, 10);

// `from` y `to`: días atrás entre los que se estudió cada meta
const GOALS = [
  { name: "Cálculo II", hours: 35, deadline: 60, tags: ["universidad", "matemáticas"], from: 180, to: 65 },
  { name: "Inglés B2", hours: 80, deadline: 12, tags: ["idiomas"], from: 150, to: 1 },
  { name: "Proyecto Taller 4", hours: 60, deadline: -21, tags: ["universidad", "programación"], from: 75, to: 1 },
  { name: "Leer Clean Code", hours: 30, deadline: null, tags: ["programación"], from: 30, to: 1 },
];

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  const { rows } = await client.query(
    `INSERT INTO users (username, password_hash) VALUES ('prueba', $1)
     ON CONFLICT (username) DO UPDATE SET password_hash = $1, study_time = 25, break_time = 5, cycles = 4
     RETURNING id`,
    [await hashPassword(password)]
  );
  const userId = rows[0].id;
  for (const table of ["auth_sessions", "focus_sessions", "goals"]) {
    await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
  }

  for (const goal of GOALS) {
    const result = await client.query(
      `INSERT INTO goals (user_id, name, goal_hours, deadline, tags, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [userId, goal.name, goal.hours, goal.deadline === null ? null : dayKey(goal.deadline), goal.tags, dayKey(goal.from)]
    );
    goal.id = result.rows[0].id;
  }

  let count = 0;
  for (let daysAgo = DAYS; daysAgo >= 1; daysAgo--) {
    const date = dayKey(daysAgo);
    const isWeekend = [0, 6].includes(new Date(date).getUTCDay());
    if (random() < (isWeekend ? 0.6 : 0.2)) continue; // días sin estudiar
    const goals = GOALS.filter((g) => daysAgo <= g.from && daysAgo >= g.to);
    const blocks = 1 + Math.floor(random() * (isWeekend ? 3 : 6));
    let start = Date.parse(`${date}T${pick(["10", "15", "17"])}:00:00-03:00`);
    for (let i = 0; i < blocks; i++) {
      const isCompleted = random() < 0.88;
      const seconds = isCompleted ? 1500 : 300 + Math.floor(random() * 900);
      const end = start + seconds * 1000;
      await client.query(
        `INSERT INTO focus_sessions (user_id, id, goal_id, kind, started_at, ended_at, focused_seconds, local_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [userId, `demo-${++count}`, random() < 0.1 ? null : pick(goals).id, isCompleted ? "completed" : "interrupted",
          new Date(start), new Date(end), seconds, date]
      );
      start = end + 5 * 60_000;
    }
  }
  await client.query("COMMIT");
  console.log(`Cuenta lista: ${count} bloques en ${DAYS} días.\nUsuario: prueba\nContraseña: ${password}`);
} catch (err) {
  await client.query("ROLLBACK");
  throw err;
} finally {
  await client.end();
}
