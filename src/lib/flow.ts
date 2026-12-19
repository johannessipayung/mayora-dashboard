"use client";
import { ALL_DATES, dayDate } from "@/lib/traffic";
import { useEffect, useMemo, useState } from "react";
import fpGeo from "@/data/floorplan-geometry.json";

/**
 * Alur belanja per tanggal (10 Nov – 17 Des 2026) dari shopper_events_nov10_dec17: urutan rak per visitor_id + lama singgah.
 * Hanya kunjungan rak ≥3 dtk (baris Measured 08–22 WIB); kunjungan berurutan di rak yang sama digabung. Lihat scripts/build_data.py.
 * File "PTH1" (gzip): n, nSteps, off(u32 n+1), start(u32 dtk sejak 00:00 WIB), dur(u16), demo(u8: bit0 laki-laki, bit1-2 usia),
 * lalu shelf(u16), toff(u16 dtk sejak masuk), dwell(u16 dtk).
 */
export type FlowShelf = { n: string; k: string; a: number; b: [number, number, number, number]; m: string | null; cx: number; cy: number };
export type FlowGeo = { aisles: string[]; shelves: FlowShelf[] };
export type FlowData = { n: number; off: Uint32Array; start: Uint32Array; dur: Uint16Array; demo: Uint8Array; shelf: Uint16Array; toff: Uint16Array; dwell: Uint16Array };
export type FlowFilter = { gender: "all" | "f" | "m"; ages: number[]; h0: number; h1: number; minDwell: number };

/** Semua tanggal shopper_events_nov10_dec17 (alur dibangun dari urutan rak per visitor_id). */
export const FLOW_DATES = ALL_DATES.map((date) => ({ date, label: dayDate(date) }));
export const AGE_LABEL = ["Dewasa", "Lansia", "Anak", "Remaja"];
export const DEFAULT_FILTER: FlowFilter = { gender: "all", ages: [0, 1, 2, 3], h0: 8, h1: 21, minDwell: 3 };

let geoP: Promise<FlowGeo> | null = null;
export function loadGeo() {
  if (!geoP) {
    geoP = fetch("/flow/shelves.json").then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((g: { aisles: string[]; shelves: Omit<FlowShelf, "cx" | "cy">[] }) => ({
        aisles: g.aisles,
        shelves: g.shelves.map((s) => ({ ...s, cx: s.b[0] + s.b[2] / 2, cy: s.b[1] + s.b[3] / 2 })),
      }));
    geoP.catch(() => { geoP = null; });
  }
  return geoP;
}

const cache = new Map<string, Promise<FlowData>>();
export function loadPaths(date: string) {
  if (!cache.has(date)) {
    const p = fetch(`/flow/paths_${date}.bin.gz`)
      .then((r) => { if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); })
      .then((buf) => {
        const dv = new DataView(buf);
        if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== "PTH1") throw new Error("format tidak dikenal");
        const n = dv.getUint32(4, true), ns = dv.getUint32(8, true);
        let o = 12;
        const off = new Uint32Array(buf.slice(o, o + (n + 1) * 4)); o += (n + 1) * 4;
        const start = new Uint32Array(buf.slice(o, o + n * 4)); o += n * 4;
        const dur = new Uint16Array(buf.slice(o, o + n * 2)); o += n * 2;
        const demo = new Uint8Array(buf.slice(o, o + n)); o += n;
        o += o % 2;
        const shelf = new Uint16Array(buf.slice(o, o + ns * 2)); o += ns * 2;
        const toff = new Uint16Array(buf.slice(o, o + ns * 2)); o += ns * 2;
        const dwell = new Uint16Array(buf.slice(o, o + ns * 2));
        return { n, off, start, dur, demo, shelf, toff, dwell };
      });
    p.catch(() => cache.delete(date));
    cache.set(date, p);
  }
  return cache.get(date)!;
}

