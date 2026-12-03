// dotenv must be the first import so PORT in config.js sees the loaded env.
import 'dotenv/config';
import { PORT } from './config.js';
import { createApp } from './app.js';
import { createMemoryRepo } from './repo/memory.js';

const repo = createMemoryRepo();
const app = createApp({ repo });

app.listen(PORT, () => {
  console.log(`Ghost API listening on http://localhost:${PORT}`);
});
