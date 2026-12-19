"use client";
import { InfoTip } from "@/components/map/Guide";
import { ALL_DATES, dayDate, hasGender, isWeekendDate } from "@/lib/traffic";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { TipRow } from "../Tooltip";
import { fmt, pct } from "@/lib/metrics";
import { MAYORA_RED } from "@/lib/mayora";
import {
  AGE_LABEL, CHECKOUTS, COMPLETE_COLOR, FLOW_DATES, FLOW_RAMP, completeness, fmtDur, fmtHM, personPath, visitColor,
  type FlowData, type FlowFilter, type FlowGeo, type FlowStats, type Replay, type ShelfFocus,
} from "@/lib/flow";

export type OverlayCtx = { vbw: number; moved: () => boolean; show: (e: React.MouseEvent, c: React.ReactNode) => void; hide: () => void };
export type FlowDir = "both" | "prev" | "next";

const COL_PREV = "var(--flow-prev)";
const COL_NEXT = "var(--flow-next)";

function arcD(ax: number, ay: number, bx: number, by: number, bend = 0.22) {
  const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay;
  return `M${ax.toFixed(0)},${ay.toFixed(0)} Q${(mx - dy * bend).toFixed(0)},${(my + dx * bend).toFixed(0)} ${bx.toFixed(0)},${by.toFixed(0)}`;
}

/** Partikel yang mengalir sepanjang busur (SVG animateMotion). */
function Particles({ d, n, r, color, dur }: { d: string; n: number; r: number; color: string; dur: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} r={r} fill={color} stroke="var(--surface-1)" strokeWidth={r * 0.35}>
          <animateMotion dur={`${dur}s`} begin={`${(-dur * i) / n}s`} repeatCount="indefinite" path={d} />
        </circle>
      ))}
    </>
  );
}

export function FlowLayer({ ctx, geo, stats, focus, sel, onSel, dir, replay, mayoraOnly }: {
  ctx: OverlayCtx; geo: FlowGeo; stats: FlowStats; focus: ShelfFocus | null; sel: number | null;
  onSel: (s: number | null) => void; dir: FlowDir; replay: ReplayState | null; mayoraOnly: boolean;
}) {
  const u = ctx.vbw / 1600; // satuan relatif zoom
  const S = geo.shelves;
  const maxC = focus ? Math.max(1, ...focus.next.map((x) => x.c), ...focus.prev.map((x) => x.c)) : 1;
  const maxP = Math.max(1, ...stats.topPairs.map((p) => p.c));
  const tip = (s: number) => {
    const sh = S[s];
    return (
      <>
        <div className="fw-bold">{sh.n} <span className="text-body-secondary fw-normal small">#{sh.k}</span></div>
        <div className="text-body-secondary mb-1" style={{ fontSize: 11 }}>{geo.aisles[sh.a] ?? "—"}{sh.m ? ` · kategori Mayora: ${sh.m}` : ""}</div>
        <TipRow k="Orang singgah" v={fmt(stats.visits[s])} />
        <TipRow k="Dari semua pembeli" v={stats.persons ? pct((stats.visits[s] / stats.persons) * 100, 1) : "—"} />
        {focus && sel != null && s !== sel && (() => {
          const nx = focus.next.find((x) => x.s === s), pv = focus.prev.find((x) => x.s === s);
          return (
            <>
              {pv && <TipRow k="→ ke rak terpilih" v={fmt(pv.c)} color={COL_PREV} />}
              {nx && <TipRow k="← dari rak terpilih" v={fmt(nx.c)} color={COL_NEXT} />}
            </>
          );
        })()}
        <div className="text-body-secondary mt-1" style={{ fontSize: 11 }}>Klik untuk lihat alur rak ini</div>
      </>
    );
  };
  const rDot = Math.max(5, 7 * u);
  return (
    <g className="flow-layer">
      {/* rak: warna = jumlah orang singgah */}
      {S.map((sh, s) => {
        const v = stats.visits[s];
        const isM = !!sh.m;
        const inFocus = focus && sel != null && (s === sel || focus.next.some((x) => x.s === s) || focus.prev.some((x) => x.s === s));
        const dim = (focus && sel != null && !inFocus) || (mayoraOnly && !isM);
        return (
          <rect key={s} x={sh.b[0]} y={sh.b[1]} width={Math.max(sh.b[2], 8)} height={Math.max(sh.b[3], 8)} rx={3}
            className={`flow-shelf ${s === sel ? "sel" : ""}`}
            style={{
              fill: v ? visitColor(v, stats.maxVisits) : "var(--map-unknown)", fillOpacity: dim ? 0.25 : 0.95,
              stroke: isM ? MAYORA_RED : "var(--surface-1)", strokeWidth: isM ? Math.max(3, 3 * u) : Math.max(1, u),
            }}
            onMouseMove={(e) => !ctx.moved() && ctx.show(e, tip(s))}
            onMouseLeave={ctx.hide}
            onClick={(e) => { e.stopPropagation(); if (ctx.moved()) return; onSel(s === sel ? null : s); }} />
        );
      })}

      {/* tanpa rak terpilih: rute antar-rak terpopuler */}
      {!focus && !replay && stats.topPairs.slice(0, 30).map((p, i) => {
        const a = S[p.a], b = S[p.b];
        if (mayoraOnly && !a.m && !b.m) return null;
        const d = arcD(a.cx, a.cy, b.cx, b.cy);
        const w = Math.max(2, (2 + 10 * Math.sqrt(p.c / maxP)) * u);
        return (
          <g key={i} pointerEvents="none">
            <path d={d} fill="none" stroke="var(--flow-top)" strokeWidth={w} strokeLinecap="round" opacity={0.35} />
            <Particles d={d} n={1 + Math.round(3 * (p.c / maxP))} r={w * 0.75} color="var(--flow-top)" dur={2.6} />
          </g>
        );
      })}

      {/* alur rak terpilih */}
      {focus && sel != null && !replay && (
        <g pointerEvents="none">
          {(dir !== "next" ? focus.prev.slice(0, 8) : []).map((x, i) => {
            const a = S[x.s], b = S[sel];
            const d = arcD(a.cx, a.cy, b.cx, b.cy, 0.28);
            const w = Math.max(2, (2 + 14 * Math.sqrt(x.c / maxC)) * u);
            return (
              <g key={"p" + x.s}>
                <path d={d} fill="none" stroke={COL_PREV} strokeWidth={w} strokeLinecap="round" opacity={0.45} />
                <Particles d={d} n={1 + Math.round(4 * (x.c / maxC))} r={w * 0.7} color={COL_PREV} dur={2.2} />
                <circle cx={a.cx} cy={a.cy} r={rDot * 2.1} fill={COL_PREV} stroke="var(--surface-1)" strokeWidth={rDot * 0.4} />
                <text x={a.cx} y={a.cy + rDot * 0.75} textAnchor="middle" fontSize={rDot * 2.1} fontWeight={800} fill="#fff">{i + 1}</text>
              </g>
            );
          })}
          {(dir !== "prev" ? focus.next.slice(0, 8) : []).map((x, i) => {
            const a = S[sel], b = S[x.s];
            const d = arcD(a.cx, a.cy, b.cx, b.cy, 0.28);
            const w = Math.max(2, (2 + 14 * Math.sqrt(x.c / maxC)) * u);
            return (
              <g key={"n" + x.s}>
                <path d={d} fill="none" stroke={COL_NEXT} strokeWidth={w} strokeLinecap="round" opacity={0.45} />
                <Particles d={d} n={1 + Math.round(4 * (x.c / maxC))} r={w * 0.7} color={COL_NEXT} dur={2.2} />
                <circle cx={b.cx} cy={b.cy} r={rDot * 2.1} fill={COL_NEXT} stroke="var(--surface-1)" strokeWidth={rDot * 0.4} />
                <text x={b.cx} y={b.cy + rDot * 0.75} textAnchor="middle" fontSize={rDot * 2.1} fontWeight={800} fill="#fff">{i + 1}</text>
              </g>
            );
          })}
          <circle className="flow-sel-ping" cx={S[sel].cx} cy={S[sel].cy} r={rDot * 5} fill="none" stroke="var(--text-primary)" strokeWidth={rDot * 0.5} />
          <circle cx={S[sel].cx} cy={S[sel].cy} r={rDot * 2.4} fill="var(--text-primary)" stroke="var(--surface-1)" strokeWidth={rDot * 0.5} />
        </g>
      )}

      {/* replay satu pembeli */}
      {replay && <ReplayLayer geo={geo} rp={replay} u={u} />}
    </g>
  );
}

