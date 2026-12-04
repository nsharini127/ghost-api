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

// makeKey() -> unique row key. Returns [{ key, name, type }].
export function templateRows(template, makeKey) {
  return (template?.fields ?? []).map((field) => ({ key: makeKey(), name: field.name, type: field.type }));
}
