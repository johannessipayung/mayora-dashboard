"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PeriodProvider, usePeriod } from "@/lib/period-context";
import { PERIODS, REPORT, type PeriodKey } from "@/data/insights";
import { ALL_DATES, RANGES, rangeOf, shortDate } from "@/lib/traffic";

type NavItem = { href: string; label: string; icon: string; badge?: string };
type NavGroup = { header?: string; items: NavItem[] };

const NAV: NavGroup[] = [
  { items: [{ href: "/peta-aisle", label: "Peta Aisle", icon: "bi-map", badge: "Live map" }] },
];

const TITLES: Record<string, string> = {
  "/peta-aisle": "Peta Aisle",
};

function PeriodSwitch() {
  const { period, setPeriod } = usePeriod();
  return (
    <div className="pill-switch" role="group" aria-label="Pilih periode">
      {(Object.keys(PERIODS) as PeriodKey[]).map((p) => (
        <button
          key={p}
          type="button"
          className={period === p ? "active" : ""}
          onClick={() => setPeriod(p)}
          title={`${PERIODS[p].label} · ${PERIODS[p].short}`}
          aria-pressed={period === p}
        >
          <span className={`period-dot ${p}`} />
          <span className="d-none d-md-inline">{PERIODS[p].label}</span>
          <span className="d-md-none">{p === "combined" ? "All" : PERIODS[p].label.split("–")[0]}</span>
        </button>
      ))}
    </div>
  );
}

function RangeSelect() {
  const { range, setRange } = usePeriod();
  const r = rangeOf(range);
  return (
    <label className="range-select" title={`Rentang data heatmap & traffic: ${r.label} (${r.dates.length} hari)`}>
      <i className="bi bi-calendar-range" />
      <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Rentang tanggal">
        {RANGES.map((x) => <option key={x.key} value={x.key}>{x.key === "all" ? x.label : `Minggu ${x.label}`} · {x.dates.length} hari</option>)}
      </select>
      <span className="d-none d-xxl-inline text-body-secondary">{REPORT.hours}</span>
    </label>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    setTheme((document.documentElement.getAttribute("data-bs-theme") as "light" | "dark") || "light");
  }, []);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-bs-theme", next);
    try { localStorage.setItem("sa-theme", next); } catch {}
    setTheme(next);
  };
  return (
    <button className="icon-btn" onClick={toggle} aria-label="Ganti tema" title="Ganti tema terang/gelap">
      <i className={`bi ${theme === "dark" ? "bi-sun" : "bi-moon"}`} />
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [fullscreen, setFullscreen] = useState(false);

  const toggleSidebar = () => {
    const b = document.body;
    if (window.innerWidth >= 992) b.classList.toggle("sidebar-collapse");
    else b.classList.toggle("sidebar-open");
  };
  useEffect(() => {
    document.body.classList.remove("sidebar-open");
  }, [pathname]);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const logout = async () => {
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/login");
  };
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  };

  return (
    <div className="app-wrapper">
      <nav className="app-header navbar navbar-expand">
        <div className="container-fluid">
          <div className="d-flex align-items-center gap-2 min-w-0">
            <button className="icon-btn" onClick={toggleSidebar} aria-label="Toggle sidebar">
              <i className="bi bi-layout-sidebar" />
            </button>
            <div className="header-crumb d-none d-sm-flex">
              <span className="text-body-secondary">{REPORT.store}</span>
              <i className="bi bi-chevron-right" />
              <span className="fw-semibold">{TITLES[pathname] ?? "Dashboard"}</span>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2 ms-auto">
            <RangeSelect />
            <PeriodSwitch />
            <ThemeToggle />
            <button className="icon-btn d-none d-md-inline-grid" onClick={toggleFs} aria-label="Layar penuh">
              <i className={`bi ${fullscreen ? "bi-fullscreen-exit" : "bi-arrows-fullscreen"}`} />
            </button>
            <button className="icon-btn" onClick={logout} aria-label="Keluar" title="Keluar">
              <i className="bi bi-box-arrow-right" />
            </button>
          </div>
        </div>
      </nav>

      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <Link href="/peta-aisle" className="brand-link">
            <span className="brand-logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/mayora-logo.png" alt="Mayora" />
            </span>
            <span className="brand-text">
              <span className="brand-title">Shopper Analytics</span>
              <span className="brand-sub">Mayora × AEON BSD</span>
            </span>
          </Link>
        </div>
        <div className="sidebar-wrapper">
          <nav>
            <ul className="nav sidebar-menu flex-column" role="navigation" aria-label="Navigasi utama">
              {NAV.map((g, gi) => (
                <li key={gi} className="nav-group">
                  {g.header && <div className="nav-header">{g.header}</div>}
                  <ul className="nav flex-column">
                    {g.items.map((item) => (
                      <li key={item.href} className="nav-item">
                        <Link href={item.href} className={`nav-link ${pathname === item.href ? "active" : ""}`}>
                          <i className={`nav-icon bi ${item.icon}`} />
                          <p>
                            {item.label}
                            {item.badge ? <span className="nav-badge-pill">{item.badge}</span> : null}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </nav>
          <div className="sidebar-card">
            <div className="d-flex align-items-center gap-2 mb-1">
              <i className="bi bi-database" />
              <span className="fw-semibold">Sumber data</span>
            </div>
            <div>{REPORT.source}</div>
            <div className="opacity-75">{shortDate(ALL_DATES[0])} – {shortDate(ALL_DATES[ALL_DATES.length - 1])} 2026 · {ALL_DATES.length} hari · {REPORT.hours}</div>
          </div>
        </div>
      </aside>

      <main className="app-main">{children}</main>

      <footer className="app-footer small">
        <div className="float-end d-none d-sm-inline text-body-secondary">
          Mon–Thu = Senin–Kamis · Fri–Sun = Jumat–Minggu
        </div>
        <span className="text-body-secondary">Mayora Shopper Analytics · {REPORT.author}</span>
      </footer>
      <div className="sidebar-overlay" onClick={() => document.body.classList.remove("sidebar-open")} />
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/login") return <>{children}</>;
  return (
    <PeriodProvider>
      <Shell>{children}</Shell>
    </PeriodProvider>
  );
}
