"use client";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import geo from "@/data/floorplan-geometry.json";
import { HOURS, PERIODS, type PeriodKey } from "@/data/insights";
import { HEAT_RAMP, fmt, heatColor, pct } from "@/lib/metrics";
import { aisleTable, busierOn, hourlyAvgPerDay, rangeOf } from "@/lib/traffic";
import { usePeriod } from "@/lib/period-context";
import { Tooltip, TipRow, useTooltip } from "../Tooltip";
import { ACTION_COLOR, ACTION_LABEL, type Dot, type Journey, type Trail } from "@/lib/people";
import { MAYORA_RED, MAYORA_SHELVES, mayoraStat, splitShelfName } from "@/lib/mayora";

type VB = { x: number; y: number; w: number; h: number };
type GeoAisle = { name: string; hull: number[][]; shelves: number[][]; cx: number; cy: number; bbox: number[] };
type GeoEntrance = { name: string; type: string; pts: number[][] };

const G = geo as { width: number; height: number; aisles: GeoAisle[]; entrances: GeoEntrance[] };

export const PRESETS: Record<string, { label: string; vb: VB }> = {
  aisles: { label: "Area aisle", vb: { x: 680, y: 610, w: 1640, h: 1980 } },
  fresh: { label: "Fresh area", vb: { x: 700, y: 630, w: 1600, h: 520 } },
  supermarket: { label: "Supermarket", vb: { x: 700, y: 1060, w: 1560, h: 1520 } },
  store: { label: "Seluruh toko", vb: { x: 200, y: 180, w: 3380, h: 3150 } },
};

export type Layers = {
  heat: boolean;
  shelves: boolean;
  badges: boolean;
  top3: boolean;
  route: boolean;
  entrances: boolean;
  checkout: boolean;
  mayora: boolean;
};
export const DEFAULT_LAYERS: Layers = {
  heat: true, shelves: true, badges: true, top3: true, route: false, entrances: true, checkout: false, mayora: true,
};

