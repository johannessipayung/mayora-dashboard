"use client";
import { AISLES, PERIODS, type PeriodKey } from "@/data/insights";
import { fmt, pct } from "@/lib/metrics";
import { Tooltip, TipRow, useTooltip } from "../Tooltip";
import { useWidth } from "@/lib/useWidth";

const ROW = 34;
const M = { t: 30, r: 70, b: 30, l: 210 };

const BUSIER: Record<string, string> = {
  Weekdays: "Lebih ramai Mon–Thu",
  Weekend: "Lebih ramai Fri–Sun",
  "About the same": "Kurang lebih sama",
};

export default function AisleDumbbell({
  period, selected, onSelect,
}: { period: PeriodKey; selected?: string | null; onSelect?: (name: string) => void }) {
  const { ref, tip, show, hide } = useTooltip();
  const W = useWidth(ref, 720, 480);
  const rows = AISLES.filter((a) => a.rank <= 10);
  const H = M.t + rows.length * ROW + M.b;
  const max = 14;
  const x = (v: number) => M.l + (v / max) * (W - M.l - M.r);
  const ticks = [0, 2, 4, 6, 8, 10, 12];

  return (
    <div className="viz" ref={ref} onMouseLeave={hide}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Share aisle top 10, Mon–Thu vs Fri–Sun">
        {ticks.map((t) => (
          <g key={t} className="tick">
            <line className="gridline" x1={x(t)} x2={x(t)} y1={M.t - 6} y2={H - M.b} />
            <text x={x(t)} y={M.t - 12} textAnchor="middle">{t}%</text>
          </g>
        ))}
        {rows.map((a, i) => {
          const cy = M.t + i * ROW + ROW / 2;
          const wd = a.weekday.share!;
          const we = a.weekend.share!;
          const dim = selected && selected !== a.name;
          const showWd = period !== "weekend";
          const showWe = period !== "weekday";
          const valueShown = period === "combined" ? a.combined.share : a[period].share!;
          return (
            <g key={a.name} className={`mark ${dim ? "dim" : ""}`}>
              <text className="axis-label" x={M.l - 12} y={cy + 4} textAnchor="end"
                style={{ fill: "var(--text-primary)", fontSize: 13, fontWeight: a.rank <= 3 ? 700 : 400 }}>
                {a.name}
              </text>
              <text className="axis-label" x={14} y={cy + 4} style={{ fontWeight: 700 }}>#{a.rank}</text>
              {period === "combined" ? (
                <>
                  <line x1={x(Math.min(wd, we))} x2={x(Math.max(wd, we))} y1={cy} y2={cy} stroke="var(--axis)" strokeWidth={3} strokeLinecap="round" />
                  <line x1={x(a.combined.share)} x2={x(a.combined.share)} y1={cy - 9} y2={cy + 9} stroke="var(--text-primary)" strokeWidth={2} />
                </>
              ) : (
                <rect x={x(0)} y={cy - 6} width={x(valueShown) - x(0)} height={12} rx={4}
                  fill={period === "weekday" ? "var(--series-weekday)" : "var(--series-weekend)"} opacity={0.22} />
              )}
              {showWd && <circle cx={x(wd)} cy={cy} r={6} fill="var(--series-weekday)" stroke="var(--surface-1)" strokeWidth={2} />}
              {showWe && <circle cx={x(we)} cy={cy} r={6} fill="var(--series-weekend)" stroke="var(--surface-1)" strokeWidth={2} />}
              <text className="value-label" x={W - M.r + 10} y={cy + 4}>{pct(valueShown, 2)}</text>
              <rect className="hit" x={0} y={cy - ROW / 2} width={W} height={ROW}
                onClick={() => onSelect?.(a.name)}
                onMouseMove={(e) => show(e, (
                  <>
                    <div className="tt-title">#{a.rank} {a.name}</div>
                    <TipRow k="Gabungan" v={`${pct(a.combined.share, 2)} · ${fmt(a.combined.count!)}`} />
                    <TipRow k={`Mon–Thu (#${a.weekday.rank})`} v={`${pct(wd, 2)} · ${fmt(a.weekday.count!)}`} color="var(--series-weekday)" />
                    <TipRow k={`Fri–Sun (#${a.weekend.rank})`} v={`${pct(we, 2)} · ${fmt(a.weekend.count!)}`} color="var(--series-weekend)" />
                    <div className="mt-1 fw-semibold" style={{ fontSize: 12 }}>{BUSIER[a.busierOn!]}</div>
                    {onSelect && <div className="text-body-secondary" style={{ fontSize: 11 }}>Klik untuk melihat di peta</div>}
                  </>
                ))} />
            </g>
          );
        })}
        <text className="axis-label" x={W - M.r + 10} y={M.t - 12} style={{ fontSize: 11 }}>{PERIODS[period].label}</text>
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}
