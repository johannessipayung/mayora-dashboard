"use client";
export default function SegControl<T extends string>({
  value, options, onChange, label,
}: { value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="btn-group seg-control" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button"
          className={`btn ${value === o.value ? "btn-secondary" : "btn-outline-secondary"}`}
          onClick={() => onChange(o.value)} aria-pressed={value === o.value}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
