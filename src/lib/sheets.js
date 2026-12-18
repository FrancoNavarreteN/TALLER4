import { google } from "googleapis";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

const SHEET_DEFINITIONS = {
  goals: ["id", "name", "goalHours", "created", "deadline"],
  study_logs: ["id", "goalId", "date", "hours"],
  config: ["key", "value"],
  action_logs: ["id", "timestamp", "action", "entity", "details"],
};

let initPromise = null;

/**
 * Obtiene una instancia autenticada del cliente de Google Sheets API v4.
 *
 * @returns {{ sheets: import("googleapis").sheets_v4.Sheets, spreadsheetId: string }} Cliente de Google Sheets y el ID del documento.
 * @throws {Error} Si faltan las variables de entorno GOOGLE_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL o GOOGLE_PRIVATE_KEY.
 */
export function getSheetsClient() {
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawPrivateKey = process.env.GOOGLE_PRIVATE_KEY;

  if (!spreadsheetId || !clientEmail || !rawPrivateKey) {
    throw new Error(
      "Faltan variables de entorno de Google Sheets (GOOGLE_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL o GOOGLE_PRIVATE_KEY)."
    );
  }

  const privateKey = rawPrivateKey.replace(/\\n/g, "\n");

  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: SCOPES,
  });

  const sheets = google.sheets({ version: "v4", auth });
  return { sheets, spreadsheetId };
}

/**
 * Verifica que existan las pestañas requeridas en el Spreadsheet y crea las que falten
 * junto con sus filas de encabezados y la configuración inicial por defecto.
 *
 * @returns {Promise<{ sheets: import("googleapis").sheets_v4.Sheets, spreadsheetId: string }>} Cliente listo para operar.
 * @throws {Error} Si falla la comunicación o los permisos con Google Sheets API.
 */
export async function ensureSheetsInitialized() {
  const client = getSheetsClient();

  if (!initPromise) {
    initPromise = (async () => {
      const { sheets, spreadsheetId } = client;
      const meta = await sheets.spreadsheets.get({ spreadsheetId });
      const existingTitles = new Set(
        (meta.data.sheets || []).map((s) => s.properties?.title)
      );

      const missingTitles = Object.keys(SHEET_DEFINITIONS).filter(
        (title) => !existingTitles.has(title)
      );

      if (missingTitles.length > 0) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: {
            requests: missingTitles.map((title) => ({
              addSheet: { properties: { title } },
            })),
          },
        });

        for (const title of missingTitles) {
          await sheets.spreadsheets.values.update({
            spreadsheetId,
            range: `${title}!A1`,
            valueInputOption: "RAW",
            requestBody: {
              values: [SHEET_DEFINITIONS[title]],
            },
          });
        }

        if (missingTitles.includes("config")) {
          await sheets.spreadsheets.values.append({
            spreadsheetId,
            range: "config!A:B",
            valueInputOption: "RAW",
            requestBody: {
              values: [
                ["studyTime", "25"],
                ["breakTime", "5"],
                ["cycles", "4"],
              ],
            },
          });
        }
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  await initPromise;
  return client;
}

/**
 * Lee todas las filas de una pestaña (excluyendo la fila de encabezados).
 *
 * @param {string} sheetName Nombre de la pestaña en el Spreadsheet.
 * @returns {Promise<string[][]>} Arreglo de filas (cada fila es un arreglo de strings).
 * @throws {Error} Si falla la lectura en Google Sheets.
 */
export async function readSheetRows(sheetName) {
  const { sheets, spreadsheetId } = await ensureSheetsInitialized();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!A2:Z`,
  });
  return res.data.values || [];
}

/**
 * Sobreescribe todo el contenido de datos de una pestaña manteniendo su fila de encabezados.
 *
 * @param {string} sheetName Nombre de la pestaña en el Spreadsheet.
 * @param {Array<Array<string|number>>} rows Nuevas filas de datos a escribir.
 * @returns {Promise<void>}
 * @throws {Error} Si falla la limpieza o escritura en Google Sheets.
 */
export async function replaceSheetRows(sheetName, rows) {
  const { sheets, spreadsheetId } = await ensureSheetsInitialized();
  const headers = SHEET_DEFINITIONS[sheetName];

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${sheetName}!A:Z`,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetName}!A1`,
    valueInputOption: "RAW",
    requestBody: {
      values: [headers, ...rows],
    },
  });
}

/**
 * Agrega una fila al final de una pestaña de Google Sheets.
 *
 * @param {string} sheetName Nombre de la pestaña en el Spreadsheet.
 * @param {Array<string|number>} row Fila a insertar.
 * @returns {Promise<void>}
 * @throws {Error} Si falla la inserción en Google Sheets.
 */
export async function appendSheetRow(sheetName, row) {
  const { sheets, spreadsheetId } = await ensureSheetsInitialized();
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${sheetName}!A:Z`,
    valueInputOption: "RAW",
    requestBody: {
      values: [row],
    },
  });
}

/**
 * Registra una acción del usuario en la pestaña `action_logs` del Spreadsheet.
 *
 * @param {{ action: string, entity?: string, details?: string|object }} entry Datos del evento a registrar.
 * @returns {Promise<{ id: string, timestamp: string, action: string, entity: string, details: string }>} Registro creado.
 * @throws {Error} Si falla la escritura del log en Google Sheets.
 */
export async function recordActionLog({ action, entity = "app", details = "" }) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    action: String(action),
    entity: String(entity),
    details: typeof details === "string" ? details : JSON.stringify(details),
  };

  await appendSheetRow("action_logs", [
    entry.id,
    entry.timestamp,
    entry.action,
    entry.entity,
    entry.details,
  ]);

  return entry;
}
