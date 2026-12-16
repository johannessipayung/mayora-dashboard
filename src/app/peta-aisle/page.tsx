"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { TipRow } from "@/components/Tooltip";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import KeyAction from "@/components/KeyAction";
import FloorplanMap, { DEFAULT_LAYERS, PRESETS, focusBox, type Layers } from "@/components/map/FloorplanMap";
import { AISLES, HOURS, PERIODS, REPORT, SLIDE_INSIGHTS, TOP3, type PeriodKey } from "@/data/insights";
import { fmt, heatColor, hourlyAvgPerDay, pct } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";
import {
  BENCH, DATES, DIV_RAMP, INDEX_RAMP, MAYORA_CATEGORIES, MAYORA_RED, MAYORA_SHELVES, MIN_LEWAT, deltaColor, fmtDate, groupRate,
  indexColor, mayoraFocusBox, mayoraStat, splitShelfName, stopIndex, stopRate, takeRate,
} from "@/lib/mayora";
import { STAND_COLOR, STAND_LABEL, useStandingImage, useStandingMeta } from "@/lib/standing";
import { DEFAULT_FILTER, FLOW_DATES, completeness, loadGeo, personPath, useFlowData, useFlowFocus, useFlowStats, type FlowFilter, type FlowGeo } from "@/lib/flow";
import { CoachCard, HelpModal, QuickSearch, type GuideStep, type SearchItem } from "@/components/map/Guide";
import { FlowLayer, FlowLegend, FlowPanel, FlowToolbar, ReplayCard, useReplay, type FlowDir } from "@/components/flow/Flow";
import { ACTION_COLOR, DAY_END, DAY_START, PEOPLE_DATE, fmtClock, usePeopleMeta, usePeoplePlayback } from "@/lib/people";

type VB = { x: number; y: number; w: number; h: number };

const AISLE_FACTS: Record<string, string[]> = {
  "Cold Beverage & Cut Fruit": [
    "Aisle #1 di setiap periode — 1,2x traffic Dairy (#2).",
    "Share tertinggi di Mon–Thu (12,70%); jadikan hero aisle dan titik peluncuran aktivasi Mayora baru.",
    "Cek visibilitas display, stok, dan halangan di sini lebih dulu.",
  ],
  Dairy: [
    "Satu-satunya aisle top 10 yang lebih ramai di Fri–Sun (share naik ke 10,02%).",
    "Menarik 4,7x traffic Cereal & Milk (#12, 2,09%) — tempat yang lebih baik untuk promosi susu Mayora seperti Collagena.",
    "Jadwalkan dorongan Collagena di Dairy pada Fri–Sun.",
  ],
  "Premium & Import Fruits": [
    "#3 di setiap periode; bersama Cold Beverage & Dairy = 26,2% aisle traffic (208.818 crossings).",
    "Titik terakhir rute inspeksi Cold Beverage → Dairy → Premium Fruits.",
  ],
  "Cereal & Milk": [
    "Rank #12 gabungan (2,09%) — lokasi promosi susu saat ini.",
    "Dairy menarik 4,7x traffic aisle ini: pindahkan promosi Collagena ke Dairy.",
  ],
};

const BUSIER: Record<string, string> = {
  Weekdays: "Lebih ramai Mon–Thu", Weekend: "Lebih ramai Fri–Sun", "About the same": "Kurang lebih sama",
};

const TOUR = [
  { title: "Tiga aisle yang sama memimpin di setiap periode", aisle: null as string | null,
    text: `Cold Beverage & Cut Fruit, Dairy, dan Premium & Import Fruits bersama-sama = ${pct(TOP3.share)} aisle traffic (${fmt(TOP3.count)} dari ${fmt(REPORT.aisleCrossings.combined)} crossings).` },
  { title: "#1 Cold Beverage & Cut Fruit — hero aisle", aisle: "Cold Beverage & Cut Fruit",
    text: "11,95% crossing gabungan (95.411), 1,2x Dairy. #1 di Mon–Thu maupun Fri–Sun. Cek visibilitas, stok, dan halangan di sini lebih dulu." },
  { title: "#2 Dairy — rumah baru promosi susu", aisle: "Dairy",
    text: "9,92% gabungan; satu-satunya top 10 yang lebih ramai di Fri–Sun (10,02%). 4,7x traffic Cereal & Milk — pindahkan Collagena ke sini." },
  { title: "#3 Premium & Import Fruits", aisle: "Premium & Import Fruits",
    text: "4,29% gabungan (34.244 crossings), stabil di posisi #3 di kedua periode." },
  { title: "Rute inspeksi di jam puncak", aisle: null,
    text: "Telusuri Cold Beverage → Dairy → Premium Fruits pada puncak 20:00–21:00 (plus 16:00 di Fri–Sun) untuk cek visibilitas display, stok, dan halangan." },
];
const TOP3_NAMES = ["Cold Beverage & Cut Fruit", "Dairy", "Premium & Import Fruits"];

