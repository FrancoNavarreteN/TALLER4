"use client";

import { useState } from "react";
import Link from "next/link";
import { enterAsGuest, rememberUser } from "../lib/cuenta";

const TEXT = {
  login: {
    title: "Iniciar sesión",
    other: { href: "/registro", question: "¿No tienes cuenta?", label: "Crear cuenta" },
  },
  registro: {
    title: "Crear cuenta",
    other: { href: "/login", question: "¿Ya tienes cuenta?", label: "Iniciar sesión" },
  },
};

const INPUT =
  "border border-zinc-200 px-3.5 py-2 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-900";

/** Formulario de acceso. `mode` es "login" o "registro" y coincide con la ruta de la API. */
export default function AuthForm({ mode }) {
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const isSignup = mode === "registro";
  const { title, other } = TEXT[mode];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setIsSending(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      const data = await res.json();
      if (res.ok) {
        rememberUser(data.user.id);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa: descarta datos en memoria
        window.location.assign("/");
        return;
      }
      setError(data.error);
    } catch {
      setError("No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.");
    }
    setIsSending(false);
  };

  return (
    <main className="min-h-dvh bg-white text-zinc-900 flex items-center justify-center p-5">
      <div className="w-full max-w-sm flex flex-col gap-5">
        <h1 className="text-2xl font-semibold">{title}</h1>

        <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="username" className="text-xs font-medium text-zinc-600">Usuario</label>
            <input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={20}
              aria-describedby={isSignup ? "username-help" : undefined}
              className={INPUT}
            />
            {isSignup && (
              <p id="username-help" className="text-[11px] text-zinc-500">
                De 3 a 20 letras sin tilde, números, guiones o guiones bajos.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-xs font-medium text-zinc-600">Contraseña</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              minLength={isSignup ? 10 : undefined}
              maxLength={128}
              aria-describedby={isSignup ? "password-help" : undefined}
              className={INPUT}
            />
            {isSignup ? (
              <p id="password-help" className="text-[11px] text-zinc-500">
                Mínimo 10 caracteres. Guárdala bien: por ahora no se puede recuperar.
              </p>
            ) : (
              <button
                type="button"
                disabled
                title="Todavía no disponible"
                className="self-start text-left text-xs text-zinc-400 cursor-not-allowed"
              >
                ¿Olvidaste tu contraseña? (no disponible)
              </button>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 p-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="bg-zinc-900 text-white py-2.5 text-sm font-medium hover:bg-zinc-800 cursor-pointer disabled:opacity-50 disabled:cursor-wait"
          >
            {isSending ? "Un momento..." : title}
          </button>
        </form>

        <p className="text-xs text-zinc-600">
          {other.question}{" "}
          <Link href={other.href} className="underline text-zinc-900">{other.label}</Link>
        </p>

        <div className="border-t border-zinc-200 pt-5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={enterAsGuest}
            className="border border-zinc-200 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 cursor-pointer"
          >
            Usar sin cuenta
          </button>
          <p className="text-[11px] text-zinc-500">Solo el temporizador. Tu tiempo no se guarda.</p>
        </div>
      </div>
    </main>
  );
}
