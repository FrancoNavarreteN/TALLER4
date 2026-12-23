// Etiquetas: limpia una lista de textos (sin # inicial, sin espacios repetidos, máx. 20 caracteres),
// elimina repetidas ignorando mayúsculas y respeta el máximo permitido por meta.
export const MAX_TAGS = 5;
export const MAX_TAG_LENGTH = 20;

export function normalizeTags(list, max = MAX_TAGS) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const tag = String(raw)
      .replace(/^#+/, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_TAG_LENGTH)
      .trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= max) break;
  }
  return out;
}
