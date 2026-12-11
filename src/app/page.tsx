"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import StatTile from "@/components/StatTile";
import KeyAction from "@/components/KeyAction";
import DailyBarChart from "@/components/charts/DailyBarChart";
import HourlyChart from "@/components/charts/HourlyChart";
import FloorplanMap, { DEFAULT_LAYERS, PRESETS } from "@/components/map/FloorplanMap";
import { AISLES, DAYS, FIRST_STEP, PERIODS, RECOMMENDATIONS, REPORT, SLIDE_INSIGHTS, TOP3 } from "@/data/insights";
import { FRI_VS_WEEKDAY, WEEKDAY_TOTAL, WEEKEND_SHARE, WEEKEND_TOTAL, fmt, hourlyTotals, pct } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";

export default function OverviewPage() {
  const { period } = usePeriod();
  const router = useRouter();
  const top = AISLES[0];
  const summary = SLIDE_INSIGHTS.find((s) => s.id === "summary")!;

  return (
    <>
      <PageHeader
        title="Ringkasan Eksekutif"
        sub={`${REPORT.title} · ${REPORT.store} · ${REPORT.period} · ${REPORT.hours}`}
        crumb="Ringkasan"
      />
      <div className="app-content">
        <div className="container-fluid">
          {/* Hero */}
          <div className="hero mb-3">
            <span className="eyebrow"><i className="bi bi-stars" />Bottom line · {REPORT.meeting}</span>
            <h2>{summary.headline}</h2>
            <p>{REPORT.bottomLine}</p>
            <div className="d-flex flex-wrap gap-2 align-items-center">
              <Link href="/peta-aisle" className="btn btn-hero"><i className="bi bi-map me-1" />Jelajahi peta aisle</Link>
              <Link href="/rekomendasi" className="btn btn-ghost">Lihat rekomendasi <i className="bi bi-arrow-right" /></Link>
            </div>
            <div className="hero-action mt-3">
              <i className="bi bi-lightning-charge-fill" />
              <div><span className="lbl">Key action</span>{summary.action}</div>
            </div>
          </div>

          {/* KPI */}
          <div className="row g-3 mb-3">
            <div className="col-6 col-xl-3">
              <StatTile label="Store IN · 7 hari" value={fmt(REPORT.storeInTotal)} tone="green" icon="bi-door-open"
                note={<>Rata-rata {fmt(REPORT.storeInAvgPerDay)} per hari</>} href="/traffic-harian"
                spark={DAYS.map((d) => d.total)} />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Traffic di Fri–Sun" value={pct(WEEKEND_SHARE)} tone="orange" icon="bi-calendar2-week"
                note={<>{fmt(WEEKEND_TOTAL)} dari {fmt(REPORT.storeInTotal)} IN, hanya dalam 3 hari</>} href="/traffic-harian"
                spark={DAYS.map((d) => d.total)} sparkHighlight={[3, 4, 5]} />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Jam puncak" value="20–21" tone="blue" icon="bi-clock"
                note="Weekday & weekend; Fri–Sun juga puncak 16–17 (9,8%)" href="/jam-sibuk"
                spark={hourlyTotals("combined")} sparkHighlight={[12]} />
            </div>
            <div className="col-6 col-xl-3">
              <StatTile label="Aisle #1" value={pct(top.combined.share, 2)} tone="red" icon="bi-trophy"
                note={<>{top.name} · {fmt(top.combined.count!)} crossings, 1,2x Dairy</>} href="/peta-aisle?aisle=Cold%20Beverage%20%26%20Cut%20Fruit"
                spark={AISLES.filter((a) => a.rank <= 10).map((a) => a.combined.share)} sparkHighlight={[0]} />
            </div>
          </div>

          <div className="row g-3">
            {/* Daily */}
            <div className="col-lg-7">
              <div className="card h-100">
                <div className="card-header border-0 pb-0">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <h3 className="card-title mb-0">Fri–Sun memikul 56% minggu ini</h3>
                      <div className="card-subtitle-sm">Store IN harian · Sabtu & Minggu ±2x hari Mon–Thu · Jumat +{Math.round(FRI_VS_WEEKDAY)}% vs rata-rata Mon–Thu</div>
                    </div>
                    <Link href="/traffic-harian" className="btn btn-sm btn-outline-primary text-nowrap">Detail <i className="bi bi-arrow-right" /></Link>
                  </div>
                  <div className="legend mt-2">
                    <span><span className="sw" style={{ background: "var(--series-weekday)" }} />Mon–Thu · {fmt(WEEKDAY_TOTAL)} (43,5%)</span>
                    <span><span className="sw" style={{ background: "var(--series-weekend)" }} />Fri–Sun · {fmt(WEEKEND_TOTAL)} (56,5%)</span>
                    <span><span className="sw dash" />Rata-rata Mon–Thu</span>
                  </div>
                </div>
                <div className="card-body pt-2 d-flex flex-column justify-content-center">
                  <DailyBarChart period={period} onSelect={(k) => router.push(`/traffic-harian?day=${k}`)} />
                </div>
              </div>
            </div>

            {/* Mini map */}
            <div className="col-lg-5">
              <div className="card h-100">
                <div className="card-header border-0 pb-0">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <h3 className="card-title mb-0">3 aisle yang sama memimpin</h3>
                      <div className="card-subtitle-sm">Top 3 = {pct(TOP3.share)} aisle traffic ({fmt(TOP3.count)} crossings) · {PERIODS[period].label}</div>
                    </div>
                    <Link href="/peta-aisle" className="btn btn-sm btn-brand text-nowrap"><i className="bi bi-map me-1" />Buka peta</Link>
                  </div>
                </div>
                <div className="card-body pt-2">
                  <FloorplanMap
                    mini
                    period={period}
                    height={360}
                    view={PRESETS.aisles.vb}
                    layers={{ ...DEFAULT_LAYERS, entrances: false }}
                    onSelect={(n) => n && router.push(`/peta-aisle?aisle=${encodeURIComponent(n)}`)}
                  />
                  <div className="d-flex flex-column gap-1 mt-2">
                    {AISLES.slice(0, 3).map((a) => {
                      const s = period === "combined" ? a.combined.share : a[period].share!;
                      return (
                        <Link key={a.name} href={`/peta-aisle?aisle=${encodeURIComponent(a.name)}`}
                          className="d-flex align-items-center justify-content-between text-decoration-none text-body small">
                          <span><span className="badge rounded-pill me-2" style={{ background: "#1e3a8a" }}>#{a.rank}</span>{a.name}</span>
                          <span className="fw-semibold">{pct(s, 2)}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Hourly */}
            <div className="col-12">
              <div className="card">
                <div className="card-header border-0 pb-0">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <h3 className="card-title mb-0">Kedua periode memuncak di 20–21; Fri–Sun punya puncak kedua 16–17</h3>
                      <div className="card-subtitle-sm">Store IN per jam (WIB) · arahkan kursor untuk membandingkan</div>
                    </div>
                    <Link href="/jam-sibuk" className="btn btn-sm btn-outline-primary text-nowrap">Detail <i className="bi bi-arrow-right" /></Link>
                  </div>
                </div>
                <div className="card-body">
                  <HourlyChart period={period} compact />
                </div>
              </div>
            </div>

            {/* Recommendations */}
            <div className="col-12">
              <div className="card">
                <div className="card-header border-0">
                  <h3 className="card-title mb-0">Mulai dari hero aisle dan jam puncak, lalu pilot sebelum commit</h3>
                </div>
                <div className="card-body pt-0">
                  <div className="row g-3">
                    {RECOMMENDATIONS.map((r) => (
                      <div className="col-md-6 col-xl-3" key={r.no}>
                        <Link href={r.link} className="text-decoration-none text-body">
                          <div className="card reco-card border">
                            <div className="card-body">
                              <div className="d-flex gap-2 align-items-center mb-2">
                                <span className="reco-num">{r.no}</span>
                                <i className={`bi ${r.icon} fs-5 text-body-secondary`} />
                              </div>
                              <div className="fw-semibold mb-1">{r.title}</div>
                              <div className="small text-body-secondary">{r.body}</div>
                            </div>
                          </div>
                        </Link>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3">
                    <KeyAction label="Langkah pertama">{FIRST_STEP.replace("Langkah pertama: ", "")}</KeyAction>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p className="source-note mt-3 mb-0">
            Sumber: {REPORT.meeting}, slide 17–25. Store IN = crossing pada 4 garis pintu masuk, 08:00–22:00 WIB. Rekomendasi berbasis traffic saja; konfirmasi dengan data penjualan.
          </p>
        </div>
      </div>
    </>
  );
}
