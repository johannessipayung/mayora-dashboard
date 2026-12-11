import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "admin-lte/dist/css/adminlte.min.css";
import "bootstrap-icons/font/bootstrap-icons.min.css";
import "./globals.css";
import AppShell from "@/components/AppShell";

const sourceSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-source-sans",
});

export const metadata: Metadata = {
  title: "Store Traffic & Aisle Insights · AEON BSD · Mayora Shopper Analytics",
  description:
    "Dashboard interaktif Store Traffic & Aisle Insights — Steering Committee Mayora, 20 Nov 2026 (AEON BSD, 10–16 Nov 2026).",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

// Set tema sebelum hydrate agar tidak berkedip
const themeScript = `(function(){try{var t=localStorage.getItem('sa-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-bs-theme',t)}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-bs-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${sourceSans.variable} layout-fixed sidebar-expand-lg bg-body-tertiary`}>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
