"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import KeyAction from "@/components/KeyAction";
import FloorplanMap, { DEFAULT_LAYERS, PRESETS, focusBox, type Layers } from "@/components/map/FloorplanMap";
import { AISLES, HOURS, PERIODS, REPORT, SLIDE_INSIGHTS, TOP3, type PeriodKey } from "@/data/insights";
import { fmt, heatColor, hourlyAvgPerDay, pct } from "@/lib/metrics";
import { usePeriod } from "@/lib/period-context";
import { MAYORA_CATEGORIES, MAYORA_RED, MAYORA_SHELVES, mayoraFocusBox, mayoraStat, splitShelfName } from "@/lib/mayora";
import { STAND_COLOR, STAND_LABEL, useStandingImage, useStandingMeta } from "@/lib/standing";
import { DAY_END, DAY_START, fmtClock, usePeopleMeta, usePeoplePlayback } from "@/lib/people";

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

function MayoraList({ date, selected, category, onCategory, onPick }: {
  date: string; selected: string | null; category: string | null;
  onCategory: (c: string | null) => void; onPick: (n: string) => void;
}) {
  const rows = MAYORA_SHELVES.filter((s) => !category || s.category === category)
    .map((s) => ({ s, st: mayoraStat(s, date) }))
    .sort((a, b) => b.st.berhenti - a.st.berhenti || b.st.lewat - a.st.lewat);
  const max = Math.max(1, ...rows.map((r) => r.st.lewat));
  const tot = rows.reduce((a, r) => ({ l: a.l + r.st.lewat, b: a.b + r.st.berhenti, t: a.t + r.st.ambil }), { l: 0, b: 0, t: 0 });
  return (
    <div className="card h-100">
      <div className="card-header">
        <h3 className="card-title mb-0 d-flex align-items-center gap-2">
          <img src="/brand/mayora-logo.png" alt="" width={16} height={18} />Rak Mayora
        </h3>
        <div className="card-subtitle-sm">
          {new Date(date + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })} · {rows.length} rak · urut menurut pengunjung berhenti
        </div>
        <div className="d-flex flex-wrap gap-1 mt-2">
          {[null, ...MAYORA_CATEGORIES].map((c) => (
            <button key={c ?? "all"} className={`btn btn-sm cat-chip ${category === c ? "on" : ""}`} onClick={() => onCategory(c)}>{c ?? "Semua"}</button>
          ))}
        </div>
        <div className="d-flex gap-3 mt-2 small">
          <span>Lewat <b>{fmt(tot.l)}</b></span><span>Berhenti <b>{fmt(tot.b)}</b></span><span>Ambil <b>{fmt(tot.t)}</b></span>
        </div>
      </div>
      <ul className="list-group list-group-flush aisle-list mayora-list">
        {rows.map(({ s, st }) => {
          const { label, id } = splitShelfName(s.name);
          return (
            <li key={s.name} className={`list-group-item ${selected === s.name ? "active-row" : ""}`} onClick={() => onPick(s.name)}>
              <div className="d-flex align-items-baseline gap-2">
                <span className="flex-grow-1 text-truncate" title={s.name}>{label} <span className="text-body-secondary small">#{id}</span></span>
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
        Angka = ID pengunjung unik di rak itu (08–22). Kategori rak dari data referensi toko; bukan berarti seluruh produk di rak adalah merek Mayora.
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
  const [mode, setMode] = useState<"heat" | "people" | "standing">("heat");
  const [full, setFull] = useState(false);
  const [sideTab, setSideTab] = useState<"aisle" | "mayora">("aisle");
  const [mayoraSel, setMayoraSel] = useState<string | null>(null);
  const [mayoraCat, setMayoraCat] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(true);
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
  const toggleFull = (on: boolean) => {
    setFull(on);
    if (on) stageRef.current?.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    // keluar dari fullscreen browser (Esc) = keluar mode layar penuh
    const onFs = () => { if (!document.fullscreenElement) setFull(false); };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "f" || e.key === "F") setFull((f) => { const n = !f; if (n) stageRef.current?.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); return n; });
      if (e.key === "Escape") setFull(false);
    };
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
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const ins = SLIDE_INSIGHTS.find((s) => s.id === "map")!;
  const aisleNote = SLIDE_INSIGHTS.find((s) => s.id === "aisles")!;

  useEffect(() => {
    if (params.get("mode") === "standing") setMode("standing");
    if (params.get("mode") === "people") {
      setMode("people");
      people.setPlaying(true);
    }
    const a = params.get("aisle");
    if (a) {
      setSelected(a);
      const b = focusBox(a);
      if (b) setView(b);
    }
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

  const highlight = tour != null ? (TOUR[tour].aisle ? [TOUR[tour].aisle!] : TOP3_NAMES) : null;
  const avg = hourlyAvgPerDay(period);

  return (
    <>
      <PageHeader title="Peta Aisle Interaktif" sub={ins.headline} crumb="Peta Aisle" />
      <div className="app-content">
        <div className="container-fluid">
          <div ref={stageRef} className={`map-stage ${full ? "map-full" : ""} ${!sideOpen ? "side-closed" : ""}`}
            style={{ ["--tb-h" as string]: `${tbH}px` } as React.CSSProperties}>
          {/* Toolbar */}
          <div className="card mb-3 map-toolbar" ref={toolbarRef}>
            <div className="card-body py-2 d-flex flex-wrap align-items-center gap-2">
              <div className="btn-group seg-control mode-switch" role="group" aria-label="Mode peta">
                <button className={`btn ${mode === "heat" ? "btn-secondary" : "btn-outline-secondary"}`}
                  onClick={() => { setMode("heat"); people.setPlaying(false); }}>
                  <i className="bi bi-thermometer-half me-1" />Heatmap aisle
                </button>
                <button className={`btn ${mode === "people" ? "btn-secondary" : "btn-outline-secondary"}`}
                  onClick={() => { setMode("people"); setTour(null); setHour(null); setPlaying(false); people.setPlaying(true); }}>
                  <i className="bi bi-people-fill me-1" />Pergerakan orang
                </button>
                <button className={`btn ${mode === "standing" ? "btn-secondary" : "btn-outline-secondary"}`}
                  onClick={() => { setMode("standing"); setTour(null); setHour(null); setPlaying(false); people.setPlaying(false); }}>
                  <i className="bi bi-geo-alt-fill me-1" />Titik berdiri
                </button>
              </div>
              <div className="vr d-none d-md-block" />
              <div className="btn-group seg-control" role="group" aria-label="Preset tampilan">
                {Object.entries(PRESETS).map(([k, p]) => (
                  <button key={k} className="btn btn-outline-secondary" onClick={() => { setTour(null); setView({ ...p.vb }); }}>{p.label}</button>
                ))}
              </div>
              <button className={`btn btn-sm ${tour != null ? "btn-outline-secondary" : "btn-brand"}`} onClick={() => goTour(tour == null ? 0 : null)}>
                <i className={`bi ${tour != null ? "bi-stop-fill" : "bi-play-circle"}`} /> {tour != null ? "Akhiri tur" : "Tur insight top 3"}
              </button>
              <div className="dropdown">
                <LayerMenu layers={layers} setLayers={setLayers} />
              </div>
              <div className="ms-auto d-flex gap-1 order-last-md">
                <button className={`btn btn-sm ${sideOpen ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => setSideOpen(!sideOpen)} title="Tampilkan/sembunyikan panel aisle">
                  <i className="bi bi-layout-sidebar-reverse" /> <span className="d-none d-lg-inline">Panel aisle</span>
                </button>
                <button className={`btn btn-sm ${full ? "btn-brand" : "btn-outline-secondary"}`} onClick={() => toggleFull(!full)} title={full ? "Keluar layar penuh (Esc)" : "Layar penuh (F)"}>
                  <i className={`bi ${full ? "bi-fullscreen-exit" : "bi-arrows-fullscreen"}`} /> <span className="d-none d-lg-inline">{full ? "Keluar" : "Layar penuh"}</span>
                </button>
              </div>
              {mode !== "people" && <div className="vr d-none d-md-block" />}
              {mode === "standing" ? (
                <div className="d-flex align-items-center gap-2 w-100 pt-2 mt-1 border-top flex-wrap">
                  <div className="d-flex gap-1 flex-wrap" role="group" aria-label="Tanggal">
                    {(sMeta?.dates ?? []).map((d) => {
                      const dd = new Date(d.date + "T00:00:00");
                      const wk = dd.getDay() === 0 || dd.getDay() >= 5;
                      return (
                        <button key={d.date} className={`btn btn-sm date-chip ${sDate === d.date ? "on" : ""}`} onClick={() => setSDate(d.date)}
                          title={`${d.day}, ${d.date} · ${fmt(d.dots)} titik`}>
                          <span className="dow" style={{ color: wk ? "var(--series-weekend)" : "var(--series-weekday)" }}>{d.day.slice(0, 3)}</span>
                          <span className="dnum">{dd.getDate()}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="vr d-none d-md-block" />
                  {([1, 2] as const).map((a) => (
                    <div className="form-check form-switch mb-0" key={a}>
                      <input className="form-check-input" type="checkbox" id={`st${a}`} checked={a === 1 ? sStop : sTake}
                        onChange={(e) => (a === 1 ? setSStop : setSTake)(e.target.checked)} />
                      <label className="form-check-label small" htmlFor={`st${a}`}>
                        <span className="legend-dot" style={{ background: STAND_COLOR[a] }} />{STAND_LABEL[a]}
                      </label>
                    </div>
                  ))}
                  <select className="form-select form-select-sm" style={{ width: "auto" }} value={sHour ?? ""} aria-label="Jam"
                    onChange={(e) => setSHour(e.target.value === "" ? null : Number(e.target.value))}>
                    <option value="">Semua jam (08–22)</option>
                    {HOURS.map((h, i) => <option key={h} value={8 + i}>{h}</option>)}
                  </select>
                </div>
              ) : mode === "people" ? (
                <div className="d-flex align-items-center gap-2 w-100 pt-2 mt-1 border-top">
                  <button className="btn btn-sm btn-brand" onClick={() => people.setPlaying(!people.playing)} title={people.playing ? "Jeda" : "Putar"}>
                    <i className={`bi ${people.playing ? "bi-pause-fill" : "bi-play-fill"}`} />
                  </button>
                  <input type="range" className="form-range flex-grow-1" style={{ minWidth: 140 }} min={DAY_START} max={DAY_END - 10} step={10}
                    value={Math.floor(people.time)} onChange={(e) => { people.setPlaying(false); people.setTime(Number(e.target.value)); }} aria-label="Waktu" />
                  <span className="small fw-semibold text-nowrap" style={{ fontVariantNumeric: "tabular-nums" }}>{fmtClock(people.time)}</span>
                  <div className="btn-group seg-control" role="group" aria-label="Kecepatan">
                    {[5, 10, 30, 60].map((s) => (
                      <button key={s} className={`btn ${people.speed === s ? "btn-secondary" : "btn-outline-secondary"}`} onClick={() => people.setSpeed(s)}>{s}×</button>
                    ))}
                  </div>
                  <div className="form-check form-switch mb-0">
                    <input className="form-check-input" type="checkbox" id="trail" checked={trail} onChange={(e) => setTrail(e.target.checked)} />
                    <label className="form-check-label small" htmlFor="trail">Jejak 1 menit</label>
                  </div>
                </div>
              ) : (
              <div className="d-flex align-items-center gap-2 flex-grow-1" style={{ minWidth: 260 }}>
                <button className="btn btn-sm btn-outline-success" onClick={() => { if (hour == null) setHour(0); setPlaying(!playing); }}
                  title="Putar traffic per jam di pintu masuk">
                  <i className={`bi ${playing ? "bi-pause-fill" : "bi-play-fill"}`} />
                </button>
                <input type="range" className="form-range flex-grow-1" min={0} max={HOURS.length - 1} value={hour ?? 12}
                  onChange={(e) => { setPlaying(false); setHour(Number(e.target.value)); }} aria-label="Jam" />
                <span className="small fw-semibold text-nowrap" style={{ minWidth: 92 }}>
                  {hour != null ? `${HOURS[hour]} · ${fmt(Math.round(avg[hour]))}` : "Jam: —"}
                </span>
                {hour != null && (
                  <button className="btn btn-sm btn-link text-body-secondary p-0" onClick={() => { setHour(null); setPlaying(false); }} aria-label="Matikan mode jam"><i className="bi bi-x-circle" /></button>
                )}
              </div>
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
                    layers={layers}
                    height={full ? "100vh" : "min(72vh, 760px)"}
                    hourIndex={mode === "people" ? null : hour}
                    view={view}
                    highlight={highlight}
                    peopleMode={mode !== "heat"}
                    mayoraDate={mode === "standing" ? sDate : "2026-11-16"}
                    dimHeat={mode === "heat" && sideOpen && sideTab === "mayora" && layers.mayora}
                    mayoraSelected={mayoraSel}
                    mayoraCategory={mayoraCat}
                    onMayoraSelect={(n) => { setMayoraSel(n); if (n) { setSideTab("mayora"); setSideOpen(true); } }}
                    overlayImage={mode === "standing" ? sImg.url : null}
                    legendOverride={mode === "standing" ? (
                      <>
                        <div className="fw-semibold mb-1" style={{ color: "var(--text-primary)" }}>1 titik = 1 pengunjung berdiri di satu lokasi</div>
                        <div className="d-flex flex-wrap gap-2">
                          {([1, 2] as const).map((a) => <span key={a}><span className="legend-dot" style={{ background: STAND_COLOR[a] }} />{STAND_LABEL[a]}</span>)}
                        </div>
                        <div className="mt-1" style={{ fontSize: 11 }}>Makin pekat = makin banyak orang berdiri di situ</div>
                      </>
                    ) : mode === "heat" && sideOpen && sideTab === "mayora" && layers.mayora ? (
                      <>
                        <div className="fw-semibold mb-1 d-flex align-items-center gap-1" style={{ color: "var(--text-primary)" }}>
                          <span className="legend-dot" style={{ background: MAYORA_RED, borderRadius: 2 }} />Rak kategori Mayora ({MAYORA_SHELVES.length})
                        </div>
                        <div style={{ fontSize: 11 }}>Arahkan kursor ke rak untuk angka pengunjung · heatmap aisle diredupkan</div>
                      </>
                    ) : undefined}
                    peopleDots={mode === "people" ? people.dots : []}
                    peopleTrail={mode === "people" ? people.trail : []}
                  >
                    {!sideOpen && (
                      <button className="side-reopen" onClick={() => setSideOpen(true)} title="Tampilkan panel aisle">
                        <i className="bi bi-chevron-bar-left" /><span>Aisle</span>
                      </button>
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
                      </div>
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
                    <span><i className="bi bi-mouse" /> Scroll untuk zoom · seret untuk geser · klik aisle untuk detail</span>
                    <span>Geometri aisle dari referensi rak AEON BSD; warna = share {PERIODS[period].label}</span>
                  </div>
                </div>
              </div>
            </div>
            {sideOpen && (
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
              {sideTab === "mayora" ? (
                <MayoraList date={mode === "standing" ? sDate : "2026-11-16"} selected={mayoraSel} category={mayoraCat}
                  onCategory={setMayoraCat}
                  onPick={(n) => { setMayoraSel(n); const b = mayoraFocusBox(n); if (b) setView(b); }} />
              ) : selected ? (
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
      <button className="btn btn-sm btn-outline-secondary" onClick={() => setOpen(!open)} aria-expanded={open}>
        <i className="bi bi-layers" /> Layer
      </button>
      {open && (
        <div className="dropdown-menu show p-2 layer-toggle shadow" style={{ minWidth: 220 }}>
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