export function useFlowData(enabled: boolean, date: string) {
  const [geo, setGeo] = useState<FlowGeo | null>(null);
  const [data, setData] = useState<Record<string, FlowData>>({});
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    loadGeo().then(setGeo).catch((e) => setError(String(e)));
    if (!data[date]) loadPaths(date).then((d) => setData((s) => ({ ...s, [date]: d }))).catch((e) => setError(String(e)));
  }, [enabled, date, data]);
  return { geo, data: data[date] ?? null, loading: enabled && (!geo || !data[date]), error };
}

const personOk = (d: FlowData, i: number, f: FlowFilter, ageMask: number) => {
  const g = d.demo[i] & 1;
  if (f.gender === "f" && g) return false;
  if (f.gender === "m" && !g) return false;
  return ((ageMask >> ((d.demo[i] >> 1) & 3)) & 1) === 1;
};

export type FlowStats = {
  persons: number; // orang yang lolos filter & punya ≥1 kunjungan
  visits: Uint32Array; // orang unik per rak
  maxVisits: number;
  topPairs: { a: number; b: number; c: number }[];
};

/** Statistik umum (tanpa rak terpilih). */
export function computeStats(d: FlowData, geo: FlowGeo, f: FlowFilter): FlowStats {
  const nShelves = geo.shelves.length;
  const ageMask = f.ages.reduce((m, a) => m | (1 << a), 0);
  const visits = new Uint32Array(nShelves);
  const seen = new Int32Array(nShelves).fill(-1);
  const pairs = new Map<number, number>();
  let persons = 0;
  const t0 = f.h0 * 3600, t1 = (f.h1 + 1) * 3600;
  for (let i = 0; i < d.n; i++) {
    if (!personOk(d, i, f, ageMask)) continue;
    let prev = -1, any = false;
    for (let k = d.off[i]; k < d.off[i + 1]; k++) {
      if (d.dwell[k] < f.minDwell) continue;
      const t = d.start[i] + d.toff[k];
      if (t < t0 || t >= t1) continue;
      const s = d.shelf[k];
      if (s === prev) continue;
      any = true;
      if (seen[s] !== i) { seen[s] = i; visits[s]++; }
      if (prev >= 0) { const key = prev * 65536 + s; pairs.set(key, (pairs.get(key) ?? 0) + 1); }
      prev = s;
    }
    if (any) persons++;
  }
  let maxVisits = 1;
  for (let s = 0; s < nShelves; s++) if (visits[s] > maxVisits) maxVisits = visits[s];
  // rute antar-rak yang berjauhan (>±5 m) — perpindahan ke rak sebelah tidak informatif
  const S = geo.shelves;
  const topPairs = [...pairs.entries()].map(([k, c]) => ({ a: Math.floor(k / 65536), b: k % 65536, c }))
    .filter((p) => Math.hypot(S[p.a].cx - S[p.b].cx, S[p.a].cy - S[p.b].cy) > 160)
    .sort((a, b) => b.c - a.c).slice(0, 40);
  return { persons, visits, maxVisits, topPairs };
}

export type ShelfFocus = {
  visitors: number;
  next: { s: number; c: number }[]; prev: { s: number; c: number }[];
  firstShare: number; lastShare: number; // rak pertama / terakhir yang disinggahi
  medDwell: number;
  pos: number; // posisi rata-rata dalam perjalanan 0 = awal, 1 = akhir
  gender: [number, number]; genderAll: [number, number];
  age: number[]; ageAll: number[];
  hours: number[]; hoursAll: number[]; // 8..21
  mayoraOther: number; // pengunjung yang juga singgah di rak Mayora lain
  mayoraTop: { s: number; c: number }[];
  sample: number[]; // indeks person untuk replay
};

