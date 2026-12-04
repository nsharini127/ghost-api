const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg)$/;
const IMAGE_HOSTS = new Set(['picsum.photos', 'loremflickr.com', 'avatars.githubusercontent.com']);

export function isImageUrl(value) {
  if (typeof value !== 'string') return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const path = url.pathname.toLowerCase();
  if (IMAGE_EXT_RE.test(path)) return true;
  if (IMAGE_HOSTS.has(url.hostname)) return true;
  return url.hostname === 'cdn.jsdelivr.net' && path.startsWith('/gh/faker-js');
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function toRecordList(body) {
  if (Array.isArray(body)) return body.filter(isPlainObject);
  if (isPlainObject(body)) return [body];
  return [];
}

export function cardFields(record, schema) {
  const schemaKeys = Object.keys(schema ?? {});
  const fields = [];
  const build = (key, type) => {
    if (!Object.hasOwn(record, key)) {
      return { key, type, value: undefined, kind: 'vanished' };
    }
    const value = record[key];
    const t = typeof type === 'string' ? type.toLowerCase() : null;
    const imageType = t === 'avatar' || t === 'image';
    const isImage =
      typeof value === 'string' &&
      (isImageUrl(value) || (imageType && /^https?:\/\//.test(value)));
    return { key, type, value, kind: isImage ? 'image' : 'value' };
  };
  for (const key of schemaKeys) fields.push(build(key, schema[key]));
  for (const key of Object.keys(record)) {
    if (!schemaKeys.includes(key)) fields.push(build(key, null));
  }
  return fields;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isHexColor(value) {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}
