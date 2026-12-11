"use client";
import { useState } from "react";
import { ACTIVITY_WINDOWS, HOURS, PERIODS, type PeriodKey } from "@/data/insights";
import { fmt, hourlyAvgPerDay, hourlyShare, hourlyTotals, peakIndex, minIndex, pct } from "@/lib/metrics";
import { Tooltip, TipRow, useTooltip } from "../Tooltip";
import SegControl from "../SegControl";
import { useWidth } from "@/lib/useWidth";

export type HourMode = "avg" | "share" | "total";
const H = 320;
const M = { t: 24, r: 24, b: 40, l: 52 };

const SERIES = [
  { key: "weekday" as const, color: "var(--series-weekday)", wash: "var(--series-weekday-wash)" },
  { key: "weekend" as const, color: "var(--series-weekend)", wash: "var(--series-weekend-wash)" },
];

function values(p: "weekday" | "weekend", mode: HourMode) {
  return mode === "avg" ? hourlyAvgPerDay(p) : mode === "share" ? hourlyShare(p) : hourlyTotals(p);
}
const fmtV = (v: number, mode: HourMode) => (mode === "share" ? pct(v) : fmt(Math.round(v)));

export default function HourlyChart({
  period, showWindows: showWindowsInit = false, compact = false,
}: { period: PeriodKey; showWindows?: boolean; compact?: boolean }) {
  const [mode, setMode] = useState<HourMode>("avg");
  const [showWindows, setShowWindows] = useState(showWindowsInit);
  const [hover, setHover] = useState<number | null>(null);
  const { ref, tip, show, hide } = useTooltip();
  const W = useWidth(ref, 720);

  const data = SERIES.map((s) => ({ ...s, v: values(s.key, mode) }));
  const rawMax = Math.max(...data.flatMap((d) => d.v));
  const step = mode === "share" ? 2 : mode === "avg" ? 400 : 1000;
  const max = Math.ceil((rawMax * 1.08) / step) * step;
  const iw = W - M.l - M.r;
  const ih = H - M.t - M.b;
  const x = (i: number) => M.l + (iw / (HOURS.length - 1)) * i;
  const y = (v: number) => M.t + ih - (v / max) * ih;
  const ticks: number[] = [];
  for (let t = 0; t <= max; t += step) ticks.push(t);

  const activeKeys = period === "combined" ? ["weekday", "weekend"] : [period];
  const windowPeriod: "weekday" | "weekend" = period === "weekday" ? "weekday" : "weekend";
  const windows = ACTIVITY_WINDOWS.promoter[windowPeriod].map((h) => HOURS.indexOf(h as (typeof HOURS)[number]));
  const bandW = iw / (HOURS.length - 1);

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - svg.left) / svg.width) * W;
    const i = Math.max(0, Math.min(HOURS.length - 1, Math.round((px - M.l) / bandW)));
    setHover(i);
    show(e, (
      <>
        <div className="tt-title">{HOURS[i].replace("–", ":00–")}:00 WIB</div>
        {data.map((d) => (
          <TipRow key={d.key} k={PERIODS[d.key].label} v={fmtV(d.v[i], mode)} color={d.color} />
        ))}
        <div className="mt-1 text-body-secondary" style={{ fontSize: 11 }}>
          {mode === "avg" ? "Rata-rata store IN per hari" : mode === "share" ? "% dari store IN periode" : "Total store IN periode"}
        </div>
      </>
    ));
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <SegControl label="Satuan" value={mode} onChange={setMode}
          options={[{ value: "avg", label: "Rata-rata / hari" }, { value: "share", label: "% periode" }, { value: "total", label: "Total" }]} />
        <div className="form-check form-switch ms-sm-2 mb-0">
          <input className="form-check-input" type="checkbox" id={`win-${compact}`} checked={showWindows}
            onChange={(e) => setShowWindows(e.target.checked)} />
          <label className="form-check-label small" htmlFor={`win-${compact}`}>
            Jendela promotor ({PERIODS[windowPeriod].label})
          </label>
        </div>
        <div className="legend ms-auto">
          {SERIES.map((s) => (
            <span key={s.key}><span className="sw line" style={{ background: s.color }} />{PERIODS[s.key].label}</span>
          ))}
        </div>
      </div>
      <div className="viz" ref={ref} onMouseLeave={() => { hide(); setHover(null); }}>
        <svg viewBox={`0 0 ${W} ${compact ? H - 20 : H}`} role="img" aria-label="Store IN per jam, Mon–Thu vs Fri–Sun">
          {showWindows && windows.map((i) => (
            <rect key={i} x={x(i) - bandW / 2} y={M.t} width={bandW} height={ih}
              fill={windowPeriod === "weekday" ? "var(--series-weekday-wash)" : "var(--series-weekend-wash)"} />
          ))}
          {ticks.map((t) => (
            <g key={t} className="tick">
              <line className="gridline" x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} />
              <text x={M.l - 8} y={y(t) + 4} textAnchor="end">
                {mode === "share" ? `${t}%` : t >= 1000 ? `${(t / 1000).toLocaleString("id-ID")}K` : t}
              </text>
            </g>
          ))}
          <line className="baseline" x1={M.l} x2={W - M.r} y1={M.t + ih} y2={M.t + ih} />
          {HOURS.map((h, i) => (
            <text key={h} className="axis-label" x={x(i)} y={H - M.b + 18} textAnchor="middle"
              style={{ fontSize: 11, fontWeight: hover === i ? 700 : 400 }}>
              {h.split("–")[0]}
            </text>
          ))}
          <text className="axis-label" x={W - M.r} y={H - M.b + 34} textAnchor="end" style={{ fontSize: 11 }}>jam (WIB)</text>

          {data.map((d) => {
            const dim = !activeKeys.includes(d.key);
            const pts = d.v.map((v, i) => `${x(i)},${y(v)}`).join(" ");
            const area = `M${x(0)},${M.t + ih} L${d.v.map((v, i) => `${x(i)},${y(v)}`).join(" L")} L${x(HOURS.length - 1)},${M.t + ih} Z`;
            const pk = peakIndex(d.v);
            const lo = minIndex(d.v);
            return (
              <g key={d.key} className={`mark ${dim ? "dim" : ""}`}>
                <path d={area} fill={d.wash} />
                <polyline points={pts} fill="none" stroke={d.color} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
                {/* puncak */}
                <circle cx={x(pk)} cy={y(d.v[pk])} r={5} fill={d.color} stroke="var(--surface-1)" strokeWidth={2} />
                <text className="value-label" x={x(pk)} y={y(d.v[pk]) - 10} textAnchor="middle">
                  {fmtV(d.v[pk], mode)}
                </text>
                {/* titik tersepi */}
                <circle cx={x(lo)} cy={y(d.v[lo])} r={4} fill="var(--surface-1)" stroke={d.color} strokeWidth={2} />
                {/* puncak kedua Fri–Sun 16–17 */}
                {d.key === "weekend" && (
                  <>
                    <circle cx={x(8)} cy={y(d.v[8])} r={4.5} fill={d.color} stroke="var(--surface-1)" strokeWidth={2} />
                    <text className="value-label muted" x={x(8)} y={y(d.v[8]) - 10} textAnchor="middle">puncak sore</text>
                  </>
                )}
              </g>
            );
          })}
          {hover != null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={M.t + ih} stroke="var(--text-secondary)" strokeWidth={1} />
              {data.map((d) => (
                <circle key={d.key} cx={x(hover)} cy={y(d.v[hover])} r={5} fill={d.color} stroke="var(--surface-1)" strokeWidth={2} />
              ))}
            </g>
          )}
          <rect className="hit" x={M.l - bandW / 2} y={M.t} width={iw + bandW} height={ih} onMouseMove={onMove} />
        </svg>
        <Tooltip tip={tip} />
      </div>
    </div>
  );
}
