# Pomodoro Tracker

Aplicación web de gestión de tiempo y productividad basada en la técnica **Pomodoro**, con seguimiento de metas de estudio, métricas visuales de actividad y persistencia + auditoría de acciones (**LOG**) en **Google Spreadsheets** a través de una API interna desarrollada con **Next.js (App Router)**.

---

## 1. Descripción general / presentación

**Pomodoro Tracker** ayuda a estudiantes y profesionales a organizar sus bloques de concentración, vincular sesiones a metas concretas y visualizar su progreso diario, semanal y anual.

### Objetivos principales
- Gestionar ciclos configurables de **estudio**, **descanso corto** y **descanso largo**.
- Crear, editar y eliminar **metas de estudio** con límite realista de horas (`0.5 h` a `1.000 h`) y registro diario (máximo `24 h` por día).
- Realizar un **ajuste inteligente** automático cuando a una meta le queda menos tiempo que el bloque configurado.
- Registrar las sesiones sin meta vinculada (o de metas eliminadas) bajo **Estudio general** para no perder historial.
- Visualizar métricas de las últimas 2 semanas y un **mapa de calor anual (52 semanas)** estilo GitHub.
- Mantener un **LOG de auditoría** de todas las acciones relevantes del usuario en Google Spreadsheets a través de la API interna.

---

## 2. Instalación

### Requisitos previos
- **Node.js** 18+ y **npm**
- Una cuenta de **Google Cloud** con la **Google Sheets API** habilitada y una **Service Account** con su clave privada en formato JSON
- Una hoja de cálculo en **Google Sheets** compartida como **Editor** con el `client_email` de la Service Account

### Pasos

1. **Clonar el repositorio:**
   ```bash
   git clone <url-del-repositorio>
   cd "Pomodoro Tracker"
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Configurar variables de entorno:**
   Crea un archivo `.env.local` en la raíz del proyecto (puedes guiarte por `.env.example`):
   ```env
   GOOGLE_SPREADSHEET_ID=tu_id_de_la_hoja
   GOOGLE_SERVICE_ACCOUNT_EMAIL=tu-cuenta@tu-proyecto.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```
   - `GOOGLE_SPREADSHEET_ID`: se obtiene de la URL de Google Sheets entre `/d/` y `/edit`.
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL` y `GOOGLE_PRIVATE_KEY`: corresponden a `client_email` y `private_key` del archivo JSON descargado de Google Cloud.

