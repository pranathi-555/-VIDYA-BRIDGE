export function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="section-header">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="section-subtitle">{subtitle}</p> : null}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
