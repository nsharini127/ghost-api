import { useCallback, useEffect, useRef, useState } from 'react';
import ColdStartOverlay from './components/ColdStartOverlay.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import CreateModal from './components/CreateModal.jsx';
import Header from './components/Header.jsx';
import MainPanel from './components/MainPanel.jsx';
import Sidebar from './components/Sidebar.jsx';
import ToastRegion from './components/ToastRegion.jsx';
import { useEndpoints } from './hooks/useEndpoints.js';
import { useHealth } from './hooks/useHealth.js';
import { useTour } from './hooks/useTour.js';
import { ToastContext, useToasts } from './hooks/useToasts.js';
import { api } from './lib/api.js';

export default function App() {
  const { status, showOverlay } = useHealth();
  const { toasts, push, dismiss } = useToasts();
  const eps = useEndpoints({ enabled: status === 'alive' });

  const [createOpen, setCreateOpen] = useState(false);
  const [tab, setTab] = useState('try');
  // Field types are loaded once after the backend is alive.
  const [fieldTypes, setFieldTypes] = useState({ status: 'loading', types: [] });
  const fieldTypesRequested = useRef(false);

  useEffect(() => {
    if (status !== 'alive' || fieldTypesRequested.current) return;
    fieldTypesRequested.current = true;
    setFieldTypes({ status: 'loading', types: [] });
    api
      .fieldTypes()
      .then((types) => setFieldTypes({ status: 'ready', types }))
      .catch(() => {
        fieldTypesRequested.current = false;
        setFieldTypes({ status: 'error', types: [] });
      });
    // createOpen: reopening the modal retries a failed load.
  }, [status, createOpen]);

  const handleCreated = useCallback(
    (endpoint) => {
      eps.add(endpoint);
      setCreateOpen(false);
      push('success', `Endpoint ${endpoint.slug} created`);
    },
    [eps, push],
  );
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (eps.status === 'error') push('error', eps.error?.message || 'Could not load endpoints');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eps.status]);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await eps.remove(pendingDelete.slug);
      push('success', `Endpoint ${pendingDelete.slug} deleted`);
      setPendingDelete(null);
    } catch (err) {
      push('error', err?.message || 'Could not delete endpoint');
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }, [pendingDelete, eps, push]);

  const selected = eps.endpoints.find((e) => e.slug === eps.selectedSlug) || null;

  const { replay } = useTour({
    ready:
      status === 'alive' &&
      eps.status === 'ready' &&
      Boolean(selected) &&
      tab === 'try' &&
      !createOpen &&
      !pendingDelete &&
      !showOverlay,
  });
  const replayTour = useCallback(() => {
    setTab('try');
    replay();
  }, [replay]);

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      <div className="app">
        <div className="app__header">
          <Header status={status} onReplayTour={replayTour} />
        </div>
        <aside className="app__sidebar sidebar" aria-label="Endpoints" data-tour="sidebar">
          <Sidebar
            endpoints={eps.endpoints}
            status={eps.status}
            error={eps.error}
            selectedSlug={eps.selectedSlug}
            onSelect={eps.select}
            onDelete={setPendingDelete}
            onCreate={() => setCreateOpen(true)}
            onRetry={eps.reload}
          />
        </aside>
        <main className="app__main">
          <div className="main-panel">
            <MainPanel endpoint={selected} loading={eps.status === 'idle' || eps.status === 'loading'}
              onUpdate={eps.update}
              tab={tab}
              onTabChange={setTab}
            />
          </div>
        </main>
      </div>
      {createOpen && (
        <CreateModal
          fieldTypes={fieldTypes}
          existingSlugs={eps.endpoints.map((e) => e.slug)}
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          title="Delete endpoint?"
          message={`Delete “${pendingDelete.name}” (${pendingDelete.slug})? Its mock URL will stop working.`}
          confirmLabel="Delete"
          danger
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
      <ColdStartOverlay show={showOverlay} />
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}
