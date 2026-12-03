export default function Skeleton({ rows = 1, variant = 'line' }) {
  return (
    <div className="stack" style={{ gap: 8 }} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={variant === 'row' ? 'skeleton skeleton--row' : 'skeleton'} />
      ))}
    </div>
  );
}
