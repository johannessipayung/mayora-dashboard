"use client";
import { useState } from "react";
import { ACTIVITY_WINDOWS, DAYS, HOURS, PERIODS, type PeriodKey } from "@/data/insights";
import { fmt, pct } from "@/lib/metrics";
import { Tooltip, TipRow, useTooltip } from "../Tooltip";
import SegControl from "../SegControl";

type Mode = "day" | "abs";
const STEPS = 7;

export default function DayHourHeatmap({
  period, selected, onSelect, showReco: showRecoInit = false, allowRecoToggle = true,
}: {
  period: PeriodKey; selected?: string | null; onSelect?: (k: string) => void;
  showReco?: boolean; allowRecoToggle?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("day");
  const [showReco, setShowReco] = useState(showRecoInit);
  const [order, setOrder] = useState<"cal" | "week">("cal");
  const { ref, tip, show, hide } = useTooltip();

  const globalMax = Math.max(...DAYS.flatMap((d) => d.hourly));
  const dayMaxShare = Math.max(...DAYS.flatMap((d) => d.hourly.map((v) => v / d.total)));
  const rows = order === "cal" ? DAYS : [...DAYS.filter((d) => d.period === "weekday"), ...DAYS.filter((d) => d.period === "weekend")];

  const stepOf = (v: number, d: (typeof DAYS)[number]) => {
    const t = mode === "day" ? v / d.total / dayMaxShare : v / globalMax;
    return Math.max(1, Math.min(STEPS, Math.ceil(t * STEPS)));
  };

  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
        <SegControl label="Skala warna" value={mode} onChange={setMode}
          options={[{ value: "day", label: "% dari hari itu" }, { value: "abs", label: "Jumlah absolut" }]} />
        <SegControl label="Urutan" value={order} onChange={setOrder}
          options={[{ value: "cal", label: "Kalender" }, { value: "week", label: "Kelompok periode" }]} />
        {allowRecoToggle && (
          <div className="form-check form-switch mb-0 ms-sm-2">
            <input className="form-check-input" type="checkbox" id="reco-hm" checked={showReco} onChange={(e) => setShowReco(e.target.checked)} />
            <label className="form-check-label small" htmlFor="reco-hm">Tandai jam shift promotor yang direkomendasikan</label>
          </div>
        )}
      </div>
      <div className="viz" ref={ref} onMouseLeave={hide}>
        <div style={{ overflowX: "auto", paddingBottom: 2 }}>
        <div className="heat-grid" style={{ gridTemplateColumns: `92px repeat(${HOURS.length}, minmax(40px, 1fr)) 70px`, minWidth: 760 }}>
          <div />
          {HOURS.map((h) => <div key={h} className="hg-head">{h.split("–")[0]}</div>)}
          <div className="hg-head text-start ps-2">Total</div>
          {rows.map((d) => {
            const dim = (period !== "combined" && d.period !== period);
            const peakV = Math.max(...d.hourly);
            const reco = ACTIVITY_WINDOWS.perDayPeak[d.key] ?? [];
            return (
              <div key={d.key} style={{ display: "contents" }}>
                <div className={`hg-row ${selected === d.key ? "active" : ""}`} onClick={() => onSelect?.(d.key)} style={{ opacity: dim ? 0.4 : 1 }}>
                  <span><span className={`period-dot ${d.period}`} />{d.dow}</span>
                  <small>{d.date}</small>
                </div>
                {d.hourly.map((v, i) => {
                  const step = stepOf(v, d);
                  const isPeak = v === peakV;
                  const isReco = showReco && reco.includes(HOURS[i]);
                  return (
                    <div key={i} data-step={step}
                      className={`hg-cell ${isPeak ? "peak" : ""} ${isReco ? "reco" : ""}`}
                      style={{ background: `var(--seq-${step})`, opacity: dim ? 0.3 : selected && selected !== d.key ? 0.55 : 1 }}
                      onClick={() => onSelect?.(d.key)}
                      onMouseMove={(e) => show(e, (
                        <>
                          <div className="tt-title">{d.hari} {d.date} · {HOURS[i]}</div>
                          <TipRow k="Store IN" v={fmt(v)} />
                          <TipRow k="% dari hari itu" v={pct((v / d.total) * 100)} />
                          <TipRow k="Jam puncak hari ini" v={d.peakHour} />
                          {isPeak && <div className="mt-1 fw-semibold">★ Puncak hari ini</div>}
                          {isReco && <div className="mt-1" style={{ fontSize: 11 }}>Jam shift promotor yang direkomendasikan</div>}
                          <div className="text-body-secondary" style={{ fontSize: 11 }}>{PERIODS[d.period].label}</div>
                        </>
                      ))}>
                      {v >= 1000 ? (v / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "K" : v}
                    </div>
                  );
                })}
                <div className="hg-total" style={{ opacity: dim ? 0.4 : 1 }}>{fmt(d.total)}</div>
              </div>
            );
          })}
        </div>
        </div>
        <Tooltip tip={tip} />
      </div>
      <div className="d-flex flex-wrap gap-3 mt-2 align-items-center">
        <div className="heat-scale">
          <span>{mode === "day" ? "% hari lebih rendah" : "Lebih sepi"}</span>
          <span className="ramp">{Array.from({ length: STEPS }, (_, i) => <span key={i} style={{ background: `var(--seq-${i + 1})` }} />)}</span>
          <span>{mode === "day" ? "lebih tinggi" : "lebih ramai"}</span>
        </div>
        <span className="legend"><span><span className="sw" style={{ boxShadow: "inset 0 0 0 2px var(--text-primary)" }} />Puncak hari itu</span></span>
        {showReco && <span className="legend"><span><span className="sw line" style={{ background: "var(--series-weekend)" }} />Shift promotor</span></span>}
      </div>
    </div>
  );
}
