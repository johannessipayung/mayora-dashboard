"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import KeyAction from "@/components/KeyAction";
import StatTile from "@/components/StatTile";
import SplitBar from "@/components/SplitBar";
import AisleDumbbell from "@/components/charts/AisleDumbbell";
import { AISLES, PERIODS, REPORT, SLIDE_INSIGHTS, TOP10_TOTAL } from "@/data/insights";
import { fmt, pct } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";

const BUSIER: Record<string, string> = {
  Weekdays: "Mon–Thu", Weekend: "Fri–Sun", "About the same": "Sama",
};

export default function RankingPage() {
  const { period } = usePeriod();
  const router = useRouter();
  const [view, setView] = useState<"chart" | "table">("chart");
  const aisles = SLIDE_INSIGHTS.find((s) => s.id === "aisles")!;
  const stab = SLIDE_INSIGHTS.find((s) => s.id === "stability")!;
  const top10 = AISLES.filter((a) => a.rank <= 10);
  const shareOf = (a: (typeof AISLES)[number]) => (period === "combined" ? a.combined.share : a[period].share!);
  const top3Share = top10.slice(0, 3).reduce((s, a) => s + shareOf(a), 0);
  const t10 = TOP10_TOTAL[period].share;
  const dairy = AISLES.find((a) => a.name === "Dairy")!;
  const cereal = AISLES.find((a) => a.name === "Cereal & Milk")!;

  return (
    <>
      <PageHeader title="Ranking Aisle" sub={aisles.headline} crumb="Ranking Aisle" />
      <div className="app-content">
        <div className="container-fluid">
          <div className="row g-3 mb-3">
            <div className="col-6 col-xl-3">
              <StatTile label={`Aisle IN crossings · ${PERIODS[period].label}`} value={fmt(REPORT.aisleCrossings[period])} tone="violet" icon="bi-signpost-2"
                note="±9x store entry (86.118) — dihitung per garis aisle" />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Porsi top 10" value={pct(t10)} tone="blue" icon="bi-list-ol" note={`${fmt(TOP10_TOTAL[period].count)} crossings`} />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Dairy vs Cereal & Milk" value="4,7x" tone="orange" icon="bi-cup-straw"
                note={`${pct(dairy.combined.share, 2)} vs ${pct(cereal.combined.share, 2)} (gabungan)`} href="/peta-aisle?aisle=Dairy" />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Cold Beverage vs Dairy" value="1,2x" tone="red" icon="bi-trophy"
                note="#1 di setiap periode" href="/peta-aisle?aisle=Cold%20Beverage%20%26%20Cut%20Fruit" />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-body py-3">
              <div className="d-flex justify-content-between small text-body-secondary mb-1">
                <span>Konsentrasi aisle traffic · {PERIODS[period].label}</span>
                <span>{fmt(REPORT.aisleCrossings[period])} crossings</span>
              </div>
              <SplitBar segs={[
                { label: "Top 3", value: top3Share, color: "#a8361b", note: "Cold Beverage, Dairy, Premium & Import Fruits" },
                { label: "#4–#10", value: t10 - top3Share, color: "#f6a06d", ink: "#191919", note: "Chilled Food s/d Fish" },
                { label: "Aisle lainnya", value: 100 - t10, color: "var(--map-unknown-stroke)", ink: "#191919", note: "Tidak dirinci di laporan" },
              ]} />
            </div>
          </div>

          <div className="row g-3">
            <div className="col-xl-8">
              <div className="card h-100">
                <div className="card-header border-0 pb-0 d-flex flex-wrap justify-content-between gap-2">
                  <div>
                    <h3 className="card-title mb-0">{stab.headline}</h3>
                    <div className="card-subtitle-sm">Share aisle IN crossings per periode · klik baris untuk membuka di peta</div>
                  </div>
                  <div className="btn-group seg-control" role="group" aria-label="Tampilan">
                    <button className={`btn ${view === "chart" ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => setView("chart")}><i className="bi bi-bar-chart" /> Grafik</button>
                    <button className={`btn ${view === "table" ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => setView("table")}><i className="bi bi-table" /> Tabel</button>
                  </div>
                </div>
                <div className="card-body">
                  <div className="legend mb-2">
                    <span><span className="sw" style={{ background: "var(--series-weekday)", borderRadius: 6 }} />Mon–Thu</span>
                    <span><span className="sw" style={{ background: "var(--series-weekend)", borderRadius: 6 }} />Fri–Sun</span>
                    {period === "combined" && <span><span className="sw" style={{ width: 2, background: "var(--text-primary)" }} />Gabungan</span>}
                  </div>
                  {view === "chart" ? (
                    <AisleDumbbell period={period} onSelect={(n) => router.push(`/peta-aisle?aisle=${encodeURIComponent(n)}`)} />
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm table-hover table-viz mb-0">
                        <thead>
                          <tr><th>#</th><th>Aisle</th><th className="text-end">Gabungan</th><th className="text-end">Mon–Thu</th><th className="text-end">Fri–Sun</th><th>Lebih ramai</th></tr>
                        </thead>
                        <tbody>
                          {AISLES.map((a) => (
                            <tr key={a.name} style={{ cursor: "pointer" }} onClick={() => router.push(`/peta-aisle?aisle=${encodeURIComponent(a.name)}`)}>
                              <td className="fw-bold">{a.rank}</td>
                              <td>{a.name}</td>
                              <td className="text-end">{pct(a.combined.share, 2)}{a.combined.count ? <div className="small text-body-secondary">{fmt(a.combined.count)}</div> : null}</td>
                              <td className="text-end">{a.weekday.share != null ? <>{pct(a.weekday.share, 2)} <span className="small text-body-secondary">(#{a.weekday.rank})</span><div className="small text-body-secondary">{fmt(a.weekday.count!)}</div></> : "—"}</td>
                              <td className="text-end">{a.weekend.share != null ? <>{pct(a.weekend.share, 2)} <span className="small text-body-secondary">(#{a.weekend.rank})</span><div className="small text-body-secondary">{fmt(a.weekend.count!)}</div></> : "—"}</td>
                              <td>{a.busierOn ? BUSIER[a.busierOn] : "—"}</td>
                            </tr>
                          ))}
                          <tr className="table-light fw-semibold">
                            <td /><td>Top 10 total</td>
                            <td className="text-end">{pct(TOP10_TOTAL.combined.share)}<div className="small">{fmt(TOP10_TOTAL.combined.count)}</div></td>
                            <td className="text-end">{pct(TOP10_TOTAL.weekday.share)}<div className="small">{fmt(TOP10_TOTAL.weekday.count)}</div></td>
                            <td className="text-end">{pct(TOP10_TOTAL.weekend.share)}<div className="small">{fmt(TOP10_TOTAL.weekend.count)}</div></td>
                            <td />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="col-xl-4">
              <div className="card mb-3">
                <div className="card-header border-0 pb-0"><h3 className="card-title mb-0">Pergeseran rank Mon–Thu → Fri–Sun</h3></div>
                <div className="card-body">
                  <ul className="list-unstyled small mb-0">
                    {top10.map((a) => {
                      const d = a.weekend.share! - a.weekday.share!;
                      const up = d > 0;
                      return (
                        <li key={a.name} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                          <span className="text-truncate me-2">{a.name}</span>
                          <span className="text-nowrap">
                            #{a.weekday.rank} → #{a.weekend.rank}
                            <span className={`ms-2 fw-semibold ${up ? "text-success" : "text-body-secondary"}`}>
                              <i className={`bi ${up ? "bi-arrow-up-right" : "bi-arrow-down-right"}`} /> {up ? "+" : ""}{d.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pp
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="small text-body-secondary mt-2">pp = poin persentase share Fri–Sun dikurangi Mon–Thu. Hanya Dairy yang naik secara berarti.</div>
                </div>
              </div>
              <KeyAction label="Key action · slide 6">{aisles.action}</KeyAction>
              <div className="mt-2"><KeyAction label="Key action · slide 7">{stab.action}</KeyAction></div>
            </div>
            <div className="col-12">
              <div className="alert alert-light border small mb-0"><i className="bi bi-info-circle me-1" />{aisles.note}</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