const SUPERMARKET_ENTRANCES = ["Entrance Supermarket Utara", "Entrance Supermarket Utara 2", "Entrance Supermarket Selatan"];
const BUSIER: Record<string, string> = {
  weekday: "Lebih ramai Mon–Thu", weekend: "Lebih ramai Fri–Sun", same: "Kurang lebih sama",
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function polyCentroid(pts: number[][]) {
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

export function focusBox(name: string, pad = 260): VB | null {
  const a = G.aisles.find((x) => x.name === name);
  if (!a) return null;
  const [x0, y0, x1, y1] = a.bbox;
  const w = Math.max(x1 - x0 + pad * 2, 900);
  const h = Math.max(y1 - y0 + pad * 2, 640);
  return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
}

type Props = {
  period: PeriodKey;
  selected?: string | null;
  onSelect?: (name: string | null) => void;
  layers?: Layers;
  height?: number | string;
  mini?: boolean;
  hourIndex?: number | null;
  view?: VB | null; // target viewBox (dianimasikan)
  highlight?: string[] | null; // aisle yang ditonjolkan (tur)
  onViewChange?: (vb: VB) => void;
  peopleMode?: boolean; // mode pergerakan orang: heatmap diredupkan
  peopleDots?: Dot[];
  peopleTrail?: Trail[];
  overlayImage?: string | null; // gambar titik (mode titik berdiri), seukuran denah
  legendOverride?: React.ReactNode;
  mayoraDate?: string; // tanggal statistik rak Mayora di tooltip
  mayoraSelected?: string | null;
  onMayoraSelect?: (name: string | null) => void;
  mayoraCategory?: string | null;
  dimHeat?: boolean; // redupkan heatmap & badge (fokus rak Mayora)
  mayoraFill?: Record<string, string> | null; // warna per rak (indeks/perubahan); null = merah Mayora
  mayoraExtra?: (name: string) => React.ReactNode; // baris tambahan tooltip rak Mayora
  journey?: Journey | null; // perjalanan satu pengunjung yang dipilih
  onPersonPick?: (id: number | null) => void; // klik titik orang
  svgOverlay?: (ctx: { vbw: number; moved: () => boolean; show: (e: React.MouseEvent, c: React.ReactNode) => void; hide: () => void }) => React.ReactNode;
  children?: React.ReactNode; // overlay (kartu tur, dsb)
};

export default function FloorplanMap({
  period, selected = null, onSelect, layers = DEFAULT_LAYERS, height = 640, mini = false,
  hourIndex = null, view = null, highlight = null, children,
  peopleMode = false, peopleDots = [], peopleTrail = [], overlayImage = null, legendOverride,
  mayoraDate = "2026-11-16", mayoraSelected = null, onMayoraSelect, mayoraCategory = null, dimHeat = false,
  mayoraFill = null, mayoraExtra, journey = null, onPersonPick, svgOverlay,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [vb, setVb] = useState<VB>(PRESETS.aisles.vb);
  const vbRef = useRef(vb);
  vbRef.current = vb;
  const anim = useRef<number | null>(null);
  const drag = useRef<{ x: number; y: number; vb: VB; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { ref: wrapRef, tip, show, hide } = useTooltip();

  const animateTo = useCallback((target: VB, ms = 650) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    const from = { ...vbRef.current };
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = ease(t);
      setVb({
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
        w: from.w + (target.w - from.w) * e,
        h: from.h + (target.h - from.h) * e,
      });
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    if (view) animateTo(view);
  }, [view, animateTo]);

  // ---- zoom dengan scroll (non-passive agar halaman tidak ikut scroll) ----
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || mini) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (anim.current) cancelAnimationFrame(anim.current);
      const pt = toSvg(e.clientX, e.clientY);
      const f = Math.exp(e.deltaY * 0.0015);
      const cur = vbRef.current;
      const w = Math.min(4200, Math.max(300, cur.w * f));
      const k = w / cur.w;
      setVb({ x: pt.x - (pt.x - cur.x) * k, y: pt.y - (pt.y - cur.y) * k, w, h: cur.h * k });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mini, mounted]);

  const toSvg = (cx: number, cy: number) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = cx;
    pt.y = cy;
    const m = svg.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  };
  const pxScale = () => {
    const r = svgRef.current!.getBoundingClientRect();
    return Math.max(vbRef.current.w / r.width, vbRef.current.h / r.height);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (mini || e.button !== 0) return;
    if (anim.current) cancelAnimationFrame(anim.current);
    drag.current = { x: e.clientX, y: e.clientY, vb: { ...vbRef.current }, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      hide();
    }
    const s = pxScale();
    setVb({ ...d.vb, x: d.vb.x - dx * s, y: d.vb.y - dy * s });
  };
  const endDrag = () => {
    setTimeout(() => { drag.current = null; }, 0);
    setDragging(false);
  };

  const zoomBy = (f: number) => {
    const c = vbRef.current;
    const w = c.w * f;
    const h = c.h * f;
    animateTo({ x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h }, 300);
  };
  // shortcut keyboard: + / − zoom, 0 reset
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;
  useEffect(() => {
    if (mini) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector(".qs-backdrop")) return;
      if (e.key === "+" || e.key === "=") zoomRef.current(0.7);
      else if (e.key === "-" || e.key === "_") zoomRef.current(1 / 0.7);
      else if (e.key === "0") animateTo(PRESETS.aisles.vb);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mini, animateTo]);

  // ---- data per aisle ----
  const { range } = usePeriod();
  const table = aisleTable(period, range);
  const hMin = table.minShare, hMax = table.maxShare;
  const hc = (s: number | null) => heatColor(s, hMin, hMax);
  const TOP3 = table.rows.slice(0, 3).map((r) => r.name).filter((n) => G.aisles.some((a) => a.name === n));
  const aisleData = useMemo(() => {
    return G.aisles.map((a) => {
      const r = table.byName[a.name];
      return { ...a, share: r ? r.share : null, count: r ? r.perDay : null, rank: r ? r.rank : null, inReport: !!r };
    });
  }, [table]);

  const hourly = hourlyAvgPerDay(period, range);
  const hourAvg = hourIndex != null ? hourly[hourIndex] : null;
  const hourMax = Math.max(1, ...hourly);

  const tooltipFor = (a: (typeof aisleData)[number]) => {
    const busy = a.share != null ? busierOn(a.name, range) : null;
    return (
      <>
        <div className="tt-title">{a.rank ? `#${a.rank} ` : ""}{a.name}</div>
        {a.share != null ? (
          <>
            <TipRow k={`Share ${PERIODS[period].label}`} v={pct(a.share, 2)} color={hc(a.share)} />
            {a.count != null && <TipRow k="Pengunjung / hari" v={fmt(a.count)} />}
            {busy && <div className="mt-1 fw-semibold" style={{ fontSize: 12 }}>{BUSIER[busy]}</div>}
            <div className="text-body-secondary" style={{ fontSize: 11 }}>{rangeOf(range).label}</div>
          </>
        ) : (
          <div style={{ fontSize: 12 }} className="text-body-secondary">
            Tidak ada data rak untuk aisle ini.
          </div>
        )}
        {!mini && <div className="text-body-secondary mt-1" style={{ fontSize: 11 }}>Klik untuk detail</div>}
      </>
    );
  };

  const isDim = (name: string) => {
    if (hover === name) return false;
    if (highlight && highlight.length) return !highlight.includes(name);
    if (selected) return selected !== name;
    return false;
  };

  const sorted = [...aisleData].sort((a, b) => (a.share ?? 0) - (b.share ?? 0));
  const badgeR = Math.max(26, Math.min(70, vb.w / (mini ? 30 : 40)));
  const dotR = Math.max(7, Math.min(16, vb.w / 150));

  const routePts = TOP3.map((n) => {
    const a = G.aisles.find((x) => x.name === n)!;
    return [a.cx, a.cy];
  });
  const routeD = (() => {
    if (routePts.length < 3) return "";
    const [a, b, c] = routePts;
    const q1 = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 260];
    const q2 = [(b[0] + c[0]) / 2 - 200, (b[1] + c[1]) / 2 - 120];
    return `M${a[0]},${a[1]} Q${q1[0]},${q1[1]} ${b[0]},${b[1]} Q${q2[0]},${q2[1]} ${c[0]},${c[1]}`;
  })();

  return (
    <div className="map-shell" ref={wrapRef} style={{ height }} onMouseLeave={() => { hide(); setHover(null); }}>
      {mounted && <svg
        ref={svgRef}
        className={dragging ? "dragging" : ""}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Peta floorplan AEON BSD dengan heatmap share aisle ${PERIODS[period].label}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          // mode pergerakan: klik dekat titik orang = pilih orang itu (titik bergerak, jadi pakai radius layar)
          if (!peopleMode || !onPersonPick || drag.current?.moved) return;
          const p = toSvg(e.clientX, e.clientY);
          const tol = Math.max(dotR * 2, 14 * pxScale());
          let best: Dot | null = null, bd = tol;
          for (const d of peopleDots) { const dd = Math.hypot(d.x - p.x, d.y - p.y); if (dd < bd) { bd = dd; best = d; } }
          if (best) { e.stopPropagation(); onPersonPick(best.id); }
          else if ((e.target as Element).tagName === "image") onPersonPick(null);
        }}
        onClick={(e) => {
          if ((e.target as Element).tagName === "image" && !drag.current?.moved) onSelect?.(null);
        }}
        style={{ cursor: mini ? "pointer" : undefined }}
      >
        <defs>
          <marker id="route-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#1e3a8a" />
          </marker>
          <pattern id="hatch" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="22" stroke="var(--map-unknown-stroke)" strokeWidth="5" />
          </pattern>
        </defs>
        <image className="fp-img" href="/floorplan-aeon-bsd.webp" x={0} y={0} width={G.width} height={G.height} />

        {/* Kasir */}
        {layers.checkout &&
          G.entrances.filter((e) => e.type === "checkout").map((e) => (
            <polygon key={e.name} className="checkout-shape" points={e.pts.map((p) => p.join(",")).join(" ")}>
              <title>{e.name}</title>
            </polygon>
          ))}

        {/* Hull aisle (heat) */}
        {sorted.map((a) => {
          const known = a.share != null;
          const cls = ["aisle-hull", known ? "" : "unknown", isDim(a.name) ? "dim" : "", hover === a.name ? "hover" : "", selected === a.name ? "selected" : ""].join(" ");
          const fill = !layers.heat ? "transparent" : known ? hc(a.share) : undefined;
          return (
            <polygon
              key={a.name}
              className={cls}
              points={a.hull.map((p) => p.join(",")).join(" ")}
              style={{
                fill,
                fillOpacity: known ? (peopleMode || dimHeat ? 0.16 : 0.62) : peopleMode || dimHeat ? 0.2 : undefined,
                stroke: known && layers.heat ? hc(a.share) : undefined,
              }}
              onMouseEnter={() => setHover(a.name)}
              onMouseMove={(e) => !drag.current?.moved && show(e, tooltipFor(a))}
              onMouseLeave={() => { setHover(null); hide(); }}
              onClick={(e) => {
                e.stopPropagation();
                if (drag.current?.moved) return;
                onSelect?.(selected === a.name && !mini ? null : a.name);
              }}
            />
          );
        })}

        {/* Rak (shelf) */}
        {layers.shelves &&
          aisleData.map((a) =>
            a.shelves.map((s, i) => (
              <rect key={a.name + i} className="aisle-shelf" x={s[0]} y={s[1]} width={Math.max(s[2], 6)} height={Math.max(s[3], 6)}
                rx={3}
                style={{
                  fill: a.share != null && layers.heat ? hc(a.share) : "var(--map-unknown-stroke)",
                  opacity: isDim(a.name) ? 0.2 : peopleMode || dimHeat ? 0.3 : a.share != null ? 0.95 : 0.6,
                }} />
            )),
          )}

        {/* Outline top-3 */}
        {layers.top3 &&
          TOP3.map((n) => {
            const a = G.aisles.find((x) => x.name === n)!;
            const pad = 26;
            const [x0, y0, x1, y1] = a.bbox;
            return <rect key={n} className="top3-ring" x={x0 - pad} y={y0 - pad} width={x1 - x0 + pad * 2} height={y1 - y0 + pad * 2} rx={18}
              style={{ opacity: isDim(n) ? 0.35 : 1 }} />;
          })}

        {/* Rute inspeksi */}
        {layers.route && <path className="route-path" d={routeD} markerEnd="url(#route-arrow)" />}

        {/* Pintu masuk */}
        {layers.entrances &&
          G.entrances.filter((e) => e.type === "entrance").map((e) => {
            const isSm = SUPERMARKET_ENTRANCES.includes(e.name);
            const [cx, cy] = polyCentroid(e.pts);
            const r = hourAvg != null && isSm ? 60 + (hourAvg / hourMax) * 130 : 70;
            return (
              <g key={e.name} style={{ opacity: isSm ? 1 : 0.45 }}>
                <polygon className="entrance-shape" points={e.pts.map((p) => p.join(",")).join(" ")}>
                  <title>{e.name}{isSm ? " — garis store IN" : " — pintu mall (konteks)"}</title>
                </polygon>
                {isSm && (
                  <circle key={`${hourIndex}-${period}`} className="entrance-pulse" cx={cx} cy={cy} r={r}
                    style={{ animationDuration: hourAvg != null ? `${2.4 - (hourAvg / hourMax) * 1.6}s` : undefined }} />
                )}
              </g>
            );
          })}

        {overlayImage && (
          <image href={overlayImage} x={0} y={0} width={G.width} height={G.height} pointerEvents="none" />
        )}

        {svgOverlay?.({ vbw: vb.w, moved: () => !!drag.current?.moved, show, hide })}

        {/* Orang (data posisi kamera) */}
        {peopleMode && (
          <g className="people-layer" pointerEvents="none">
            {peopleTrail.map((tr) => (
              <path key={"t" + tr.id} d={tr.d} fill="none" stroke={ACTION_COLOR[tr.a]} strokeWidth={dotR * 0.45}
                strokeLinejoin="round" strokeLinecap="round" opacity={journey ? 0.12 : 0.35} />
            ))}
            {peopleDots.map((d) => (
              <circle key={d.id} cx={d.x} cy={d.y} r={d.a ? dotR * 1.25 : dotR} fill={ACTION_COLOR[d.a]}
                stroke="var(--surface-1)" strokeWidth={dotR * 0.35} opacity={journey ? d.o * 0.3 : d.o} />
            ))}
          </g>
        )}
        {peopleMode && journey && (
          <g className="journey-layer" pointerEvents="none">
            <path d={journey.d} fill="none" stroke="var(--surface-1)" strokeWidth={dotR * 1.3} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
            <path d={journey.d} fill="none" stroke="var(--journey)" strokeWidth={dotR * 0.6} strokeLinejoin="round" strokeLinecap="round" />
            {journey.stops.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={dotR * 1.1} fill={ACTION_COLOR[p.a]} stroke="var(--surface-1)" strokeWidth={dotR * 0.3} />
            ))}
            <circle cx={journey.start[0]} cy={journey.start[1]} r={dotR * 1.5} fill="var(--surface-1)" stroke="var(--journey)" strokeWidth={dotR * 0.5} />
            <rect x={journey.end[0] - dotR * 1.3} y={journey.end[1] - dotR * 1.3} width={dotR * 2.6} height={dotR * 2.6} rx={dotR * 0.4}
              fill="var(--journey)" stroke="var(--surface-1)" strokeWidth={dotR * 0.3} />
            {journey.cur && (
              <>
                <circle className="journey-ping" cx={journey.cur[0]} cy={journey.cur[1]} r={dotR * 2.6} fill="none" stroke="var(--journey)" strokeWidth={dotR * 0.35} />
                <circle cx={journey.cur[0]} cy={journey.cur[1]} r={dotR * 1.4} fill="var(--journey)" stroke="var(--surface-1)" strokeWidth={dotR * 0.4} />
              </>
            )}
          </g>
        )}

        {/* Rak Mayora */}
        {layers.mayora && (
          <g className="mayora-layer">
            {MAYORA_SHELVES.filter((s) => !mayoraCategory || s.category === mayoraCategory).map((s) => {
              const sel = mayoraSelected === s.name;
              const st = mayoraStat(s, mayoraDate);
              const { label, id } = splitShelfName(s.name);
              return (
                <polygon key={s.name} points={s.poly.map((p) => p.join(",")).join(" ")}
                  className={`mayora-shelf ${sel ? "sel" : ""}`}
                  style={{ fill: mayoraFill?.[s.name] ?? MAYORA_RED, stroke: sel ? "var(--text-primary)" : "#fff", strokeWidth: sel ? Math.max(4, vb.w / 260) : Math.max(2, vb.w / 600) }}
                  onMouseMove={(e) => !drag.current?.moved && show(e, (
                    <>
                      <div className="fw-bold d-flex align-items-center gap-1">
                        <img src="/brand/mayora-logo.png" alt="" width={14} height={16} />{label}
                      </div>
                      <div className="text-body-secondary mb-1" style={{ fontSize: 11 }}>Rak #{id} · kategori Mayora: {s.category}</div>
                      <TipRow k="Pengunjung lewat" v={fmt(st.lewat)} />
                      <TipRow k="Browsing" color="#f47230" v={`${fmt(st.browsing)}${st.lewat ? ` (${pct((st.browsing / st.lewat) * 100, 0)})` : ""}`} />
                      <TipRow k="Glance" color="#2a78d6" v={`${fmt(st.glance)}${st.lewat ? ` (${pct((st.glance / st.lewat) * 100, 0)})` : ""}`} />
                      {st.durasi != null && <TipRow k="Median lama browsing" v={`${st.durasi.toLocaleString("id-ID")} dtk`} />}
                      {mayoraExtra?.(s.name)}
                      <div className="text-body-secondary mt-1" style={{ fontSize: 11 }}>
                        {new Date(mayoraDate + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" })} · ID pengunjung unik
                      </div>
                    </>
                  ))}
                  onMouseLeave={() => hide()}
                  onClick={(e) => { e.stopPropagation(); if (drag.current?.moved) return; onMayoraSelect?.(sel ? null : s.name); }}
                />
              );
            })}
          </g>
        )}

        {/* Badge rank */}
        {layers.badges && !peopleMode && !dimHeat &&
          aisleData
            .filter((a) => a.rank != null && a.share != null && a.rank <= 10)
            .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
            .map((a) => {
              const isTop = (a.rank ?? 99) <= 3;
              const bx = a.cx;
              const by = a.bbox[3] - a.bbox[1] < 80 ? a.bbox[1] - badgeR * 0.2 : a.cy;
              return (
                <g key={a.name} className="map-badge" style={{ opacity: isDim(a.name) ? 0.3 : 1 }}>
                  <circle cx={bx} cy={by} r={isTop ? badgeR * 1.15 : badgeR} fill={isTop ? "#1e3a8a" : "#374151"} />
                  <text x={bx} y={by + (isTop ? badgeR * 0.42 : badgeR * 0.36)} textAnchor="middle" fontSize={isTop ? badgeR * 1.15 : badgeR}>
                    {a.rank}
                  </text>
                </g>
              );
            })}

        {/* Label nama (hover/terpilih/top-3 di mode tur) */}
        {[...(hover ? [hover] : []), ...(selected && selected !== hover ? [selected] : []), ...(highlight ?? []).filter((h) => h !== hover && h !== selected)].map((n) => {
          const a = G.aisles.find((x) => x.name === n);
          if (!a) return null;
          const fs = Math.max(34, Math.min(64, vb.w / 30));
          return (
            <text key={"lbl" + n} className="map-label" x={a.cx} y={a.bbox[1] - fs * 0.7} textAnchor="middle" fontSize={fs}>
              {n}
            </text>
          );
        })}
      </svg>}

      {!mini && (
        <div className="map-controls">
          <button className="btn btn-sm" onClick={() => zoomBy(0.7)} aria-label="Perbesar" title="Perbesar (+)"><i className="bi bi-plus-lg" /></button>
          <button className="btn btn-sm" onClick={() => zoomBy(1 / 0.7)} aria-label="Perkecil" title="Perkecil (−)"><i className="bi bi-dash-lg" /></button>
          <button className="btn btn-sm" onClick={() => animateTo(PRESETS.aisles.vb)} aria-label="Reset tampilan" title="Reset tampilan (0)"><i className="bi bi-arrows-angle-contract" /></button>
        </div>
      )}

      {!mini && hourIndex != null && hourAvg != null && (
        <div className="map-hourbar">
          <div className="text-body-secondary" style={{ fontSize: 11 }}>Pengunjung masuk toko · {PERIODS[period].label} · rata-rata/hari</div>
          <div className="d-flex align-items-baseline gap-2">
            <span className="big">{fmt(Math.round(hourAvg))}</span>
            <span className="fw-semibold">{HOURS[hourIndex]} WIB</span>
          </div>
          <div className="mini-bar"><span style={{ width: `${(hourAvg / hourMax) * 100}%`, background: "#008a17" }} /></div>
          <div className="text-body-secondary mt-1" style={{ fontSize: 11 }}>Denyut pintu = traffic jam ini. Share aisle tetap agregat periode.</div>
        </div>
      )}

      {legendOverride && <div className="map-legend">{legendOverride}</div>}
      {peopleMode && !legendOverride && (
        <div className="map-legend">
          <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>1 titik = 1 pengunjung terdeteksi</div>
          <div className="d-flex flex-wrap gap-2">
            {ACTION_LABEL.map((l, i) => (
              <span key={l}><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: ACTION_COLOR[i], marginRight: 4, verticalAlign: -1 }} />{l}</span>
            ))}
          </div>
          <div className="mt-1" style={{ fontSize: 11 }}>Glance = melirik rak sambil jalan · Browsing = berhenti & melihat-lihat rak</div>
          {onPersonPick && <div className="mt-1 fw-semibold" style={{ fontSize: 11 }}><i className="bi bi-hand-index me-1" />Klik satu titik untuk melihat seluruh perjalanannya</div>}
        </div>
      )}
      {layers.heat && !mini && !peopleMode && !legendOverride && (
        <div className="map-legend">
          <div className="fw-semibold" style={{ color: "var(--text-primary)" }}>Share pengunjung aisle · {PERIODS[period].label}</div>
          <div style={{ fontSize: 11 }}>{rangeOf(range).label}</div>
          <div className="ramp">{HEAT_RAMP.map((c) => <span key={c} style={{ background: c }} />)}</div>
          <div className="d-flex justify-content-between"><span>{pct(hMin, 1)}</span><span>lebih ramai</span><span>{pct(hMax, 1)}</span></div>
          {!mini && (
            <div className="mt-1 d-flex flex-wrap gap-2">
              <span><span className="sw" style={{ display: "inline-block", width: 10, height: 10, background: "var(--map-unknown)", border: "1px solid var(--map-unknown-stroke)", marginRight: 4 }} />Tanpa data</span>
              <span><span style={{ display: "inline-block", width: 14, height: 0, borderTop: "2px dashed #1e3a8a", marginRight: 4, verticalAlign: 3 }} />Top 3</span>
              <span><span style={{ display: "inline-block", width: 10, height: 10, background: "rgba(0,138,23,.3)", border: "1px solid #008a17", marginRight: 4 }} />Pintu masuk</span>
            </div>
          )}
        </div>
      )}
      <Tooltip tip={tip} />
      {children}
    </div>
  );
}

