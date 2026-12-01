import { createApp } from './app.js';
import { runMigrations } from './db/database.js';

const PORT = process.env.PORT || 3000;
const app = createApp();

async function start() {
  try {
    await runMigrations();
  } catch (e) {
    console.error('Migration failed:', e);
    process.exit(1);
  }
  app.listen(PORT, () => {
    console.log(`StudyCircle server running on port ${PORT}`);
  });
}

start();
