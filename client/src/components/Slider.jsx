import { useId } from 'react';

// Range input with a live value label, per-slider accent colour and a filled track.
// `tone` is one of: delay | error | missing (maps to a CSS accent variable).
export default function Slider({ label, tone, value, min = 0, max = 100, step = 1, unit = '%', help, onChange, disabled }) {
  const id = useId();
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const text = `${value}${unit === '%' ? '%' : ` ${unit}`}`;

  return (
    <div className={`slider slider--${tone}`} style={{ '--pct': `${pct}%` }}>
      <div className="slider__head">
        <label className="slider__label" htmlFor={id}>
          {label}
        </label>
        <output className="slider__value" htmlFor={id}>
          {text}
        </output>
      </div>
      <input
        id={id}
        className="slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={text}
        aria-describedby={`${id}-help`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <p className="slider__help" id={`${id}-help`}>
        {help}
      </p>
    </div>
  );
}
