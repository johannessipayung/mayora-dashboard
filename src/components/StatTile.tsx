import Link from "next/link";

type Props = {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  icon: string;
  tone: "blue" | "orange" | "green" | "violet" | "red";
  href?: string;
  /** Deret kecil (data nyata) untuk sparkline; indeks `highlight` ditandai. */
  spark?: number[];
  sparkHighlight?: number[];
};
const TONES = {
  blue: { bg: "rgba(37,125,224,.1)", fg: "#2370cd", line: "#257de0" },
  orange: { bg: "rgba(244,114,48,.12)", fg: "#d9561a", line: "#f47230" },
  green: { bg: "rgba(0,138,23,.1)", fg: "#00801a", line: "#0aac23" },
  violet: { bg: "rgba(106,76,226,.1)", fg: "#5a3fd6", line: "#6a4ce2" },
  red: { bg: "rgba(234,60,61,.1)", fg: "#d12c2e", line: "#ea3c3d" },
};

function Spark({ data, color, highlight = [] }: { data: number[]; color: string; highlight?: number[] }) {
  const W = 96, H = 36, max = Math.max(...data);
  const bw = W / data.length;
  return (
    <svg className="stat-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {data.map((v, i) => {
        const h = Math.max(3, (v / max) * H);
        return (
          <rect key={i} x={i * bw + 1.5} y={H - h} width={bw - 3} height={h} rx={2}
            fill={color} opacity={highlight.length ? (highlight.includes(i) ? 1 : 0.28) : 0.85} />
        );
      })}
    </svg>
  );
}

export default function StatTile({ label, value, note, icon, tone, href, spark, sparkHighlight }: Props) {
  const t = TONES[tone];
  return (
    <div className="stat-tile">
      <span className="stat-icon" style={{ background: t.bg, color: t.fg }}>
        <i className={`bi ${icon}`} />
      </span>
      {spark ? <Spark data={spark} color={t.line} highlight={sparkHighlight} /> : href ? <i className="bi bi-arrow-up-right stat-arrow" /> : null}
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note ? <div className="stat-note">{note}</div> : null}
      {href ? <Link href={href} className="stretched-link" aria-label={`Detail ${label}`} /> : null}
    </div>
  );
}
