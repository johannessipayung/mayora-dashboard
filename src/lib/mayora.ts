import data from "@/data/mayora-shelves.json";

/** Rak berisi kategori produk Mayora (core_roi_area_categories × core_mayora_categories). */
export type MayoraStat = { lewat: number; berhenti: number; ambil: number; durasi: number | null };
export type MayoraShelf = { name: string; category: string; code: string; poly: number[][]; cx: number; cy: number; stats: Record<string, MayoraStat> };

export const MAYORA_SHELVES = (data as { shelves: MayoraShelf[] }).shelves;
export const MAYORA_CATEGORIES = Array.from(new Set(MAYORA_SHELVES.map((s) => s.category)));
export const MAYORA_RED = "#ea3c3d";

/** "Cookies Biscuit [1755]" → { label: "Cookies Biscuit", id: "1755" } */
export function splitShelfName(n: string) {
  const m = n.match(/^(.*?)\s*\[(\d+)\]$/);
  return m ? { label: m[1], id: m[2] } : { label: n, id: "" };
}

export function mayoraStat(s: MayoraShelf, date: string): MayoraStat {
  return s.stats[date] ?? { lewat: 0, berhenti: 0, ambil: 0, durasi: null };
}

export function mayoraFocusBox(name: string) {
  const s = MAYORA_SHELVES.find((x) => x.name === name);
  if (!s) return null;
  const w = 900, h = 640;
  return { x: s.cx - w / 2, y: s.cy - h / 2, w, h };
}
