// Parses the `chaos` string of a log entry / X-Ghost-Chaos header into chip items.
const NONE = () => ({ kind: 'none', label: 'none', value: null });

export function parseChaosTags(value) {
  if (typeof value !== 'string') return [NONE()];
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === 'none') return [NONE()];

  const items = [];
  for (const raw of trimmed.split(',')) {
    const part = raw.trim();
    let m;
    if ((m = /^delay=(\d+)ms$/.exec(part))) {
      items.push({ kind: 'delay', label: `delay ${m[1]}ms`, value: Number(m[1]) });
    } else if ((m = /^error=(\d{3})$/.exec(part))) {
      items.push({ kind: 'error', label: `error ${m[1]}`, value: Number(m[1]) });
    } else if ((m = /^missing=(\d+)$/.exec(part))) {
      items.push({ kind: 'missing', label: `missing ${m[1]}`, value: Number(m[1]) });
    }
  }
  return items.length > 0 ? items : [NONE()];
}