/** Analisis satu rak: dari mana datang, ke mana pergi, siapa, kapan. */
export function computeFocus(d: FlowData, geo: FlowGeo, f: FlowFilter, sel: number): ShelfFocus {
  const ageMask = f.ages.reduce((m, a) => m | (1 << a), 0);
  const t0 = f.h0 * 3600, t1 = (f.h1 + 1) * 3600;
  const next = new Map<number, number>(), prev = new Map<number, number>(), may = new Map<number, number>();
  const dw: number[] = [], sample: number[] = [];
  const gender: [number, number] = [0, 0], genderAll: [number, number] = [0, 0];
  const age = [0, 0, 0, 0], ageAll = [0, 0, 0, 0];
  const hours = new Array(14).fill(0), hoursAll = new Array(14).fill(0);
  let visitors = 0, first = 0, last = 0, posSum = 0, mayoraOther = 0;
  const seq: number[] = [], seqT: number[] = [], seqW: number[] = [];
  for (let i = 0; i < d.n; i++) {
    if (!personOk(d, i, f, ageMask)) continue;
    seq.length = 0; seqT.length = 0; seqW.length = 0;
    for (let k = d.off[i]; k < d.off[i + 1]; k++) {
      if (d.dwell[k] < f.minDwell) continue;
      const t = d.start[i] + d.toff[k];
      if (t < t0 || t >= t1) continue;
      const s = d.shelf[k];
      if (seq.length && seq[seq.length - 1] === s) { seqW[seqW.length - 1] += d.dwell[k]; continue; }
      seq.push(s); seqT.push(t); seqW.push(d.dwell[k]);
    }
    if (!seq.length) continue;
    const g = d.demo[i] & 1, a = (d.demo[i] >> 1) & 3;
    genderAll[g]++; ageAll[a]++;
    const hh = Math.floor(seqT[0] / 3600) - 8;
    if (hh >= 0 && hh < 14) hoursAll[hh]++;
    let hit = -1;
    for (let j = 0; j < seq.length; j++) if (seq[j] === sel) { hit = j; break; }
    if (hit < 0) continue;
    visitors++;
    gender[g]++; age[a]++;
    const hs = Math.floor(seqT[hit] / 3600) - 8;
    if (hs >= 0 && hs < 14) hours[hs]++;
    if (hit === 0) first++;
    let lastHit = hit, w = 0;
    for (let j = hit; j < seq.length; j++) if (seq[j] === sel) { lastHit = j; w += seqW[j]; }
    if (lastHit === seq.length - 1) last++;
    dw.push(w);
    posSum += seq.length > 1 ? hit / (seq.length - 1) : 0.5;
    // transisi: setiap kemunculan rak terpilih
    for (let j = 0; j < seq.length; j++) {
      if (seq[j] !== sel) continue;
      if (j + 1 < seq.length) next.set(seq[j + 1], (next.get(seq[j + 1]) ?? 0) + 1);
      if (j > 0) prev.set(seq[j - 1], (prev.get(seq[j - 1]) ?? 0) + 1);
    }
    let anyM = false;
    const mm = new Set<number>();
    for (const s of seq) if (s !== sel && geo.shelves[s].m) { anyM = true; mm.add(s); }
    if (anyM) mayoraOther++;
    mm.forEach((s) => may.set(s, (may.get(s) ?? 0) + 1));
    if (seq.length >= 3 && sample.length < 400) sample.push(i);
  }
  dw.sort((x, y) => x - y);
  const top = (m: Map<number, number>, n: number) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n).map(([s, c]) => ({ s, c }));
  return {
    visitors, next: top(next, 10), prev: top(prev, 10),
    firstShare: visitors ? first / visitors : 0, lastShare: visitors ? last / visitors : 0,
    medDwell: dw.length ? dw[Math.floor(dw.length / 2)] : 0, pos: visitors ? posSum / visitors : 0.5,
    gender, genderAll, age, ageAll, hours, hoursAll,
    mayoraOther, mayoraTop: top(may, 5), sample,
  };
}

export type Replay = { i: number; start: number; dur: number; demo: number; steps: { s: number; t: number; w: number }[] };
export function personPath(d: FlowData, i: number, f: FlowFilter): Replay {
  const steps: Replay["steps"] = [];
  for (let k = d.off[i]; k < d.off[i + 1]; k++) {
    if (d.dwell[k] < f.minDwell) continue;
    const s = d.shelf[k];
    if (steps.length && steps[steps.length - 1].s === s) { steps[steps.length - 1].w += d.dwell[k]; continue; }
    steps.push({ s, t: d.toff[k], w: d.dwell[k] });
  }
  return { i, start: d.start[i], dur: d.dur[i], demo: d.demo[i], steps };
}