/* ---------------- Replay ---------------- */
export type ReplayState = { rep: Replay; clock: number; playing: boolean; speed: number };

export function useReplay(data: FlowData | null, f: FlowFilter) {
  const [st, setSt] = useState<ReplayState | null>(null);
  const ref = useRef(st);
  ref.current = st;
  const start = (i: number) => { if (data) setSt({ rep: personPath(data, i, f), clock: 0, playing: true, speed: 30 }); };
  useEffect(() => {
    if (!st?.playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = ref.current;
      if (!s) return;
      const end = lastT(s.rep);
      const c = s.clock + dt * s.speed;
      setSt({ ...s, clock: Math.min(end, c), playing: c < end });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [st?.playing, st?.speed]);
  return {
    st, start, stop: () => setSt(null),
    toggle: () => setSt((s) => (s ? { ...s, playing: !s.playing, clock: s.clock >= lastT(s.rep) ? 0 : s.clock } : s)),
    setSpeed: (v: number) => setSt((s) => (s ? { ...s, speed: v } : s)),
    seekStep: (k: number) => setSt((s) => (s ? { ...s, clock: s.rep.steps[k].t, playing: false } : s)),
    seekClock: (c: number) => setSt((s) => (s ? { ...s, clock: c, playing: false } : s)),
  };
}
const lastT = (r: Replay) => { const l = r.steps[r.steps.length - 1]; return l ? l.t + l.w : 0; };

/** posisi pembeli pada detik ke-`c`: sedang singgah di langkah k, atau berjalan ke k+1 */
export function replayPos(geo: FlowGeo, r: Replay, c: number) {
  const S = geo.shelves, st = r.steps;
  let k = 0;
  while (k + 1 < st.length && st[k + 1].t <= c) k++;
  const a = S[st[k].s];
  const end = st[k].t + st[k].w;
  if (c <= end || k + 1 >= st.length) return { k, x: a.cx, y: a.cy, dwelling: true, f: st[k].w ? Math.min(1, (c - st[k].t) / st[k].w) : 1 };
  const b = S[st[k + 1].s];
  const f = Math.min(1, (c - end) / Math.max(1, st[k + 1].t - end));
  return { k, x: a.cx + (b.cx - a.cx) * f, y: a.cy + (b.cy - a.cy) * f, dwelling: false, f };
}

function ReplayLayer({ geo, rp, u }: { geo: FlowGeo; rp: ReplayState; u: number }) {
  const S = geo.shelves, st = rp.rep.steps;
  const pos = replayPos(geo, rp.rep, rp.clock);
  const full = st.map((x, i) => `${i ? "L" : "M"}${S[x.s].cx.toFixed(0)},${S[x.s].cy.toFixed(0)}`).join("");
  let done = st.slice(0, pos.k + 1).map((x, i) => `${i ? "L" : "M"}${S[x.s].cx.toFixed(0)},${S[x.s].cy.toFixed(0)}`).join("");
  done += `L${pos.x.toFixed(0)},${pos.y.toFixed(0)}`;
  const r = Math.max(9, 11 * u);
  const maxW = Math.max(1, ...st.map((x) => x.w));
  return (
    <g pointerEvents="none">
      <path d={full} fill="none" stroke="var(--journey)" strokeWidth={r * 0.35} strokeDasharray={`${r * 0.8} ${r * 0.9}`} opacity={0.35} strokeLinejoin="round" />
      <path d={done} fill="none" stroke="var(--surface-1)" strokeWidth={r * 1.1} strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
      <path d={done} fill="none" stroke="var(--journey)" strokeWidth={r * 0.55} strokeLinejoin="round" strokeLinecap="round" />
      {st.slice(0, pos.k + 1).map((x, i) => (
        <circle key={i} cx={S[x.s].cx} cy={S[x.s].cy} r={r * (0.7 + 1.6 * Math.sqrt(x.w / maxW))}
          fill={S[x.s].m ? MAYORA_RED : "var(--journey)"} fillOpacity={0.35} stroke={S[x.s].m ? MAYORA_RED : "var(--journey)"} strokeWidth={r * 0.2} />
      ))}
      {pos.dwelling && <circle cx={pos.x} cy={pos.y} r={r * (1.6 + 2.4 * pos.f)} fill="none" stroke="var(--journey)" strokeWidth={r * 0.3} opacity={1 - pos.f * 0.7} />}
      {CHECKOUTS.map(([x, y], i) => (
        <g key={"k" + i} opacity={0.9}>
          <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} rx={r * 0.3} fill="var(--surface-1)" stroke="#2b8a3e" strokeWidth={r * 0.25} />
          <text x={x} y={y + r * 0.45} textAnchor="middle" fontSize={r * 1.2} fontWeight={800} fill="#2b8a3e">K</text>
        </g>
      ))}
      {(() => {
        const a = S[st[0].s], b = S[st[st.length - 1].s];
        const close = Math.hypot(a.cx - b.cx, a.cy - b.cy) < r * 14;
        return (
          <>
            <g>
              <circle cx={a.cx} cy={a.cy} r={r * 1.3} fill="var(--surface-1)" stroke="var(--journey)" strokeWidth={r * 0.4} />
              <text x={a.cx} y={a.cy + r * 3.2} textAnchor="middle" fontSize={r * 1.6} className="flow-replay-label">Awal tercatat</text>
            </g>
            <g opacity={pos.k === st.length - 1 ? 1 : 0.55}>
              <rect x={b.cx - r * 1.2} y={b.cy - r * 1.2} width={r * 2.4} height={r * 2.4} rx={r * 0.4} fill="var(--journey)" stroke="var(--surface-1)" strokeWidth={r * 0.35} />
              <text x={b.cx} y={close ? Math.max(a.cy + r * 5.4, b.cy + r * 3.4) : b.cy + r * 3.4} textAnchor="middle" fontSize={r * 1.6} className="flow-replay-label">Akhir tercatat</text>
            </g>
          </>
        );
      })()}
      <circle cx={pos.x} cy={pos.y} r={r * 1.4} fill="var(--journey)" stroke="var(--surface-1)" strokeWidth={r * 0.45} />
      <text x={pos.x} y={pos.y - r * 2.4} textAnchor="middle" fontSize={r * 2.2} className="flow-replay-label">{S[st[pos.k].s].n}</text>
    </g>
  );
}

export function ReplayCard({ geo, rp, ctl, onNext, preferFull, setPreferFull, date }: {
  geo: FlowGeo; rp: ReplayState; ctl: ReturnType<typeof useReplay>; onNext: () => void; preferFull: boolean; setPreferFull: (b: boolean) => void; date: string;
}) {
  const S = geo.shelves, r = rp.rep;
  const pos = replayPos(geo, r, rp.clock);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listRef.current?.querySelector(".on") as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [pos.k]);
  const end = lastT(r);
  const nM = r.steps.filter((x) => S[x.s].m).length;
  const cp = completeness(geo, r);
  const col = COMPLETE_COLOR[cp.kind];
  return (
    <div className="replay-card">
      <div className="d-flex justify-content-between align-items-start">
        <div>
          <div className="text-body-secondary" style={{ fontSize: 11 }}>Replay 1 pembeli · urutan rak yang disinggahi</div>
          <div className="fw-bold">
            {hasGender(date) ? <>
              <i className={`bi ${r.demo & 1 ? "bi-gender-male" : "bi-gender-female"} me-1`} />
              {r.demo & 1 ? "Laki-laki" : "Perempuan"} · </> : <i className="bi bi-person me-1" />}
            {AGE_LABEL[(r.demo >> 1) & 3]}
          </div>
        </div>
        <button className="btn btn-sm btn-link text-body-secondary p-0" onClick={ctl.stop} aria-label="Tutup replay"><i className="bi bi-x-lg" /></button>
      </div>
      <div className="replay-complete" style={{ borderColor: col }}>
        <div className="d-flex align-items-center gap-2">
          <span className="chip-c" style={{ background: col }}>{cp.label}</span>
          <span className="d-flex gap-2 text-body-secondary" style={{ fontSize: 11 }}>
            <span title="Jarak rak pertama ke pintu masuk supermarket"><i className="bi bi-door-open" /> {Math.round(cp.startM)} m</span>
            <span title="Jarak rak terakhir ke kasir"><i className="bi bi-cart-check" /> {Math.round(cp.endM)} m</span>
          </span>
        </div>
        <div className="mt-1" style={{ fontSize: 11 }}>{cp.hint}</div>
        <details className="text-body-secondary mt-1" style={{ fontSize: 10.5 }}>
          <summary>Apa arti awal & akhir?</summary>
          ○ Awal = rak pertama tercatat · ■ Akhir = rak terakhir tercatat (setelahnya tidak terdeteksi lagi: keluar/ke kasir, atau tracking putus). Kasir tidak tercatat di data, jadi diperkirakan dari jarak (≤10 m pintu, ≤8 m kasir).
        </details>
      </div>
      <div className="d-flex gap-3 my-1" style={{ fontSize: 12 }}>
        <span><span className="text-body-secondary">Jam</span> <b>{fmtHM(r.start + rp.clock)}</b></span>
        <span><span className="text-body-secondary">Rak</span> <b>{pos.k + 1}/{r.steps.length}</b></span>
        <span><span className="text-body-secondary">Mayora</span> <b style={{ color: nM ? MAYORA_RED : undefined }}>{nM}</b></span>
      </div>
      <input type="range" className="form-range" min={0} max={end} step={1} value={rp.clock} aria-label="Waktu replay"
        onChange={(e) => ctl.seekClock(Number(e.target.value))} />
      <div className="d-flex align-items-center gap-1 mb-2">
        <button className="btn btn-sm btn-brand" onClick={ctl.toggle} aria-label={rp.playing ? "Jeda" : "Putar"}><i className={`bi ${rp.playing ? "bi-pause-fill" : "bi-play-fill"}`} /></button>
        <div className="btn-group seg-control" role="group" aria-label="Kecepatan replay">
          {[10, 30, 90].map((v) => (
            <button key={v} className={`btn btn-sm ${rp.speed === v ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => ctl.setSpeed(v)}>{v}×</button>
          ))}
        </div>
        <button className="btn btn-sm btn-outline-secondary ms-auto" onClick={onNext} title="Pembeli acak lain"><i className="bi bi-shuffle" /> Lain</button>
      </div>
      <div className="form-check form-switch mb-2">
        <input className="form-check-input" type="checkbox" id="pref-full" checked={preferFull} onChange={(e) => setPreferFull(e.target.checked)} />
        <label className="form-check-label" htmlFor="pref-full" style={{ fontSize: 12 }}>Utamakan perjalanan lengkap saat acak</label>
      </div>
      <div className="replay-steps" ref={listRef}>
        {r.steps.map((x, k) => (
          <button key={k} className={`${k === pos.k ? "on" : ""} ${k < pos.k ? "done" : ""}`} onClick={() => ctl.seekStep(k)}>
            <span className="no">{k + 1}</span>
            <span className="nm text-truncate">{S[x.s].m && <span className="legend-dot" style={{ background: MAYORA_RED }} />}{S[x.s].n} <span className="text-body-secondary" style={{ fontSize: 10 }}>#{S[x.s].k}</span></span>
            <span className="w">{fmtDur(x.w)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Toolbar filter ---------------- */
/** Pilih tanggal: ‹ [dropdown] › — 38 hari terlalu banyak untuk tombol. */
export function DateStepper({ date, setDate, dates = ALL_DATES }: { date: string; setDate: (d: string) => void; dates?: string[] }) {
  const i = dates.indexOf(date);
  return (
    <div className="tb-stepper">
      <button onClick={() => i > 0 && setDate(dates[i - 1])} disabled={i <= 0} aria-label="Tanggal sebelumnya" title="Hari sebelumnya"><i className="bi bi-chevron-left" /></button>
      <select className="tb-select" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Tanggal">
        {dates.map((d) => <option key={d} value={d}>{dayDate(d)}{isWeekendDate(d) ? " •" : ""}</option>)}
      </select>
      <button onClick={() => i < dates.length - 1 && setDate(dates[i + 1])} disabled={i >= dates.length - 1} aria-label="Tanggal berikutnya" title="Hari berikutnya"><i className="bi bi-chevron-right" /></button>
    </div>
  );
}

export function FlowToolbar({ date, setDate, f, setF, dir, setDir, mayoraOnly, setMayoraOnly, persons, loading }: {
  date: string; setDate: (d: string) => void; f: FlowFilter; setF: (f: FlowFilter) => void;
  dir: FlowDir; setDir: (d: FlowDir) => void; mayoraOnly: boolean; setMayoraOnly: (b: boolean) => void; persons: number | null; loading: boolean;
}) {
  const hours = Array.from({ length: 14 }, (_, i) => 8 + i);
  const allAges = f.ages.length === AGE_LABEL.length;
  return (
    <>
      <div className="tb-row">
      <div className="tb-field">
        <span className="tb-label">Tanggal</span>
        <DateStepper date={date} setDate={setDate} />
      </div>
      {hasGender(date) && <div className="tb-field">
        <span className="tb-label">Gender</span>
        <div className="tb-seg" role="group" aria-label="Gender">
          {([["all", "Semua"], ["f", "Perempuan"], ["m", "Laki-laki"]] as [FlowFilter["gender"], string][]).map(([k, l]) => (
            <button key={k} className={f.gender === k ? "on" : ""} onClick={() => setF({ ...f, gender: k })}>{l}</button>
          ))}
        </div>
      </div>}
      <div className="tb-field">
        <span className="tb-label">Usia {allAges ? <span className="tb-label-note">semua</span> : <button className="tb-reset" onClick={() => setF({ ...f, ages: [0, 1, 2, 3] })}>reset</button>}</span>
        <div className="tb-seg multi" role="group" aria-label="Usia (bisa pilih beberapa)">
          {AGE_LABEL.map((l, a) => {
            const on = f.ages.includes(a);
            return (
              <button key={a} className={on ? "on" : ""} aria-pressed={on} title={on && f.ages.length === 1 ? "Minimal satu kelompok usia" : `Klik untuk ${on ? "sembunyikan" : "tampilkan"} ${l}`}
                onClick={() => { const ages = on ? f.ages.filter((x) => x !== a) : [...f.ages, a]; if (ages.length) setF({ ...f, ages }); }}>
                {l}
              </button>
            );
          })}
        </div>
      </div>
      <div className="tb-field">
        <span className="tb-label">Jam</span>
        <div className="tb-range-sel">
          <select className="tb-select" value={f.h0} aria-label="Dari jam"
            onChange={(e) => { const h0 = Number(e.target.value); setF({ ...f, h0, h1: Math.max(h0, f.h1) }); }}>
            {hours.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
          <span className="to">–</span>
          <select className="tb-select" value={f.h1} aria-label="Sampai jam"
            onChange={(e) => { const h1 = Number(e.target.value); setF({ ...f, h1, h0: Math.min(h1, f.h0) }); }}>
            {hours.map((h) => <option key={h} value={h}>{String(h + 1).padStart(2, "0")}:00</option>)}
          </select>
        </div>
      </div>
      </div>
      <div className="tb-row">
      <div className="tb-field">
        <span className="tb-label">Singgah min. <InfoTip side="bottom">Hanya hitung kunjungan rak yang lamanya minimal sekian detik. Makin tinggi, makin hanya pembeli yang benar-benar berhenti.</InfoTip></span>
        <div className="tb-seg" role="group" aria-label="Minimal singgah">
          {[3, 10, 30].map((v) => (
            <button key={v} className={f.minDwell === v ? "on" : ""} onClick={() => setF({ ...f, minDwell: v })}>{v} dtk</button>
          ))}
        </div>
      </div>
      <div className="tb-field">
        <span className="tb-label">Arah alur <InfoTip side="bottom">
          Berlaku setelah Anda <b>mengklik satu rak</b>.<br />
          <span style={{ color: "var(--flow-prev)", fontWeight: 700 }}>← Datang dari</span>: rak tempat pembeli berada tepat sebelum ke rak ini.<br />
          <span style={{ color: "var(--flow-next)", fontWeight: 700 }}>Lalu ke →</span>: rak yang mereka kunjungi tepat sesudahnya.<br />
          Nomor #1 = paling sering, garis tebal = lebih banyak pembeli.
        </InfoTip></span>
        <div className="tb-seg flow-dir-seg" role="group" aria-label="Arah alur">
          {([
            ["prev", "Datang dari", "bi-arrow-left", "Panah oranye: rak yang dikunjungi TEPAT SEBELUM rak terpilih"],
            ["both", "Dua arah", "bi-arrow-left-right", "Keduanya: rak sebelum (oranye) dan sesudah (biru)"],
            ["next", "Lalu ke", "bi-arrow-right", "Panah biru: rak yang dikunjungi TEPAT SESUDAH rak terpilih"],
          ] as [FlowDir, string, string, string][]).map(([k, l, ic, t]) => (
            <button key={k} className={`${dir === k ? "on" : ""} dir-${k}`} onClick={() => setDir(k)} title={t}>
              <i className={`bi ${ic}`} />{l}
            </button>
          ))}
        </div>
      </div>
      <div className="tb-field">
        <span className="tb-label">Sorotan</span>
        <button className={`tb-chip mayora ${mayoraOnly ? "on" : ""}`} aria-pressed={mayoraOnly} onClick={() => setMayoraOnly(!mayoraOnly)}>
          <span className="legend-dot" style={{ background: MAYORA_RED }} />Fokus Mayora
        </button>
      </div>
      <div className="tb-count" aria-live="polite">
        {loading ? <><span className="spinner-border spinner-border-sm" />Memuat…</> : persons != null ? <><i className="bi bi-people" /><b>{fmt(persons)}</b> pembeli cocok</> : null}
      </div>
      </div>
    </>
  );
}

/* ---------------- Panel samping ---------------- */
function CompareBars({ labels, a, b, onPick, active }: { labels: string[]; a: number[]; b: number[]; onPick?: (i: number) => void; active?: (i: number) => boolean }) {
  const sa = a.reduce((x, y) => x + y, 0) || 1, sb = b.reduce((x, y) => x + y, 0) || 1;
  return (
    <div className="cmp-bars">
      {labels.map((l, i) => {
        const pa = a[i] / sa, pb = b[i] / sb, ix = pb ? pa / pb : 0;
        return (
          <button key={l} className={`row-b ${active?.(i) ? "on" : ""}`} onClick={() => onPick?.(i)} title={`Klik untuk filter: ${l}`}>
            <span className="lb">{l}</span>
            <span className="bar"><span className="all" style={{ width: `${pb * 100}%` }} /><span className="me" style={{ width: `${pa * 100}%` }} /></span>
            <span className="v">{pct(pa * 100, 0)}</span>
            <span className={`ix ${ix >= 1.15 ? "delta-up" : ix <= 0.87 ? "delta-down" : "text-body-secondary"}`}>{ix ? `${ix.toFixed(1).replace(".", ",")}×` : "—"}</span>
          </button>
        );
      })}
    </div>
  );
}

function FlowList({ title, color, rows, geo, total, onPick, icon }: {
  title: string; color: string; rows: { s: number; c: number }[]; geo: FlowGeo; total: number; onPick: (s: number) => void; icon: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.c));
  return (
    <div className="mt-3">
      <div className="fw-semibold mb-1 d-flex align-items-center gap-1"><i className={`bi ${icon}`} style={{ color }} />{title}</div>
      {rows.length === 0 && <div className="text-body-secondary small">Tidak ada data.</div>}
      {rows.slice(0, 8).map((r, i) => {
        const sh = geo.shelves[r.s];
        return (
          <button key={r.s} className="flow-row" onClick={() => onPick(r.s)} title={`${sh.n} — ${geo.aisles[sh.a] ?? ""}`}>
            <span className="rk" style={{ background: color }}>{i + 1}</span>
            <span className="nm text-truncate">{sh.m && <span className="legend-dot" style={{ background: MAYORA_RED }} />}{sh.n} <span className="text-body-secondary" style={{ fontSize: 10 }}>#{sh.k}</span></span>
            <span className="v">{fmt(r.c)} <span className="text-body-secondary">{pct((r.c / Math.max(1, total)) * 100, 0)}</span></span>
            <span className="bar"><span style={{ width: `${(r.c / max) * 100}%`, background: color }} /></span>
          </button>
        );
      })}
    </div>
  );
}

function Pager({ page, pages, total, per, onPage }: { page: number; pages: number; total: number; per: number; onPage: (p: number) => void }) {
  // 1 … 4 5 6 … 96
  const nums: (number | "…")[] = [];
  const add = (n: number) => { if (!nums.includes(n)) nums.push(n); };
  add(0);
  for (let i = Math.max(1, page - 1); i <= Math.min(pages - 2, page + 1); i++) { if (i > (nums[nums.length - 1] as number) + 1) nums.push("…"); add(i); }
  if (pages > 1) { if (pages - 1 > (nums[nums.length - 1] as number) + 1) nums.push("…"); add(pages - 1); }
  return (
    <nav className="pager" aria-label="Halaman daftar rak">
      <span className="pager-info">{page * per + 1}–{Math.min(total, (page + 1) * per)} <span>dari {fmt(total)} rak</span></span>
      <div className="pager-btns">
        <button onClick={() => onPage(page - 1)} disabled={page === 0} aria-label="Halaman sebelumnya"><i className="bi bi-chevron-left" /></button>
        {nums.map((n, i) => n === "…" ? <span key={`e${i}`} className="pager-gap">…</span> : (
          <button key={n} className={n === page ? "on" : ""} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>{n + 1}</button>
        ))}
        <button onClick={() => onPage(page + 1)} disabled={page >= pages - 1} aria-label="Halaman berikutnya"><i className="bi bi-chevron-right" /></button>
      </div>
    </nav>
  );
}

export function FlowPanel({ geo, stats, focus, sel, onSel, trail, onTrail, f, setF, onReplay, mayoraOnly, date }: {
  geo: FlowGeo | null; stats: FlowStats | null; focus: ShelfFocus | null; sel: number | null;
  onSel: (s: number | null) => void; trail: number[]; onTrail: (i: number) => void;
  f: FlowFilter; setF: (f: FlowFilter) => void; onReplay: () => void; mayoraOnly: boolean; date: string;
}) {
  const [q, setQ] = useState("");
  const top = useMemo(() => {
    if (!geo || !stats) return [];
    const qq = q.toLowerCase();
    return geo.shelves.map((sh, s) => ({ s, c: stats.visits[s], sh }))
      .filter((x) => x.c > 0 && (!mayoraOnly || x.sh.m) && (!qq || x.sh.n.toLowerCase().includes(qq) || (geo.aisles[x.sh.a] ?? "").toLowerCase().includes(qq)))
      .sort((a, b) => b.c - a.c);
  }, [geo, stats, q, mayoraOnly]);
  const PER = 10;
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [q, mayoraOnly, date]);
  const pages = Math.max(1, Math.ceil(top.length / PER));
  const pg = Math.min(page, pages - 1);
  if (!geo || !stats) return <div className="card h-100"><div className="card-body small text-body-secondary">Memuat alur belanja…</div></div>;
  const dateLabel = FLOW_DATES.find((d) => d.date === date)?.label;

  if (sel == null || !focus) {
    const max = Math.max(1, top[0]?.c ?? 1); // skala batang sama di semua halaman
    const rows = top.slice(pg * PER, pg * PER + PER);
    return (
      <div className="card h-100">
        <div className="card-header">
          <h3 className="card-title mb-0"><i className="bi bi-signpost-split me-1" />Alur belanja · {dateLabel}</h3>
          <div className="card-subtitle-sm">Pilih rak untuk melihat dari mana pembeli datang & ke mana mereka pergi</div>
          <input className="form-control form-control-sm mt-2" placeholder="Cari rak atau lorong, mis. biscuit…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari rak" />
        </div>
        <ul className="list-group list-group-flush aisle-list mayora-list">
          {!rows.length && <li className="list-group-item text-body-secondary small">Tidak ada rak yang cocok{q ? ` dengan “${q}”` : ""}.</li>}
          {rows.map(({ s, c, sh }, i) => (
            <li key={s} className="list-group-item" onClick={() => onSel(s)}>
              <div className="d-flex align-items-baseline gap-2">
                <span className="pg-rank">{pg * PER + i + 1}</span>
                <span className="flex-grow-1 text-truncate" title={sh.n}>{sh.m && <span className="legend-dot" style={{ background: MAYORA_RED }} />}{sh.n} <span className="text-body-secondary small">#{sh.k}</span></span>
                <span className="fw-semibold">{fmt(c)}</span>
              </div>
              <div className="mayora-bar"><span style={{ width: `${(c / max) * 100}%`, background: visitColor(c, stats.maxVisits) }} /></div>
              <div className="text-body-secondary text-truncate" style={{ fontSize: 11 }}>{geo.aisles[sh.a] ?? "—"} · {pct((c / Math.max(1, stats.persons)) * 100, 1)} pembeli</div>
            </li>
          ))}
        </ul>
        {top.length > PER && <Pager page={pg} pages={pages} total={top.length} per={PER} onPage={setPage} />}
        <div className="card-footer small text-body-secondary">
          Garis bergerak di peta = 30 perpindahan rak→rak terbanyak. Sumber: shopper_events_nov10_dec17, kunjungan rak ≥{f.minDwell} dtk.
        </div>
      </div>
    );
  }

  const sh = geo.shelves[sel];
  const share = focus.visitors / Math.max(1, stats.persons);
  const posLabel = focus.pos < 0.35 ? "di awal belanja" : focus.pos > 0.65 ? "menjelang akhir belanja" : "di tengah belanja";
  const hMax = Math.max(0.001, ...focus.hours.map((h, i) => Math.max(h / Math.max(1, focus.visitors), focus.hoursAll[i] / Math.max(1, stats.persons))));
  return (
    <div className="card h-100">
      <div className="card-header d-flex justify-content-between align-items-start gap-2">
        <div className="min-w-0">
          {trail.length > 1 && (
            <div className="flow-trail mb-1" aria-label="Jejak eksplorasi">
              {trail.map((t, i) => (
                <button key={i} className={i === trail.length - 1 ? "on" : ""} onClick={() => onTrail(i)} title={geo.shelves[t].n}>{geo.shelves[t].n}</button>
              ))}
            </div>
          )}
          <div className="small text-body-secondary text-truncate">{geo.aisles[sh.a] ?? "—"} · rak #{sh.k}</div>
          <h3 className="card-title mb-0 d-flex align-items-center gap-1">{sh.m && <span className="legend-dot" style={{ background: MAYORA_RED }} />}{sh.n}</h3>
          {sh.m && <div className="small" style={{ color: MAYORA_RED }}>Kategori Mayora: {sh.m}</div>}
        </div>
        <button className="btn btn-sm btn-link text-body-secondary" onClick={() => onSel(null)} aria-label="Tutup"><i className="bi bi-x-lg" /></button>
      </div>
      <div className="card-body small overflow-auto">
        <div className="flow-kpis">
          <div><div className="k">Singgah</div><div className="v">{fmt(focus.visitors)}</div><div className="s">{pct(share * 100, 1)} pembeli</div></div>
          <div><div className="k">Median singgah</div><div className="v">{fmtDur(focus.medDwell)}</div><div className="s">per orang</div></div>
          <div><div className="k">Rak pertama <InfoTip side="bottom">Porsi pembeli yang rak ini jadi rak <b>pertama</b> yang tercatat dalam perjalanannya, dan porsi yang jadi rak <b>terakhir</b>.</InfoTip></div><div className="v">{pct(focus.firstShare * 100, 0)}</div><div className="s">rak terakhir {pct(focus.lastShare * 100, 0)}</div></div>
        </div>
        <div className="mt-2">
          <div className="d-flex justify-content-between"><span className="fw-semibold">Posisi dalam perjalanan <InfoTip>Rata-rata urutan rak ini di perjalanan pembeli. Kiri = sering dikunjungi di awal, kanan = menjelang akhir. Karena banyak ID terpotong, “awal/akhir” = rak pertama/terakhir yang <b>tercatat</b>, bukan pintu sungguhan.</InfoTip></span><span className="text-body-secondary">{posLabel}</span></div>
          <div className="pos-track"><span style={{ left: `${focus.pos * 100}%` }} /></div>
          <div className="d-flex justify-content-between text-body-secondary" style={{ fontSize: 10 }}><span>awal tercatat</span><span>akhir tercatat</span></div>
        </div>
        <button className="btn btn-sm btn-brand w-100 mt-2" onClick={onReplay} disabled={!focus.sample.length}>
          <i className="bi bi-play-circle me-1" />Putar perjalanan pembeli acak dari rak ini
        </button>

        <FlowList title="Datang dari" color={COL_PREV} icon="bi-box-arrow-in-right" rows={focus.prev} geo={geo} total={focus.visitors} onPick={onSel} />
        <FlowList title="Lalu ke" color={COL_NEXT} icon="bi-box-arrow-right" rows={focus.next} geo={geo} total={focus.visitors} onPick={onSel} />

        <div className="fw-semibold mt-3">Siapa yang singgah <span className="text-body-secondary fw-normal">vs semua pembeli</span></div>
        {hasGender(date) && <CompareBars labels={["Perempuan", "Laki-laki"]} a={focus.gender} b={focus.genderAll}
          active={(i) => f.gender === (i ? "m" : "f")} onPick={(i) => setF({ ...f, gender: f.gender === (i ? "m" : "f") ? "all" : i ? "m" : "f" })} />}
        <CompareBars labels={AGE_LABEL} a={focus.age} b={focus.ageAll}
          active={(i) => f.ages.length === 1 && f.ages[0] === i} onPick={(i) => setF({ ...f, ages: f.ages.length === 1 && f.ages[0] === i ? [0, 1, 2, 3] : [i] })} />
        <div className="text-body-secondary" style={{ fontSize: 11 }}>Batang gelap = rak ini, terang = semua pembeli. Angka × = seberapa lebih sering dibanding rata-rata. Klik baris untuk filter.</div>

        <div className="fw-semibold mt-3">Jam singgah</div>
        <div className="flow-hours" role="group" aria-label="Jam singgah; klik untuk filter jam">
          {focus.hours.map((h, i) => {
            const me = h / Math.max(1, focus.visitors), all = focus.hoursAll[i] / Math.max(1, stats.persons);
            const on = f.h0 === 8 + i && f.h1 === 8 + i;
            return (
              <button key={i} className={on ? "on" : ""} title={`${String(8 + i).padStart(2, "0")}:00 · ${fmt(h)} orang (${pct(me * 100, 0)})`}
                onClick={() => setF({ ...f, h0: on ? 8 : 8 + i, h1: on ? 21 : 8 + i })}>
                <span className="all" style={{ height: `${(all / hMax) * 100}%` }} />
                <span className="me" style={{ height: `${(me / hMax) * 100}%` }} />
              </button>
            );
          })}
        </div>
        <div className="d-flex justify-content-between text-body-secondary" style={{ fontSize: 10 }}><span>08</span><span>15</span><span>21</span></div>

        <div className="fw-semibold mt-3">Silang ke rak Mayora</div>
        <div><b>{pct((focus.mayoraOther / Math.max(1, focus.visitors)) * 100, 0)}</b> pengunjung rak ini juga singgah di rak kategori Mayora{sh.m ? " lain" : ""}.</div>
        {focus.mayoraTop.map((m) => (
          <button key={m.s} className="flow-row" onClick={() => onSel(m.s)}>
            <span className="rk" style={{ background: MAYORA_RED }}>M</span>
            <span className="nm text-truncate">{geo.shelves[m.s].n}</span>
            <span className="v">{pct((m.c / Math.max(1, focus.visitors)) * 100, 0)}</span>
            <span className="bar"><span style={{ width: `${(m.c / Math.max(1, focus.visitors)) * 100}%`, background: MAYORA_RED }} /></span>
          </button>
        ))}
        <div className="text-body-secondary mt-3" style={{ fontSize: 11 }}>
          Sumber: shopper_events_nov10_dec17 · {dateLabel} — urutan rak per pengunjung (visitor_id), hanya kunjungan ≥{f.minDwell} dtk. Garis antar rak menunjukkan urutan, bukan rute jalan persis.
        </div>
      </div>
    </div>
  );
}

export function FlowLegend({ sel, replay }: { sel: boolean; replay: boolean }) {
  return (
    <>
      <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>Orang singgah per rak</div>
      <div className="ramp-row">{FLOW_RAMP.map((c) => <span key={c} style={{ background: c }} />)}</div>
      <div className="d-flex justify-content-between" style={{ fontSize: 11 }}><span>sedikit</span><span>banyak</span></div>
      <div className="d-flex flex-wrap gap-2 mt-1" style={{ fontSize: 11 }}>
        <span><span className="legend-dot" style={{ background: "transparent", border: `2px solid ${MAYORA_RED}`, borderRadius: 2 }} />Rak Mayora</span>
        {replay ? <span><span className="legend-dot" style={{ background: "var(--journey)" }} />Perjalanan 1 pembeli (lingkaran = lama singgah)</span>
          : sel ? <>
            <span><span className="legend-dot" style={{ background: COL_PREV }} />Datang dari</span>
            <span><span className="legend-dot" style={{ background: COL_NEXT }} />Lalu ke</span>
          </> : <span><span className="legend-dot" style={{ background: "var(--flow-top)" }} />Perpindahan rak terpopuler</span>}
      </div>
    </>
  );
}
