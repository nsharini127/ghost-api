import { Plus } from 'lucide-react';
import EmptyState from './EmptyState.jsx';
import EndpointRow from './EndpointRow.jsx';
import Skeleton from './Skeleton.jsx';

export default function Sidebar({ endpoints, status, error, selectedSlug, onSelect, onDelete, onCreate, onRetry }) {
  const loading = status === 'idle' || status === 'loading';

  let body;
  if (status === 'error') {
    body = (
      <div className="state state--error" role="alert">
        <p className="state__title">Couldn’t load endpoints</p>
        <p>{error?.message || 'Something went bump in the night.'}</p>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  } else if (loading && endpoints.length === 0) {
    body = (
      <div aria-busy="true" aria-label="Loading endpoints">
        <Skeleton rows={4} variant="row" />
      </div>
    );
  } else if (endpoints.length === 0) {
    body = (
      <EmptyState
        title="No spirits here yet — create your first endpoint"
        actionLabel="+ New endpoint"
        onAction={onCreate}
      />
    );
  } else {
    body = (
      <ul className="sidebar__list">
        {endpoints.map((ep) => (
          <EndpointRow
            key={ep.slug}
            endpoint={ep}
            selected={ep.slug === selectedSlug}
            onSelect={onSelect}
            onDelete={onDelete}
          />
        ))}
      </ul>
    );
  }

  return (
    <>
      <button type="button" className="btn btn--primary btn--block" onClick={onCreate} data-tour="new-endpoint">
        <Plus size={16} aria-hidden="true" />
        New endpoint
      </button>
      <div className="sidebar__head">
        <h2 className="sidebar__title">Endpoints</h2>
      </div>
      <p className="sidebar__note">Demo endpoints — try one, or create your own</p>
      {body}
    </>
  );
}
