const DEMO = {
  users: 'Fake user profiles with avatars',
  products: 'Product catalog with prices and ratings',
  'haunted-posts': 'Blog posts with chaos already switched on',
};

export function describeEndpoint(endpoint) {
  const slug = endpoint?.slug;
  if (typeof slug === 'string' && Object.hasOwn(DEMO, slug)) return DEMO[slug];
  const schema = endpoint?.schema;
  const names =
    schema && typeof schema === 'object' && !Array.isArray(schema) ? Object.keys(schema) : [];
  if (names.length === 0) return 'No fields yet';
  const shown = names.slice(0, 3).join(', ');
  return names.length > 3 ? `${shown} +${names.length - 3} more` : shown;
}
