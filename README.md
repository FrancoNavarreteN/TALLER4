# Pomodoro Tracker

Aplicación web de gestión de tiempo basada en la técnica **Pomodoro**, con cuentas de usuario, metas de estudio y métricas de actividad disponibles desde cualquier dispositivo. Usa **Next.js (App Router)** y **PostgreSQL**.

---

## 1. Descripción general / presentación

**Pomodoro Tracker** ayuda a estudiantes y profesionales a organizar sus bloques de concentración, vincular sesiones a metas concretas y visualizar su progreso diario, semanal y anual.

### Objetivos principales
- Gestionar ciclos configurables de **estudio**, **descanso corto** y **descanso largo**.
- Crear, editar y eliminar **metas de estudio** con límite realista de horas (`0.5 h` a `1.000 h`) y registro diario (máximo `24 h` por día).
- Realizar un **ajuste inteligente** automático cuando a una meta le queda menos tiempo que el bloque configurado.
- Registrar las sesiones sin meta vinculada (o de metas eliminadas) bajo **Estudio general** para no perder historial.
- Visualizar métricas de las últimas 2 semanas y un **mapa de calor anual (52 semanas)** estilo GitHub.
- Guardar metas, historial y configuración en una cuenta propia, o usar solo el temporizador sin cuenta (sin guardar nada).

---

## 2. Instalación

### Requisitos previos
- **Node.js** 22.9 o superior y **npm**

### Pasos

1. **Clonar e instalar:**
   ```bash
   git clone <url-del-repositorio>
   cd TALLER4
   npm ci
   ```
2. **Configurar el entorno:** copia `.env.example` como `.env.local`. Su valor sirve para la base local.
3. **Iniciar la base de datos local** y dejar esa terminal abierta. No requiere instalar PostgreSQL; guarda los datos en `.pgdata/` y aplica las migraciones:
   ```bash
   npm run db:dev
   ```
