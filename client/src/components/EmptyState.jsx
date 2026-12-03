export default function EmptyState({ icon, title, children, actionLabel, onAction }) {
  return (
    <div className="state">
      {icon}
      <p className="state__title">{title}</p>
      {children}
      {actionLabel && (
        <button type="button" className="btn btn--primary btn--sm" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
