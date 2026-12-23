"use client";

import { useId, useState } from "react";
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTags } from "../lib/tags";

//Esto esta para escribir las etiquetas, tambien a l apretar enter o coma las agrega,  y con espacio borras la ultima //
export default function TagInput({ value, onChange, suggestions = [], placeholder = "Ej: trabajo, cocina", id }) {
  const [draft, setDraft] = useState("");
  const listId = useId();
  const full = value.length >= MAX_TAGS;
    //Esto agrega una etiqueta solo si no esta vacia y no se repite, y luego resetea el texto del input //
  const add = (raw) => {
    if (raw.trim()) onChange(normalizeTags([...value, raw]));
    setDraft("");
  };

  const remove = (tag) => onChange(value.filter((t) => t !== tag));
  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      //Evita que Enter envíe el formulario de la meta //
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  // Sugerencias: las etiquetas que ya existen y todavía no están en esta meta //
  const chosen = new Set(value.map((t) => t.toLowerCase()));
  const available = suggestions.filter((t) => !chosen.has(t.toLowerCase()));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2 border-2 border-zinc-900 rounded-xl px-3 py-2">
        {value.map((tag) => (
          <span
            key={tag}
            className="flex items-center gap-1 border-2 border-zinc-900 rounded-full pl-3 pr-1 text-sm font-semibold"
          >
            {tag}
            <button
              type="button"
              onClick={() => remove(tag)}
              aria-label={`Quitar etiqueta ${tag}`}
              className="w-6 h-6 rounded-full flex items-center justify-center leading-none cursor-pointer hover:bg-zinc-900 hover:text-white transition-colors"
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={draft}
          maxLength={MAX_TAG_LENGTH}
          disabled={full}
          list={listId}
          onChange={(e) => setDraft(e.target.value.replace(",", ""))}
          onKeyDown={handleKeyDown}
          onBlur={() => add(draft)}
          placeholder={full ? "" : value.length === 0 ? placeholder : "Otra etiqueta..."}
          className="flex-1 min-w-32 bg-transparent focus:outline-none py-0.5"
        />
        <datalist id={listId}>
          {available.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </div>
      <p className="text-xs text-zinc-600">
        {full
          ? `Llegaste al máximo de ${MAX_TAGS} etiquetas.`
          : "Escribe y presiona Enter o coma para agregar (opcional)."}
      </p>
    </div>
  );
}