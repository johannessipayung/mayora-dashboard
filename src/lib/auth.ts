/**
 * Auth sederhana berbasis password tunggal (env DASHBOARD_PASSWORD).
 * Cookie sesi berisi HMAC-SHA256 (bukan password), ditandatangani dengan
 * AUTH_SECRET (atau DASHBOARD_PASSWORD bila AUTH_SECRET tidak diisi).
 * Mengganti password/secret otomatis membatalkan semua sesi lama.
 * Memakai Web Crypto agar jalan di Edge (middleware) maupun Node.
 */
export const SESSION_COOKIE = "sa_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 hari

const enc = new TextEncoder();

function secret(): string | null {
  const s = process.env.AUTH_SECRET || process.env.DASHBOARD_PASSWORD;
  return s && s.length > 0 ? s : null;
}

async function hmacHex(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Perbandingan waktu-konstan untuk string. */
export function safeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const n = Math.max(ab.length, bb.length);
  for (let i = 0; i < n; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export function isConfigured(): boolean {
  return !!process.env.DASHBOARD_PASSWORD;
}

export async function sessionToken(): Promise<string | null> {
  const s = secret();
  if (!s || !process.env.DASHBOARD_PASSWORD) return null;
  // password ikut di-hash supaya ganti password = semua sesi lama gugur
  return hmacHex(s, `mayora-dashboard:v1:${await hmacHex("pw", process.env.DASHBOARD_PASSWORD)}`);
}

export async function isValidSession(value: string | undefined): Promise<boolean> {
  if (!value) return false;
  const t = await sessionToken();
  return !!t && safeEqual(value, t);
}

export function checkPassword(input: string): boolean {
  const pw = process.env.DASHBOARD_PASSWORD;
  return !!pw && safeEqual(input, pw);
}