function AisleDetail({ name, period, onClose, onFocus }: { name: string; period: PeriodKey; onClose: () => void; onFocus: () => void }) {
  const row = AISLES.find((a) => a.name === name);
  const facts = AISLE_FACTS[name];
  return (
    <div className="card h-100">
      <div className="card-header d-flex justify-content-between align-items-start gap-2">
        <div>
          <div className="small text-body-secondary">{row ? `Rank gabungan #${row.rank}` : "Di luar top 10"}</div>
          <h3 className="card-title mb-0">{name}</h3>
        </div>
        <button className="btn btn-sm btn-link text-body-secondary" onClick={onClose} aria-label="Tutup detail"><i className="bi bi-x-lg" /></button>
      </div>
      <div className="card-body">
        {row ? (
          <>
            {(["combined", "weekday", "weekend"] as PeriodKey[]).map((p) => {
              const s = p === "combined" ? row.combined.share : row[p].share;
              const c = p === "combined" ? row.combined.count : row[p].count;
              const r = p === "combined" ? row.rank : row[p].rank;
              const color = p === "weekday" ? "var(--series-weekday)" : p === "weekend" ? "var(--series-weekend)" : heatColor(s);
              return (
                <div key={p} className={`mb-2 p-2 rounded ${period === p ? "bg-body-tertiary" : ""}`}>
                  <div className="d-flex justify-content-between small">
                    <span><span className={`period-dot ${p}`} />{PERIODS[p].label}{r ? ` · #${r}` : ""}</span>
                    <span className="fw-semibold">{s != null ? pct(s, 2) : "—"}</span>
                  </div>
                  <div className="mini-bar"><span style={{ width: `${((s ?? 0) / 13) * 100}%`, background: color }} /></div>
                  <div className="small text-body-secondary mt-1">{c != null ? `${fmt(c)} aisle IN crossings` : "Jumlah tidak dirinci di laporan"}</div>
                </div>
              );
            })}
            {row.busierOn && <div className="chip mb-3"><i className="bi bi-arrow-left-right" />{BUSIER[row.busierOn]}</div>}
          </>
        ) : (
          <p className="small text-body-secondary">
            Aisle ini tidak masuk top 10 di laporan, sehingga share-nya tidak dirinci (di bawah 2,57%, batas #10 Fish).
          </p>
        )}
        {facts && (
          <ul className="small ps-3 mb-3">
            {facts.map((f) => <li key={f} className="mb-1">{f}</li>)}
          </ul>
        )}
        <div className="d-flex gap-2 flex-wrap">
          <button className="btn btn-sm btn-outline-primary" onClick={onFocus}><i className="bi bi-crosshair" /> Fokus di peta</button>
        </div>
      </div>
    </div>
  );
}

function AisleList({ period, selected, onPick }: { period: PeriodKey; selected: string | null; onPick: (n: string) => void }) {
  const rows = AISLES.filter((a) => (period === "combined" ? true : a[period].share != null))
    .map((a) => ({ ...a, s: period === "combined" ? a.combined.share : a[period].share!, r: period === "combined" ? a.rank : a[period].rank! }))
    .sort((a, b) => a.r - b.r);
  return (
    <div className="card h-100">
      <div className="card-header">
        <h3 className="card-title mb-0">Top aisle · {PERIODS[period].label}</h3>
        <div className="card-subtitle-sm">Share dari {fmt(REPORT.aisleCrossings[period])} aisle IN crossings</div>
      </div>
      <ul className="list-group list-group-flush aisle-list">
        {rows.map((a) => (
          <li key={a.name} className={`list-group-item ${selected === a.name ? "active-row" : ""}`} onClick={() => onPick(a.name)}>
            <div className="d-flex align-items-center">
              <span className="rank-pill" style={{ background: heatColor(a.s), color: a.s > 8 ? "#fff" : "#191919" }}>{a.r}</span>
              <span className="flex-grow-1 text-truncate" title={a.name}>{a.name}</span>
              <span className="fw-semibold ms-2">{pct(a.s, 2)}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="card-footer small text-body-secondary">
        Klik aisle di daftar atau di peta. Aisle abu-abu = di luar top 10 (tidak dirinci).
      </div>
    </div>
  );
}

const LAYER_LABELS: { key: keyof Layers; label: string; icon: string }[] = [
  { key: "heat", label: "Heatmap share", icon: "bi-thermometer-half" },
  { key: "shelves", label: "Rak (shelf)", icon: "bi-grid-3x3" },
  { key: "badges", label: "Nomor rank", icon: "bi-123" },
  { key: "top3", label: "Outline top 3", icon: "bi-bounding-box" },
  { key: "route", label: "Rute inspeksi", icon: "bi-signpost-split" },
  { key: "entrances", label: "Pintu masuk", icon: "bi-door-open" },
  { key: "checkout", label: "Kasir", icon: "bi-cart-check" },
  { key: "mayora", label: "Rak Mayora", icon: "bi-star-fill" },
];

type MColor = "brand" | "index" | "delta";
type MSort = "berhenti" | "indeks" | "lewat" | "delta";
const pctR = (r: number | null, d = 0) => (r == null ? "—" : pct(r * 100, d));
const fmtIx = (ix: number | null) => (ix == null ? "—" : `${ix.toLocaleString("id-ID", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}×`);
const fmtDelta = (d: number | null) => (d == null ? "—" : `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toLocaleString("id-ID", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`);
function ixVerdict(ix: number | null) {
  if (ix == null) return { t: "Terlalu sedikit pengunjung untuk dinilai", c: "text-body-secondary" };
  if (ix >= 1.25) return { t: "Di atas rak rata-rata toko", c: "delta-up" };
  if (ix <= 0.8) return { t: "Di bawah rak rata-rata toko", c: "delta-down" };
  return { t: "Setara rak rata-rata toko", c: "text-body-secondary" };
}

function MayoraTools({ date, cmp, onDate, onCmp, color, onColor, lockedDate }: {
  date: string; cmp: string | null; onDate: (d: string) => void; onCmp: (d: string | null) => void;
  color: MColor; onColor: (c: MColor) => void; lockedDate: boolean;
}) {
  return (
    <div className="mayora-tools mt-2">
      <div className="d-flex gap-1 align-items-center">
        <select className="form-select form-select-sm" value={date} onChange={(e) => onDate(e.target.value)} disabled={lockedDate} aria-label="Tanggal rak Mayora"
          title={lockedDate ? "Mode pergerakan orang hanya punya data 16 Nov" : "Tanggal"}>
          {DATES.map((d) => <option key={d} value={d}>{fmtDate(d, { weekday: "short", day: "numeric" })} Nov</option>)}
        </select>
        <span className="small text-body-secondary text-nowrap">vs</span>
        <select className="form-select form-select-sm" value={cmp ?? ""} onChange={(e) => onCmp(e.target.value || null)} aria-label="Bandingkan dengan tanggal">
          <option value="">— banding —</option>
          {DATES.filter((d) => d !== date).map((d) => <option key={d} value={d}>{fmtDate(d, { weekday: "short", day: "numeric" })} Nov</option>)}
        </select>
      </div>
      <div className="btn-group seg-control w-100 mt-1" role="group" aria-label="Warna rak di peta">
        {([["brand", "Merah"], ["index", "Indeks"], ["delta", "Perubahan"]] as [MColor, string][]).map(([k, l]) => (
          <button key={k} className={`btn btn-sm ${color === k ? "btn-secondary" : "btn-outline-secondary"}`} disabled={k === "delta" && !cmp}
            title={k === "delta" && !cmp ? "Pilih tanggal pembanding dulu" : `Warnai rak di peta: ${l}`} onClick={() => onColor(k)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function MayoraList({ date, cmp, selected, category, onCategory, onPick, tools }: {
  date: string; cmp: string | null; selected: string | null; category: string | null;
  onCategory: (c: string | null) => void; onPick: (n: string) => void; tools: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<MSort>("berhenti");
  const sortBy = sort === "delta" && !cmp ? "berhenti" : sort;
  const rows = MAYORA_SHELVES.filter((s) => (!category || s.category === category) && (!q || s.name.toLowerCase().includes(q.toLowerCase())))
    .map((s) => {
      const st = mayoraStat(s, date), ix = stopIndex(s, date), ixc = cmp ? stopIndex(s, cmp) : null;
      return { s, st, ix, delta: ix != null && ixc != null ? ix - ixc : null };
    })
    .sort((a, b) => {
      if (sortBy === "indeks") return (b.ix ?? -1) - (a.ix ?? -1);
      if (sortBy === "lewat") return b.st.lewat - a.st.lewat;
      if (sortBy === "delta") return Math.abs(b.delta ?? -1) - Math.abs(a.delta ?? -1);
      return b.st.berhenti - a.st.berhenti || b.st.lewat - a.st.lewat;
    });
  const max = Math.max(1, ...rows.map((r) => r.st.lewat));
  const tot = rows.reduce((a, r) => ({ l: a.l + r.st.lewat, b: a.b + r.st.berhenti, t: a.t + r.st.ambil }), { l: 0, b: 0, t: 0 });
  return (
    <div className="card h-100">
      <div className="card-header">
        <h3 className="card-title mb-0 d-flex align-items-center gap-2">
          <img src="/brand/mayora-logo.png" alt="" width={16} height={18} />Rak Mayora
        </h3>
        {tools}
        <div className="d-flex flex-wrap gap-1 mt-2">
          {[null, ...MAYORA_CATEGORIES].map((c) => (
            <button key={c ?? "all"} className={`btn btn-sm cat-chip ${category === c ? "on" : ""}`} onClick={() => onCategory(c)}>{c ?? "Semua"}</button>
          ))}
        </div>
        <div className="d-flex gap-1 mt-2 mayora-tools">
          <div className="position-relative flex-grow-1">
            <input className="form-control form-control-sm" placeholder="Cari rak, mis. wafer…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari rak" />
          </div>
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={sortBy} onChange={(e) => setSort(e.target.value as MSort)} aria-label="Urutkan">
            <option value="berhenti">Urut: berhenti</option>
            <option value="indeks">Urut: indeks</option>
            <option value="lewat">Urut: lewat</option>
            {cmp && <option value="delta">Urut: perubahan</option>}
          </select>
        </div>
        <div className="d-flex gap-3 mt-2 small">
          <span>Lewat <b>{fmt(tot.l)}</b></span><span>Berhenti <b>{fmt(tot.b)}</b></span><span>Ambil <b>{fmt(tot.t)}</b></span>
        </div>
      </div>
      <ul className="list-group list-group-flush aisle-list mayora-list">
        {rows.length === 0 && <li className="list-group-item small text-body-secondary">Tidak ada rak yang cocok.</li>}
        {rows.map(({ s, st, ix, delta }) => {
          const { label, id } = splitShelfName(s.name);
          return (
            <li key={s.name} className={`list-group-item ${selected === s.name ? "active-row" : ""}`} onClick={() => onPick(s.name)}>
              <div className="d-flex align-items-baseline gap-2">
                <span className="flex-grow-1 text-truncate" title={s.name}>{label} <span className="text-body-secondary small">#{id}</span></span>
                {cmp ? (
                  <span className={`small fw-semibold ${delta == null ? "text-body-secondary" : delta >= 0.1 ? "delta-up" : delta <= -0.1 ? "delta-down" : "text-body-secondary"}`}
                    title="Perubahan indeks berhenti vs tanggal pembanding">{fmtDelta(delta)}</span>
                ) : (
                  <span className="small text-body-secondary" title="Indeks berhenti (1,00× = median semua rak toko)">{fmtIx(ix)}</span>
                )}
                <span className="fw-semibold" title="Pengunjung berhenti">{fmt(st.berhenti)}</span>
              </div>
              <div className="mayora-bar" title={`Lewat ${fmt(st.lewat)} · Berhenti ${fmt(st.berhenti)} · Ambil ${fmt(st.ambil)}`}>
                <span style={{ width: `${(st.lewat / max) * 100}%`, background: "var(--mayora-bar-bg)" }} />
                <span style={{ width: `${(st.berhenti / max) * 100}%`, background: STAND_COLOR[1] }} />
                <span style={{ width: `${(st.ambil / max) * 100}%`, background: STAND_COLOR[2] }} />
              </div>
              <div className="d-flex justify-content-between text-body-secondary" style={{ fontSize: 11 }}>
                <span>{s.category}</span><span>lewat {fmt(st.lewat)} · ambil {fmt(st.ambil)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="card-footer small text-body-secondary">
        Angka = ID pengunjung unik di rak itu (08–22). Indeks = rasio berhenti rak ÷ median semua rak toko di hari yang sama. Kategori rak dari data referensi toko; bukan berarti seluruh produk di rak adalah merek Mayora.
      </div>
    </div>
  );
}

function MayoraDetail({ name, date, cmp, onClose, onFocus, onDate, tools }: {
  name: string; date: string; cmp: string | null; onClose: () => void; onFocus: () => void; onDate: (d: string) => void; tools: React.ReactNode;
}) {
  const s = MAYORA_SHELVES.find((x) => x.name === name);
  if (!s) return null;
  const { label, id } = splitShelfName(s.name);
  const st = mayoraStat(s, date);
  const b = BENCH[date];
  const sr = stopRate(st), tr = takeRate(st);
  const cat = groupRate(MAYORA_SHELVES.filter((x) => x.category === s.category), date);
  const ix = stopIndex(s, date);
  const v = ixVerdict(ix);
  // banyak dilewati tapi jarang disinggahi
  const lewatRank = [...MAYORA_SHELVES].sort((a, c) => mayoraStat(c, date).lewat - mayoraStat(a, date).lewat).findIndex((x) => x.name === name);
  const busyButLow = ix != null && ix < 0.8 && lewatRank < MAYORA_SHELVES.length * 0.3;
  const scale = Math.max(sr ?? 0, cat.stop ?? 0, b?.stopP75 ?? 0) * 1.25 || 1;
  const pos = (r: number) => `${Math.min(100, (r / scale) * 100)}%`;
  const trend = DATES.map((d) => ({ d, ix: stopIndex(s, d) }));
  const tMax = Math.max(2, ...trend.map((t) => t.ix ?? 0));
  const cst = cmp ? mayoraStat(s, cmp) : null;
  const cix = cmp ? stopIndex(s, cmp) : null;
  const dIx = ix != null && cix != null ? ix - cix : null;
  return (
    <div className="card h-100">
      <div className="card-header d-flex justify-content-between align-items-start gap-2">
        <div>
          <div className="small text-body-secondary">Rak #{id} · {s.category}</div>
          <h3 className="card-title mb-0 d-flex align-items-center gap-2"><img src="/brand/mayora-logo.png" alt="" width={14} height={16} />{label}</h3>
        </div>
        <button className="btn btn-sm btn-link text-body-secondary" onClick={onClose} aria-label="Kembali ke daftar rak"><i className="bi bi-x-lg" /></button>
      </div>
      <div className="card-body small overflow-auto">
        {tools}
        <div className="fw-semibold mt-3 mb-1">Funnel · {fmtDate(date, { weekday: "long", day: "numeric", month: "short" })}</div>
        {([["Lewat", st.lewat, "var(--mayora-bar-bg)", null], ["Berhenti", st.berhenti, STAND_COLOR[1], sr], ["Ambil", st.ambil, STAND_COLOR[2], tr]] as [string, number, string, number | null][]).map(([k, n, c, r]) => (
          <div className="funnel-row" key={k}>
            <span>{k}</span>
            <div className="bar"><span style={{ width: `${st.lewat ? (n / st.lewat) * 100 : 0}%`, background: c }} /></div>
            <span className="v">{fmt(n)}{r != null && <span className="text-body-secondary fw-normal"> {pctR(r)}</span>}</span>
          </div>
        ))}
        {st.durasi != null && <div className="text-body-secondary">Median lama berhenti {st.durasi.toLocaleString("id-ID")} dtk</div>}

        <div className="fw-semibold mt-3">Rasio berhenti dibanding rak lain</div>
        <div className="bench-line" role="img" aria-label={`Rak ini ${pctR(sr)}, kategori ${pctR(cat.stop)}, median toko ${pctR(b?.stopMedian ?? null)}`}>
          <div className="track" />
          {b && <div className="iqr" style={{ left: pos(b.stopP25), width: `calc(${pos(b.stopP75)} - ${pos(b.stopP25)})` }} title={`Separuh rak toko ada di ${pctR(b.stopP25)}–${pctR(b.stopP75)}`} />}
          {b && <div className="mk" style={{ left: pos(b.stopMedian), background: "var(--text-secondary, #6b7280)" }} title={`Median semua rak toko ${pctR(b.stopMedian)}`} />}
          {cat.stop != null && <div className="mk" style={{ left: pos(cat.stop), background: "var(--journey)" }} title={`Rata-rata rak Mayora ${s.category} ${pctR(cat.stop)}`} />}
          {sr != null && <div className="mk" style={{ left: pos(sr), background: MAYORA_RED, width: 5, transform: "translateX(-2px)" }} title={`Rak ini ${pctR(sr)}`} />}
        </div>
        <div className="d-flex flex-wrap gap-2" style={{ fontSize: 11 }}>
          <span><span className="legend-dot" style={{ background: MAYORA_RED, borderRadius: 2 }} />Rak ini <b>{pctR(sr)}</b></span>
          <span><span className="legend-dot" style={{ background: "var(--journey)", borderRadius: 2 }} />Mayora {s.category} <b>{pctR(cat.stop)}</b></span>
          {b && <span><span className="legend-dot" style={{ background: "var(--text-secondary, #6b7280)", borderRadius: 2 }} />Median toko <b>{pctR(b.stopMedian)}</b> <span className="text-body-secondary">(tengah: {pctR(b.stopP25)}–{pctR(b.stopP75)})</span></span>}
        </div>
        <div className="mt-2 d-flex align-items-baseline gap-2">
          <span className="fs-5 fw-bold" style={{ fontVariantNumeric: "tabular-nums" }}>{fmtIx(ix)}</span>
          <span className={`fw-semibold ${v.c}`}>{v.t}</span>
        </div>
        {busyButLow && (
          <div className="alert alert-warning py-1 px-2 mt-2 mb-0 small">
            <i className="bi bi-lightbulb me-1" />Termasuk rak Mayora yang paling banyak dilewati, tapi jarang disinggahi — kandidat perbaikan display / POSM.
          </div>
        )}

        <div className="fw-semibold mt-3">Indeks berhenti 16–30 Nov</div>
        <div className="trend-bars" role="group" aria-label="Indeks berhenti per tanggal; klik untuk pilih tanggal">
          <div className="ref" style={{ bottom: `${(1 / tMax) * 100}%` }} title="1,00× = median toko" />
          {trend.map((t) => (
            <button key={t.d} className={t.d === date ? "on" : t.d === cmp ? "cmp" : ""}
              style={{ height: `${t.ix == null ? 3 : Math.max(4, (t.ix / tMax) * 100)}%`, background: indexColor(t.ix) }}
              onClick={() => onDate(t.d)} title={`${fmtDate(t.d)} · ${fmtIx(t.ix)}`} aria-label={`${fmtDate(t.d)}: ${fmtIx(t.ix)}`} />
          ))}
        </div>
        <div className="d-flex justify-content-between text-body-secondary" style={{ fontSize: 10 }}><span>16</span><span>23</span><span>30</span></div>
        <div className="text-body-secondary" style={{ fontSize: 11 }}>Garis putus = 1,00× (median toko). Klik batang untuk pindah tanggal.</div>

        {cmp && cst && (
          <>
            <div className="fw-semibold mt-3 mb-1">{fmtDate(date)} vs {fmtDate(cmp)}</div>
            <table className="table table-sm mb-1" style={{ fontSize: 12 }}>
              <thead><tr><th /><th className="text-end">{fmtDate(date, { day: "numeric", month: "short" })}</th><th className="text-end">{fmtDate(cmp, { day: "numeric", month: "short" })}</th></tr></thead>
              <tbody>
                <tr><td>Lewat</td><td className="text-end">{fmt(st.lewat)}</td><td className="text-end">{fmt(cst.lewat)}</td></tr>
                <tr><td>Berhenti</td><td className="text-end">{fmt(st.berhenti)}</td><td className="text-end">{fmt(cst.berhenti)}</td></tr>
                <tr><td>Rasio berhenti</td><td className="text-end">{pctR(sr)}</td><td className="text-end">{pctR(stopRate(cst))}</td></tr>
                <tr><td>Median toko</td><td className="text-end">{pctR(b?.stopMedian ?? null)}</td><td className="text-end">{pctR(BENCH[cmp]?.stopMedian ?? null)}</td></tr>
                <tr className="fw-semibold"><td>Indeks</td><td className="text-end">{fmtIx(ix)}</td><td className="text-end">{fmtIx(cix)}</td></tr>
              </tbody>
            </table>
            <div className={dIx == null ? "text-body-secondary" : dIx >= 0.1 ? "delta-up" : dIx <= -0.1 ? "delta-down" : "text-body-secondary"}>
              <b>{fmtDelta(dIx)}</b> poin indeks {dIx == null ? "" : dIx >= 0.1 ? "— lebih menarik dibanding rak lain" : dIx <= -0.1 ? "— kurang menarik dibanding rak lain" : "— relatif tidak berubah"}
            </div>
          </>
        )}
        <div className="d-flex gap-2 flex-wrap mt-3">
          <button className="btn btn-sm btn-outline-primary" onClick={onFocus}><i className="bi bi-crosshair" /> Fokus di peta</button>
        </div>
        <div className="text-body-secondary mt-2" style={{ fontSize: 11 }}>
          Rasio mentah se-toko berubah besar antar hari (median {pctR(Math.min(...DATES.map((d) => BENCH[d].stopMedian)))}–{pctR(Math.max(...DATES.map((d) => BENCH[d].stopMedian)))}), jadi perbandingan antar tanggal memakai indeks, bukan rasio mentah. Rasio tidak dihitung bila lewat &lt; {MIN_LEWAT}.
        </div>
      </div>
    </div>
  );
}

function MapInner() {
  const { period } = usePeriod();
  const params = useSearchParams();
  const [selected, setSelected] = useState<string | null>(null);
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const [view, setView] = useState<VB | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [tour, setTour] = useState<number | null>(null);
  const [mode, setMode] = useState<"heat" | "people" | "standing" | "flow">("heat");
  const [full, setFull] = useState(false);
  const [sideTab, setSideTab] = useState<"aisle" | "mayora">("aisle");
  const [mayoraSel, setMayoraSel] = useState<string | null>(null);
  const [mayoraCat, setMayoraCat] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(true);
  const [cmp, setCmp] = useState<string | null>(null);
  const [mColor, setMColor] = useState<MColor>("brand");
  const stageRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [tbH, setTbH] = useState(0);
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTbH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const toggleFull = (on: boolean) => {
    setFull(on);
    if (on) stageRef.current?.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    // keluar dari fullscreen browser (Esc) = keluar mode layar penuh
    const onFs = () => { if (!document.fullscreenElement) setFull(false); };
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("fullscreenchange", onFs); window.removeEventListener("keydown", onKey); };
  }, []);
  useEffect(() => { document.body.classList.toggle("map-full-open", full); }, [full]);
  const [sDate, setSDate] = useState("2026-11-16");
  const [sStop, setSStop] = useState(true);
  const [sTake, setSTake] = useState(true);
  const [sHour, setSHour] = useState<number | null>(null);
  const sMeta = useStandingMeta(mode === "standing");
  const sImg = useStandingImage(mode === "standing", { date: sDate, stop: sStop, take: sTake, hour: sHour });
  const sDay = sMeta?.dates.find((d) => d.date === sDate);
  const [trail, setTrail] = useState(true);
  const people = usePeoplePlayback(mode === "people", { trail });
  const meta = usePeopleMeta(mode === "people");
  // ---- Alur belanja (28–29 Nov) ----
  const [fDate, setFDate] = useState(FLOW_DATES[0].date);
  const [fFilter, setFFilter] = useState<FlowFilter>(DEFAULT_FILTER);
  const [fDir, setFDir] = useState<FlowDir>("both");
  const [fMayora, setFMayora] = useState(false);
  const [fTrail, setFTrail] = useState<number[]>([]);
  const [preferFull, setPreferFull] = useState(true);
  const fSel = fTrail.length ? fTrail[fTrail.length - 1] : null;
  const flow = useFlowData(mode === "flow", fDate);
  const fStats = useFlowStats(flow.data, flow.geo, fFilter);
  const fFocus = useFlowFocus(flow.data, flow.geo, fFilter, fSel);
  const replay = useReplay(flow.data, fFilter);
  const pickShelf = (s: number | null) => {
    replay.stop();
    setFTrail((t) => (s == null ? [] : t[t.length - 1] === s ? t : [...t.filter((x) => x !== s), s].slice(-6)));
  };
  useEffect(() => { replay.stop(); /* data/filter berubah */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fDate]);
  const fitBox = (pts: [number, number][], minW = 1100) => {
    if (!pts.length) return;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = Math.max(x1 - x0 + 500, minW), h = Math.max(y1 - y0 + 420, minW * 0.7);
    setView({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h });
  };
  const lastFocus = useRef<number | null>(null);
  useEffect(() => {
    // zoom ke rak terpilih + rak asal/tujuan utamanya
    if (!fFocus || fSel == null || !flow.geo || lastFocus.current === fSel) { if (fSel == null) lastFocus.current = null; return; }
    lastFocus.current = fSel;
    const S = flow.geo.shelves;
    fitBox([fSel, ...fFocus.next.slice(0, 5).map((x) => x.s), ...fFocus.prev.slice(0, 5).map((x) => x.s)].map((s) => [S[s].cx, S[s].cy]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fFocus, fSel]);
  const startReplay = () => {
    const pool = fFocus?.sample.length ? fFocus.sample : null;
    if (!flow.data || !flow.geo) return;
    const d = flow.data, geo = flow.geo;
    const draw = () => {
      let j: number, tries = 0;
      if (pool) return pool[Math.floor(Math.random() * pool.length)];
      do { j = Math.floor(Math.random() * d.n); tries++; } while (tries < 50 && d.off[j + 1] - d.off[j] < 4);
      return j;
    };
    // utamakan perjalanan lengkap (mulai dekat pintu, berakhir dekat kasir) bila diminta
    let i = draw();
    if (preferFull) {
      for (let t = 0; t < 600; t++) {
        const c = draw();
        const pp = personPath(d, c, fFilter);
        if (pp.steps.length && completeness(geo, pp).kind === "full") { i = c; break; }
      }
    }
    replay.start(i);
    const S = flow.geo.shelves;
    const pts: [number, number][] = [];
    for (let k = flow.data.off[i]; k < flow.data.off[i + 1]; k++) pts.push([S[flow.data.shelf[k]].cx, S[flow.data.shelf[k]].cy]);
    fitBox(pts, 1300);
  };
  const mDate = mode === "people" ? PEOPLE_DATE : sDate;
  useEffect(() => {
    if (!inited.current) return;
    const q = new URLSearchParams();
    if (mode !== "heat") q.set("mode", mode);
    if (sDate !== "2026-11-16") q.set("date", sDate);
    if (cmp) q.set("vs", cmp);
    if (sideTab === "mayora") q.set("tab", "mayora");
    if (mayoraSel) q.set("rak", mayoraSel);
    if (mayoraCat) q.set("kat", mayoraCat);
    if (mColor !== "brand") q.set("warna", mColor);
    if (selected && sideTab === "aisle") q.set("aisle", selected);
    const qs = q.toString();
    window.history.replaceState(window.history.state, "", qs ? `?${qs}` : window.location.pathname);
  }, [mode, sDate, cmp, sideTab, mayoraSel, mayoraCat, mColor, selected]);
  useEffect(() => { if (!cmp && mColor === "delta") setMColor("index"); }, [cmp, mColor]);
  const mayoraFill = useMemo(() => {
    if (mColor === "brand") return null;
    const o: Record<string, string> = {};
    for (const s of MAYORA_SHELVES) {
      const ix = stopIndex(s, mDate);
      if (mColor === "index") o[s.name] = indexColor(ix);
      else { const c = cmp ? stopIndex(s, cmp) : null; o[s.name] = deltaColor(ix != null && c != null ? ix - c : null); }
    }
    return o;
  }, [mColor, mDate, cmp]);
  const mayoraExtra = (name: string) => {
    const s = MAYORA_SHELVES.find((x) => x.name === name)!;
    const ix = stopIndex(s, mDate);
    const c = cmp ? stopIndex(s, cmp) : null;
    return (
      <>
        <TipRow k="Indeks berhenti" v={fmtIx(ix)} />
        {cmp && <TipRow k={`vs ${fmtDate(cmp)}`} v={fmtDelta(ix != null && c != null ? ix - c : null)} />}
        <div className="text-body-secondary" style={{ fontSize: 11 }}>Klik rak untuk funnel & tren</div>
      </>
    );
  };
  const mayoraLegend = mColor === "brand" ? null : (
    <div className="mt-2" style={{ minWidth: 200 }}>
      <div className="fw-semibold" style={{ color: "var(--text-primary)" }}>
        {mColor === "index" ? `Indeks berhenti rak Mayora · ${fmtDate(mDate)}` : `Perubahan indeks · ${fmtDate(mDate)} vs ${cmp ? fmtDate(cmp) : "—"}`}
      </div>
      <div className="ramp-row">{(mColor === "index" ? INDEX_RAMP : DIV_RAMP).map((c) => <span key={c} style={{ background: c }} />)}</div>
      <div className="d-flex justify-content-between" style={{ fontSize: 11 }}>
        {mColor === "index" ? <><span>0×</span><span>1× = median toko</span><span>≥2×</span></> : <><span>turun</span><span>tetap</span><span>naik</span></>}
      </div>
      <div style={{ fontSize: 11 }}><span className="legend-dot" style={{ background: "#c8c8c8", borderRadius: 2 }} />Lewat &lt; {MIN_LEWAT} (tidak dinilai)</div>
    </div>
  );
  const pickPerson = (id: number | null) => {
    people.pickDot(id);
  };
  const j = people.journey;
  const lastJ = useRef<string | null>(null);
  useEffect(() => {
    // fokuskan peta ke jalur saat orang baru dipilih
    const key = people.pick ? `${people.pick.hour}:${people.pick.idx}` : null;
    if (!j || key === lastJ.current) { if (!key) lastJ.current = null; return; }
    lastJ.current = key;
    const [x0, y0, x1, y1] = j.bbox;
    const w = Math.max(x1 - x0 + 400, 1000), h = Math.max(y1 - y0 + 400, 760);
    setView({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h });
  }, [j, people.pick]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const ins = SLIDE_INSIGHTS.find((s) => s.id === "map")!;
  const aisleNote = SLIDE_INSIGHTS.find((s) => s.id === "aisles")!;

  // state dari URL (sekali saat dibuka) — link yang dibagikan membuka tampilan yang sama
  const inited = useRef(false);
  useEffect(() => {
    if (inited.current) return;
    inited.current = true;
    if (params.get("mode") === "standing") setMode("standing");
    if (params.get("mode") === "flow") setMode("flow");
    if (params.get("mode") === "people") {
      setMode("people");
      people.setPlaying(true);
    }
    const d = params.get("date");
    if (d && DATES.includes(d)) setSDate(d);
    const c = params.get("vs");
    if (c && DATES.includes(c)) setCmp(c);
    const w = params.get("warna") as MColor | null;
    if (w === "index" || (w === "delta" && c)) setMColor(w);
    const k = params.get("kat");
    if (k && MAYORA_CATEGORIES.includes(k)) setMayoraCat(k);
    const r = params.get("rak");
    if (r && MAYORA_SHELVES.some((x) => x.name === r)) {
      setSideTab("mayora"); setMayoraSel(r);
      const b = mayoraFocusBox(r); if (b) setView(b);
    } else if (params.get("tab") === "mayora") setSideTab("mayora");
    const a = params.get("aisle");
    if (a) {
      setSelected(a);
      const b = focusBox(a);
      if (b) setView(b);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  // pemutaran jam
  useEffect(() => {
    if (!playing) {
      if (timer.current) clearInterval(timer.current);
      return;
    }
    timer.current = setInterval(() => {
      setHour((h) => (h == null || h >= HOURS.length - 1 ? 0 : h + 1));
    }, 1100);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [playing]);

  const pick = (n: string | null) => {
    setTour(null);
    if (n) setSideOpen(true);
    setSelected(n);
  };
  const focus = (n: string) => {
    const b = focusBox(n);
    if (b) setView({ ...b });
  };

  const goTour = (i: number | null) => {
    setTour(i);
    if (i == null) return;
    setMode("heat");
    people.setPlaying(false);
    const step = TOUR[i];
    setSelected(null);
    if (step.aisle) {
      setView(focusBox(step.aisle, 380));
      setLayers((l) => ({ ...l, route: false, top3: true }));
    } else {
      setView({ ...PRESETS.aisles.vb });
      setLayers((l) => ({ ...l, route: i === TOUR.length - 1, top3: true }));
    }
  };


  // ---------------- Mode, panduan, cari cepat, shortcut ----------------
  const MODES = ["heat", "people", "standing", "flow"] as const;
  type Mode = (typeof MODES)[number];
  function switchMode(m: Mode) {
    if (m === mode) return;
    setTour(null); setHour(null); setPlaying(false);
    setMode(m);
    people.setPlaying(m === "people");
    if (m === "flow") { setView({ ...PRESETS.supermarket.vb }); setSelected(null); }
  }
  const [guideOpen, setGuideOpenS] = useState(true);
  useEffect(() => { try { if (localStorage.getItem("peta-guide") === "0") setGuideOpenS(false); } catch { /* */ } }, []);
  const setGuideOpen = (v: boolean) => { setGuideOpenS(v); try { localStorage.setItem("peta-guide", v ? "1" : "0"); } catch { /* */ } };
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [geoAll, setGeoAll] = useState<FlowGeo | null>(null);
  useEffect(() => { if (searchOpen && !geoAll) loadGeo().then(setGeoAll).catch(() => {}); }, [searchOpen, geoAll]);

  // langkah yang pernah selesai tetap dicentang selama sesi
  const conds: Record<string, boolean> = {
    "heat-aisle": !!selected, "heat-hour": hour != null, "heat-mayora": sideTab === "mayora" && sideOpen, "heat-tour": tour != null,
    "people-pick": !!j, "people-mayora": !!j && !!mayoraSel, "people-time": people.time >= 17 * 3600,
    "st-date": sDate !== "2026-11-16", "st-hour": sHour != null, "st-mayora": !!mayoraSel,
    "flow-shelf": fSel != null, "flow-dir": fDir !== "both", "flow-chain": fTrail.length > 1, "flow-replay": !!replay.st,
  };
  const [seen, setSeen] = useState<Record<string, true>>({});
  useEffect(() => {
    const add = Object.keys(conds).filter((k) => conds[k] && !seen[k]);
    if (add.length) setSeen((x) => { const n = { ...x }; for (const k of add) n[k] = true; return n; });
  });
  const done = (k: string) => conds[k] || !!seen[k];
  const openMayoraTab = () => { setSideTab("mayora"); setSideOpen(true); setLayers((l) => ({ ...l, mayora: true })); };
  const topFlowShelf = () => {
    if (!fStats) return null;
    let b = -1, bv = -1;
    for (let i = 0; i < fStats.visits.length; i++) if (fStats.visits[i] > bv && (!fMayora || flow.geo?.shelves[i].m)) { bv = fStats.visits[i]; b = i; }
    return b < 0 ? null : b;
  };
  const satDate = sMeta?.dates.find((d) => d.date === "2026-11-28")?.date ?? sMeta?.dates[sMeta.dates.length - 1]?.date;
  const guide: { label: string; icon: string; intro: string; steps: GuideStep[] } =
    mode === "heat" ? {
      label: "Heatmap aisle", icon: "bi-thermometer-half", intro: "Makin merah aisle-nya, makin banyak orang yang melintas.",
      steps: [
        { id: "heat-aisle", title: "Buka aisle", done: done("heat-aisle"),
          text: <>Arahkan kursor ke aisle untuk melihat angkanya, lalu <b>klik</b> untuk membuka detail di panel kanan.</>,
          action: { label: "Buka aisle #1", icon: "bi-cursor", run: () => { setSideTab("aisle"); setSideOpen(true); pick(AISLES[0].name); focus(AISLES[0].name); } } },
        { id: "heat-hour", title: "Per jam", done: done("heat-hour"),
          text: <>Geser slider jam di toolbar atau tekan <kbd>Spasi</kbd> untuk memutar traffic pintu masuk per jam.</>,
          action: { label: "Putar per jam", icon: "bi-play-fill", run: () => { if (hour == null) setHour(0); setPlaying(true); } } },
        { id: "heat-mayora", title: "Rak Mayora", done: done("heat-mayora"),
          text: <>Tab <b>Rak Mayora</b> menyorot 41 rak Mayora di peta. Klik satu rak untuk funnel lewat → berhenti → ambil.</>,
          action: { label: "Buka Rak Mayora", icon: "bi-star-fill", run: openMayoraTab } },
        { id: "heat-tour", title: "Tur insight", done: done("heat-tour"),
          text: <>Tur singkat 5 langkah yang merangkum temuan utama laporan: 3 aisle teratas dan rute inspeksi.</>,
          action: { label: "Mulai tur", icon: "bi-play-circle", run: () => goTour(0) } },
      ],
    } : mode === "people" ? {
      label: "Pergerakan orang", icon: "bi-people-fill", intro: "Setiap titik = 1 orang. Warna = sedang jalan, berhenti, atau mengambil produk.",
      steps: [
        { id: "people-pick", title: "Pilih orang", done: done("people-pick"),
          text: <><b>Klik satu titik</b> untuk melihat jalur lengkapnya, lama di toko, dan rak Mayora yang ia lewati.</>,
          action: { label: "Pilih orang acak", icon: "bi-shuffle", run: () => { const d = people.dots; if (d.length) pickPerson(d[Math.floor(Math.random() * d.length)].id); } } },
        { id: "people-mayora", title: "Rak yang dilewati", done: done("people-mayora"),
          text: <>Di kartu perjalanan (kiri atas), klik label rak Mayora untuk membuka funnel rak itu di panel kanan.</> },
        { id: "people-time", title: "Jam ramai", done: done("people-time"),
          text: <>Klik batang jam di kartu kiri atas, atau lompat langsung ke jam ramai sore. <kbd>Spasi</kbd> = putar/jeda.</>,
          action: { label: "Lompat ke 17:00", icon: "bi-skip-forward-fill", run: () => { people.setTime(17 * 3600); people.setPlaying(true); } } },
      ],
    } : mode === "standing" ? {
      label: "Titik berdiri", icon: "bi-geo-alt-fill", intro: "Setiap titik = 1 orang yang berdiri. Warnanya membedakan berhenti dan mengambil produk (lihat legenda).",
      steps: [
        { id: "st-date", title: "Pilih tanggal", done: done("st-date"),
          text: <>Pilih tanggal di toolbar. Sabtu–Minggu biasanya jauh lebih ramai.</>,
          action: satDate ? { label: "Lihat Sabtu 28 Nov", icon: "bi-calendar-event", run: () => setSDate(satDate) } : undefined },
        { id: "st-hour", title: "Pilih jam", done: done("st-hour"),
          text: <>Klik batang jam di kartu kiri atas untuk melihat satu jam saja. Klik lagi untuk kembali ke semua jam.</>,
          action: { label: "Lihat jam 17:00", icon: "bi-clock", run: () => setSHour(17) } },
        { id: "st-mayora", title: "Funnel rak Mayora", done: done("st-mayora"),
          text: <>Di tab <b>Rak Mayora</b>, klik satu rak untuk melihat berapa yang lewat, berhenti, dan mengambil, serta indeks dibanding rak lain.</>,
          action: { label: "Buka Rak Mayora", icon: "bi-star-fill", run: openMayoraTab } },
      ],
    } : {
      label: "Alur belanja", icon: "bi-signpost-split-fill", intro: "Lihat urutan rak yang dikunjungi pembeli: dari mana mereka datang dan ke mana sesudahnya.",
      steps: [
        { id: "flow-shelf", title: "Pilih rak", done: done("flow-shelf"),
          text: <><b>Klik rak</b> di peta atau di daftar kanan. Partikel akan mengalir dari rak asal ke rak tujuan.</>,
          action: { label: fMayora ? "Pilih rak Mayora teramai" : "Pilih rak teramai", icon: "bi-cursor", run: () => { const b = topFlowShelf(); if (b != null) { setSideOpen(true); pickShelf(b); } } } },
        { id: "flow-dir", title: "Baca arah", done: done("flow-dir"),
          text: <><span style={{ color: "var(--flow-prev)", fontWeight: 700 }}>Oranye</span> = rak sebelum (datang dari), <span style={{ color: "var(--flow-next)", fontWeight: 700 }}>biru</span> = rak sesudah (lalu ke). Nomor #1 = paling sering. Ganti arah di toolbar untuk fokus satu sisi.</>,
          action: { label: "Tampilkan Datang dari", icon: "bi-arrow-left", run: () => setFDir("prev") } },
        { id: "flow-chain", title: "Telusuri", done: done("flow-chain"),
          text: <>Klik rak di daftar <b>Lalu ke</b> untuk mengikuti pembeli ke rak berikutnya. Jejaknya muncul di atas panel dan bisa diklik untuk kembali.</>,
          action: fFocus?.next[0] && flow.geo ? { label: `Ikuti ke ${(() => { const n = flow.geo!.shelves[fFocus.next[0].s].n; return n.length > 22 ? n.slice(0, 21) + "…" : n; })()}`, icon: "bi-arrow-right", run: () => pickShelf(fFocus.next[0].s) } : undefined },
        { id: "flow-replay", title: "Replay", done: done("flow-replay"),
          text: <>Tonton perjalanan 1 pembeli dari rak ke rak. Label hijau <b>Perjalanan lengkap</b> = kemungkinan dari pintu sampai kasir.</>,
          action: flow.data ? { label: "Putar replay", icon: "bi-play-circle", run: startReplay } : undefined },
      ],
    };

  const searchItems: SearchItem[] = !searchOpen ? [] : (() => {
    const it: SearchItem[] = [];
    const modeMeta: [Mode, string, string][] = [["heat", "Heatmap aisle", "bi-thermometer-half"], ["people", "Pergerakan orang", "bi-people-fill"], ["standing", "Titik berdiri", "bi-geo-alt-fill"], ["flow", "Alur belanja", "bi-signpost-split-fill"]];
    modeMeta.forEach(([m, l, ic], i) => it.push({ id: `m-${m}`, group: "Mode", label: l, sub: mode === m ? "aktif" : undefined, icon: ic, hint: String(i + 1), run: () => switchMode(m) }));
    it.push({ id: "a-tour", group: "Aksi", label: "Tur insight top 3", icon: "bi-play-circle", run: () => goTour(0) });
    it.push({ id: "a-guide", group: "Aksi", label: guideOpen ? "Sembunyikan panduan" : "Tampilkan panduan", icon: "bi-lightbulb", hint: "G", run: () => setGuideOpen(!guideOpen) });
    it.push({ id: "a-full", group: "Aksi", label: full ? "Keluar layar penuh" : "Layar penuh", icon: "bi-arrows-fullscreen", hint: "F", run: () => toggleFull(!full) });
    it.push({ id: "a-help", group: "Aksi", label: "Bantuan & shortcut", icon: "bi-question-circle", hint: "?", run: () => setHelpOpen(true) });
    Object.entries(PRESETS).forEach(([k, p]) => it.push({ id: `v-${k}`, group: "Aksi", label: `Zoom ke ${p.label}`, icon: "bi-zoom-in", run: () => { setTour(null); setView({ ...p.vb }); } }));
    AISLES.forEach((a) => it.push({ id: `ai-${a.name}`, group: "Aisle", label: a.name, sub: `#${a.rank} · ${pct(a.combined.share)} crossing`, icon: "bi-bar-chart-steps",
      run: () => { if (mode === "flow") switchMode("heat"); setSideTab("aisle"); setSideOpen(true); pick(a.name); focus(a.name); } }));
    MAYORA_SHELVES.forEach((m) => { const sp = splitShelfName(m.name); it.push({ id: `my-${m.name}`, group: "Rak Mayora", label: sp.label, sub: `${m.category}${sp.id ? ` · #${sp.id}` : ""}`, icon: "bi-star-fill", color: MAYORA_RED, keywords: "mayora",
      run: () => { if (mode === "flow") switchMode("heat"); openMayoraTab(); setMayoraSel(m.name); const b = mayoraFocusBox(m.name); if (b) setView(b); } }); });
    const g = flow.geo ?? geoAll;
    g?.shelves.forEach((sh, i) => it.push({ id: `fs-${i}`, group: "Rak · alur belanja", label: sh.n, sub: `${g.aisles[sh.a] ?? "—"} · #${sh.k}${sh.m ? " · Mayora" : ""}`, icon: "bi-signpost-split", color: sh.m ? MAYORA_RED : undefined, keywords: `${sh.k} ${sh.m ? "mayora " + sh.m : ""}`,
      run: () => { switchMode("flow"); setSideOpen(true); pickShelf(i); } }));
    return it;
  })();

  keyRef.current = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen((o) => !o); setHelpOpen(false); return; }
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (searchOpen || helpOpen) { if (e.key === "Escape") { setSearchOpen(false); setHelpOpen(false); } return; }
    const k = e.key;
    if (k === "?" || (k === "/" && e.shiftKey)) { e.preventDefault(); setHelpOpen(true); }
    else if (k === "/") { e.preventDefault(); setSearchOpen(true); }
    else if (k >= "1" && k <= "4") switchMode(MODES[Number(k) - 1]);
    else if (k === "g" || k === "G") setGuideOpen(!guideOpen);
    else if (k === "f" || k === "F") toggleFull(!full);
    else if (k === " ") {
      e.preventDefault();
      if (mode === "flow") { if (replay.st) replay.toggle(); else startReplay(); }
      else if (mode === "people") people.setPlaying(!people.playing);
      else if (mode === "heat") { if (hour == null) setHour(0); setPlaying((p) => !p); }
    } else if (k === "Escape") {
      if (mode === "flow" && replay.st) replay.stop();
      else if (mode === "flow" && fTrail.length) pickShelf(null);
      else if (mode === "people" && j) pickPerson(null);
      else if (tour != null) goTour(null);
      else if (mayoraSel) setMayoraSel(null);
      else if (selected) setSelected(null);
      else if (full) toggleFull(false);
    }
  };
  const highlight = tour != null ? (TOUR[tour].aisle ? [TOUR[tour].aisle!] : TOP3_NAMES) : null;
  const avg = hourlyAvgPerDay(period);

  return (
    <>
      <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} items={searchItems} />
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} onMode={(i) => switchMode(MODES[i])} />
      <PageHeader title="Peta Aisle Interaktif" sub={ins.headline} crumb="Peta Aisle" />
      <div className="app-content">
        <div className="container-fluid">
          <div ref={stageRef} className={`map-stage ${full ? "map-full" : ""} ${!sideOpen ? "side-closed" : ""}`}
            style={{ ["--tb-h" as string]: `${tbH}px` } as React.CSSProperties}>
          {/* Toolbar */}
          <div className="card mb-3 map-toolbar tb" ref={toolbarRef}>
            <div className="tb-top">
              <div className="tb-tabs" role="tablist" aria-label="Mode peta">
                {([
                  ["heat", "Heatmap aisle", "bi-thermometer-half", "Aisle mana yang paling ramai?"],
                  ["people", "Pergerakan orang", "bi-people-fill", "Bagaimana orang bergerak sepanjang hari?"],
                  ["standing", "Titik berdiri", "bi-geo-alt-fill", "Di mana orang berhenti & mengambil produk?"],
                  ["flow", "Alur belanja", "bi-signpost-split-fill", "Dari rak mana pembeli datang & ke mana sesudahnya?"],
                ] as const).map(([m, l, ic, t], i) => (
                  <button key={m} role="tab" aria-selected={mode === m} className={`tb-tab ${mode === m ? "on" : ""}`} onClick={() => switchMode(m)} title={`${t} (${i + 1})`}>
                    <span className="ic"><i className={`bi ${ic}`} /></span>
                    <span className="lb">{l}</span>
                    {m === "flow" && <span className="tb-new">Baru</span>}
                  </button>
                ))}
              </div>
              <div className="tb-actions">
                <button className="tb-search" onClick={() => setSearchOpen(true)} title="Cari aisle, rak, atau perintah (⌘K atau /)">
                  <i className="bi bi-search" /><span className="ph">Cari rak atau aisle…</span><kbd>⌘K</kbd>
                </button>
                <MenuButton icon="bi-aspect-ratio" label="Area" title="Zoom ke area">
                  {(close) => Object.entries(PRESETS).map(([k, p]) => (
                    <button key={k} className="tb-menu-item" onClick={() => { setTour(null); setView({ ...p.vb }); close(); }}>
                      <i className="bi bi-zoom-in" />{p.label}
                    </button>
                  ))}
                </MenuButton>
                <LayerMenu layers={layers} setLayers={setLayers} />
                <span className="tb-sep" />
                <button className="tb-icon" onClick={() => setHelpOpen(true)} title="Cara pakai & shortcut (?)" aria-label="Bantuan"><i className="bi bi-question-lg" /></button>
                <button className={`tb-icon ${sideOpen ? "on" : ""}`} onClick={() => setSideOpen(!sideOpen)} title={sideOpen ? "Sembunyikan panel" : "Tampilkan panel"} aria-pressed={sideOpen} aria-label="Panel samping">
                  <i className="bi bi-layout-sidebar-reverse" />
                </button>
                <button className={`tb-icon ${full ? "on" : ""}`} onClick={() => toggleFull(!full)} title={full ? "Keluar layar penuh (Esc)" : "Layar penuh (F)"} aria-label="Layar penuh">
                  <i className={`bi ${full ? "bi-fullscreen-exit" : "bi-arrows-fullscreen"}`} />
                </button>
              </div>
            </div>
            <div className="tb-ctx">
              {mode === "flow" ? (
                <FlowToolbar date={fDate} setDate={setFDate} f={fFilter} setF={setFFilter} dir={fDir} setDir={setFDir}
                  mayoraOnly={fMayora} setMayoraOnly={setFMayora} persons={fStats?.persons ?? null} loading={flow.loading} />
              ) : mode === "standing" ? (
                <>
                  <div className="tb-field grow">
                    <span className="tb-label">Tanggal</span>
                    <div className="tb-dates" role="group" aria-label="Tanggal">
                      {(sMeta?.dates ?? []).map((d) => {
                        const dd = new Date(d.date + "T00:00:00");
                        const wk = dd.getDay() === 0 || dd.getDay() >= 5;
                        return (
                          <button key={d.date} className={`tb-date ${sDate === d.date ? "on" : ""} ${wk ? "wk" : ""}`} onClick={() => setSDate(d.date)}
                            title={`${d.day}, ${d.date} · ${fmt(d.dots)} titik`}>
                            <span className="dow">{d.day.slice(0, 3)}</span>
                            <span className="dnum">{dd.getDate()}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="tb-field">
                    <span className="tb-label">Tampilkan</span>
                    <div className="d-flex gap-1">
                      {([1, 2] as const).map((a) => {
                        const on = a === 1 ? sStop : sTake;
                        return (
                          <button key={a} className={`tb-chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => (a === 1 ? setSStop : setSTake)(!on)}>
                            <span className="legend-dot" style={{ background: STAND_COLOR[a] }} />{STAND_LABEL[a]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="tb-field">
                    <span className="tb-label">Jam</span>
                    <select className="tb-select" value={sHour ?? ""} aria-label="Jam"
                      onChange={(e) => setSHour(e.target.value === "" ? null : Number(e.target.value))}>
                      <option value="">Semua jam</option>
                      {HOURS.map((h, i) => <option key={h} value={8 + i}>{h}</option>)}
                    </select>
                  </div>
                </>
              ) : mode === "people" ? (
                <>
                  <div className="tb-field grow">
                    <span className="tb-label">Waktu · Senin 16 Nov</span>
                    <div className="tb-player">
                      <button className="tb-play" onClick={() => people.setPlaying(!people.playing)} title={people.playing ? "Jeda (Spasi)" : "Putar (Spasi)"} aria-label={people.playing ? "Jeda" : "Putar"}>
                        <i className={`bi ${people.playing ? "bi-pause-fill" : "bi-play-fill"}`} />
                      </button>
                      <input type="range" className="form-range tb-range" min={DAY_START} max={DAY_END - 10} step={10}
                        value={Math.floor(people.time)} onChange={(e) => { people.setPlaying(false); people.setTime(Number(e.target.value)); }} aria-label="Waktu" />
                      <span className="tb-clock">{fmtClock(people.time)}</span>
                    </div>
                  </div>
                  <div className="tb-field">
                    <span className="tb-label">Kecepatan</span>
                    <div className="tb-seg" role="group" aria-label="Kecepatan">
                      {[5, 10, 30, 60].map((s) => (
                        <button key={s} className={people.speed === s ? "on" : ""} onClick={() => people.setSpeed(s)}>{s}×</button>
                      ))}
                    </div>
                  </div>
                  <div className="tb-field">
                    <span className="tb-label">Jejak</span>
                    <button className={`tb-chip ${trail ? "on" : ""}`} aria-pressed={trail} onClick={() => setTrail(!trail)}>
                      <i className="bi bi-bezier2" />1 menit terakhir
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="tb-field grow">
                    <span className="tb-label">Traffic pintu masuk per jam · {PERIODS[period].label}</span>
                    <div className="tb-player">
                      <button className="tb-play" onClick={() => { if (hour == null) setHour(0); setPlaying(!playing); }} title="Putar traffic per jam (Spasi)" aria-label={playing ? "Jeda" : "Putar"}>
                        <i className={`bi ${playing ? "bi-pause-fill" : "bi-play-fill"}`} />
                      </button>
                      <input type="range" className="form-range tb-range" min={0} max={HOURS.length - 1} value={hour ?? 12}
                        onChange={(e) => { setPlaying(false); setHour(Number(e.target.value)); }} aria-label="Jam" />
                      <span className="tb-clock">{hour != null ? <>{HOURS[hour]} <small>· {fmt(Math.round(avg[hour]))}/hari</small></> : <small>Semua jam</small>}</span>
                      {hour != null && (
                        <button className="tb-icon sm" onClick={() => { setHour(null); setPlaying(false); }} title="Kembali ke semua jam" aria-label="Matikan mode jam"><i className="bi bi-x-lg" /></button>
                      )}
                    </div>
                  </div>
                  <div className="tb-field">
                    <span className="tb-label">Ringkasan</span>
                    <button className={`tb-cta ${tour != null ? "on" : ""}`} onClick={() => goTour(tour == null ? 0 : null)}>
                      <i className={`bi ${tour != null ? "bi-stop-fill" : "bi-stars"}`} />{tour != null ? "Akhiri tur" : "Tur insight top 3"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="row g-3">
            <div className={`${sideOpen ? "col-xl-9" : "col-12"} map-col`}>
              <div className="card">
                <div className="card-body p-2">
                  <FloorplanMap
                    period={period}
                    selected={selected}
                    onSelect={pick}
                    layers={mode === "flow" ? { ...layers, mayora: false, shelves: false, top3: false, route: false } : layers}
                    height={full ? "100vh" : "min(72vh, 760px)"}
                    hourIndex={mode === "people" || mode === "flow" ? null : hour}
                    svgOverlay={mode === "flow" && flow.geo && fStats ? (ctx) => (
                      <FlowLayer ctx={ctx} geo={flow.geo!} stats={fStats} focus={fFocus} sel={fSel} onSel={pickShelf} dir={fDir}
                        replay={replay.st} mayoraOnly={fMayora} />
                    ) : undefined}
                    view={view}
                    highlight={highlight}
                    peopleMode={mode !== "heat"}
                    mayoraDate={mDate}
                    mayoraFill={layers.mayora ? mayoraFill : null}
                    mayoraExtra={mayoraExtra}
                    journey={mode === "people" ? j : null}
                    onPersonPick={mode === "people" ? pickPerson : undefined}
                    dimHeat={mode === "heat" && sideOpen && sideTab === "mayora" && layers.mayora}
                    mayoraSelected={mayoraSel}
                    mayoraCategory={mayoraCat}
                    onMayoraSelect={(n) => { setMayoraSel(n); if (n) { setSideTab("mayora"); setSideOpen(true); } }}
                    overlayImage={mode === "standing" ? sImg.url : null}
                    legendOverride={mode === "flow" ? <FlowLegend sel={fSel != null} replay={!!replay.st} /> : mode === "standing" ? (
                      <>
                        <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>1 titik = 1 pengunjung berdiri di satu lokasi</div>
                        <div className="d-flex flex-wrap gap-2">
                          {([1, 2] as const).map((a) => <span key={a}><span className="legend-dot" style={{ background: STAND_COLOR[a] }} />{STAND_LABEL[a]}</span>)}
                        </div>
                        <div className="mt-1" style={{ fontSize: 11 }}>Makin pekat = makin banyak orang berdiri di situ</div>
                        {layers.mayora && mayoraLegend}
                      </>
                    ) : mode === "heat" && sideOpen && sideTab === "mayora" && layers.mayora ? (
                      <>
                        <div className="fw-semibold mb-1 d-flex align-items-center gap-1" style={{ color: "var(--text-primary)" }}>
                          <span className="legend-dot" style={{ background: MAYORA_RED, borderRadius: 2 }} />Rak kategori Mayora ({MAYORA_SHELVES.length})
                        </div>
                        <div style={{ fontSize: 11 }}>Arahkan kursor ke rak untuk angka pengunjung · heatmap aisle diredupkan</div>
                        {mayoraLegend}
                      </>
                    ) : mode === "heat" && layers.mayora && mayoraLegend ? <>{mayoraLegend}</> : undefined}
                    peopleDots={mode === "people" ? people.dots : []}
                    peopleTrail={mode === "people" ? people.trail : []}
                  >
                    {!sideOpen && (
                      <button className="side-reopen" onClick={() => setSideOpen(true)} title="Tampilkan panel aisle">
                        <i className="bi bi-chevron-bar-left" /><span>Aisle</span>
                      </button>
                    )}
                    {mode === "flow" && flow.geo && replay.st && (
                      <ReplayCard geo={flow.geo} rp={replay.st} ctl={replay} onNext={startReplay} preferFull={preferFull} setPreferFull={setPreferFull} />
                    )}
                    {mode === "flow" && !replay.st && (
                      <div className="people-panel flow-intro">
                        {flow.error ? <div className="text-danger">Gagal memuat data: {flow.error}</div> : flow.loading ? (
                          <div><span className="spinner-border spinner-border-sm me-2" />Memuat alur belanja {FLOW_DATES.find((d) => d.date === fDate)?.label}…</div>
                        ) : (
                          <>
                            <div className="text-body-secondary" style={{ fontSize: 11 }}>{FLOW_DATES.find((d) => d.date === fDate)?.label} · {String(fFilter.h0).padStart(2, "0")}:00–{String(fFilter.h1 + 1).padStart(2, "0")}:00</div>
                            <div className="d-flex align-items-baseline justify-content-between">
                              <span className="count" style={{ fontSize: "1.45rem" }}>{fmt(fStats?.persons ?? 0)}</span><span className="text-body-secondary">pembeli</span>
                            </div>
                            <div className="mt-1" style={{ fontSize: 12 }}>
                              {fSel == null ? <><i className="bi bi-hand-index me-1" />Klik rak mana saja untuk melihat alurnya.</> : <>Partikel mengalir dari rak asal → rak terpilih → rak tujuan.</>}
                            </div>
                            <button className="btn btn-sm btn-outline-secondary w-100 mt-2" onClick={startReplay}><i className="bi bi-shuffle me-1" />Putar pembeli acak</button>
                          </>
                        )}
                      </div>
                    )}
                    {mode === "standing" && (
                      <div className="people-panel">
                        <div className="text-body-secondary" style={{ fontSize: 11 }}>
                          {sDay ? `${sDay.day}, ${new Date(sDate + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}` : sDate}
                          {sHour != null ? ` · ${String(sHour).padStart(2, "0")}:00–${String(sHour + 1).padStart(2, "0")}:00` : " · 08:00–22:00"}
                        </div>
                        <div className="d-flex align-items-baseline justify-content-between">
                          <span className="count" style={{ fontSize: "1.45rem" }}>{sImg.loading && !sImg.url ? "…" : fmt(sImg.shown)}</span>
                          <span className="text-body-secondary">titik</span>
                        </div>
                        {sDay && (
                          <>
                            <div className="d-flex gap-3 my-1" style={{ fontSize: 12 }}>
                              <span><span className="legend-dot" style={{ background: STAND_COLOR[1] }} />Berhenti <b>{fmt(sImg.byAct.stop)}</b></span>
                              <span><span className="legend-dot" style={{ background: STAND_COLOR[2] }} />Ambil <b>{fmt(sImg.byAct.take)}</b></span>
                            </div>
                            <div className="text-body-secondary" style={{ fontSize: 11 }}>{fmt(sDay.visitors)} ID pengunjung yang berdiri (sepanjang hari)</div>
                            <div className="hour-bars" title="Jumlah titik per jam — klik untuk filter jam">
                              {sDay.byHour.map((v, i) => {
                                const max = Math.max(...sDay.byHour);
                                return (
                                  <button key={i} className={sHour === 8 + i ? "on" : ""} style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
                                    onClick={() => setSHour(sHour === 8 + i ? null : 8 + i)} aria-label={`${HOURS[i]}: ${fmt(v)} titik`} title={`${HOURS[i]} · ${fmt(v)} titik`} />
                                );
                              })}
                            </div>
                            <div className="d-flex justify-content-between text-body-secondary" style={{ fontSize: 10 }}><span>08</span><span>15</span><span>21</span></div>
                            {sDate !== "2026-11-16" && <div className="small mt-1 text-body-secondary"><i className="bi bi-info-circle me-1" />Setelah periode laporan (10–16 Nov).</div>}
                            {sDay.measuredShare < 0.95 && (
                              <div className="small mt-1 text-warning-emphasis"><i className="bi bi-exclamation-triangle me-1" />{pct((1 - sDay.measuredShare) * 100, 0)} baris hari ini estimasi dan tidak digambar — titik lebih sedikit.</div>
                            )}
                          </>
                        )}
                        {sImg.error && <div className="text-danger small mt-1">Gagal memuat data: {sImg.error}</div>}
                      </div>
                    )}
                    {mode === "people" && (
                      <div className="people-panel">
                        <div className="text-body-secondary" style={{ fontSize: 11 }}>Senin, 16 Nov 2026 · lintasan per pengunjung</div>
                        <div className="d-flex align-items-baseline justify-content-between">
                          <span className="clock">{fmtClock(people.time)}</span>
                          <span className="text-end"><span className="count">{people.loading ? "…" : fmt(people.active)}</span><span className="text-body-secondary"> orang</span></span>
                        </div>
                        {meta && (
                          <>
                            <div className="hour-bars" title="Jumlah lintasan pengunjung per jam — klik untuk lompat">
                              {meta.hours.map((h) => {
                                const max = Math.max(...meta.hours.map((x) => x.tracks));
                                const on = Math.floor(people.time / 3600) === h.hour;
                                return (
                                  <button key={h.hour} className={on ? "on" : ""} style={{ height: `${Math.max(8, (h.tracks / max) * 100)}%` }}
                                    onClick={() => people.setTime(h.hour * 3600)} aria-label={`Jam ${h.hour}:00, ${h.tracks} lintasan`}
                                    title={`${String(h.hour).padStart(2, "0")}:00 · ${fmt(h.tracks)} lintasan pengunjung`} />
                                );
                              })}
                            </div>
                            <div className="d-flex justify-content-between text-body-secondary" style={{ fontSize: 10 }}><span>08</span><span>15</span><span>21</span></div>
                          </>
                        )}
                        {people.error && <div className="text-danger small mt-1">Gagal memuat data: {people.error}</div>}
                        {j ? (
                          <div className="journey-card">
                            <div className="d-flex justify-content-between align-items-center">
                              <span className="fw-bold"><i className="bi bi-person-walking me-1" style={{ color: "var(--journey)" }} />Perjalanan 1 ID</span>
                              <button className="btn btn-sm btn-link text-body-secondary p-0" onClick={() => pickPerson(null)} aria-label="Tutup perjalanan"><i className="bi bi-x-lg" /></button>
                            </div>
                            <div className="kv"><span>Terdeteksi</span><b>{fmtClock(j.t0).slice(0, 5)}–{fmtClock(j.t1).slice(0, 5)}</b></div>
                            <div className="kv"><span>Lama · jarak</span><b>{Math.round((j.t1 - j.t0) / 60)} mnt · {Math.round(j.dist)} m</b></div>
                            <div className="kv"><span><span className="legend-dot" style={{ background: ACTION_COLOR[1] }} />Berhenti</span><b>{Math.round(j.stopSec)} dtk</b></div>
                            <div className="kv"><span><span className="legend-dot" style={{ background: ACTION_COLOR[2] }} />Ambil produk</span><b>{Math.round(j.takeSec)} dtk</b></div>
                            <div className="mt-1" style={{ fontSize: 11 }}>
                              {j.mayora.length ? <>Rak Mayora yang dilalui ({j.mayora.length}):</> : <span className="text-body-secondary">Tidak melewati rak Mayora.</span>}
                              <div>
                                {j.mayora.slice(0, 8).map((m) => (
                                  <button key={m.name} className="tag" title={m.name}
                                    onClick={() => { setMayoraSel(m.name); setSideTab("mayora"); setSideOpen(true); setLayers((l) => ({ ...l, mayora: true })); }}>
                                    <span className="legend-dot" style={{ background: m.act ? ACTION_COLOR[m.act] : MAYORA_RED, marginRight: 0 }} />{m.label}
                                  </button>
                                ))}
                                {j.mayora.length > 8 && <span className="text-body-secondary"> +{j.mayora.length - 8}</span>}
                              </div>
                            </div>
                            <div className="text-body-secondary mt-1" style={{ fontSize: 10.5 }}>
                              ○ masuk · ■ terakhir terdeteksi. {j.clipped ? "Lintasan terpotong di batas file jam. " : ""}1 ID bisa hanya sebagian perjalanan orang — bila re-ID terputus, ia berlanjut sebagai ID lain.
                            </div>
                          </div>
                        ) : (
                          <div className="text-body-secondary mt-1" style={{ fontSize: 11 }}><i className="bi bi-hand-index me-1" />Klik titik untuk lihat perjalanannya</div>
                        )}
                      </div>
                    )}
                    {tour == null && (
                      <CoachCard key={mode} modeLabel={guide.label} modeIcon={guide.icon} intro={guide.intro} steps={guide.steps}
                        open={guideOpen} setOpen={setGuideOpen} onHelp={() => setHelpOpen(true)} />
                    )}
                    {tour != null && (
                      <div className="tour-card">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <span className="small text-body-secondary">Tur insight · {tour + 1}/{TOUR.length}</span>
                          <button className="btn btn-sm btn-link text-body-secondary p-0" onClick={() => goTour(null)} aria-label="Tutup tur"><i className="bi bi-x-lg" /></button>
                        </div>
                        <div className="fw-bold mb-1">{TOUR[tour].title}</div>
                        <div className="small mb-2">{TOUR[tour].text}</div>
                        <div className="d-flex justify-content-between align-items-center">
                          <div className="d-flex gap-1">
                            {TOUR.map((_, i) => (
                              <span key={i} onClick={() => goTour(i)} style={{ width: 8, height: 8, borderRadius: 4, cursor: "pointer", background: i === tour ? "var(--accent)" : "var(--axis)" }} />
                            ))}
                          </div>
                          <div className="d-flex gap-2">
                            <button className="btn btn-sm btn-outline-secondary" disabled={tour === 0} onClick={() => goTour(tour - 1)}><i className="bi bi-chevron-left" /></button>
                            {tour < TOUR.length - 1 ? (
                              <button className="btn btn-sm btn-primary" onClick={() => goTour(tour + 1)}>Lanjut <i className="bi bi-chevron-right" /></button>
                            ) : (
                              <button className="btn btn-sm btn-success" onClick={() => goTour(null)}>Selesai <i className="bi bi-check2" /></button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </FloorplanMap>
                  <div className="map-hints d-flex flex-wrap justify-content-between gap-2 px-2 pt-2 small text-body-secondary">
                    <span><i className="bi bi-mouse" /> Scroll untuk zoom · seret untuk geser · <kbd>⌘K</kbd> cari rak · <kbd>?</kbd> bantuan</span>
                    <span>Geometri aisle dari referensi rak AEON BSD; warna = share {PERIODS[period].label}</span>
                  </div>
                </div>
              </div>
            </div>
            {sideOpen && mode === "flow" && (
            <div className="col-xl-3 side-col">
              <button className="side-hide" onClick={() => setSideOpen(false)} title="Sembunyikan panel" aria-label="Sembunyikan panel"><i className="bi bi-chevron-bar-right" /></button>
              <FlowPanel geo={flow.geo} stats={fStats} focus={fFocus} sel={fSel} onSel={pickShelf} trail={fTrail}
                onTrail={(i) => setFTrail((t) => t.slice(0, i + 1))} f={fFilter} setF={setFFilter} onReplay={startReplay} mayoraOnly={fMayora} date={fDate} />
            </div>
            )}
            {sideOpen && mode !== "flow" && (
            <div className="col-xl-3 side-col">
              <button className="side-hide" onClick={() => setSideOpen(false)} title="Sembunyikan panel" aria-label="Sembunyikan panel aisle">
                <i className="bi bi-chevron-bar-right" />
              </button>
              <div className="side-tabs btn-group w-100 mb-2" role="tablist">
                <button className={`btn btn-sm ${sideTab === "aisle" ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => setSideTab("aisle")}>
                  <i className="bi bi-bar-chart-steps me-1" />Top aisle
                </button>
                <button className={`btn btn-sm ${sideTab === "mayora" ? "btn-secondary" : "btn-outline-secondary"}`}
                  onClick={() => { setSideTab("mayora"); setLayers((l) => ({ ...l, mayora: true })); }}>
                  <i className="bi bi-star-fill me-1" style={{ color: MAYORA_RED }} />Rak Mayora
                </button>
              </div>
              {sideTab === "mayora" ? (() => {
                const tools = (
                  <MayoraTools date={mDate} cmp={cmp} onDate={setSDate} onCmp={(c) => { setCmp(c); if (c) setMColor("delta"); }}
                    color={mColor} onColor={(c) => { setMColor(c); setLayers((l) => ({ ...l, mayora: true })); }} lockedDate={mode === "people"} />
                );
                return mayoraSel ? (
                  <MayoraDetail name={mayoraSel} date={mDate} cmp={cmp} tools={tools} onClose={() => setMayoraSel(null)}
                    onFocus={() => { const b = mayoraFocusBox(mayoraSel); if (b) setView(b); }} onDate={(d) => { if (mode !== "people") setSDate(d); }} />
                ) : (
                  <MayoraList date={mDate} cmp={cmp} selected={mayoraSel} category={mayoraCat} tools={tools}
                    onCategory={setMayoraCat}
                    onPick={(n) => { setMayoraSel(n); const b = mayoraFocusBox(n); if (b) setView(b); }} />
                );
              })() : selected ? (
                <AisleDetail name={selected} period={period} onClose={() => setSelected(null)} onFocus={() => focus(selected)} />
              ) : (
                <AisleList period={period} selected={selected} onPick={(n) => { pick(n); focus(n); }} />
              )}
            </div>
            )}
            <div className="col-12 below-map">
              <KeyAction label="Key action taken">{ins.action}</KeyAction>
              <div className="alert alert-light border small mt-2 mb-0">
                <i className="bi bi-info-circle me-1" />{aisleNote.note}
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </>
  );
}

function MenuButton({ icon, label, title, children }: { icon: string; label: string; title?: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="position-relative">
      <button className={`tb-btn ${open ? "on" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open} title={title}>
        <i className={`bi ${icon}`} /><span className="lb">{label}</span><i className="bi bi-chevron-down caret" />
      </button>
      {open && <div className="tb-menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

function LayerMenu({ layers, setLayers }: { layers: Layers; setLayers: React.Dispatch<React.SetStateAction<Layers>> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="position-relative">
      <button className={`tb-btn ${open ? "on" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open} title="Atur layer peta">
        <i className="bi bi-layers" /><span className="lb">Layer</span><i className="bi bi-chevron-down caret" />
      </button>
      {open && (
        <div className="tb-menu layer-toggle">
          {LAYER_LABELS.map((l) => (
            <div className="form-check form-switch" key={l.key}>
              <input className="form-check-input" type="checkbox" id={`layer-${l.key}`} checked={layers[l.key]}
                onChange={(e) => setLayers({ ...layers, [l.key]: e.target.checked })} />
              <label className="form-check-label" htmlFor={`layer-${l.key}`}><i className={`bi ${l.icon} me-1`} />{l.label}</label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MapPage() {
  return (
    <Suspense fallback={null}>
      <MapInner />
    </Suspense>
  );
}
