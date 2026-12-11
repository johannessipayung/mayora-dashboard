"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PeriodProvider, usePeriod } from "@/lib/period-context";
import { PERIODS, REPORT, type PeriodKey } from "@/data/insights";

type NavItem = { href: string; label: string; icon: string; badge?: string };
type NavGroup = { header?: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    items: [
      { href: "/", label: "Ringkasan", icon: "bi-grid-1x2" },
      { href: "/peta-aisle", label: "Peta Aisle", icon: "bi-map", badge: "Live map" },
    ],
  },
  {
    header: "Store traffic",
    items: [
      { href: "/traffic-harian", label: "Traffic Harian", icon: "bi-calendar3" },
      { href: "/jam-sibuk", label: "Jam Sibuk", icon: "bi-clock" },
    ],
  },
  { header: "Aisle insights", items: [{ href: "/ranking-aisle", label: "Ranking Aisle", icon: "bi-bar-chart-line" }] },
  { header: "Aksi", items: [{ href: "/rekomendasi", label: "Rekomendasi", icon: "bi-lightning-charge" }] },
];

const TITLES: Record<string, string> = {
  "/": "Ringkasan",
  "/peta-aisle": "Peta Aisle",
  "/traffic-harian": "Traffic Harian",
  "/jam-sibuk": "Jam Sibuk",
  "/ranking-aisle": "Ranking Aisle",
  "/rekomendasi": "Rekomendasi",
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
          title={`${PERIODS[p].label} · ${PERIODS[p].days}`}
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
            <span className="date-chip d-none d-xl-inline-flex">
              <i className="bi bi-calendar-event" />
              {REPORT.period} · {REPORT.hours}
            </span>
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
          <Link href="/" className="brand-link">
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
              <i className="bi bi-file-earmark-slides" />
              <span className="fw-semibold">Sumber laporan</span>
            </div>
            <div>{REPORT.meeting}</div>
            <div className="opacity-75">{REPORT.title} · slide 17–25</div>
          </div>
        </div>
      </aside>

      <main className="app-main">{children}</main>

      <footer className="app-footer small">
        <div className="float-end d-none d-sm-inline text-body-secondary">
          Weekday = Mon–Thu (10–12, 16 Nov) · Weekend = Fri–Sun (13–15 Nov)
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
