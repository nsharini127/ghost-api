import { useState } from 'react';
import { cardFields, isHexColor, toRecordList } from '../lib/records.js';

export const MAX_CARDS = 50;

function toText(value) {
  if (typeof value === 'string') return value;
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function ValueRow({ label, text, swatch }) {
  return (
    <div className="rcard__row">
      <span className="rcard__label">{label}</span>
      <span className="rcard__valuewrap">
        {swatch && (
          <span className="rcard__swatch" style={{ background: swatch }} aria-hidden="true" />
        )}
        <span className="rcard__value mono" title={text}>
          {text}
        </span>
      </span>
    </div>
  );
}

const isIdField = (f) =>
  f.key === 'id' || (typeof f.type === 'string' && f.type.toLowerCase() === 'id');

// Image field: falls back to a plain value row when the URL fails to load.
function ImageField({ field, index }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <ValueRow label={field.key} text={field.value} />;
  return (
    <div className="rcard__media">
      <img
        src={field.value}
        alt={`${field.key} of record ${index + 1}`}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function RecordCard({ record, schema, index }) {
  const fields = cardFields(record, schema).filter((f) => !isIdField(f));
  const hasId = Object.hasOwn(record, 'id') && record.id != null && typeof record.id !== 'object';
  return (
    <li className="rcard" style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}>
      <div className="rcard__head">
        <span className="rcard__idx">#{hasId ? String(record.id) : index + 1}</span>
      </div>
      <div className="rcard__body">
        {fields.map((f) => {
          if (f.kind === 'vanished') {
            return (
              <div key={f.key} className="rcard__row rcard__row--vanished">
                <span className="rcard__label">{f.key}</span>
                <span className="rcard__ghost">
                  <span aria-hidden="true">👻 </span>vanished
                </span>
              </div>
            );
          }
          if (f.kind === 'image') return <ImageField key={f.key} field={f} index={index} />;
          const isColor = typeof f.type === 'string' && f.type.toLowerCase() === 'color';
          return (
            <ValueRow
              key={f.key}
              label={f.key}
              text={toText(f.value)}
              swatch={isColor && isHexColor(f.value) ? f.value : null}
            />
          );
        })}
      </div>
    </li>
  );
}

export default function RecordCards({ body, schema }) {
  const all = toRecordList(body);
  const shown = all.slice(0, MAX_CARDS);
  const hidden = all.length - shown.length;
  return (
    <div className="cards-wrap">
      <ul className="cards" aria-label="Records">
        {shown.map((record, i) => (
          <RecordCard key={i} record={record} schema={schema} index={i} />
        ))}
      </ul>
      {hidden > 0 && (
        <p className="cards__note">
          {hidden} more records hidden (showing {MAX_CARDS})
        </p>
      )}
    </div>
  );
}
