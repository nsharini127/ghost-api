import { HelpCircle } from 'lucide-react';
import GhostIcon from './GhostIcon.jsx';
import HealthDot from './HealthDot.jsx';
import Tooltip from './Tooltip.jsx';

export default function Header({ status, onReplayTour }) {
  return (
    <header className="header">
      <div className="header__brand">
        <h1 className="header__logo">
          <GhostIcon size={32} />
          <span>Ghost API</span>
        </h1>
        <p className="header__tagline">Mock APIs that misbehave on purpose</p>
      </div>
      <div className="header__actions">
        {onReplayTour && (
          <Tooltip text="Replay the tour" placement="bottom" align="end">
            {(tipId) => (
              <button
                type="button"
                className="header__help"
                aria-label="Replay the tour"
                aria-describedby={tipId}
                onClick={onReplayTour}
              >
                <HelpCircle size={18} aria-hidden="true" />
              </button>
            )}
          </Tooltip>
        )}
        <HealthDot status={status} />
      </div>
    </header>
  );
}
