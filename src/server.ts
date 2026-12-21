import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDb } from './db/client.js';
import { createRealtime, startDispatcher } from './modules/realtime/realtime.service.js';

const env = loadEnv();
const connection = createDb(env.DATABASE_URL);
const realtime = createRealtime();
const app = createApp({ db: connection.db, env, realtime });
const dispatcher = startDispatcher(connection, realtime);
const server = serve({ fetch: app.fetch, port: env.PORT }, ({ port }) => {
  console.log(`${env.APP_NAME} listening on port ${port}`);
});
async function shutdown() {
  server.close();
  if ('closeAllConnections' in server) server.closeAllConnections();
  await dispatcher.stop();
  await connection.sql.end({ timeout: 5 });
}
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    shutdown().catch(() => { process.exitCode = 1; });
  });
}
