// Tokenizes a value so that tokens.map(t => t.text).join('') === JSON.stringify(value, null, 2).
export function tokenizeJson(value) {
  const tokens = [];
  const push = (kind, text) => tokens.push({ kind, text });

  // Round trip applies toJSON and drops undefined/functions exactly like JSON.stringify.
  const text = JSON.stringify(value);
  if (text === undefined) return tokens;
  const normalized = JSON.parse(text);

  const walk = (v, indent) => {
    if (v === null) return push('null', 'null');
    if (typeof v === 'string') return push('string', JSON.stringify(v));
    if (typeof v === 'number') return push('number', JSON.stringify(v));
    if (typeof v === 'boolean') return push('boolean', String(v));

    const inner = indent + '  ';
    if (Array.isArray(v)) {
      if (v.length === 0) return push('punct', '[]');
      push('punct', '[\n');
      v.forEach((item, i) => {
        push('punct', inner);
        walk(item, inner);
        push('punct', i < v.length - 1 ? ',\n' : '\n');
      });
      return push('punct', `${indent}]`);
    }
    const keys = Object.keys(v);
    if (keys.length === 0) return push('punct', '{}');
    push('punct', '{\n');
    keys.forEach((k, i) => {
      push('punct', inner);
      push('key', JSON.stringify(k));
      push('punct', ': ');
      walk(v[k], inner);
      push('punct', i < keys.length - 1 ? ',\n' : '\n');
    });
    return push('punct', `${indent}}`);
  };

  walk(normalized, '');
  return tokens;
}
