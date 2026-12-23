"use client";

import { useState, useEffect, useCallback } from "react";
import { CloseIcon, MinusIcon, PlusIcon } from "./icons/Icons";

/**
 * Panel lateral para personalizar las duraciones del temporizador Pomodoro
 * (tiempo de estudio, tiempo de descanso y número de ciclos por sesión).
 * Los cambios se persisten en el backend a través de `PUT /api/config`.
 *
 * @param {object} props Propiedades del componente.
 * @param {Function} props.onClose Callback para cerrar el panel lateral.
 * @param {number|string} props.studyTime Minutos de estudio configurados (rango válido 1–180).
 * @param {Function} props.setStudyTime Actualiza el tiempo de estudio.
 * @param {number|string} props.breakTime Minutos de descanso corto configurados (rango válido 1–60).
 * @param {Function} props.setBreakTime Actualiza el tiempo de descanso.
 * @param {number|string} props.cycles Cantidad de ciclos por sesión (rango válido 1–12).
 * @param {Function} props.setCycles Actualiza el número de ciclos.
 * @returns {JSX.Element} Panel lateral de configuración.
 */
export default function ConfigSidebar({
  onClose,
  studyTime,
  setStudyTime,
  breakTime,
  setBreakTime,
  cycles,
  setCycles,
  darkMode,
}) {
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      onClose();
    }, 240);
  }, [isClosing, onClose]);

  // Cerrar el sidebar con la tecla Escape con animación de deslizamiento sutil
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleClose]);

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end bg-black/40 ${
        isClosing ? "animate-fade-out" : "animate-fade-in"
      }`}
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-md h-full p-6 sm:p-8 flex flex-col justify-between overflow-y-auto rounded-none font-mono border-l ${
  darkMode ? "bg-zinc-950 border-zinc-800 text-white" : "bg-white border-zinc-200 text-zinc-900"
} ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col gap-6">
          {/* Sidebar Header */}
          <div className={`flex justify-between items-center border-b pb-4 ${darkMode ? "border-zinc-800" : "border-zinc-200"}`}>
            <div>
              <h2 className={`text-base sm:text-lg font-bold flex items-center gap-1.5 font-mono ${darkMode ? "text-white" : "text-zinc-900"}`}>
                <span className="text-[#51a2ff]">#</span>
                <span>Configuración.</span>
              </h2>
              <p className={`text-xs mt-0.5 ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
                Personaliza los intervalos de tu temporizador
              </p>
            </div>
            <button
              onClick={handleClose}
              className={`border p-1.5 transition-colors duration-75 cursor-pointer rounded-none ${darkMode ? "border-zinc-700 text-zinc-400 hover:text-white hover:bg-zinc-800" : "border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"}`}
              aria-label="Cerrar configuración"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Duración de Estudio */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between items-center">
              <label className={`text-xs font-semibold tracking-wide ${darkMode ? "text-zinc-300" : "text-zinc-700"}`}>
                Tiempo de estudio
              </label>
              <span className={`text-xs font-mono ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>{studyTime} min</span>
            </div>

            {/* Presets rápidos */}
            <div className="grid grid-cols-4 gap-1.5 mb-1">
              {[15, 25, 45, 50].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStudyTime(preset)}
                  className={`py-1.5 text-xs font-mono font-medium border rounded-none transition-colors duration-75 cursor-pointer ${
                    Number(studyTime) === preset
                      ? darkMode
                        ? "bg-white text-zinc-900 border-white"
                        : "bg-zinc-900 text-white border-zinc-900"
                      : darkMode
                        ? "bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                        : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                  }`}
                >
                  {preset}m
                </button>
              ))}
            </div>

            {/* Stepper numérico */}
            <div className={`flex justify-between items-center border p-2.5 rounded-none ${darkMode ? "border-zinc-700 bg-zinc-900" : "border-zinc-200 bg-zinc-50/50"}`}>
              <span className={`text-xs font-medium ${darkMode ? "text-zinc-400" : "text-zinc-600"}`}>Ajuste manual</span>
              <div className="flex items-center border border-zinc-200 bg-white px-2 py-1 rounded-none">
                <button
                  onClick={() => setStudyTime(Math.max(1, (Number(studyTime) || 25) - 1))}
                  className={`w-7 h-7 flex items-center justify-center transition-colors cursor-pointer rounded-none ${darkMode ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-zinc-900"}`}
                  type="button"
                  aria-label="Disminuir tiempo de estudio"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={studyTime}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "") {
                      setStudyTime("");
                    } else {
                      const num = parseInt(val, 10);
                      if (!isNaN(num)) setStudyTime(Math.max(1, Math.min(180, num)));
                    }
                  }}
                  onBlur={() => {
                    if (!studyTime || Number(studyTime) < 1) setStudyTime(25);
                  }}
                  className={`font-mono text-sm font-semibold w-10 text-center bg-transparent focus:outline-none rounded-none ${darkMode ? "text-white" : "text-zinc-900"}`}
                />
                <button
                  onClick={() => setStudyTime(Math.min(180, (Number(studyTime) || 25) + 1))}
                  className={`w-7 h-7 flex items-center justify-center transition-colors cursor-pointer rounded-none ${darkMode ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-zinc-900"}`}
                  type="button"
                  aria-label="Aumentar tiempo de estudio"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 2. Duración de Descanso */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between items-center">
              <label className={`text-xs font-semibold tracking-wide ${darkMode ? "text-zinc-300" : "text-zinc-700"}`}>
                Tiempo de descanso
              </label>
              <span className={`text-xs font-mono ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>{breakTime} min</span>
            </div>

            {/* Presets rápidos */}
            <div className="grid grid-cols-4 gap-1.5 mb-1">
              {[5, 10, 15, 20].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBreakTime(preset)}
                  className={`py-1.5 text-xs font-mono font-medium border rounded-none transition-colors duration-75 cursor-pointer ${
                    Number(breakTime) === preset
                      ? darkMode
    ? "bg-white text-zinc-900 border-white"
    : "bg-zinc-900 text-white border-zinc-900"
  : darkMode
    ? "bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white"
    : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                  }`}
                >
                  {preset}m
                </button>
              ))}
            </div>

            {/* Stepper numérico */}
            <div className={`flex justify-between items-center border p-2.5 rounded-none ${darkMode ? "border-zinc-700 bg-zinc-900" : "border-zinc-200 bg-zinc-50/50"}`}>
              <span className={`text-xs font-medium ${darkMode ? "text-zinc-400" : "text-zinc-600"}`}>Ajuste manual</span>
              <div className="flex items-center border border-zinc-200 bg-white px-2 py-1 rounded-none">
                <button
                  onClick={() => setBreakTime(Math.max(1, (Number(breakTime) || 5) - 1))}
                  className={`w-7 h-7 flex items-center justify-center transition-colors cursor-pointer rounded-none ${darkMode ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-zinc-900"}`}
                  type="button"
                  aria-label="Disminuir tiempo de descanso"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={breakTime}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "") {
                      setBreakTime("");
                    } else {
                      const num = parseInt(val, 10);
                      if (!isNaN(num)) setBreakTime(Math.max(1, Math.min(60, num)));
                    }
                  }}
                  onBlur={() => {
                    if (!breakTime || Number(breakTime) < 1) setBreakTime(5);
                  }}
                  className={`font-mono text-sm font-semibold w-10 text-center bg-transparent focus:outline-none rounded-none ${darkMode ? "text-white" : "text-zinc-900"}`}
                />
                <button
                  onClick={() => setBreakTime(Math.min(60, (Number(breakTime) || 5) + 1))}
                  className={`w-7 h-7 flex items-center justify-center transition-colors cursor-pointer rounded-none ${darkMode ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-zinc-900"}`}
                  type="button"
                  aria-label="Aumentar tiempo de descanso"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 3. Número de Ciclos */}
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between items-center">
              <label className={`text-xs font-semibold tracking-wide ${darkMode ? "text-zinc-300" : "text-zinc-700"}`}>
                Ciclos por sesión
              </label>
              <span className={`text-xs font-mono ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>{cycles} ciclos</span>
            </div>

            {/* Presets rápidos */}
            <div className="grid grid-cols-4 gap-1.5 mb-1">
              {[2, 4, 6, 8].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCycles(preset)}
                  className={`py-1.5 text-xs font-mono font-medium border rounded-none transition-colors duration-75 cursor-pointer ${
                    Number(cycles) === preset
                    ? darkMode
                      ? "bg-white text-zinc-900 border-white"
                      : "bg-zinc-900 text-white border-zinc-900"
                    : darkMode
                      ? "bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Stepper numérico */}
            <div className={`flex justify-between items-center border p-2.5 rounded-none ${darkMode ? "border-zinc-700 bg-zinc-900" : "border-zinc-200 bg-zinc-50/50"}`}>
              <span className={`text-xs font-medium ${darkMode ? "text-zinc-400" : "text-zinc-600"}`}>Ajuste manual</span>
              <div className="flex items-center border border-zinc-200 bg-white px-2 py-1 rounded-none">
                <button
                  onClick={() => setCycles(Math.max(1, (Number(cycles) || 4) - 1))}
                  className={`w-7 h-7 flex items-center justify-center transition-colors cursor-pointer rounded-none ${darkMode ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-zinc-900"}`}
                  type="button"
                  aria-label="Disminuir número de ciclos"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={cycles}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "") {
                      setCycles("");
                    } else {
                      const num = parseInt(val, 10);
                      if (!isNaN(num)) setCycles(Math.max(1, Math.min(12, num)));
                    }
                  }}
                  onBlur={() => {
                    if (!cycles || Number(cycles) < 1) setCycles(4);
                  }}
                  className={`font-mono text-sm font-semibold w-10 text-center bg-transparent focus:outline-none rounded-none ${darkMode ? "text-white" : "text-zinc-900"}`}
                />
                <button
                  onClick={() => setCycles(Math.min(12, (Number(cycles) || 4) + 1))}
                  className={`w-7 h-7 flex items-center justify-center transition-colors cursor-pointer rounded-none ${darkMode ? "text-zinc-400 hover:text-white" : "text-zinc-500 hover:text-zinc-900"}`}
                  type="button"
                  aria-label="Aumentar número de ciclos"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer info */}
        <div className={`pt-6 border-t flex justify-between items-center text-xs ${darkMode ? "border-zinc-800 text-zinc-500" : "border-zinc-200 text-zinc-400"}`}>
          <span>Cambios guardados automáticamente</span>
          <button
            onClick={handleClose}
            className={`border px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer rounded-none ${darkMode ? "border-white bg-white text-zinc-900 hover:bg-zinc-200" : "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800"}`}
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
