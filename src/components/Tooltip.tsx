"use client";
import { useCallback, useRef, useState } from "react";

export type TipState = { x: number; y: number; content: React.ReactNode; below?: boolean } | null;

/** Tooltip yang diposisikan relatif terhadap container `.viz`. */
export function useTooltip<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const [tip, setTip] = useState<TipState>(null);
  const show = useCallback((e: { clientX: number; clientY: number }, content: React.ReactNode) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = Math.max(90, Math.min(r.width - 90, e.clientX - r.left));
    const y = e.clientY - r.top;
    setTip({ x, y, content, below: y < 110 });
  }, []);
  const hide = useCallback(() => setTip(null), []);
  return { ref, tip, show, hide };
}

export function Tooltip({ tip }: { tip: TipState }) {
  if (!tip) return null;
  return (
    <div className={`viz-tooltip ${tip.below ? "below" : ""}`} style={{ left: tip.x, top: tip.y }} role="status">
      {tip.content}
    </div>
  );
}

export function TipRow({ k, v, color }: { k: React.ReactNode; v: React.ReactNode; color?: string }) {
  return (
    <div className="tt-row">
      <span className="k">
        {color ? <span className="tt-key" style={{ background: color }} /> : null}
        {k}
      </span>
      <span className="v">{v}</span>
    </div>
  );
}
