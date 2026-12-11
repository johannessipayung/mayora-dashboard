"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { PeriodKey } from "@/data/insights";

type Ctx = { period: PeriodKey; setPeriod: (p: PeriodKey) => void };
const PeriodContext = createContext<Ctx>({ period: "combined", setPeriod: () => {} });

export function PeriodProvider({ children }: { children: React.ReactNode }) {
  const [period, setPeriodState] = useState<PeriodKey>("combined");
  useEffect(() => {
    const saved = localStorage.getItem("sa-period") as PeriodKey | null;
    if (saved === "weekday" || saved === "weekend" || saved === "combined") setPeriodState(saved);
  }, []);
  const setPeriod = (p: PeriodKey) => {
    setPeriodState(p);
    try { localStorage.setItem("sa-period", p); } catch {}
  };
  return <PeriodContext.Provider value={{ period, setPeriod }}>{children}</PeriodContext.Provider>;
}

export const usePeriod = () => useContext(PeriodContext);
