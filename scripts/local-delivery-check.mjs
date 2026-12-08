import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const secret = () => randomBytes(32).toString('hex');
const accessCode = secret();
const scheduler = secret();
const qa = secret();
const port = process.env.DCO_DELIVERY_CHECK_PORT ?? '4175';
const origin = 'http://localhost:' + port;
const dataDir=await mkdtemp(path.join(tmpdir(),'dco-delivery-'));
const child = spawn(process.execPath, ['scripts/dev.mjs'], {
  env: {
    ...process.env, DCO_DEV_DATA_DIR:dataDir, DCO_DEV_PORT: port, DCO_DEV_ACCESS_CODE: accessCode,
    DCO_DEV_SCHEDULER_SECRET: scheduler, DCO_DEV_SCHEDULER_QA_SECRET: qa,
    DCO_DEV_SCHEDULER_MINUTES: '1'
  },
  stdio: 'inherit'
});
const post = (path, data, token) => fetch(origin + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(data)
});

try {
  for (let attempt = 0; ; attempt++) {
    if (child.exitCode !== null) throw Error('Local Worker exited.');
    const response = await fetch(origin).catch(() => null);
    if (response?.ok) break;
    assert.ok(attempt < 50, 'Local Worker must start');
    await delay(100);
  }

  assert.equal((await post('/api/delivery-scheduler', {})).status, 401);
  assert.equal((await post('/api/delivery-scheduler', {}, qa)).status, 401);
  const armed = await post('/api/delivery-scheduler/test', { source: 'external' }, qa);
  assert.equal(armed.status, 200);
  const check = await armed.json();
  const early = await post('/api/delivery-scheduler', {}, scheduler);
  assert.equal((await early.json()).issued, 0);
  await delay(Math.max(0, Date.parse(check.due) - Date.now()) + 1100);
  const delivery = await post('/api/delivery-scheduler', {}, scheduler);
  assert.equal(delivery.status, 200);
  const { issued, failures } = await delivery.json();
  assert.deepEqual({ issued, failures }, { issued: 1, failures: 0 });
  const repeat = await post('/api/delivery-scheduler', {}, scheduler);
  assert.equal((await repeat.json()).issued, 0);

  // Open Mission Control only after the unattended delivery and verify the run record.
  const admin = await post('/api/identify', { designation: 'MISSION-CONTROL', code: accessCode });
  const cookie = admin.headers.getSetCookie()[0].split(';')[0];
  const headers = { Cookie: cookie };
  const state = await fetch(origin + '/api/state', { headers });
  assert.equal(state.status, 200);
  const { op } = await state.json();
  const dashboard = await fetch(origin + '/api/transmissions?op=' + encodeURIComponent(op.id), { headers });
  assert.equal(dashboard.status, 200);
  const { scheduler: health } = await dashboard.json();
  assert.ok(health.checks.some(row => row.source === 'external' && row.delivered && row.copies === 1));
  assert.ok(health.sources.some(row => row.source === 'external' && row.lastSuccess && row.next));
  console.log('Local unattended delivery passed: one issued, zero failures, retry issued zero, with a matching Mission Control record.');
} finally {
  child.kill();
  await new Promise(resolve=>child.exitCode!==null?resolve():child.once('exit',resolve));
  await rm(dataDir,{recursive:true,force:true});
}
