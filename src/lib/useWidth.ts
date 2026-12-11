"use client";
import { useEffect, useState, type RefObject } from "react";

/** Lebar elemen (px) agar SVG digambar 1:1 dan teks tetap 12px. */
export function useWidth(ref: RefObject<HTMLElement | null>, fallback: number, min = 320) {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const cw = Math.round(entries[0].contentRect.width);
      if (cw > 0) setW(Math.max(min, cw));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, min]);
  return w;
}
