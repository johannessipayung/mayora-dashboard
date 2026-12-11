"use client";
import { useState } from "react";

function safeNext(): string {
  if (typeof window === "undefined") return "/";
  const n = new URLSearchParams(window.location.search).get("next") || "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export default function LoginForm({ configured }: { configured: boolean }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (r.ok) {
        window.location.assign(safeNext());
        return;
      }
      setError(r.status === 503 ? "Password dashboard belum diatur di server." : "Password salah. Coba lagi.");
    } catch {
      setError("Tidak bisa terhubung ke server.");
    }
    setLoading(false);
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="d-flex align-items-center gap-3 mb-4">
          <span className="brand-logo" style={{ width: 48, height: 48 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/mayora-logo.png" alt="Mayora" style={{ width: 32 }} />
          </span>
          <div>
            <div className="brand-title" style={{ fontSize: "1.1rem" }}>Shopper Analytics</div>
            <div className="brand-sub">Mayora × AEON BSD</div>
          </div>
        </div>
        <h1 className="login-title">Masuk ke dashboard</h1>
        <p className="text-body-secondary small mb-4">
          Store Traffic &amp; Aisle Insights · Steering Committee 20 Nov 2026. Akses terbatas — masukkan password yang dibagikan tim proyek.
        </p>
        {!configured ? (
          <div className="alert alert-warning small mb-0">
            <i className="bi bi-exclamation-triangle me-1" />
            Password belum diatur. Tambahkan environment variable <code>DASHBOARD_PASSWORD</code> di server (Vercel → Settings → Environment Variables), lalu redeploy.
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <label htmlFor="pw" className="form-label small fw-semibold">Password</label>
            <div className="input-group mb-3">
              <input
                id="pw"
                type={show ? "text" : "password"}
                className={`form-control ${error ? "is-invalid" : ""}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
                required
              />
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShow(!show)} aria-label={show ? "Sembunyikan password" : "Tampilkan password"}>
                <i className={`bi ${show ? "bi-eye-slash" : "bi-eye"}`} />
              </button>
            </div>
            {error && <div className="text-danger small mb-3"><i className="bi bi-x-circle me-1" />{error}</div>}
            <button type="submit" className="btn btn-brand w-100 py-2" disabled={loading || !password}>
              {loading ? <span className="spinner-border spinner-border-sm me-2" /> : <i className="bi bi-box-arrow-in-right me-2" />}
              Masuk
            </button>
          </form>
        )}
        <div className="text-body-secondary mt-4" style={{ fontSize: 11 }}>© PT Teknologi Cerdas Berdaulat Indonesia · untuk PT Mayora Indah Tbk</div>
      </div>
    </div>
  );
}
