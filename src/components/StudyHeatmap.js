"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { formatHours, dayKey } from "../lib/metas";

// Escala de intensidad de rojos estilo GitHub
function getHeatmapColorClass(hours, isFuture, darkMode) {
  if (isFuture) {
    return darkMode
      ? "border border-dashed border-zinc-700 bg-zinc-900/40 cursor-default"
      : "border border-dashed border-zinc-200 bg-zinc-50/40 cursor-default";
  }

  if (!hours || hours <= 0) {
    return darkMode
      ? "bg-zinc-800 border border-zinc-700 hover:border-zinc-500"
      : "bg-zinc-100 border border-zinc-200/80 hover:border-zinc-400";
  }

  if (hours <= 1.0) {
    return "bg-[#fecaca] border border-[#fca5a5] hover:border-[#f87171]";
  }

  if (hours <= 2.5) {
    return "bg-[#f87171] border border-[#ef4444] hover:border-[#dc2626]";
  }

  if (hours <= 4.0) {
    return "bg-[#dc2626] border border-[#b91c1c] hover:border-[#991b1b]";
  }

  return "bg-[#991b1b] border border-[#7f1d1d] hover:border-[#450a0a]";
}

function formatDateFull(date) {
  const formatted = date.toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/**
 * Mapa de calor anual de actividad (52 semanas consecutivas estilo GitHub) en escala de rojos.
 * Agrupa las horas diarias de todas las metas (incluido "Estudio general") y muestra tooltip al pasar el cursor.
 *
 * @param {object} props Propiedades del componente.
 * @param {Array<object>} [props.goals=[]] Lista de metas con propiedad `byDay` (`{ [YYYY-MM-DD]: number }`).
 * @param {Record<string, string>} [props.colorOf={}] Mapa de colores hexadecimales por `goal.id`.
 * @returns {JSX.Element} Visualización del mapa de calor anual.
 */
export default function StudyHeatmap({ goals = [], colorOf = {}, darkMode }) {
  const [hoveredCell, setHoveredCell] = useState(null);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const heatmapRef = useRef(null);
  const containerRef = useRef(null);

  // Calcular escala responsive para evitar scroll horizontal
  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current && heatmapRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const heatmapWidth = heatmapRef.current.scrollWidth;
        // 32px = padding izquierdo (pl-8) + 16px margen aprox
        const availableWidth = containerWidth - 48;
        const newScale = Math.min(1, availableWidth / heatmapWidth);
        setScale(newScale);
      }
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  // Mapeo de horas y materias registradas por día (clave YYYY-MM-DD)
  const activityByDay = useMemo(() => {
    const map = {};
    goals.forEach((g) => {
      Object.entries(g.byDay || {}).forEach(([date, hours]) => {
        if (hours > 0) {
          if (!map[date]) {
            map[date] = { total: 0, subjects: [] };
          }
          map[date].total += hours;
          map[date].subjects.push({
            name: g.name,
            hours,
            color: colorOf[g.id] || "#dc2626",
          });
        }
      });
    });
    return map;
  }, [goals, colorOf]);

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => dayKey(today), [today]);

  // Generación de la matriz anual (52 semanas consecutivas tipo GitHub)
  const yearData = useMemo(() => {
    const dayOfWeek = (today.getDay() + 6) % 7; // Lunes = 0 ... Domingo = 6
    const currentSunday = new Date(today);
    currentSunday.setDate(today.getDate() + (6 - dayOfWeek));

    const startMonday = new Date(currentSunday);
    startMonday.setDate(currentSunday.getDate() - (52 * 7 - 1));

    const weeks = [];
    let current = new Date(startMonday);
    let yearTotalHours = 0;
    let yearActiveDays = 0;

    for (let w = 0; w < 52; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const key = dayKey(current);
        const isFuture = key > todayKey;
        const dayActivity = activityByDay[key] || { total: 0, subjects: [] };

        if (!isFuture && dayActivity.total > 0) {
          yearTotalHours += dayActivity.total;
          yearActiveDays += 1;
        }

        days.push({
          date: new Date(current),
          key,
          dayOfMonth: current.getDate(),
          month: current.getMonth(),
          isToday: key === todayKey,
          isFuture,
          hours: dayActivity.total,
          subjects: dayActivity.subjects,
        });

        current.setDate(current.getDate() + 1);
      }
      weeks.push(days);
    }

    // Etiquetas de mes en el eje horizontal
    const monthLabels = [];
    let lastMonth = -1;
    weeks.forEach((week, wIdx) => {
      const m = week[0].month;
      if (m !== lastMonth) {
        const raw = week[0].date.toLocaleDateString("es-CL", { month: "short" }).replace(".", "").slice(0, 3);
        monthLabels.push({
          colIndex: wIdx,
          label: raw.charAt(0).toUpperCase() + raw.slice(1),
        });
        lastMonth = m;
      }
    });

    return {
      weeks,
      monthLabels,
      totalHours: yearTotalHours,
      activeDays: yearActiveDays,
    };
  }, [today, todayKey, activityByDay]);

  return (
    <div className={`border p-4 sm:p-5 flex flex-col gap-4 font-mono relative ${darkMode
        ? "border-zinc-700 bg-zinc-900"
        : "border-zinc-200 bg-zinc-50/40"
      }`}>
      {/* Cabecera del Mapa de Calor Anual */}
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3 ${darkMode ? "border-zinc-700" : "border-zinc-200"
        }`}>
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-[#dc2626]"></span>
            <span className={`text-xs font-semibold ${darkMode ? "text-zinc-100" : "text-zinc-900"}`}>
              {formatHours(yearData.totalHours)} de estudio en el último año
            </span>
          </div>
          <span className={`text-[11px] mt-0.5 ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
            {yearData.activeDays} días de actividad registrados (52 semanas)
          </span>
        </div>
      </div>

      {/* Matriz Anual de 52 semanas tipo GitHub - Responsive sin scroll */}
      <div className="pb-1" ref={containerRef}>
        <div
          className="inline-flex flex-col gap-1"
          style={{
            transformOrigin: 'top left',
            transform: `scale(${scale})`,
          }}
        >
          {/* Eje de meses arriba */}
          <div className={`flex text-[10px] h-4 pl-8 relative ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
            {yearData.monthLabels.map((m, idx) => (
              <span
                key={idx}
                className="absolute select-none"
                style={{ left: `${m.colIndex * 13 + 32}px` }}
              >
                {m.label}
              </span>
            ))}
          </div>

          {/* Matriz con etiquetas de día a la izquierda (Lun, Mié, Vie) */}
          <div className="flex items-start gap-2">
            <div className={`flex flex-col gap-[2.5px] text-[10px] select-none pr-1 ${darkMode ? "text-zinc-500" : "text-zinc-400"}`}>
              {["Lun", "", "Mié", "", "Vie", "", ""].map((dName, idx) => (
                <span key={idx} className="h-[11px] flex items-center justify-end leading-none">
                  {dName}
                </span>
              ))}
            </div>

            {/* 52 Columnas de semanas */}
            <div className="flex gap-[2.5px] relative" ref={heatmapRef}>
              {yearData.weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[2.5px]">
                  {week.map((day) => {
                    const colorClass = getHeatmapColorClass(day.hours, day.isFuture, darkMode);
                    return (
                      <div
                        key={day.key}
                        onMouseEnter={(e) => {
                          if (!day.isFuture) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const containerRect = heatmapRef.current?.getBoundingClientRect();
                            if (containerRect) {
                              setTooltipPosition({
                                x: (rect.left - containerRect.left + rect.width / 2) * scale,
                                y: (rect.top - containerRect.top - 8) * scale,
                              });
                            }
                            setHoveredCell(day);
                          }
                        }}
                        onMouseLeave={() => setHoveredCell(null)}
                        className={`w-[11px] h-[11px] transition-colors duration-75 cursor-pointer ${colorClass}`}
                      />
                    );
                  })}
                </div>
              ))}
              {/* Tooltip flotante posicionado absolutamente */}
              {hoveredCell && (
                <div
                  className={`absolute p-2.5 text-xs shadow-md z-20 border pointer-events-none transform -translate-x-1/2 ${darkMode
                      ? "bg-zinc-800 text-zinc-100 border-zinc-700"
                      : "bg-white text-zinc-900 border-zinc-200"
                    }`}
                  style={{ left: `${tooltipPosition.x}px`, top: `${tooltipPosition.y}px` }}
                >
                  <div className={`flex justify-between items-baseline gap-4 border-b pb-1 ${darkMode ? "border-zinc-700" : "border-zinc-100"
                    }`}>
                    <span className={`font-semibold ${darkMode ? "text-zinc-100" : "text-zinc-900"}`}>
                      {formatDateFull(hoveredCell.date)}
                    </span>
                    <span className="font-mono text-[#dc2626] font-semibold">
                      {formatHours(hoveredCell.hours)}
                    </span>
                  </div>

                  {hoveredCell.subjects && hoveredCell.subjects.length > 0 ? (
                    <div className="flex flex-col gap-1 pt-0.5">
                      {hoveredCell.subjects.map((sub, sIdx) => (
                        <div key={sIdx} className="flex items-center justify-between text-[11px] gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-1.5 h-1.5 shrink-0"
                              style={{ backgroundColor: sub.color }}
                            />
                            <span className={`truncate ${darkMode ? "text-zinc-300" : "text-zinc-600"}`}>{sub.name}</span>
                          </div>
                          <span className={`font-mono font-medium shrink-0 ${darkMode ? "text-zinc-100" : "text-zinc-900"}`}>
                            {formatHours(sub.hours)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                      <p className={`text-[11px] ${darkMode ? "text-zinc-400" : "text-zinc-400"}`}>Sin horas registradas este día</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Leyenda en escala de rojos tipo GitHub */}
      <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px] font-mono ${darkMode
          ? "border-zinc-700 text-zinc-400"
          : "border-zinc-200 text-zinc-500"
        }`}>
        <span>Constancia anual</span>
        <div className="flex items-center gap-1.5">
          <span>Menos</span>
          <span className={`w-2.5 h-2.5 border ${darkMode ? "bg-zinc-800 border-zinc-700" : "bg-zinc-100 border-zinc-200/80"
            }`} title="0 horas" />
          <span className="w-2.5 h-2.5 bg-[#fecaca] border border-[#fca5a5]" title="≤ 1 hora" />
          <span className="w-2.5 h-2.5 bg-[#f87171] border border-[#ef4444]" title="≤ 2.5 horas" />
          <span className="w-2.5 h-2.5 bg-[#dc2626] border border-[#b91c1c]" title="≤ 4 horas" />
          <span className="w-2.5 h-2.5 bg-[#991b1b] border border-[#7f1d1d]" title="> 4 horas" />
          <span>Más</span>
        </div>
      </div>
    </div>
  );
}