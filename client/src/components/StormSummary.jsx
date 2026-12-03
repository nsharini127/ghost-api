function pctTone(pct) {
  if (pct >= 80) return 'green';
  if (pct >= 50) return 'orange';
  return 'red';
}

export default function StormSummary({ summary, cancelled }) {
  if (!summary) return null;
  const stats = [
    { label: 'Success', value: `${summary.successPct}%`, tone: pctTone(summary.successPct) },
    { label: 'Avg latency', value: `${summary.avgMs} ms` },
    { label: 'Fields removed', value: summary.fieldsRemoved },
    { label: 'Errors', value: summary.errors, tone: summary.errors > 0 ? 'red' : undefined },
  ];
  return (
    <section className="storm-summary" aria-live="polite" aria-label="Haunt Storm summary">
      {cancelled && (
        <p className="storm-summary__note muted">
          Cancelled after {summary.completed} of 20 requests.
        </p>
      )}
      <div className="storm-summary__grid">
        {stats.map((s, i) => (
          <div className="stat storm-stat" key={s.label} style={{ '--i': i }}>
            <div className={`stat__value${s.tone ? ` stat__value--${s.tone}` : ''}`}>{s.value}</div>
            <div className="stat__label">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
