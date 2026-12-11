"use client";
import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import KeyAction from "@/components/KeyAction";
import HourlyChart from "@/components/charts/HourlyChart";
import DayHourHeatmap from "@/components/charts/DayHourHeatmap";
import { DAYS, HOURS, PERIODS, SLIDE_INSIGHTS } from "@/data/insights";
import { fmt, hourlyShare, hourlyTotals, minIndex, pct, periodTotal } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";

function PeriodCard({ p }: { p: "weekday" | "weekend" }) {
  const tot = hourlyTotals(p);
  const sh = hourlyShare(p);
  const n = PERIODS[p].nDays;
  const lo = minIndex(tot);
  const i2021 = HOURS.indexOf("20–21");
  const block = p === "weekday" ? [HOURS.indexOf("19–20"), i2021] : [HOURS.indexOf("16–17"), i2021];
  const blockShare = block.reduce((s, i) => s + sh[i], 0);
  const color = p === "weekday" ? "var(--series-weekday)" : "var(--series-weekend)";
  return (
    <div className="card h-100" style={{ borderTop: `3px solid ${color}` }}>
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h3 className="card-title mb-0"><span className={`period-dot ${p}`} />{PERIODS[p].label}</h3>
          <span className="chip">{fmt(periodTotal(p))} IN · {n} hari</span>
        </div>
        <div className="row g-2 text-center">
          <div className="col-4">
            <div className="small text-body-secondary">{p === "weekday" ? "19–21 memegang" : "16–17 + 20–21"}</div>
            <div className="fs-4 fw-bold">{pct(blockShare)}</div>
          </div>
          <div className="col-4">
            <div className="small text-body-secondary">Rata-rata di puncak 20–21</div>
            <div className="fs-4 fw-bold">{fmt(Math.round(tot[i2021] / n))}</div>
          </div>
          <div className="col-4">
            <div className="small text-body-secondary">Jam tersepi</div>
            <div className="fs-4 fw-bold">{HOURS[lo]}</div>
          </div>
        </div>
        <div className="small text-body-secondary mt-2">
          Restock sebelum <strong className="text-body">{p === "weekday" ? "13:00" : "12:00"}</strong>, sebelum traffic siang menanjak.
          {p === "weekend" && <> Puncak sore 16–17 = {pct(sh[HOURS.indexOf("16–17")])}.</>}
        </div>
      </div>
    </div>
  );
}

export default function PeakHoursPage() {
  const { period } = usePeriod();
  const [day, setDay] = useState<string | null>(null);
  const hourly = SLIDE_INSIGHTS.find((s) => s.id === "hourly")!;
  const dayhour = SLIDE_INSIGHTS.find((s) => s.id === "dayhour")!;
  const sel = DAYS.find((d) => d.key === day);

  return (
    <>
      <PageHeader title="Jam Sibuk" sub={hourly.headline} crumb="Jam Sibuk" />
      <div className="app-content">
        <div className="container-fluid">
          <div className="row g-3">
            <div className="col-md-6"><PeriodCard p="weekday" /></div>
            <div className="col-md-6"><PeriodCard p="weekend" /></div>

            <div className="col-12">
              <div className="card">
                <div className="card-header border-0 pb-0">
                  <h3 className="card-title mb-0">Profil store IN per jam · Mon–Thu vs Fri–Sun</h3>
                  <div className="card-subtitle-sm">Titik penuh = jam puncak · titik kosong = jam tersepi · aktifkan “Jendela promotor” untuk melihat rekomendasi shift</div>
                </div>
                <div className="card-body">
                  <HourlyChart period={period} />
                  <div className="mt-3"><KeyAction label="Key action taken">{hourly.action}</KeyAction></div>
                </div>
              </div>
            </div>

            <div className="col-12">
              <div className="card">
                <div className="card-header border-0 pb-0">
                  <div className="d-flex flex-wrap justify-content-between gap-2">
                    <div>
                      <h3 className="card-title mb-0">{dayhour.headline}</h3>
                      <div className="card-subtitle-sm">Store IN per jam per hari · warna lebih pekat = % traffic hari itu lebih tinggi · kotak bergaris = puncak hari itu · klik baris untuk fokus</div>
                    </div>
                    {sel && (
                      <button className="btn btn-sm btn-outline-secondary align-self-start" onClick={() => setDay(null)}>
                        <i className="bi bi-x-lg" /> {sel.hari}
                      </button>
                    )}
                  </div>
                </div>
                <div className="card-body">
                  <DayHourHeatmap period={period} selected={day} onSelect={(k) => setDay(day === k ? null : k)} />
                  {sel && (
                    <div className="alert alert-light border mt-3 mb-0 small">
                      <strong>{sel.hari}, {sel.date}</strong> — {fmt(sel.total)} IN, puncak di <strong>{sel.peakHour}</strong>
                      {" "}({pct((Math.max(...sel.hourly) / sel.total) * 100)} dari hari itu).
                      {sel.key === "sun" && " Minggu memuncak lebih awal (siang–sore), jadi shift promotor 14:00–17:00."}
                      {sel.key === "mon" && " Senin memuncak 19–20, jadi shift promotor 19:00–21:00."}
                    </div>
                  )}
                  <div className="mt-3"><KeyAction label="Key action taken">{dayhour.action}</KeyAction></div>
                </div>
              </div>
            </div>
          </div>
          <p className="source-note mt-3 mb-0">Store IN crossing per jam (WIB): jumlah dan % dari IN periode. Slide 4–5.</p>
        </div>
      </div>
    </>
  );
}
