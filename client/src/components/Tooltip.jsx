import { useId, useState } from 'react';

// Single-line hint shown on hover and keyboard focus. The child is a render prop that receives the
// tooltip id; put it on the real control as aria-describedby (merge it with any other description ids).
export default function Tooltip({ text, placement = 'top', align = 'center', children }) {
  const id = useId();
  const [dismissed, setDismissed] = useState(false);

  return (
    <span
      className="tip-wrap"
      onKeyDown={(e) => e.key === 'Escape' && setDismissed(true)}
      onMouseEnter={() => setDismissed(false)}
      onMouseLeave={() => setDismissed(false)}
      onFocus={() => setDismissed(false)}
      onBlur={() => setDismissed(false)}
    >
      {children(id)}
      <span
        id={id}
        role="tooltip"
        className={`tip tip--${placement} tip--${align}${dismissed ? ' tip--dismissed' : ''}`}
      >
        {text}
      </span>
    </span>
  );
}
