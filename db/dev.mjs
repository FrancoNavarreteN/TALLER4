// PostgreSQL local para desarrollo, sin instalar nada en el sistema. Datos en .pgdata/
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";
import { migrate } from "./migrate.mjs";

const server = new EmbeddedPostgres({
  databaseDir: "./.pgdata",
  user: "postgres",
  password: "postgres",
  port: 5433,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "listen_addresses=localhost"],
  onLog: () => {},
});

const isNew = !existsSync("./.pgdata/PG_VERSION");
if (isNew) await server.initialise();
await server.start();
if (isNew) await server.createDatabase("pomodoro");
await migrate("postgres://postgres:postgres@localhost:5433/pomodoro");
console.log("PostgreSQL listo en localhost:5433. Ctrl+C para detenerlo.");
