"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import KeyAction from "@/components/KeyAction";
import DayHourHeatmap from "@/components/charts/DayHourHeatmap";
import { ACTIVITY_WINDOWS, DAYS, DISCLAIMER, FIRST_STEP, HOURS, PERIODS, RECOMMENDATIONS } from "@/data/insights";
import { fmt } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";

const EVIDENCE: Record<number, string[]> = {
  1: ["#1 di setiap periode · 11,95% gabungan", "95.411 crossings · 1,2x Dairy"],
  2: ["Dairy 9,92% vs Cereal & Milk 2,09% → 4,7x", "Dairy naik ke 10,02% di Fri–Sun"],
  3: ["Puncak 20–21 di 5 dari 7 hari", "Fri–Sun puncak kedua 16–17 (9,8%)"],
  4: ["Laporan berbasis traffic saja", "Belum ada data penjualan/konversi"],
};

const CHECKLIST = [
  { id: "c1", text: "Inspeksi Cold Beverage & Cut Fruit pada puncak 20:00 Jumat ini (visibilitas display, stok, halangan)" },
  { id: "c2", text: "Inspeksi Dairy pada puncak yang sama" },
  { id: "c3", text: "Brief toko soal pemindahan Collagena ke aisle Dairy" },
  { id: "c4", text: "Jadwalkan promotor: 19:00–21:00 Mon–Thu, 13:00–21:00 Fri–Sun (+16–17 & 20–21)" },
  { id: "c5", text: "Atur restock sebelum 13:00 (Mon–Thu) dan 12:00 (Fri–Sun)" },
  { id: "c6", text: "Tentukan KPI pilot & sumber data penjualan untuk validasi" },
];

function hourRange(list: string[]) {
  if (!list.length) return "—";
  const s = list[0].split("–")[0];
  const e = list[list.length - 1].split("–")[1];
  return `${s}:00–${e}:00`;
}

export default function RecoPage() {
  const { period } = usePeriod();
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem("sa-checklist") || "{}")); } catch {}
  }, []);
  const toggle = (id: string) => {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    try { localStorage.setItem("sa-checklist", JSON.stringify(next)); } catch {}
  };
  const progress = CHECKLIST.filter((c) => done[c.id]).length;

  return (
    <>
      <PageHeader title="Rekomendasi & Planner Aktivitas" sub="Mulai dari hero aisle dan jam puncak, lalu pilot sebelum commit" crumb="Rekomendasi" />
      <div className="app-content">
        <div className="container-fluid">
          <div className="row g-3">
            {RECOMMENDATIONS.map((r) => (
              <div className="col-md-6 col-xl-3" key={r.no}>
                <div className="card reco-card">
                  <div className="card-body d-flex flex-column">
                    <div className="d-flex gap-2 align-items-center mb-2">
                      <span className="reco-num">{r.no}</span>
                      <i className={`bi ${r.icon} fs-4 text-body-secondary`} />
                    </div>
                    <div className="fw-semibold mb-1">{r.title}</div>
                    <div className="small text-body-secondary mb-2">{r.body}</div>
                    <div className="mt-auto">
                      {EVIDENCE[r.no].map((e) => <div key={e} className="chip mb-1 me-1">{e}</div>)}
                      {r.no !== 4 && <Link href={r.link} className="btn btn-sm btn-outline-primary mt-2 w-100">Lihat bukti <i className="bi bi-arrow-right" /></Link>}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="col-12">
              <div className="card">
                <div className="card-header border-0 pb-0">
                  <h3 className="card-title mb-0">Planner shift promotor per hari</h3>
                  <div className="card-subtitle-sm">Garis oranye di bawah sel = jam shift yang direkomendasikan untuk mengikuti puncak tiap hari (slide 5)</div>
                </div>
                <div className="card-body">
                  <DayHourHeatmap period={period} showReco allowRecoToggle={false} />
                </div>
              </div>
            </div>

            <div className="col-lg-7">
              <div className="card h-100">
                <div className="card-header border-0 pb-0"><h3 className="card-title mb-0">Jadwal mingguan yang direkomendasikan</h3></div>
                <div className="card-body">
                  <div className="table-responsive">
                    <table className="table table-sm align-middle table-viz mb-0">
                      <thead><tr><th>Hari</th><th>Store IN</th><th>Restock sebelum</th><th>Shift promotor (puncak hari)</th><th>Jendela aktivasi periode</th></tr></thead>
                      <tbody>
                        {DAYS.map((d) => (
                          <tr key={d.key} style={{ opacity: period !== "combined" && d.period !== period ? 0.45 : 1 }}>
                            <td><span className={`period-dot ${d.period}`} />{d.hari} <span className="text-body-secondary small">{d.date}</span></td>
                            <td>{fmt(d.total)}</td>
                            <td>{ACTIVITY_WINDOWS.restockBefore[d.period]}</td>
                            <td className="fw-semibold">{hourRange(ACTIVITY_WINDOWS.perDayPeak[d.key])}</td>
                            <td className="small">
                              {d.period === "weekday" ? "19:00–21:00" : "13:00–21:00 (+16–17, 20–21)"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="small text-body-secondary mt-2">
                    {PERIODS.weekday.label}: puncak {HOURS[12]} · {PERIODS.weekend.label}: puncak {HOURS[12]} dan {HOURS[8]}. Minggu memuncak 14–15, Senin 19–20.
                  </div>
                </div>
              </div>
            </div>

            <div className="col-lg-5">
              <div className="card h-100">
                <div className="card-header border-0 pb-0 d-flex justify-content-between align-items-center">
                  <h3 className="card-title mb-0">Checklist eksekusi</h3>
                  <span className="chip">{progress}/{CHECKLIST.length} selesai</span>
                </div>
                <div className="card-body">
                  <div className="progress mb-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={CHECKLIST.length} style={{ height: 6 }}>
                    <div className="progress-bar bg-success" style={{ width: `${(progress / CHECKLIST.length) * 100}%` }} />
                  </div>
                  {CHECKLIST.map((c) => (
                    <div className="form-check mb-2" key={c.id}>
                      <input className="form-check-input" type="checkbox" id={c.id} checked={!!done[c.id]} onChange={() => toggle(c.id)} />
                      <label className={`form-check-label small ${done[c.id] ? "text-decoration-line-through text-body-secondary" : ""}`} htmlFor={c.id}>{c.text}</label>
                    </div>
                  ))}
                  <div className="small text-body-secondary">Status tersimpan di browser ini.</div>
                </div>
              </div>
            </div>

            <div className="col-12">
              <KeyAction label="Key action taken">{FIRST_STEP}</KeyAction>
              <div className="alert alert-warning small mt-2 mb-0"><i className="bi bi-exclamation-triangle me-1" />{DISCLAIMER}</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
