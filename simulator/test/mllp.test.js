'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');
const mllp = require('../mllp');

const SAMPLES = path.join(__dirname, '..', '..', 'hl7-samples');

test('frame/deframe ida y vuelta, también troceado', () => {
  const a = mllp.frame('MSH|^~\\&|A\r');
  const b = mllp.frame('MSH|^~\\&|B\r');
  const all = Buffer.concat([a, b]);
  const first = mllp.deframe(all.subarray(0, a.length + 3));
  assert.deepStrictEqual(first.messages, ['MSH|^~\\&|A\r']);
  const second = mllp.deframe(Buffer.concat([first.rest, all.subarray(a.length + 3)]));
  assert.deepStrictEqual(second.messages, ['MSH|^~\\&|B\r']);
  assert.strictEqual(second.rest.length, 0);
});

test('parseAck reconoce AA, AE y AR', () => {
  const ack = (c) => `MSH|^~\\&|X|Y|Z|W|20260101||ACK|1|P|2.5\rMSA|${c}|MSG1|texto\r`;
  assert.deepStrictEqual(mllp.parseAck(ack('AA')), { ok: true, code: 'AA', controlId: 'MSG1', text: 'texto' });
  assert.strictEqual(mllp.parseAck(ack('AE')).ok, false);
  assert.strictEqual(mllp.parseAck(ack('AR')).ok, false);
  assert.strictEqual(mllp.parseAck('MSH|^~\\&|X\r').ok, false);
});

test('los mensajes de ejemplo tienen MSH válido y control ID único', () => {
  const ids = new Set();
  for (const f of fs.readdirSync(SAMPLES).filter((f) => f.endsWith('.hl7'))) {
    const msg = mllp.normalizeSegments(fs.readFileSync(path.join(SAMPLES, f), 'utf8'));
    const { type, controlId, version } = mllp.readHeader(msg);
    assert.match(type, /^(ADT\^A0[18]|ORU\^R01)\^/, f);
    assert.strictEqual(version, '2.5', f);
    assert.ok(!ids.has(controlId), `control ID repetido en ${f}`);
    ids.add(controlId);
    assert.ok(mllp.getSegment(msg, 'PID'), `${f} sin PID`);
  }
  assert.strictEqual(ids.size, 5);
});

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

function run(cmd, args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [cmd, ...args], { cwd: path.join(__dirname, '..') });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}

async function withReceiver(extraArgs, fn) {
  const port = await freePort();
  const rx = spawn(process.execPath, ['mock-receiver.js', '--port', String(port), ...extraArgs], { cwd: path.join(__dirname, '..') });
  await new Promise((r) => rx.stdout.once('data', r));
  try { return await fn(port); } finally { rx.kill(); }
}

test('extremo a extremo: todos los ejemplos reciben AA', async () => {
  await withReceiver([], async (port) => {
    const r = await run('send.js', ['--port', String(port), SAMPLES]);
    assert.strictEqual(r.code, 0, r.out);
    assert.match(r.out, /Resumen: 5\/5 aceptados/);
  });
});

test('extremo a extremo: un AE hace fallar el envío', async () => {
  await withReceiver(['--reject', 'ORU'], async (port) => {
    const r = await run('send.js', ['--port', String(port), '--new-ids', SAMPLES]);
    assert.strictEqual(r.code, 1, r.out);
    assert.match(r.out, /Resumen: 3\/5 aceptados/);
  });
});

test('sin receptor: error de conexión y salida 1', async () => {
  const port = await freePort();
  const r = await run('send.js', ['--port', String(port), '--timeout', '2000', SAMPLES]);
  assert.strictEqual(r.code, 1);
});
