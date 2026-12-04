import { buildCurl } from './curl.js';

export { buildCurl };

// Valid JS double-quoted string literal (JSON.stringify plus U+2028/2029 escaped).
export function jsString(s) {
  return JSON.stringify(String(s))
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildFetchSnippet(url) {
  return [
    'async function loadData() {',
    '  try {',
    `    const res = await fetch(${jsString(url)});`,
    '    if (!res.ok) throw new Error(`Request failed: ${res.status}`);',
    '    const data = await res.json();',
    '    console.log(data);',
    '  } catch (err) {',
    '    console.error(err);',
    '  }',
    '}',
    'loadData();',
  ].join('\n');
}
