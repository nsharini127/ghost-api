// dotenv must be the first import so PORT in config.js sees the loaded env.
import 'dotenv/config';
import { PORT } from './config.js';
import { createApp } from './app.js';
import { createRepo } from './repo/index.js';
import { seedDemoData } from './repo/seed.js';

const repo = createRepo({ databaseUrl: process.env.DATABASE_URL });
await seedDemoData(repo);

const app = createApp({ repo });

app.listen(PORT, () => {
  console.log(`Ghost API listening on http://localhost:${PORT}`);
});
