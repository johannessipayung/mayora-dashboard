"use client";
import { Tooltip, TipRow, useTooltip } from "./Tooltip";

export type Seg = { label: string; value: number; color: string; note?: string; ink?: string };

/** Bar tersegmen 100% dengan celah 2px dan label di dalam bila muat. */
export default function SplitBar({ segs, height = 34, unit = "%" }: { segs: Seg[]; height?: number; unit?: string }) {
  const { ref, tip, show, hide } = useTooltip();
  const total = segs.reduce((s, x) => s + x.value, 0);
  return (
    <div className="viz" ref={ref} onMouseLeave={hide}>
      <div className="d-flex" style={{ gap: 2, height }}>
        {segs.map((s, i) => {
          const w = (s.value / total) * 100;
          return (
            <div key={s.label}
              style={{
                width: `${w}%`, background: s.color, color: s.ink ?? "#fff", fontWeight: 600, fontSize: 13,
                borderRadius: i === 0 ? "4px 0 0 4px" : i === segs.length - 1 ? "0 4px 4px 0" : 0,
                display: "flex", alignItems: "center", paddingLeft: 10, whiteSpace: "nowrap", overflow: "visible", cursor: "default",
              }}
              onMouseMove={(e) => show(e, (
                <>
                  <div className="tt-title">{s.label}</div>
                  <TipRow k="Porsi" v={`${w.toLocaleString("id-ID", { maximumFractionDigits: 1 })}${unit}`} color={s.color} />
                  {s.note && <div className="text-body-secondary" style={{ fontSize: 11 }}>{s.note}</div>}
                </>
              ))}>
              {w >= 14 ? `${s.label} · ${w.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : ""}
            </div>
          );
        })}
      </div>
      <Tooltip tip={tip} />
    </div>
  );
}
