const DEMO_ENDPOINTS = [
  {
    name: 'Users',
    slug: 'users',
    schema: { id: 'id', name: 'name', email: 'email', avatar: 'avatar', jobTitle: 'jobTitle' },
    recordCount: 10,
    chaos: { delayMs: 0, errorRate: 0, missingFieldRate: 0 },
  },
  {
    name: 'Products',
    slug: 'products',
    schema: { id: 'id', name: 'product', price: 'price', rating: 'rating', image: 'image' },
    recordCount: 12,
    chaos: { delayMs: 0, errorRate: 0, missingFieldRate: 0 },
  },
  {
    name: 'Haunted Posts',
    slug: 'haunted-posts',
    schema: { id: 'id', title: 'sentence', author: 'name', body: 'paragraph', createdAt: 'date' },
    recordCount: 8,
    chaos: { delayMs: 1200, errorRate: 25, missingFieldRate: 20 },
  },
];

/** Seeds demo endpoints into an empty repo. Skipped when SEED_DEMO === 'false'. */
export async function seedDemoData(repo) {
  if (process.env.SEED_DEMO === 'false') return;
  if ((await repo.countEndpoints()) !== 0) return;
  for (const e of DEMO_ENDPOINTS) {
    await repo.createEndpoint({
      ...e,
      schema: { ...e.schema },
      chaos: { ...e.chaos },
    });
  }
}
