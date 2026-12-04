import { SLUG_MAX_LEN } from './validators.js';

const f = (name, type) => ({ name, type });

export const TEMPLATES = [
  { id: 'blank', label: 'Blank', name: '', fields: [f('', 'string')] },
  {
    id: 'users',
    label: 'Users',
    name: 'Users',
    fields: [f('id', 'id'), f('name', 'name'), f('email', 'email'), f('avatar', 'avatar'), f('jobTitle', 'jobTitle')],
  },
  {
    id: 'products',
    label: 'Products',
    name: 'Products',
    fields: [
      f('id', 'id'),
      f('name', 'product'),
      f('price', 'price'),
      f('rating', 'rating'),
      f('image', 'image'),
      f('color', 'color'),
    ],
  },
  {
    id: 'posts',
    label: 'Blog posts',
    name: 'Blog posts',
    fields: [f('id', 'id'), f('title', 'sentence'), f('author', 'name'), f('body', 'paragraph'), f('createdAt', 'date')],
  },
];

// Returns { name, slug } with a slug not in existingSlugs (array or Set).
// Unused slug: returned unchanged. Else my-<slug>, my-<slug>-2, my-<slug>-3, ... (name: My <Name>, My <Name> 2, ...).
export function uniqueTemplateIdentity({ name, slug }, existingSlugs) {
  const taken = existingSlugs instanceof Set ? existingSlugs : new Set(existingSlugs ?? []);
  if (!slug || !taken.has(slug)) return { name, slug };
  for (let n = 1; ; n++) {
    const tail = n === 1 ? '' : `-${n}`;
    const room = SLUG_MAX_LEN - 3 - tail.length; // 3 = "my-"
    const base = slug.slice(0, room).replace(/-+$/g, '');
    const candidate = `my-${base}${tail}`;
    if (!taken.has(candidate)) {
      return { name: `My ${name}${n === 1 ? '' : ` ${n}`}`, slug: candidate };
    }
  }
}

// makeKey() -> unique row key. Returns [{ key, name, type }].
export function templateRows(template, makeKey) {
  return (template?.fields ?? []).map((field) => ({ key: makeKey(), name: field.name, type: field.type }));
}