4. **Ejecutar en desarrollo:**
   ```bash
   npm run dev
   ```
   Abre [http://localhost:3000](http://localhost:3000). Al conectarse por primera vez, la API creará automáticamente en el Spreadsheet las 4 pestañas necesarias: `goals`, `study_logs`, `config` y `action_logs`.

5. **Compilar para producción (opcional):**
   ```bash
   npm run build
   npm start
   ```

---

## 3. Arquitectura del sistema

El sistema separa completamente la capa de presentación (**Frontend**) de la capa de datos (**Backend / API interna**). El frontend nunca se comunica directamente con Google Sheets; todas las lecturas, escrituras y logs pasan por los Route Handlers de Next.js en `src/app/api/`.

```mermaid
flowchart LR
    U["Usuario (Navegador)"] --> FE["Frontend Next.js (Client Components)\n/, /metas, PomodorTimer, MetricsSidebar, ConfigSidebar"]
    FE -->|"fetch() HTTP/JSON"| API["API Interna Next.js (Route Handlers)\n/api/goals, /api/goals/[id], /api/study-logs,\n/api/config, /api/logs"]
    API --> SVC["Capa de Servicio Server-Side\nsrc/lib/sheets.js (googleapis)"]
    SVC -->|"Google Sheets API v4 (JWT)"| GS[("Google Spreadsheets\nPestañas: goals | study_logs | config | action_logs")]
```

### Estructura principal
- `src/app/page.js`: vista principal del temporizador, selector de meta y acceso a paneles laterales.
- `src/app/metas/page.js`: gestión completa de metas (creación, filtros por estado, listado).
- `src/components/`: componentes de interfaz (`PomodoroTimer.js`, `ConfigSidebar.js`, `MetricsSidebar.js`, `MetaCard.js`, `StudyHeatmap.js`).
- `src/lib/metas.js`: hook `useMetas()` y utilidades de fechas/horas sincronizadas con la API interna.
- `src/lib/logger.js`: helper `logFrontendAction()` para enviar eventos del frontend a `POST /api/logs`.
- `src/lib/sheets.js`: cliente autenticado de Google Sheets API v4 (solo servidor).
- `src/app/api/`: endpoints REST de la API interna.

---

## 4. API interna

Todos los endpoints retornan y aceptan `application/json`. En caso de error responden con un objeto `{ "error": "mensaje descriptivo" }` y el código HTTP correspondiente (`400`, `404` o `500`).

### `GET /api/goals`
Obtiene todas las metas y todos los registros de horas de estudio.
- **Parámetros:** ninguno.
- **Salida (`200`):**
  ```json
  {
    "goals": [{ "id": "173...", "name": "Taller 4", "goalHours": 20, "created": "...", "deadline": "2026-12-30" }],
    "logs": [{ "id": "173...", "goalId": "173...", "date": "2026-12-18", "hours": 0.5 }]
  }
  ```

### `POST /api/goals`
Crea una nueva meta y registra el evento `CREATE_GOAL` en `action_logs`.
- **Body:**
  ```json
  { "name": "Cálculo II", "goalHours": 40, "deadline": "2026-12-31" }
  ```
  - `name` (string, obligatorio)
  - `goalHours` (number, obligatorio, entre `0.5` y `1000`)
  - `deadline` (string `YYYY-MM-DD` o `null`, opcional)
- **Salida (`201`):** `{ "goal": { ... } }`

### `PATCH /api/goals/[id]`
Actualiza una meta existente y registra `UPDATE_GOAL` en `action_logs`.
- **Parámetro de ruta:** `id` (ID de la meta).
- **Body:** `{ "name"?, "goalHours"?, "deadline"? }`
- **Salida (`200`):** `{ "goal": { ... } }` (`404` si no existe).

### `DELETE /api/goals/[id]`
Elimina la meta, reasigna sus registros de estudio históricos a `"general"` para no perder métricas y registra `DELETE_GOAL`.
- **Parámetro de ruta:** `id` (ID de la meta).
- **Salida (`200`):** `{ "ok": true }` (`404` si no existe).

### `POST /api/study-logs`
Registra horas de estudio para una meta (o `"general"`) respetando el límite físico de `24 h` por día. Registra `LOG_STUDY_HOURS`.
- **Body:**
  ```json
  { "goalId": "173...", "hours": 0.5, "date": "2026-12-18" }
  ```
- **Salida (`201`):** `{ "ok": true, "addedHours": 0.5 }`

### `DELETE /api/study-logs`
Deshace los registros de estudio de una meta en una fecha puntual y registra `UNDO_STUDY_HOURS`.
- **Query params:** `goalId` (obligatorio), `date` (`YYYY-MM-DD`, opcional, por defecto hoy).
- **Salida (`200`):** `{ "ok": true }`

### `GET /api/config`
Obtiene la configuración actual del temporizador.
- **Salida (`200`):** `{ "studyTime": 25, "breakTime": 5, "cycles": 4 }`

### `PUT /api/config`
Actualiza la configuración del temporizador (con rangos seguros: estudio `1-180`, descanso `1-60`, ciclos `1-12`) y registra `UPDATE_CONFIG`.
- **Body:** `{ "studyTime"?, "breakTime"?, "cycles"? }`
- **Salida (`200`):** `{ "studyTime": 25, "breakTime": 5, "cycles": 4 }`

### `GET /api/logs`
Consulta los registros recientes del LOG de auditoría (`action_logs`).
- **Query params:** `limit` (opcional, entre `1` y `200`, por defecto `50`).
- **Salida (`200`):**
  ```json
  {
    "logs": [{ "id": "...", "timestamp": "...", "action": "TIMER_START", "entity": "timer", "details": "..." }]
  }
  ```

### `POST /api/logs`
Registra una acción del frontend en la pestaña `action_logs` de Google Sheets.
- **Body:**
  ```json
  { "action": "TIMER_START", "entity": "timer", "details": { "mode": "Estudio" } }
  ```
  - `action` (string, obligatorio)
  - `entity` (string, opcional, por defecto `"app"`)
  - `details` (string u object, opcional)
- **Salida (`201`):** `{ "log": { ... } }`

---

## 5. Manual de usuario

1. **Configurar el temporizador:**
   Haz clic en **Configuración** (arriba a la derecha) para elegir el tiempo de estudio, el descanso y la cantidad de ciclos por sesión mediante botones rápidos o ajuste manual.
2. **Crear metas de estudio:**
   Haz clic en **Metas** para abrir `/metas`. Completa el nombre, las horas objetivo (`0.5 h` a `1.000 h`) y una fecha límite opcional. Desde cada tarjeta puedes **Editar**, **+ Registrar** horas manualmente (máximo `24 h` por día), **Deshacer hoy**, **Eliminar** o pulsar **Comenzar sesión**.
3. **Vincular una meta al Pomodoro:**
   En la pantalla principal puedes elegir una meta activa en el desplegable superior (o entrar desde **Comenzar sesión** en `/metas`). Si a la meta le quedan menos minutos que tu bloque actual, el sistema ajustará el temporizador automáticamente para completarla exacta.
4. **Usar el temporizador:**
   - Pulsa **Comenzar** para iniciar el bloque. Mientras el bloque esté en curso o pausado, los botones **Métricas**, **Metas** y **Configuración** se bloquean para evitar errores.
   - Puedes **Pausar**, **Reanudar**, **Saltar** fase o **Reiniciar** (si llevas más de 2 minutos con una meta vinculada, te ofrecerá guardar el tiempo parcial).
   - Al completar todos los ciclos, podrás tomar un **descanso largo** o **finalizar sesión**.
5. **Revisar métricas:**
   Pulsa **Métricas** (arriba a la izquierda) para ver el total acumulado, el gráfico de barras apiladas de las últimas 2 semanas y el mapa de calor anual de 52 semanas.
