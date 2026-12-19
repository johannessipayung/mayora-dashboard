"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { PeriodKey } from "@/data/insights";
import { DEFAULT_RANGE, RANGES, type RangeKey } from "@/lib/traffic";

type Ctx = { period: PeriodKey; setPeriod: (p: PeriodKey) => void; range: RangeKey; setRange: (r: RangeKey) => void };
const PeriodContext = createContext<Ctx>({ period: "combined", setPeriod: () => {}, range: DEFAULT_RANGE, setRange: () => {} });

export function PeriodProvider({ children }: { children: React.ReactNode }) {
  const [period, setPeriodState] = useState<PeriodKey>("combined");
  const [range, setRangeState] = useState<RangeKey>(DEFAULT_RANGE);
  useEffect(() => {
    const saved = localStorage.getItem("sa-period") as PeriodKey | null;
    if (saved === "weekday" || saved === "weekend" || saved === "combined") setPeriodState(saved);
    const r = localStorage.getItem("sa-range");
    if (r && RANGES.some((x) => x.key === r)) setRangeState(r);
  }, []);
  const setPeriod = (p: PeriodKey) => {
    setPeriodState(p);
    try { localStorage.setItem("sa-period", p); } catch {}
  };
  const setRange = (r: RangeKey) => {
    setRangeState(r);
    try { localStorage.setItem("sa-range", r); } catch {}
  };
  return <PeriodContext.Provider value={{ period, setPeriod, range, setRange }}>{children}</PeriodContext.Provider>;
}

export const usePeriod = () => useContext(PeriodContext);
