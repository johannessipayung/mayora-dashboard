export default function KeyAction({ children, label = "Key action" }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="key-action">
      <i className="bi bi-lightning-charge-fill text-warning fs-5" />
      <div>
        <div className="ka-label">{label}</div>
        <div>{children}</div>
      </div>
    </div>
  );
}
