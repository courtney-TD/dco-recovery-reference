import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile, stat, mkdir } from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
let worker=(await import('../dist/server/index.js')).default;
let workerBuild=(await stat(new URL('../dist/server/index.js',import.meta.url))).mtimeMs;
import {fileBucket} from './file-bucket.mjs';
const localData=process.env.DCO_DEV_DATA_DIR?pathToFileURL(path.resolve(process.env.DCO_DEV_DATA_DIR)+path.sep):new URL('../.local-data/',import.meta.url);
await mkdir(localData,{recursive:true});
const BUCKET=fileBucket(new URL('media/',localData).pathname);

const host = process.env.DCO_DEV_HOST ?? 'localhost';
if(!['localhost','127.0.0.1'].includes(host))throw new Error('The development server must bind to loopback.');
const port = Number(process.env.DCO_DEV_PORT ?? 4173);
const origin = 'http://' + host + ':' + port;
let accessCode=process.env.DCO_DEV_ACCESS_CODE;
if(!accessCode){try{accessCode=(await readFile(new URL('access-code',localData),'utf8')).trim()}catch(e){if(e.code!=='ENOENT')throw e;accessCode=randomBytes(24).toString('hex');await (await import('node:fs/promises')).writeFile(new URL('access-code',localData),accessCode,{mode:0o600})}}
const sqlite = new DatabaseSync(new URL('playtest.sqlite',localData).pathname);
const runtime = {
  DCO_INITIAL_ACCESS_CODE: accessCode,
  DCO_SCHEDULER_SECRET: process.env.DCO_DEV_SCHEDULER_SECRET,
  DCO_SCHEDULER_QA_SECRET: process.env.DCO_DEV_SCHEDULER_QA_SECRET,
  DCO_EXTERNAL_SCHEDULER_MINUTES: process.env.DCO_DEV_SCHEDULER_MINUTES
};
const migrations = JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8'));
sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations(tag TEXT PRIMARY KEY)');
for (const { tag } of migrations.entries) {
  if(sqlite.prepare('SELECT 1 FROM local_migrations WHERE tag=?').get(tag))continue;
  const migration = await readFile(new URL('../drizzle/' + tag + '.sql', import.meta.url), 'utf8');
  sqlite.exec('BEGIN');
  try{sqlite.exec(migration);sqlite.prepare('INSERT INTO local_migrations(tag) VALUES(?)').run(tag);sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}
}
const DB = {
  prepare(query) {
    return { bind(...args) {
      const statement = sqlite.prepare(query);
      const execute = () => ({ meta: statement.run(...args) });
      return {
        execute,
        first: async () => statement.get(...args),
        all: async () => ({ results: statement.all(...args) }),
        run: async () => execute()
      };
    } };
  },
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = statements.map(statement => statement.execute());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
};

const server = createServer(async (incoming, outgoing) => {
  try {
    if (incoming.headers.host !== host + ':' + port || !incoming.url.startsWith('/')) {
      outgoing.writeHead(400).end();
      return;
    }
    const url = new URL(origin + incoming.url);
    const hasBody = !['GET', 'HEAD'].includes(incoming.method);
    const request = new Request(url, {
      method: incoming.method, headers: incoming.headers,
      ...(hasBody ? { body: Readable.toWeb(incoming), duplex: 'half' } : {})
    });
    const built=(await stat(new URL('../dist/server/index.js',import.meta.url))).mtimeMs;
    if(built!==workerBuild){worker=(await import('../dist/server/index.js?build='+built)).default;workerBuild=built}
    const result = await worker.fetch(request, { DB, BUCKET, ...runtime });
    const headers = Object.fromEntries(result.headers);
    if (result.headers.has('set-cookie')) headers['set-cookie'] = result.headers.getSetCookie();
    outgoing.writeHead(result.status, headers);
    if (result.body) Readable.fromWeb(result.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end();
  }
});
server.listen(port, host, () => {
  console.log('DCO local playtest at ' + origin);
  if (!process.env.DCO_DEV_ACCESS_CODE) console.log('Mission Control access code for this session: ' + accessCode);
});
