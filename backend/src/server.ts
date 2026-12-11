import dotenv from 'dotenv';
import path from 'path';
import { createApp } from './app';
import { createDatabase } from './db/database';
import { provisionAdministrator } from './db/bootstrap';
import { getJwtSecret } from './middleware/auth.middleware';
import { allowedOrigins } from './middleware/security.middleware';
import { authProvider } from './modules/auth/auth-provider';

dotenv.config();

const PORT = Number(process.env.PORT) || 5000;
const DATABASE_PATH = path.resolve(
  process.cwd(),
  process.env.DATABASE_PATH || './data/eventora.db'
);

getJwtSecret();
allowedOrigins();

const provider = authProvider();
const db = createDatabase(DATABASE_PATH);

try {
  if (provider === 'local') {
    provisionAdministrator(db);
  }

  const app = createApp(db);
  const server = app.listen(PORT, () => {
    console.log(`Eventora API running on port ${PORT}`);
  });

  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;

  let shuttingDown = false;

  const shutdown = () => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;

    const timer = setTimeout(() => {
      server.closeAllConnections();
      db.close();
      process.exit(1);
    }, 10_000);

    timer.unref();

    server.close(() => {
      clearTimeout(timer);
      if (db.open) {
        db.close();
      }
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (err) {
  db.close();
  throw err;
}