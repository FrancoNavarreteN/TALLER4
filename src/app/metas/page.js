"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MetaCard from "../../components/MetaCard";
import TagInput from "../../components/TagInput";
import { dayKey, formatHours, useMetas } from "../../lib/metas";
import { ArrowLeftIcon } from "../../components/icons/Icons";

// Valor especial del filtro para ver las metas que no tienen ninguna etiqueta
const SIN_ETIQUETA = "__sin_etiqueta__";

export default function MetasPage() {
  const router = useRouter();
  const {
    goals,
    generalGoal,
    loading,
    error: metasError,
    addGoal,
    updateGoal,
    deleteGoal,
    logHours,
    undoToday,
    updateTags,
  } = useMetas();

  const [name, setName] = useState("");
  const [goalHours, setGoalHours] = useState("");
  const [deadline, setDeadline] = useState("");
  const [tags, setTags] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState(null);
  const [activeTab, setActiveTab] = useState("todas"); // "todas" | "activa" | "completada" | "vencida"

  // Regresar al temporizador principal al presionar Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
          document.activeElement.blur();
          return;
        }
        router.push("/");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const hours = parseFloat(goalHours);

    if (!name.trim()) return setError("Debes de ponerle un nombre a tu meta.");
    if (isNaN(hours) || hours <= 0) return setError("Las horas objetivo deben ser mayores a 0.");
    if (hours < 0.5) return setError("Las horas objetivo deben ser al menos 0.5 h (30 minutos).");
    if (hours > 1000) return setError("Las horas objetivo no pueden superar las 1.000 horas.");
    if (deadline && deadline < dayKey()) return setError("La fecha límite no puede ser anterior a hoy.");

    try {
      await addGoal({ name, goalHours: hours, deadline, tags });
      setName("");
      setGoalHours("");
      setDeadline("");
      setTags([]);
      setError("");
    } catch (err) {
      setError(err.message || "Error al guardar la meta en la API.");
    }
  };

  // Suma total de las horas registradas en todas las metas y estudio general hoy
  const todayTotal =
    goals.reduce((sum, g) => sum + (g.todayHours || 0), 0) + (generalGoal?.todayHours || 0);

  // Conteo por estado
  const countActivas = goals.filter((g) => g.state === "activa").length;
  const countCompletadas = goals.filter((g) => g.state === "completada").length;
  const countVencidas = goals.filter((g) => g.state === "vencida").length;

  // Filtrado por pestaña de estado y orden
  const filteredByTab = goals.filter((g) => {
    if (activeTab === "todas") return true;
    return g.state === activeTab;
  });

  const order = { activa: 0, vencida: 1, completada: 2 };
  const sorted = [...filteredByTab].sort((a, b) => (order[a.state] ?? 9) - (order[b.state] ?? 9));

  // Etiquetas existentes en todas las metas con su conteo
  const tagMap = new Map();
  goals.forEach((g) =>
    (g.tags || []).forEach((t) => {
      const key = t.toLowerCase();
      tagMap.set(key, {
        name: tagMap.get(key)?.name ?? t,
        count: (tagMap.get(key)?.count ?? 0) + 1,
      });
    })
  );
  const allTags = [...tagMap.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  const untaggedCount = goals.filter((g) => !g.tags || g.tags.length === 0).length;

  const filterExists =
    filter === null || (filter === SIN_ETIQUETA ? untaggedCount > 0 : tagMap.has(filter));
  const activeFilter = filterExists ? filter : null;

  const visible = sorted.filter((g) => {
    if (activeFilter === null) return true;
    if (activeFilter === SIN_ETIQUETA) return !g.tags || g.tags.length === 0;
    return (g.tags || []).some((t) => t.toLowerCase() === activeFilter);
  });

  return (
    <main className="min-h-dvh bg-white text-zinc-900 flex flex-col p-5 sm:p-8 font-sans selection:bg-zinc-900 selection:text-white">
      {/* Header */}
      <header className="max-w-3xl mx-auto w-full flex justify-between items-center gap-2 mb-6 sm:mb-8">
        <Link
          href="/"
          className="flex items-center gap-2 border border-zinc-200 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 transition-colors duration-75 shadow-xs"
        >
          <ArrowLeftIcon className="w-4 h-4 text-zinc-600" />
          <span>Volver al temporizador</span>
          <span className="pointer-coarse:hidden text-[10px] text-zinc-400 font-mono ml-0.5 border border-zinc-200 px-1 py-0.5 bg-zinc-50 leading-none">
            [esc]
          </span>
        </Link>
        <div
          className="border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-mono text-zinc-700 shadow-xs"
          title="Horas registradas hoy"
        >
          Hoy: <span className="font-semibold text-zinc-900">{formatHours(todayTotal)}</span>
        </div>
      </header>

      <div className="w-full max-w-3xl mx-auto flex flex-col gap-8">
        {/* Encabezado de página */}
        <div className="border-b border-zinc-100 pb-4">
          <h1 className="text-2xl font-semibold text-zinc-900">Metas de estudio</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Planifica tus objetivos de horas y lleva registro de tu progreso
          </p>
        </div>

        {metasError && (
          <div
            role="alert"
            className="border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
          >
            <strong>No se pudieron cargar tus datos:</strong> {metasError}
          </div>
        )}
        {loading && (
          <p className="text-xs text-zinc-500 font-mono">
            Cargando tus metas...
          </p>
        )}

        {/* Formulario de nueva meta */}
        <form
          onSubmit={handleSubmit}
          className="border border-zinc-200 p-5 sm:p-6 flex flex-col gap-4 bg-zinc-50/40 shadow-xs"
        >
          <h2 className="text-sm font-semibold text-zinc-900">Crear nueva meta</h2>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="meta-name" className="text-xs font-medium text-zinc-600">
              ¿Qué materia o proyecto quieres avanzar?
            </label>
            <input
              id="meta-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Proyecto Taller 4, Álgebra Lineal..."
              className="border border-zinc-200 px-3.5 py-2 bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors shadow-2xs"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="flex flex-col gap-1.5 flex-1 min-w-40">
              <label htmlFor="meta-hours" className="text-xs font-medium text-zinc-600">
                Horas totales objetivo{" "}
                <span className="text-zinc-400 font-normal">(0.5 a 1.000 h)</span>
              </label>
              <input
                id="meta-hours"
                type="number"
                min="0.5"
                max="1000"
                step="0.5"
                value={goalHours}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setGoalHours("");
                    if (error === "No se permite ingresar más de 1.000 horas.") setError("");
                    return;
                  }
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 1000) {
                    setGoalHours("1000");
                    setError("No se permite ingresar más de 1.000 horas.");
                    return;
                  }
                  if (error === "No se permite ingresar más de 1.000 horas.") {
                    setError("");
                  }
                  setGoalHours(val);
                }}
                onKeyDown={(e) => {
                  if (["e", "E", "+", "-"].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                placeholder="Ej: 20"
                className="border border-zinc-200 px-3.5 py-2 font-mono text-sm bg-white text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors shadow-2xs"
              />
            </div>
            <div className="flex flex-col gap-1.5 flex-1 min-w-40">
              <label htmlFor="meta-deadline" className="text-xs font-medium text-zinc-600">
                Fecha límite <span className="text-zinc-400 font-normal">(opcional)</span>
              </label>
              <input
                id="meta-deadline"
                type="date"
                min={dayKey()}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="border border-zinc-200 px-3.5 py-2 text-sm bg-white text-zinc-900 focus:outline-none focus:border-zinc-900 transition-colors shadow-2xs"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="meta-tags" className="text-xs font-medium text-zinc-600">
              Etiquetas <span className="text-zinc-400 font-normal">(opcional)</span>
            </label>
            <TagInput
              id="meta-tags"
              value={tags}
              onChange={setTags}
              suggestions={allTags.map((t) => t.name)}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 p-2"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            className="self-start bg-zinc-900 text-white px-5 py-2 text-xs sm:text-sm font-medium hover:bg-zinc-800 transition-colors duration-75 cursor-pointer shadow-xs"
          >
            Guardar meta
          </button>
        </form>

        {/* Pestañas de filtrado por estado */}
        {goals.length > 0 && (
          <div className="flex flex-wrap gap-1 border-b border-zinc-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("todas")}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === "todas"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
              }`}
            >
              Todas ({goals.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("activa")}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === "activa"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
              }`}
            >
              En curso ({countActivas})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("completada")}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === "completada"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
              }`}
            >
              Completadas ({countCompletadas})
            </button>
            {countVencidas > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("vencida")}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === "vencida"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                }`}
              >
                Vencidas ({countVencidas})
              </button>
            )}
          </div>
        )}

        {/* Filtro por etiqueta */}
        {allTags.length > 0 && (
          <div
            role="group"
            aria-label="Filtrar metas por etiqueta"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="text-xs font-semibold text-zinc-600">Etiquetas:</span>
            <FilterChip active={activeFilter === null} onClick={() => setFilter(null)}>
              Todas ({goals.length})
            </FilterChip>
            {allTags.map((t) => (
              <FilterChip
                key={t.name}
                active={activeFilter === t.name.toLowerCase()}
                onClick={() => setFilter(t.name.toLowerCase())}
              >
                {t.name} ({t.count})
              </FilterChip>
            ))}
            {untaggedCount > 0 && (
              <FilterChip
                active={activeFilter === SIN_ETIQUETA}
                onClick={() => setFilter(SIN_ETIQUETA)}
              >
                Sin etiqueta ({untaggedCount})
              </FilterChip>
            )}
          </div>
        )}

        {/* Lista de metas */}
        {goals.length === 0 ? (
          <div className="text-center text-zinc-500 py-12 border border-dashed border-zinc-200">
            <p className="text-sm">Aún no has creado ninguna meta.</p>
            <p className="text-xs text-zinc-400 mt-1">
              Completa el formulario superior para comenzar.
            </p>
          </div>
        ) : sorted.length === 0 ? (
          <p className="text-center text-zinc-500 py-10 text-sm">
            No hay metas en esta categoría.
          </p>
        ) : visible.length === 0 ? (
          <p className="text-center text-zinc-500 py-10 text-sm">
            No hay metas con esa etiqueta.
          </p>
        ) : (
          <section className="flex flex-col gap-4" aria-label="Tus metas">
            {visible.map((goal) => (
              <MetaCard
                key={goal.id}
                goal={goal}
                allTags={allTags.map((t) => t.name)}
                onLog={logHours}
                onUndoToday={undoToday}
                onDelete={deleteGoal}
                onUpdate={updateGoal}
                onUpdateTags={updateTags}
              />
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
        active
          ? "border-zinc-900 bg-zinc-900 text-white"
          : "border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900"
      }`}
    >
      {children}
    </button>
  );
}
