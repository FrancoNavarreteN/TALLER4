// Prueba la API real (`next start`) contra un PostgreSQL temporal.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { migrate } from "../db/migrate.mjs";

const BASE = "http://localhost:3101";
const DATABASE_URL = "postgres://postgres:postgres@localhost:5434/pomodoro_test";
const PASSWORD = "clave-de-prueba";
let postgres, server, db, dataDir, ipCount = 0;

before(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "pomodoro-test-"));
  postgres = new EmbeddedPostgres({
    databaseDir: join(dataDir, "pg"), user: "postgres", password: "postgres", port: 5434,
    persistent: false, initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {},
  });
  await postgres.initialise();
  await postgres.start();
  await postgres.createDatabase("pomodoro_test");
  await migrate(DATABASE_URL);
  await migrate(DATABASE_URL); // repetirla no debe fallar
  db = new pg.Pool({ connectionString: DATABASE_URL });
  db.on("error", () => {});

  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3101"], {
    env: { ...process.env, DATABASE_URL }, stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("next start terminó antes de tiempo (¿puerto 3101 ocupado?)");
    if (await fetch(`${BASE}/login`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("El servidor no respondió");
});

after(async () => {
  server?.kill();
  await db?.end();
  await postgres?.stop();
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

/** Cliente con cookies e IP propias, como un navegador distinto. */
function browser() {
  const ip = `10.0.0.${++ipCount}`;
  const self = {
    cookie: "",
    async call(method, path, body, headers = {}) {
      const res = await fetch(BASE + path, {
        method, redirect: "manual",
        headers: { origin: BASE, cookie: self.cookie, "x-forwarded-for": ip, "content-type": "application/json", ...headers },
        body: body && JSON.stringify(body),
      });
      const session = res.headers.getSetCookie().find((c) => c.startsWith("session="));
      if (session) { self.setCookie = session; self.cookie = session.split(";")[0]; }
      return { status: res.status, headers: res.headers, data: await res.json().catch(() => null) };
    },
  };
  return self;
}

async function signup(username) {
  const client = browser();
  const { status, data } = await client.call("POST", "/api/auth/registro", { username, password: PASSWORD });
  assert.equal(status, 201);
  client.user = data.user;
  return client;
}

const goalBody = { name: "Cálculo", goalHours: 1, tags: ["#mate", "Mate", "uach"] };
let blockCount = 0;
function block(overrides = {}) {
  const endedAt = Date.now();
  return {
    id: `bloque-${++blockCount}-prueba`, goalId: null, kind: "completed", focusedSeconds: 1200,
    startedAt: endedAt - 1_200_000, endedAt, timeZone: "America/Santiago", ...overrides,
  };
}

test("las rutas privadas exigen sesión", async () => {
  const anon = browser();
  for (const [method, path] of [
    ["GET", "/api/goals"], ["POST", "/api/goals"], ["PATCH", "/api/goals/x"], ["DELETE", "/api/goals/x"],
    ["GET", "/api/config"], ["PUT", "/api/config"], ["POST", "/api/study-logs"], ["DELETE", "/api/study-logs"],
  ]) {
    assert.equal((await anon.call(method, path, method === "GET" ? undefined : {})).status, 401, `${method} ${path}`);
  }
  anon.cookie = "session=inventada";
  assert.equal((await anon.call("GET", "/api/goals")).status, 401);
});

test("las páginas redirigen a /login, salvo el temporizador sin cuenta", async () => {
  const anon = browser();
  assert.match((await anon.call("GET", "/")).headers.get("location"), /\/login$/);
  anon.cookie = "guest=1";
  assert.equal((await anon.call("GET", "/")).status, 200);
  assert.match((await anon.call("GET", "/metas")).headers.get("location"), /\/login$/);
});

test("registro: normaliza, valida y no guarda la contraseña legible", async () => {
  const ana = await signup("  Ana_1 ");
  assert.equal(ana.user.username, "ana_1");
  assert.match(ana.setCookie, /HttpOnly/i);
  assert.match(ana.setCookie, /Secure/i);
  assert.match(ana.setCookie, /SameSite=lax/i);
  const { rows } = await db.query("SELECT * FROM users WHERE username = 'ana_1'");
  assert.ok(!JSON.stringify(rows).includes(PASSWORD));
  const sessions = await db.query("SELECT token_hash FROM auth_sessions");
  assert.ok(sessions.rows.every((s) => !ana.cookie.includes(s.token_hash)));

  const other = browser();
  for (const body of [
    { username: "ab", password: PASSWORD }, { username: "con espacio", password: PASSWORD },
    { username: "corta", password: "123" }, { username: 5, password: null },
  ]) assert.equal((await other.call("POST", "/api/auth/registro", body)).status, 400);
});

test("dos registros simultáneos del mismo usuario: solo uno gana", async () => {
  const results = await Promise.all(["Franco", "franco"].map((username) =>
    browser().call("POST", "/api/auth/registro", { username, password: PASSWORD })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test("login, cierre de sesión y sesión vencida", async () => {
  const first = await signup("beto");
  const second = browser();
  assert.equal((await second.call("POST", "/api/auth/login", { username: "BETO", password: PASSWORD })).status, 200);
  const oldCookie = second.cookie;
  assert.equal((await second.call("POST", "/api/auth/logout")).status, 200);
  second.cookie = oldCookie;
  assert.equal((await second.call("GET", "/api/goals")).status, 401, "la cookie cerrada ya no sirve");
  assert.equal((await first.call("GET", "/api/goals")).status, 200, "el otro dispositivo sigue activo");
  await db.query("UPDATE auth_sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1", [first.user.id]);
  assert.equal((await first.call("GET", "/api/goals")).status, 401);
});

test("limita los intentos de login y no revela si el usuario existe", async () => {
  await signup("carla");
  const attacker = browser();
  const wrong = { username: "carla", password: "incorrecta-1" };
  const first = await attacker.call("POST", "/api/auth/login", wrong);
  const unknown = await attacker.call("POST", "/api/auth/login", { ...wrong, username: "nadie" });
  assert.deepEqual([first.status, first.data], [unknown.status, unknown.data]);
  for (let i = 0; i < 4; i++) assert.equal((await attacker.call("POST", "/api/auth/login", wrong)).status, 401);
  assert.equal((await attacker.call("POST", "/api/auth/login", { ...wrong, password: PASSWORD })).status, 429);
  assert.equal((await browser().call("POST", "/api/auth/login", { ...wrong, password: PASSWORD })).status, 200, "otra IP no queda bloqueada");
});

test("rechaza escrituras desde otro origen", async () => {
  const user = await signup("dani");
  assert.equal((await user.call("POST", "/api/goals", goalBody, { origin: "https://malo.example" })).status, 403);
  assert.equal((await user.call("POST", "/api/goals", goalBody, { origin: "null" })).status, 403);
});

test("metas: guarda etiquetas, edita por partes y valida", async () => {
  const user = await signup("eva");
  const { status, data } = await user.call("POST", "/api/goals", { ...goalBody, deadline: "2027-03-01" });
  assert.equal(status, 201);
  assert.deepEqual(data.goal.tags, ["mate", "uach"]);
  const edited = await user.call("PATCH", `/api/goals/${data.goal.id}`, { name: "Cálculo II" });
  assert.equal(edited.data.goal.name, "Cálculo II");
  assert.equal(edited.data.goal.deadline, "2027-03-01");
  assert.deepEqual(edited.data.goal.tags, ["mate", "uach"]);
  assert.equal((await user.call("PATCH", `/api/goals/${data.goal.id}`, { deadline: null })).data.goal.deadline, null);
  for (const bad of [{ name: " " }, { goalHours: 0 }, { goalHours: "x" }, { deadline: "2027-02-30" }]) {
    assert.equal((await user.call("PATCH", `/api/goals/${data.goal.id}`, bad)).status, 400);
  }
});

test("una cuenta no puede ver ni tocar los datos de otra", async () => {
  const [a, b] = [await signup("usuario-a"), await signup("usuario-b")];
  const goal = (await a.call("POST", "/api/goals", goalBody)).data.goal;
  const shared = block({ goalId: goal.id });
  await a.call("POST", "/api/study-logs", shared);

  const empty = (await b.call("GET", "/api/goals")).data;
  assert.deepEqual([empty.goals, empty.logs, empty.completedCount], [[], [], 0]);
  assert.equal((await b.call("PATCH", `/api/goals/${goal.id}`, { name: "x" })).status, 404);
  assert.equal((await b.call("DELETE", `/api/goals/${goal.id}`)).status, 404);
  assert.equal((await b.call("POST", "/api/study-logs", {
    id: "manual-ajeno", goalId: goal.id, kind: "manual", focusedSeconds: 3600, timeZone: "UTC" })).status, 404);
  // Mismo id de bloque en otra cuenta: se guarda en la suya y sin la meta ajena
  assert.equal((await b.call("POST", "/api/study-logs", shared)).status, 201);
  assert.equal((await b.call("GET", "/api/goals")).data.logs[0].goalId, "general");
  assert.equal((await a.call("GET", "/api/goals")).data.logs[0].seconds, 1200);

  await b.call("PUT", "/api/config", { studyTime: 50 });
  assert.equal((await a.call("GET", "/api/config")).data.studyTime, 25);
});

test("bloques: sin duplicados, visibles en otro dispositivo y con totales exactos", async () => {
  const phone = await signup("fran");
  const goal = (await phone.call("POST", "/api/goals", goalBody)).data.goal;
  const repeated = block({ goalId: goal.id });
  await Promise.all([1, 2, 3].map(() => phone.call("POST", "/api/study-logs", repeated)));
  await phone.call("POST", "/api/study-logs", block({ goalId: goal.id }));
  await phone.call("POST", "/api/study-logs", block({ goalId: goal.id, kind: "interrupted", focusedSeconds: 300 }));

  const laptop = browser();
  await laptop.call("POST", "/api/auth/login", { username: "fran", password: PASSWORD });
  const { data } = await laptop.call("GET", "/api/goals");
  assert.equal(data.logs.reduce((sum, l) => sum + l.seconds, 0), 2700);
  assert.equal(data.completedCount, 2, "los interrumpidos no cuentan como completados");
});

test("rechaza bloques imposibles", async () => {
  const user = await signup("gabi");
  const now = Date.now();
  for (const bad of [
    { focusedSeconds: 30 }, { focusedSeconds: 5000 }, { startedAt: now + 1000 }, { endedAt: now + 3_600_000 },
    { startedAt: now - 40 * 86_400_000, endedAt: now - 39 * 86_400_000 },
    { kind: "otro" }, { id: "x" }, { timeZone: "Marte/Base" }, { timeZone: undefined }, { startedAt: "ayer" },
  ]) assert.equal((await user.call("POST", "/api/study-logs", block(bad))).status, 400, JSON.stringify(bad));
});

test("no permite más de 24 horas por día, ni con envíos simultáneos", async () => {
  const user = await signup("hugo");
  const goal = (await user.call("POST", "/api/goals", goalBody)).data.goal;
  const results = await Promise.all([1, 2, 3].map((n) => user.call("POST", "/api/study-logs", {
    id: `manual-hugo-${n}`, goalId: goal.id, kind: "manual", focusedSeconds: 10 * 3600, timeZone: "UTC" })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 400]);
});

test("el día depende de la zona horaria del dispositivo, también con cambio de hora en Chile", async () => {
  const user = await signup("ines");
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const endedAt = Date.parse(`${yesterday}T01:00:00Z`); // en Chile aún es el día anterior
  const times = { endedAt, startedAt: endedAt - 1_200_000 };
  await user.call("POST", "/api/study-logs", block(times));
  await user.call("POST", "/api/study-logs", block({ ...times, timeZone: "UTC" }));
  const before = new Date(endedAt - 86_400_000).toISOString().slice(0, 10);
  const { data } = await user.call("GET", "/api/goals");
  assert.deepEqual(data.logs.map((l) => l.date).sort(), [before, yesterday]);

  // Chile pasa de UTC-4 a UTC-3 en septiembre: 03:30Z es 23:30 en invierno y 00:30 en verano
  const day = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(Date.parse(iso));
  assert.equal(day("2026-07-10T03:30:00Z"), "2026-07-09");
  assert.equal(day("2026-12-10T03:30:00Z"), "2026-12-10");
});

test("deshacer borra solo lo manual y eliminar una meta conserva sus horas", async () => {
  const user = await signup("juan");
  const goal = (await user.call("POST", "/api/goals", goalBody)).data.goal;
  const now = { goalId: goal.id, timeZone: "UTC" };
  await user.call("POST", "/api/study-logs", block(now));
  await user.call("POST", "/api/study-logs", { ...now, id: "manual-juan", kind: "manual", focusedSeconds: 3600 });
  let logs = (await user.call("GET", "/api/goals")).data.logs;
  assert.deepEqual([logs[0].seconds, logs[0].manualSeconds], [4800, 3600]);

  await user.call("DELETE", `/api/study-logs?goalId=${goal.id}&timeZone=UTC`);
  await user.call("DELETE", `/api/goals/${goal.id}`);
  logs = (await user.call("GET", "/api/goals")).data.logs;
  assert.deepEqual([logs.length, logs[0].goalId, logs[0].seconds], [1, "general", 1200]);
});

test("la cuenta prueba: no se puede registrar y su seed es repetible y aislado", async () => {
  assert.equal((await browser().call("POST", "/api/auth/registro", { username: "Prueba", password: PASSWORD })).status, 409);
  const others = () => db.query(`SELECT count(*)::int AS n, sum(focused_seconds)::int AS total FROM focus_sessions
    WHERE user_id NOT IN (SELECT id FROM users WHERE username = 'prueba')`).then((r) => r.rows[0]);
  const before = await others();
  const seed = () => execFileSync(process.execPath, ["db/seed-demo.mjs"], {
    env: { ...process.env, DATABASE_URL, DEMO_PASSWORD: PASSWORD }, stdio: "pipe" });
  const demo = browser();
  const totals = [];
  for (let i = 0; i < 2; i++) {
    seed();
    assert.equal((await demo.call("POST", "/api/auth/login", { username: "prueba", password: PASSWORD })).status, 200);
    const { data } = await demo.call("GET", "/api/goals");
    totals.push([data.goals.length, data.completedCount, data.logs.reduce((sum, l) => sum + l.seconds, 0)]);
  }
  assert.deepEqual(totals[0], totals[1]);
  assert.ok(totals[0][1] > 100);
  assert.deepEqual(await others(), before);
});
