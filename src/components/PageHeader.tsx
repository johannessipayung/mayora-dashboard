export default function PageHeader({ title, sub }: { title: string; sub?: string; crumb?: string }) {
  return (
    <div className="app-content-header">
      <div className="container-fluid">
        <h3 className="mb-0">{title}</h3>
        {sub ? <div className="page-sub mt-1">{sub}</div> : null}
      </div>
    </div>
  );
}
