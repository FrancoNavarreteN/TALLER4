CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_-]{3,20}$'),
  password_hash text NOT NULL,
  study_time int NOT NULL DEFAULT 25 CHECK (study_time BETWEEN 1 AND 180),
  break_time int NOT NULL DEFAULT 5 CHECK (break_time BETWEEN 1 AND 60),
  cycles int NOT NULL DEFAULT 4 CHECK (cycles BETWEEN 1 AND 12),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON auth_sessions (user_id);

CREATE TABLE goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  goal_hours double precision NOT NULL CHECK (goal_hours BETWEEN 0.5 AND 1000),
  deadline date,
  tags text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX ON goals (user_id);

CREATE TABLE focus_sessions (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  id text NOT NULL, -- lo genera el navegador: repetir el envío no duplica el bloque
  goal_id uuid, -- NULL = "Estudio general"
  kind text NOT NULL CHECK (kind IN ('completed', 'interrupted', 'manual')),
  started_at timestamptz,
  ended_at timestamptz,
  focused_seconds int NOT NULL CHECK (focused_seconds BETWEEN 1 AND 86400),
  local_date date NOT NULL, -- día en la zona horaria del dispositivo al terminar
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id),
  -- Un bloque solo puede apuntar a una meta del mismo usuario
  FOREIGN KEY (goal_id, user_id) REFERENCES goals (id, user_id) ON DELETE SET NULL (goal_id),
  CHECK (kind = 'manual' OR (started_at IS NOT NULL AND ended_at > started_at))
);
CREATE INDEX ON focus_sessions (user_id, local_date);
CREATE INDEX ON focus_sessions (goal_id);

CREATE TABLE login_attempts (
  key text PRIMARY KEY,
  count int NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now()
);
