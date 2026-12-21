import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDb } from './db/client.js';
import { createRealtime } from './modules/realtime/realtime.service.js';

const env = loadEnv({
  DATABASE_URL: 'postgres://127.0.0.1/unused',
  STAFF_JWT_SECRET: randomBytes(32).toString('hex'),
});
const { db, sql } = createDb(env.DATABASE_URL);
const output = new URL('../openapi.json', import.meta.url);
try {
  const response = await createApp({ db, env, realtime: createRealtime() }).request('/doc');
  if (!response.ok) throw new Error(`OpenAPI generation failed: HTTP ${response.status}`);
  const contract = `${JSON.stringify(await response.json(), null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const current = await readFile(output, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (current !== contract) {
      console.error('openapi.json tidak sinkron. Jalankan pnpm contract:export.');
      process.exitCode = 1;
    } else console.log('openapi.json sinkron.');
  } else {
    await writeFile(output, contract);
    console.log('openapi.json diekspor.');
  }
} finally {
  await sql.end();
}
