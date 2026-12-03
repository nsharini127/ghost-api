import { CheckCircle2, XCircle } from 'lucide-react';

// Green for 2xx, red for everything else (status 0 = network failure). Always has a text label.
export default function StatusPill({ status, statusText }) {
  const networkError = !status;
  const ok = status >= 200 && status < 300;
  const text = networkError ? 'Network error' : `${status}${statusText ? ` ${statusText}` : ''}`;
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <span className={`pill ${ok ? 'pill--ok' : 'pill--bad'}`}>
      <Icon size={14} aria-hidden="true" />
      {text}
    </span>
  );
}
