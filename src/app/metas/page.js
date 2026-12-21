"use client";

import { useState } from "react";
import Link from "next/link";
import MetaCard from "../../components/MetaCard";
import TagInput from "../../components/TagInput";
import { dayKey, formatHours, useMetas } from "../../lib/metas";

// Valor especial del filtro para ver las metas que no tienen ninguna etiqueta //
const SIN_ETIQUETA = "__sin_etiqueta__";

export default function MetasPage() {
  const { goals, addGoal, deleteGoal, logHours, undoToday, updateTags } = useMetas();
  //Constantes para el formulario de nueva meta //
  const [name, setName] = useState("");
  const [goalHours, setGoalHours] = useState("");
  const [deadline, setDeadline] = useState("");
  const [tags, setTags] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState(null);


  const handleSubmit = (e) => {
    e.preventDefault();
    const hours = parseFloat(goalHours);

    // seccion de errores a la hora de hacer metas //
    if (!name.trim()) return setError("Debes de ponerle un nombre a tu meta.");
    if (!hours || hours <= 0) return setError("Las horas objetivo deben ser mayores a 0.");
    if (deadline && deadline < dayKey()) return setError("La fecha límite no puede ser anterior a hoy.");

    //si todo está bien, se crea la meta y se resetean los campos del formulario //
    addGoal({ name, goalHours: hours, deadline, tags });
    setName("");
    setGoalHours("");
    setDeadline("");
    setTags([]);
    setError("");
  };

  //suma total de las horas registradas en todas las metas //
  const todayTotal = goals.reduce((sum, g) => sum + g.todayHours, 0);

  //las metas en curso primero, luego las vencidas y al final las completadas
  const order = { activa: 0, vencida: 1, completada: 2 };
  const sorted = [...goals].sort((a, b) => order[a.state] - order[b.state]);

  //etiquetas que existen en todas las metas, con cuántas metas usa cada una //
  const tagMap = new Map();
  goals.forEach((g) =>
    g.tags.forEach((t) => {
      const key = t.toLowerCase();
      tagMap.set(key, { name: tagMap.get(key)?.name ?? t, count: (tagMap.get(key)?.count ?? 0) + 1 });
    })
  );
  const allTags = [...tagMap.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  const untaggedCount = goals.filter((g) => g.tags.length === 0).length;

  // Si la etiqueta filtrada ya no existe (se borró la meta o la etiqueta), se vuelve a mostrar todo //
  const filterExists =
    filter === null || (filter === SIN_ETIQUETA ? untaggedCount > 0 : tagMap.has(filter));
  const activeFilter = filterExists ? filter : null;

  const visible = sorted.filter((g) => {
    if (activeFilter === null) return true;
    if (activeFilter === SIN_ETIQUETA) return g.tags.length === 0;
    return g.tags.some((t) => t.toLowerCase() === activeFilter);
  });

  return (
    <main className="min-h-screen bg-white text-black flex flex-col p-4 sm:p-8 font-sans">
      {/* Header */}
      <header className="flex justify-between items-center gap-2 w-full mb-6 sm:mb-8">
        <Link
          href="/"
          className="border-2 border-black rounded-full px-3 sm:px-6 py-1.5 sm:py-2 text-sm sm:text-xl whitespace-nowrap hover:bg-gray-100 transition-colors"
        >
          ← Volver
        </Link>
        <h1 className="text-xl sm:text-3xl font-bold">Metas</h1>
        <div className="border-2 border-black rounded-full px-3 sm:px-6 py-1.5 sm:py-2 text-sm sm:text-xl font-mono whitespace-nowrap" title="Horas registradas hoy">
          Hoy: {formatHours(todayTotal)} h
        </div>
      </header>

      <div className="w-full max-w-3xl mx-auto flex flex-col gap-8">
        {/* Formulario de nueva meta */}
        <form onSubmit={handleSubmit} className="border-2 border-black rounded-2xl p-5 flex flex-col gap-4">
          <h2 className="text-xl font-bold">Nueva meta</h2>

          <div className="flex flex-col gap-1">
            <label htmlFor="meta-name" className="text-sm font-semibold">
              ¿Qué quieres lograr?
            </label>
            <input
              id="meta-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Terminar proyecto de taller 4"
              className="border-2 border-black rounded-xl px-4 py-2 bg-transparent focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="flex flex-col gap-1 flex-1 min-w-40">
              <label htmlFor="meta-hours" className="text-sm font-semibold">
                Horas totales
              </label>
              <input
                id="meta-hours"
                type="number"
                min="0.5"
                step="0.5"
                value={goalHours}
                onChange={(e) => setGoalHours(e.target.value)}
                placeholder="Ej: 20"
                className="border-2 border-black rounded-xl px-4 py-2 font-mono bg-transparent focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1 flex-1 min-w-40">
              <label htmlFor="meta-deadline" className="text-sm font-semibold">
                Fecha límite (opcional)
              </label>
              <input
                id="meta-deadline"
                type="date"
                min={dayKey()}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="border-2 border-black rounded-xl px-4 py-2 bg-transparent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="meta-tags" className="text-sm font-semibold">
              Etiquetas (opcional)
            </label>
            <TagInput
              id="meta-tags"
              value={tags}
              onChange={setTags}
              suggestions={allTags.map((t) => t.name)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="self-start border-2 border-black rounded-full px-8 py-2 text-lg font-semibold hover:bg-black hover:text-white transition-colors cursor-pointer"
          >
            Crear meta
          </button>
        </form>

        {/* Filtro por etiqueta */}
        {allTags.length > 0 && (
          <div role="group" aria-label="Filtrar metas por etiqueta" className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Filtrar:</span>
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
              <FilterChip active={activeFilter === SIN_ETIQUETA} onClick={() => setFilter(SIN_ETIQUETA)}>
                Sin etiqueta ({untaggedCount})
              </FilterChip>
            )}
          </div>
        )}

        {/* Lista de metas */}
        {goals.length === 0 ? (
          <p className="text-center text-gray-600 py-10">
            Aun no has puesto una meta. Especifica lo que buscas y dale a &quot;Crear meta&quot;.
          </p>
        ) : visible.length === 0 ? (
          <p className="text-center text-gray-600 py-10">No hay metas con esa etiqueta.</p>
        ) : (
          // Lista de metas
          <section className="flex flex-col gap-5" aria-label="Tus metas">
            {visible.map((goal) => (
              <MetaCard
                key={goal.id}
                goal={goal}
                allTags={allTags.map((t) => t.name)}
                onLog={logHours}
                onUndoToday={undoToday}
                onDelete={deleteGoal}
                onUpdateTags={updateTags}
              />
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

// Botón de filtro con forma de "pastilla"; el activo se muestra relleno //
function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`border-2 border-black rounded-full px-4 py-1 text-sm font-semibold cursor-pointer transition-colors ${
        active ? "bg-black text-white" : "hover:bg-gray-100"
      }`}
    >
      {children}
    </button>
  );
}