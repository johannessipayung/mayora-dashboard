"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/* ---------------- Ikon info kecil dengan penjelasan saat hover/fokus ---------------- */
export function InfoTip({ children, side = "top" }: { children: React.ReactNode; side?: "top" | "bottom" }) {
  return (
    <span className={`info-tip ${side}`} tabIndex={0} role="note" aria-label="Penjelasan">
      <i className="bi bi-info-circle" />
      <span className="info-tip-body">{children}</span>
    </span>
  );
}

/* ---------------- Panduan langkah per mode (coach card) ---------------- */
export type GuideStep = {
  id: string;
  title: string;
  text: React.ReactNode;
  done?: boolean;
  action?: { label: string; icon?: string; run: () => void };
};

export function CoachCard({ modeLabel, modeIcon, intro, steps, open, setOpen, onHelp }: {
  modeLabel: string; modeIcon: string; intro: string; steps: GuideStep[];
  open: boolean; setOpen: (v: boolean) => void; onHelp: () => void;
}) {
  const firstTodo = steps.findIndex((s) => !s.done);
  const [cur, setCur] = useState(firstTodo < 0 ? steps.length - 1 : firstTodo);
  const doneN = steps.filter((s) => s.done).length;
  const allDone = doneN === steps.length;
  // ikuti langkah berikutnya otomatis saat satu langkah selesai
  const prevTodo = useRef(firstTodo);
  useEffect(() => {
    if (firstTodo !== prevTodo.current) { prevTodo.current = firstTodo; if (firstTodo >= 0) setCur(firstTodo); }
  }, [firstTodo]);
  useEffect(() => { setCur(firstTodo < 0 ? 0 : firstTodo); // mode berganti
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeLabel]);
  const s = steps[Math.min(cur, steps.length - 1)];

  if (!open) {
    return (
      <button className="coach-pill" onClick={() => setOpen(true)} title="Tampilkan panduan (G)">
        <i className="bi bi-lightbulb-fill" /> Panduan
        <span className="coach-pill-n">{doneN}/{steps.length}</span>
      </button>
    );
  }
  return (
    <div className="coach-card" role="region" aria-label={`Panduan ${modeLabel}`}>
      <div className="coach-head">
        <span className="coach-mode"><i className={`bi ${modeIcon}`} />{modeLabel}</span>
        <span className="coach-prog" aria-label={`${doneN} dari ${steps.length} langkah selesai`}>
          <span style={{ width: `${(doneN / steps.length) * 100}%` }} />
        </span>
        <button className="coach-x" onClick={onHelp} title="Bantuan & shortcut (?)" aria-label="Bantuan"><i className="bi bi-question-circle" /></button>
        <button className="coach-x" onClick={() => setOpen(false)} title="Sembunyikan panduan (G)" aria-label="Sembunyikan panduan"><i className="bi bi-dash-lg" /></button>
      </div>
      <div className="coach-intro">{intro}</div>
      <ol className="coach-steps">
        {steps.map((x, i) => (
          <li key={x.id} className={i === cur ? "on" : ""}>
            <button className={`${i === cur ? "on" : ""} ${x.done ? "done" : ""}`} onClick={() => setCur(i)} aria-current={i === cur} title={x.title}>
              <span className="n">{x.done ? <i className="bi bi-check-lg" /> : i + 1}</span>
              <span className="t">{x.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="coach-body" key={s.id}>
        <div className="coach-text">{s.text}</div>
        <div className="coach-actions">
          {s.action && (
            <button className="btn btn-sm btn-brand" onClick={s.action.run}>
              <i className={`bi ${s.action.icon ?? "bi-magic"} me-1`} />{s.action.label}
            </button>
          )}
          {cur < steps.length - 1 && (
            <button className="btn btn-sm btn-link text-body-secondary px-1" onClick={() => setCur(cur + 1)}>Lewati <i className="bi bi-chevron-right" /></button>
          )}
        </div>
        {allDone && <div className="coach-done"><i className="bi bi-stars me-1" />Semua langkah selesai. Coba mode lain di toolbar, atau tekan <kbd>/</kbd> untuk mencari rak.</div>}
      </div>
    </div>
  );
}

/* ---------------- Cari cepat (⌘K / ) ---------------- */
export type SearchItem = {
  id: string;
  group: string;
  label: string;
  sub?: string;
  icon: string;
  color?: string;
  keywords?: string;
  hint?: string; // mis. shortcut
  run: () => void;
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function QuickSearch({ open, onClose, items, placeholder }: {
  open: boolean; onClose: () => void; items: SearchItem[]; placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const [act, setAct] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { setQ(""); setAct(0); } }, [open]);

  const results = useMemo(() => {
    const toks = norm(q).split(/\s+/).filter(Boolean);
    if (!toks.length) return items.filter((x) => x.group === "Aksi" || x.group === "Mode").concat(items.filter((x) => x.group === "Aisle").slice(0, 6));
    const scored: { x: SearchItem; sc: number }[] = [];
    for (const x of items) {
      const hay = norm(`${x.label} ${x.sub ?? ""} ${x.keywords ?? ""} ${x.group}`);
      if (!toks.every((t) => hay.includes(t))) continue;
      const lab = norm(x.label);
      const sc = (lab.startsWith(toks[0]) ? 0 : lab.includes(toks[0]) ? 1 : 2) ;
      scored.push({ x, sc });
    }
    const gOrder = new Map<string, number>();
    for (const x of items) if (!gOrder.has(x.group)) gOrder.set(x.group, gOrder.size);
    // urutkan per grup (sesuai urutan item), lalu kecocokan terbaik di dalam grup
    scored.sort((a, b) => (gOrder.get(a.x.group)! - gOrder.get(b.x.group)!) || a.sc - b.sc || a.x.label.localeCompare(b.x.label));
    return scored.slice(0, 60).map((s) => s.x);
  }, [q, items]);
  useEffect(() => { setAct(0); }, [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${act}"]`)?.scrollIntoView({ block: "nearest" });
  }, [act]);

  if (!open) return null;
  const choose = (x?: SearchItem) => { if (!x) return; onClose(); x.run(); };
  let lastGroup = "";
  return (
    <div className="qs-backdrop" onMouseDown={onClose}>
      <div className="qs-box" role="dialog" aria-modal="true" aria-label="Cari cepat" onMouseDown={(e) => e.stopPropagation()}>
        <div className="qs-input">
          <i className="bi bi-search" />
          <input ref={inputRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder ?? "Cari aisle, rak, rak Mayora, atau perintah…"}
            aria-label="Kata kunci"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(results.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); choose(results[act]); }
              else if (e.key === "Escape") { e.preventDefault(); onClose(); }
            }} />
          <kbd>Esc</kbd>
        </div>
        <div className="qs-list" ref={listRef}>
          {!results.length && <div className="qs-empty">Tidak ada yang cocok dengan “{q}”.</div>}
          {results.map((x, i) => {
            const head = x.group !== lastGroup ? x.group : null;
            lastGroup = x.group;
            return (
              <div key={x.id}>
                {head && <div className="qs-group">{head}</div>}
                <button data-i={i} className={`qs-item ${i === act ? "on" : ""}`} onMouseMove={() => setAct(i)} onClick={() => choose(x)}>
                  <i className={`bi ${x.icon}`} style={x.color ? { color: x.color } : undefined} />
                  <span className="lb">{x.label}{x.sub && <span className="sub">{x.sub}</span>}</span>
                  {x.hint && <kbd>{x.hint}</kbd>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="qs-foot"><span><kbd>↑</kbd><kbd>↓</kbd> pilih</span><span><kbd>Enter</kbd> buka</span><span><kbd>Esc</kbd> tutup</span></div>
      </div>
    </div>
  );
}

/* ---------------- Bantuan: arti tiap mode + shortcut ---------------- */
const MODE_HELP: { icon: string; name: string; q: string; how: string }[] = [
  { icon: "bi-thermometer-half", name: "Heatmap aisle", q: "Aisle mana yang paling ramai dilewati?", how: "Warna aisle = porsi crossing. Klik aisle untuk detail, geser slider jam untuk melihat per jam." },
  { icon: "bi-people-fill", name: "Pergerakan orang", q: "Bagaimana orang bergerak di toko sepanjang hari?", how: "Titik = 1 orang. Klik satu titik untuk melihat perjalanannya dan rak Mayora yang ia lewati." },
  { icon: "bi-geo-alt-fill", name: "Titik berdiri", q: "Di mana orang browsing dan melirik rak?", how: "Pilih tanggal & jam. Oranye = browsing, biru = glance. Tab Rak Mayora → klik rak untuk komposisi browsing / glance / hanya lewat." },
  { icon: "bi-signpost-split-fill", name: "Alur belanja", q: "Dari rak mana pembeli datang, dan ke mana sesudahnya?", how: "Klik rak. Panah oranye = datang dari, biru = lalu ke. Putar replay 1 pembeli." },
];
const KEYS: [string[], string][] = [
  [["1"], "Heatmap aisle"], [["2"], "Pergerakan orang"], [["3"], "Titik berdiri"], [["4"], "Alur belanja"],
  [["⌘/Ctrl", "K"], "Cari cepat (juga /)"], [["Spasi"], "Putar / jeda"], [["Esc"], "Batalkan pilihan / tutup"],
  [["G"], "Tampilkan / sembunyikan panduan"], [["F"], "Layar penuh"], [["+", "−"], "Zoom peta"], [["0"], "Reset zoom"], [["?"], "Bantuan ini"],
];

export function HelpModal({ open, onClose, onMode }: { open: boolean; onClose: () => void; onMode: (i: number) => void }) {
  if (!open) return null;
  return (
    <div className="qs-backdrop" onMouseDown={onClose}>
      <div className="qs-box help-box" role="dialog" aria-modal="true" aria-label="Bantuan peta" onMouseDown={(e) => e.stopPropagation()}>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h3 className="h6 mb-0 fw-bold"><i className="bi bi-compass me-1" />Cara memakai Peta Aisle</h3>
          <button className="btn btn-sm btn-link text-body-secondary p-0" onClick={onClose} aria-label="Tutup"><i className="bi bi-x-lg" /></button>
        </div>
        <div className="help-modes">
          {MODE_HELP.map((m, i) => (
            <button key={m.name} onClick={() => { onMode(i); onClose(); }}>
              <span className="ic"><i className={`bi ${m.icon}`} /></span>
              <span>
                <span className="nm">{m.name} <kbd>{i + 1}</kbd></span>
                <span className="q">{m.q}</span>
                <span className="hw">{m.how}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="fw-semibold small mt-3 mb-1">Shortcut keyboard</div>
        <div className="help-keys">
          {KEYS.map(([k, l]) => (
            <div key={l}><span>{k.map((x) => <kbd key={x}>{x}</kbd>)}</span><span>{l}</span></div>
          ))}
        </div>
        <div className="small text-body-secondary mt-3"><i className="bi bi-lightbulb me-1" />Kartu <b>Panduan</b> di pojok kanan bawah peta menunjukkan langkah berikutnya untuk mode yang sedang aktif. Tombol merah di kartu itu menjalankan langkahnya untuk Anda.</div>
      </div>
    </div>
  );
}
