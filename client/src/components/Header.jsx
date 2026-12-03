import GhostIcon from './GhostIcon.jsx';
import HealthDot from './HealthDot.jsx';

export default function Header({ status }) {
  return (
    <header className="header">
      <div className="header__brand">
        <h1 className="header__logo">
          <GhostIcon size={32} />
          <span>Ghost API</span>
        </h1>
        <p className="header__tagline">Mock APIs that misbehave on purpose</p>
      </div>
      <HealthDot status={status} />
    </header>
  );
}
