"use client";
import { HOURS, type DayRow } from "@/data/insights";
import { fmt, pct } from "@/lib/metrics";
import { Tooltip, TipRow, useTooltip } from "../Tooltip";
import { useWidth } from "@/lib/useWidth";

/** Kolom per jam untuk satu hari (dipakai di panel detail hari). */
export default function DayHourColumns({ day }: { day: DayRow }) {
  const { ref, tip, show, hide } = useTooltip();
  const W = useWidth(ref, 420, 240), H = 190, M = { t: 18, r: 6, b: 24, l: 6 };
  const max = Math.max(...day.hourly);
  const iw = W - M.l - M.r, ih = H - M.t - M.b;
  const band = iw / HOURS.length;
  const bw = Math.min(20, band - 4);
  const color = day.period === "weekday" ? "var(--series-weekday)" : "var(--series-weekend)";
  return (
    <div className="viz" ref={ref} onMouseLeave={hide}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Store IN per jam, ${day.hari} ${day.date}`}>
        {day.hourly.map((v, i) => {
          const h = (v / max) * ih;
          const x = M.l + band * i + (band - bw) / 2;
          const top = M.t + ih - h;
          const isPeak = v === max;
          const r = 3;
          return (
            <g key={i}>
              <path className="mark" fill={color} opacity={isPeak ? 1 : 0.55}
                d={`M${x},${M.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${M.t + ih} Z`} />
              {isPeak && <text className="value-label" x={x + bw / 2} y={top - 5} textAnchor="middle">{fmt(v)}</text>}
              {i % 2 === 0 && <text className="axis-label" x={x + bw / 2} y={H - 6} textAnchor="middle" style={{ fontSize: 11 }}>{HOURS[i].split("–")[0]}</text>}
              <rect className="hit" x={M.l + band * i} y={M.t} width={band} height={ih}
                onMouseMove={(e) => show(e, (
                  <>
                    <div className="tt-title">{HOURS[i]} WIB</div>
                    <TipRow k="Store IN" v={fmt(v)} color={color} />
                    <TipRow k="% hari ini" v={pct((v / day.total) * 100)} />
                  </>
                ))} />
            </g>
          );
        })}
        <line className="baseline" x1={M.l} x2={W - M.r} y1={M.t + ih} y2={M.t + ih} />
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}
