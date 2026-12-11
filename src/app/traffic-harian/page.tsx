"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import KeyAction from "@/components/KeyAction";
import StatTile from "@/components/StatTile";
import SplitBar from "@/components/SplitBar";
import DailyBarChart from "@/components/charts/DailyBarChart";
import DayHourColumns from "@/components/charts/DayHourColumns";
import { DAYS, PERIODS, REPORT, SLIDE_INSIGHTS } from "@/data/insights";
import { FRI_VS_WEEKDAY, WEEKDAY_AVG, WEEKDAY_TOTAL, WEEKEND_SHARE, WEEKEND_TOTAL, fmt, pct } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";

function DailyInner() {
  const { period } = usePeriod();
  const params = useSearchParams();
  const [day, setDay] = useState<string>("sun");
  const [view, setView] = useState<"chart" | "table">("chart");
  useEffect(() => {
    const d = params.get("day");
    if (d && DAYS.some((x) => x.key === d)) setDay(d);
  }, [params]);
  const d = DAYS.find((x) => x.key === day)!;
  const ins = SLIDE_INSIGHTS.find((s) => s.id === "daily")!;
  const peakIdx = d.hourly.indexOf(Math.max(...d.hourly));
  const satSunAvg = (DAYS.find((x) => x.key === "sat")!.total + DAYS.find((x) => x.key === "sun")!.total) / 2;

  return (
    <>
      <PageHeader title="Traffic Harian" sub={ins.headline} crumb="Traffic Harian" />
      <div className="app-content">
        <div className="container-fluid">
          <div className="row g-3 mb-3">
            <div className="col-6 col-xl-3">
              <StatTile label="Porsi Fri–Sun" value={pct(WEEKEND_SHARE)} tone="orange" icon="bi-pie-chart"
                note={`${fmt(WEEKEND_TOTAL)} dari ${fmt(REPORT.storeInTotal)} IN`} />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Jumat vs rata-rata Mon–Thu" value={`+${Math.round(FRI_VS_WEEKDAY)}%`} tone="blue" icon="bi-graph-up-arrow"
                note={`11.943 vs ${fmt(Math.round(WEEKDAY_AVG))} IN`} />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Sabtu–Minggu vs hari Mon–Thu" value={`${(satSunAvg / WEEKDAY_AVG).toLocaleString("id-ID", { maximumFractionDigits: 1 })}x`}
                tone="red" icon="bi-calendar2-heart" note="Sabtu & Minggu ±2x hari kerja" />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Rata-rata store IN / hari" value={fmt(REPORT.storeInAvgPerDay)} tone="green" icon="bi-door-open"
                note={`Total ${fmt(REPORT.storeInTotal)} IN · 7 hari`} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-body py-3">
              <div className="d-flex justify-content-between small text-body-secondary mb-1">
                <span>Komposisi store IN minggu ini</span><span>{fmt(REPORT.storeInTotal)} IN</span>
              </div>
              <SplitBar segs={[
                { label: "Mon–Thu (4 hari)", value: WEEKDAY_TOTAL, color: "var(--series-weekday)", note: `${fmt(WEEKDAY_TOTAL)} IN · 10–12 & 16 Nov` },
                { label: "Fri–Sun (3 hari)", value: WEEKEND_TOTAL, color: "var(--series-weekend)", ink: "#191919", note: `${fmt(WEEKEND_TOTAL)} IN · 13–15 Nov` },
              ]} />
            </div>
          </div>

          <div className="row g-3">
            <div className="col-lg-8">
              <div className="card h-100">
                <div className="card-header border-0 pb-0 d-flex flex-wrap justify-content-between align-items-start gap-2">
                  <div>
                    <h3 className="card-title mb-0">Store IN harian & % dari 7 hari</h3>
                    <div className="card-subtitle-sm">Klik batang untuk melihat profil per jam hari itu · filter periode di header</div>
                  </div>
                  <div className="btn-group seg-control" role="group" aria-label="Tampilan">
                    <button className={`btn ${view === "chart" ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => setView("chart")}><i className="bi bi-bar-chart" /> Grafik</button>
                    <button className={`btn ${view === "table" ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => setView("table")}><i className="bi bi-table" /> Tabel</button>
                  </div>
                </div>
                <div className="card-body">
                  <div className="legend mb-2">
                    <span><span className="sw" style={{ background: "var(--series-weekday)" }} />Mon–Thu</span>
                    <span><span className="sw" style={{ background: "var(--series-weekend)" }} />Fri–Sun</span>
                    <span><span className="sw dash" />Rata-rata Mon–Thu</span>
                  </div>
                  {view === "chart" ? (
                    <DailyBarChart period={period} selected={day} onSelect={setDay} />
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm table-hover table-viz mb-0">
                        <thead><tr><th>Hari</th><th>Periode</th><th className="text-end">Store IN</th><th className="text-end">% 7 hari</th><th className="text-end">vs avg Mon–Thu</th><th>Jam puncak</th></tr></thead>
                        <tbody>
                          {DAYS.map((x) => (
                            <tr key={x.key} className={x.key === day ? "table-active" : ""} onClick={() => setDay(x.key)} style={{ cursor: "pointer" }}>
                              <td>{x.hari}, {x.date}</td>
                              <td><span className={`period-dot ${x.period}`} />{PERIODS[x.period].label}</td>
                              <td className="text-end fw-semibold">{fmt(x.total)}</td>
                              <td className="text-end">{pct((x.total / REPORT.storeInTotal) * 100)}</td>
                              <td className="text-end">{x.total >= WEEKDAY_AVG ? "+" : ""}{pct((x.total / WEEKDAY_AVG - 1) * 100, 0)}</td>
                              <td>{x.peakHour}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="col-lg-4">
              <div className="card h-100">
                <div className="card-header border-0 pb-0">
                  <div className="d-flex justify-content-between align-items-center">
                    <h3 className="card-title mb-0"><span className={`period-dot ${d.period}`} />{d.hari}, {d.date}</h3>
                    <span className="chip">{PERIODS[d.period].label}</span>
                  </div>
                  <div className="d-flex gap-1 mt-2 flex-wrap">
                    {DAYS.map((x) => (
                      <button key={x.key} className={`btn btn-sm ${x.key === day ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setDay(x.key)} style={{ fontSize: 12, padding: "1px 8px" }}>
                        {x.dow}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="card-body">
                  <div className="row text-center g-2 mb-2">
                    <div className="col-4"><div className="small text-body-secondary">Store IN</div><div className="fs-5 fw-bold">{fmt(d.total)}</div></div>
                    <div className="col-4"><div className="small text-body-secondary">% minggu</div><div className="fs-5 fw-bold">{pct((d.total / REPORT.storeInTotal) * 100)}</div></div>
                    <div className="col-4"><div className="small text-body-secondary">Puncak</div><div className="fs-5 fw-bold">{d.peakHour}</div></div>
                  </div>
                  <DayHourColumns day={d} />
                  <div className="small text-body-secondary mt-2">
                    Jam puncak {d.peakHour} membawa <strong className="text-body">{pct((d.hourly[peakIdx] / d.total) * 100)}</strong> traffic hari itu ({fmt(d.hourly[peakIdx])} IN).
                  </div>
                </div>
              </div>
            </div>
            <div className="col-12">
              <KeyAction label="Key action taken">{ins.action}</KeyAction>
              <p className="source-note mt-2 mb-0">Store IN crossing pada 4 garis pintu masuk, 08:00–22:00 WIB. Weekday = Mon–Thu (10–12, 16 Nov); weekend = Fri–Sun (13–15 Nov). Slide 3.</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function DailyPage() {
  return (
    <Suspense fallback={null}>
      <DailyInner />
    </Suspense>
  );
}
