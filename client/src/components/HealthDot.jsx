export default function HealthDot({ status }) {
  const alive = status === 'alive';
  return (
    <span className={`health ${alive ? 'health--alive' : 'health--waking'}`} role="status">
      <span className="health__dot" aria-hidden="true" />
      <span>{alive ? 'Alive' : 'Waking…'}</span>
    </span>
  );
}