4. **Iniciar la aplicación** en otra terminal y abrir [http://localhost:3000](http://localhost:3000):
   ```bash
   npm run dev
   ```

### Probar desde un celular

Con el computador y el celular en la misma red wifi, abre en el celular la dirección `Network` que muestra `npm run dev` (por ejemplo, `http://192.168.1.20:3000`). Si cambias de red, reinicia `npm run dev`.

### Comandos

| Comando | Uso |
|---|---|
| `npm run db:dev` | PostgreSQL local para desarrollo |
| `npm run db:migrate` | Aplica las migraciones pendientes en `DATABASE_URL` |
| `npm run db:seed-demo` | Crea o restablece la cuenta `prueba` con historial ficticio y muestra su contraseña |
| `npm test` | Compila y prueba la API con una base temporal |
| `npm run lint` | Revisa el código |

### Despliegue

1. Crear una base PostgreSQL 15 o superior (por ejemplo, en Neon) y copiar su cadena de conexión.
2. Aplicar las migraciones: `DATABASE_URL="..." npm run db:migrate`. Repetirlo cuando haya archivos nuevos en `db/migrations/`.
3. Definir `DATABASE_URL` como variable secreta en el hosting (por ejemplo, Vercel). Debe servirse por HTTPS: en producción la cookie de sesión es `Secure`.
4. Opcional: `DATABASE_URL="..." DEMO_PASSWORD="..." npm run db:seed-demo` crea la cuenta `prueba`. Sin `DEMO_PASSWORD` genera una contraseña nueva cada vez. Conviene repetirlo antes de una presentación, porque las fechas son relativas al día en que se ejecuta.
5. Respaldar periódicamente con `pg_dump` y guardar la copia cifrada **fuera del repositorio**.

El límite de intentos por IP confía en la cabecera `x-forwarded-for`, que Vercel controla. Con otro hosting hay que revisar `clientIp()` en `src/lib/auth.js`.

---

## 3. Arquitectura del sistema

```mermaid
flowchart LR
    U["Navegador"] --> P["src/proxy.js\nredirige a /login"]
    U -->|"fetch() JSON"| API["Route Handlers\nsrc/app/api/"]
    API --> A["requireUser()\nsrc/lib/auth.js"]
    A --> DB[("PostgreSQL")]
```

- `src/app/`: páginas (`/`, `/metas`, `/login`, `/registro`) y API.
- `src/components/`: temporizador, metas, métricas, configuración y formulario de acceso.
- `src/lib/metas.js`: hook `useMetas()`, cálculos por día y envío de bloques.
- `src/lib/cuenta.js`: cuenta recordada, bloque en curso y bloques pendientes en el navegador.
- `src/lib/auth.js`: contraseñas (scrypt), sesiones y límite de intentos.
- `src/lib/api.js`, `src/lib/db.js`: errores, comprobación de origen y conexión.
- `db/migrations/`: esquema de la base de datos.

### Reglas importantes
- Toda ruta con datos llama a `requireUser()` y filtra por ese usuario. `proxy.js` solo mejora la navegación.
- La base guarda el hash de la contraseña y el del token de sesión, nunca los originales.
- Cada bloque lleva un `id` creado en el navegador: reenviarlo no lo duplica. Si falla la red, queda pendiente en ese navegador y se reintenta.
- El día de un bloque se fija al terminar, según la zona horaria del dispositivo.
- El temporizador activo no se sincroniza entre dispositivos.

---

## 4. API interna

Recibe y responde JSON. Los errores tienen la forma `{ "error": "mensaje" }`. Salvo registro e inicio de sesión, las rutas con datos responden `401` sin sesión. Las escrituras exigen que `Origin` coincida con el sitio (`403`).

| Ruta | Qué hace |
|---|---|
| `POST /api/auth/registro` | Crea la cuenta e inicia sesión. Body: `{ username, password }`. `409` si el usuario existe. |
| `POST /api/auth/login` | Inicia sesión. `401` si los datos son incorrectos, `429` tras demasiados intentos. |
| `POST /api/auth/logout` | Cierra la sesión actual. |
| `GET /api/goals` | `{ user, goals, logs, completedCount }`. `logs` agrupa por meta y día: `{ goalId, date, seconds, manualSeconds }`. |
| `POST /api/goals` | Crea una meta. Body: `{ name, goalHours, deadline?, tags? }`. |
| `PATCH /api/goals/[id]` | Edita solo los campos enviados. |
| `DELETE /api/goals/[id]` | Elimina la meta; sus horas pasan a "Estudio general". |
| `POST /api/study-logs` | Guarda un bloque: `{ id, kind, goalId, focusedSeconds, startedAt, endedAt, timeZone }`. `kind`: `completed`, `interrupted` o `manual` (sin fechas). |
| `DELETE /api/study-logs?goalId=&timeZone=` | Borra los registros manuales de hoy en esa meta. |
| `GET` / `PUT /api/config` | Lee o cambia `{ studyTime, breakTime, cycles }`. |

---

## 5. Manual de usuario

0. **Entrar:**
   Crea una cuenta con usuario y contraseña, o pulsa **Usar sin cuenta** para usar solo el temporizador sin guardar nada. Por ahora no se puede recuperar una contraseña olvidada.
1. **Configurar el temporizador:**
   Haz clic en **Configuración** (arriba a la derecha) para elegir el tiempo de estudio, el descanso y la cantidad de ciclos por sesión mediante botones rápidos o ajuste manual.
2. **Crear metas de estudio:**
   Haz clic en **Metas** para abrir `/metas`. Completa el nombre, las horas objetivo (`0.5 h` a `1.000 h`) y una fecha límite opcional. Desde cada tarjeta puedes **Editar**, **+ Registrar** horas manualmente (máximo `24 h` por día), **Deshacer hoy** (borra solo las horas agregadas a mano), **Eliminar** o pulsar **Comenzar sesión**.
3. **Vincular una meta al Pomodoro:**
   En la pantalla principal puedes elegir una meta activa en el desplegable superior (o entrar desde **Comenzar sesión** en `/metas`). Si a la meta le quedan menos minutos que tu bloque actual, el sistema ajustará el temporizador automáticamente para completarla exacta.
4. **Usar el temporizador:**
   - Pulsa **Comenzar** para iniciar el bloque. Mientras el bloque esté en curso o pausado, los botones **Métricas**, **Metas** y **Configuración** se bloquean para evitar errores.
   - Puedes **Pausar**, **Reanudar**, **Saltar** fase o **Reiniciar** (desde 2 minutos de estudio, te ofrecerá guardar el tiempo parcial).
   - Al completar todos los ciclos, podrás tomar un **descanso largo** o **finalizar sesión**.
5. **Revisar métricas:**
   Pulsa **Métricas** (arriba a la izquierda) para ver el total acumulado, el gráfico de barras apiladas de las últimas 2 semanas y el mapa de calor anual de 52 semanas.