export const fmtHM = (sec: number) => `${String(Math.floor(sec / 3600)).padStart(2, "0")}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`;
export const fmtDur = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} j ${Math.round((s % 3600) / 60)} mnt` : s >= 60 ? `${Math.round(s / 60)} mnt` : `${Math.round(s)} dtk`);

/** Sekuensial biru (satu hue) untuk jumlah pengunjung rak, skala akar. */
export const FLOW_RAMP = ["#dbe9f6", "#bad6eb", "#89bedc", "#539ecd", "#2b7bba", "#0b559f", "#08306b"];
export function visitColor(v: number, max: number) {
  if (!v) return "transparent";
  const t = Math.sqrt(v / max);
  return FLOW_RAMP[Math.min(FLOW_RAMP.length - 1, Math.floor(t * FLOW_RAMP.length))];
}

export function useFlowStats(data: FlowData | null, geo: FlowGeo | null, f: FlowFilter) {
  return useMemo(() => (data && geo ? computeStats(data, geo, f) : null), [data, geo, f]);
}
export function useFlowFocus(data: FlowData | null, geo: FlowGeo | null, f: FlowFilter, sel: number | null) {
  return useMemo(() => (data && geo && sel != null ? computeFocus(data, geo, f, sel) : null), [data, geo, f, sel]);
}

/* ---- kelengkapan perjalanan (replay) ---- */
const PXM = 31.4465;
const FP = fpGeo as { entrances: { name: string; type: string; pts: number[][] }[] };
const cen = (pts: number[][]) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const ENTRANCES = FP.entrances.filter((e) => e.type === "entrance" && e.name.includes("Supermarket")).map((e) => cen(e.pts));
export const CHECKOUTS = FP.entrances.filter((e) => e.type === "checkout").map((e) => cen(e.pts));
export const NEAR_ENTRANCE_M = 10;
export const NEAR_CHECKOUT_M = 8;
const nearest = (x: number, y: number, pts: number[][]) => Math.min(...pts.map((p) => Math.hypot(p[0] - x, p[1] - y))) / PXM;

export type Completeness = { kind: "full" | "noStart" | "noEnd" | "partial"; startM: number; endM: number; label: string; hint: string };
/** Perkiraan apakah replay mencakup seluruh kunjungan: awal dekat pintu masuk supermarket & akhir dekat kasir. */
export function completeness(geo: FlowGeo, r: Replay): Completeness {
  const S = geo.shelves, a = S[r.steps[0].s], b = S[r.steps[r.steps.length - 1].s];
  const startM = nearest(a.cx, a.cy, ENTRANCES), endM = nearest(b.cx, b.cy, CHECKOUTS);
  const okS = startM <= NEAR_ENTRANCE_M, okE = endM <= NEAR_CHECKOUT_M && r.steps.length >= 4;
  if (okS && okE) return { kind: "full", startM, endM, label: "Perjalanan lengkap", hint: "Mulai dekat pintu masuk & berakhir dekat kasir — kemungkinan besar 1 kunjungan utuh." };
  if (okE) return { kind: "noStart", startM, endM, label: "Awal terpotong", hint: `Rak pertama ±${Math.round(startM)} m dari pintu masuk — awal kunjungan kemungkinan tercatat dengan ID lain.` };
  if (okS) return { kind: "noEnd", startM, endM, label: "Akhir terpotong", hint: `Rak terakhir ±${Math.round(endM)} m dari kasir — tracking kemungkinan putus sebelum orang ini selesai.` };
  return { kind: "partial", startM, endM, label: "Potongan tengah", hint: `Tidak mulai dekat pintu (±${Math.round(startM)} m) dan tidak berakhir dekat kasir (±${Math.round(endM)} m) — hanya sebagian perjalanan.` };
}
export const COMPLETE_COLOR: Record<Completeness["kind"], string> = { full: "#2b8a3e", noStart: "#e8590c", noEnd: "#e8590c", partial: "#868e96" };
