"use client";
import { DAYS, PERIODS, REPORT, type PeriodKey } from "@/data/insights";
import { WEEKDAY_AVG, fmt, pct } from "@/lib/metrics";
import { Tooltip, TipRow, useTooltip } from "../Tooltip";
import { useWidth } from "@/lib/useWidth";

const H = 300;
const M = { t: 26, r: 92, b: 44, l: 48 };
const BAR = 34;

function niceMax(v: number) {
  const step = 5000;
  return Math.ceil(v / step) * step;
}

export default function DailyBarChart({
  period, selected, onSelect,
}: { period: PeriodKey; selected?: string | null; onSelect?: (key: string) => void }) {
  const { ref, tip, show, hide } = useTooltip();
  const W = useWidth(ref, 640);
  const max = niceMax(Math.max(...DAYS.map((d) => d.total)));
  const iw = W - M.l - M.r;
  const ih = H - M.t - M.b;
  const band = iw / DAYS.length;
  const y = (v: number) => M.t + ih - (v / max) * ih;
  const ticks = [0, 5000, 10000, 15000, 20000].filter((t) => t <= max);
  const refY = y(WEEKDAY_AVG);

  return (
    <div className="viz" ref={ref} onMouseLeave={hide}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label="Store IN harian 10–16 Nov 2026, diwarnai Mon–Thu dan Fri–Sun">
        {ticks.map((t) => (
          <g key={t} className="tick">
            <line className="gridline" x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} />
            <text x={M.l - 8} y={y(t) + 4} textAnchor="end">{t === 0 ? "0" : `${t / 1000}K`}</text>
          </g>
        ))}
        {DAYS.map((d, i) => {
          const cx = M.l + band * i + band / 2;
          const h = (d.total / max) * ih;
          const top = M.t + ih - h;
          const color = d.period === "weekday" ? "var(--series-weekday)" : "var(--series-weekend)";
          const dim = (period !== "combined" && d.period !== period) || (selected && selected !== d.key);
          const r = 4;
          const x0 = cx - BAR / 2;
          const path = `M${x0},${M.t + ih} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + BAR - r} Q${x0 + BAR},${top} ${x0 + BAR},${top + r} V${M.t + ih} Z`;
          return (
            <g key={d.key}>
              <path d={path} fill={color} className={`mark ${dim ? "dim" : ""}`} />
              <text className="value-label" x={cx} y={top - 7} textAnchor="middle">{fmt(d.total)}</text>
              <text className="axis-label" x={cx} y={H - M.b + 18} textAnchor="middle"
                style={{ fontWeight: selected === d.key ? 700 : 400, fill: selected === d.key ? "var(--text-primary)" : undefined }}>
                {d.dow}
              </text>
              <text className="axis-label" x={cx} y={H - M.b + 33} textAnchor="middle" style={{ fontSize: 11 }}>{d.date}</text>
              <rect className="hit" x={M.l + band * i} y={M.t - 20} width={band} height={ih + 20 + M.b}
                onMouseMove={(e) => show(e, (
                  <>
                    <div className="tt-title">{d.hari}, {d.date}</div>
                    <TipRow k="Store IN" v={fmt(d.total)} color={color} />
                    <TipRow k="% dari 7 hari" v={pct((d.total / REPORT.storeInTotal) * 100)} />
                    <TipRow k="vs rata-rata Mon–Thu" v={`${d.total >= WEEKDAY_AVG ? "+" : ""}${pct((d.total / WEEKDAY_AVG - 1) * 100, 0)}`} />
                    <TipRow k="Jam puncak" v={d.peakHour} />
                    <div className="mt-1 text-body-secondary" style={{ fontSize: 11 }}>{PERIODS[d.period].label} · klik untuk detail</div>
                  </>
                ))}
                onClick={() => onSelect?.(d.key)} />
            </g>
          );
        })}
        <line className="baseline" x1={M.l} x2={W - M.r} y1={M.t + ih} y2={M.t + ih} />
        <line className="ref-line" x1={M.l} x2={W - M.r} y1={refY} y2={refY} pointerEvents="none" />
        <text className="ref-text" x={W - M.r + 6} y={refY - 3}>Rata-rata</text>
        <text className="ref-text" x={W - M.r + 6} y={refY + 11}>Mon–Thu {fmt(Math.round(WEEKDAY_AVG))}</text>
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}
