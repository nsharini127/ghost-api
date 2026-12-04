import { useRef } from 'react';

// Accessible tablist with roving tabindex and automatic activation.
// tabs: [{ id, label, icon?, tourId? }]; tourId renders data-tour="tab-<tourId>". Panels should use id `${idPrefix}-panel-${id}`.
export default function Tabs({ tabs, active, onChange, idPrefix = 'tabs', label = 'Endpoint views' }) {
  const listRef = useRef(null);

  const move = (index) => {
    const next = (index + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    const nodes = listRef.current?.querySelectorAll('[role="tab"]');
    nodes?.[next]?.focus();
  };

  const onKeyDown = (e, index) => {
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault();
        move(index + 1);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        move(index - 1);
        break;
      case 'Home':
        e.preventDefault();
        move(0);
        break;
      case 'End':
        e.preventDefault();
        move(tabs.length - 1);
        break;
      default:
    }
  };

  return (
    <div className="tabs" role="tablist" aria-label={label} ref={listRef}>
      {tabs.map((tab, i) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            className="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            data-tour={tab.tourId ? `tab-${tab.tourId}` : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
