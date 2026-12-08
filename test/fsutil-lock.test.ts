import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const FSUTIL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fsutil.ts');

/** A child process that waits for a go file, then runs `body` inside withLock on `file`. */
function child(file: string, go: string, body: string): Promise<{ code: number | null; out: string }> {
  const script = `
    import fs from 'node:fs';
    import { withLock } from ${JSON.stringify(FSUTIL)};
    const file = ${JSON.stringify(file)};
    const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    while (!fs.existsSync(${JSON.stringify(go)}));
    ${body}
  `;
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d: Buffer) => (out += d));
    p.stderr.on('data', (d: Buffer) => (out += d));
    p.on('error', reject);
    p.on('close', (code) => resolve({ code, out }));
  });
}

function waitFor(file: string, ms = 10_000): void {
  const end = Date.now() + ms;
  while (!fs.existsSync(file)) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${file}`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
}

/** Moves the times of `p` and of everything under it 60s into the past, older than the stale timeout. */
function age(p: string): void {
  const then = new Date(Date.now() - 60_000);
  if (fs.statSync(p).isDirectory()) for (const name of fs.readdirSync(p)) age(path.join(p, name));
  fs.utimesSync(p, then, then);
}

/** Leaves a stale lock on `file`: a holder that dies inside the lock, aged past the stale timeout. */
async function plantStaleLock(dir: string, file: string): Promise<void> {
  const go = path.join(dir, 'go-dead');
  fs.writeFileSync(go, '');
  const dead = await child(file, go, `withLock(file, () => process.exit(0));`);
  assert.equal(dead.code, 0, dead.out);
  age(`${file}.locks`);
}

const q = JSON.stringify;
const touch = (f: string): string => `fs.writeFileSync(${q(f)}, '')`;
const until = (f: string): string => `while (!fs.existsSync(${q(f)})) sleep(5)`;
/** The body of a process that pauses right after its first stat of the lock (the stale check) until `resume`. */
const pauseAtStaleCheck = (lock: string, saw: string, resume: string): string => `
  const stat = fs.statSync;
  let paused = false;
  fs.statSync = (p, ...rest) => {
    const s = stat(p, ...rest);
    if (!paused && String(p).startsWith(${q(lock)})) {
      paused = true;
      ${touch(saw)};
      ${until(resume)};
    }
    return s;
  };`;
/** Enters the critical section: mkdir of `inside` fails if another process is in there too. */
const enter = (inside: string, log: string, name: string): string =>
  `fs.mkdirSync(${q(inside)}); fs.appendFileSync(${q(log)}, ${q(name + '\n')});`;
const leave = (inside: string): string => `fs.rmdirSync(${q(inside)});`;

test('a process that found the lock stale does not take over the fresh lock another process created in its place', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-lock-'));
  const aIn = path.join(dir, 'a-in');
  try {
    const file = path.join(dir, 'state.json');
    const go = path.join(dir, 'go');
    const bSaw = path.join(dir, 'b-saw-stale');
    const inside = path.join(dir, 'inside');
    const log = path.join(dir, 'log');
    await plantStaleLock(dir, file);
    fs.writeFileSync(go, '');
    const b = child(file, go, `${pauseAtStaleCheck(`${file}.locks`, bSaw, aIn)}
      withLock(file, () => { ${enter(inside, log, 'B')} ${leave(inside)} });`);
    waitFor(bSaw);
    const a = child(file, go, `withLock(file, () => { ${enter(inside, log, 'A')} ${touch(aIn)}; sleep(500); ${leave(inside)} });`);
    const [ra, rb] = await Promise.all([a, b]);
    assert.equal(ra.code, 0, `A failed\n${ra.out}`);
    assert.equal(rb.code, 0, `B entered while A held the lock\n${rb.out}`);
    assert.deepEqual(fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).sort(), ['A', 'B']);
  } finally {
    fs.writeFileSync(aIn, ''); // never leave a child spinning
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('three processes around one stale lock never share the lock, and each enters once', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-lock-'));
  const bResume = path.join(dir, 'b-resume');
  const aOut = path.join(dir, 'a-release');
  try {
    const file = path.join(dir, 'state.json');
    const go = path.join(dir, 'go');
    const bSaw = path.join(dir, 'b-saw-stale');
    const aIn = path.join(dir, 'a-in');
    const dTrying = path.join(dir, 'd-trying');
    const inside = path.join(dir, 'inside');
    const log = path.join(dir, 'log');
    await plantStaleLock(dir, file);
    fs.writeFileSync(go, '');
    // B finds the lock stale and pauses; A takes it over and holds it; B resumes while A holds it, and D keeps
    // trying to take the lock all along.
    const b = child(file, go, `${pauseAtStaleCheck(`${file}.locks`, bSaw, bResume)}
      withLock(file, () => { ${enter(inside, log, 'B')} sleep(100); ${leave(inside)} });`);
    waitFor(bSaw);
    const a = child(file, go, `withLock(file, () => { ${enter(inside, log, 'A')} ${touch(aIn)}; ${until(aOut)}; ${leave(inside)} });`);
    waitFor(aIn);
    const d = child(file, go, `${touch(dTrying)}; withLock(file, () => { ${enter(inside, log, 'D')} sleep(100); ${leave(inside)} });`);
    waitFor(dTrying);
    fs.writeFileSync(bResume, '');
    await new Promise((r) => setTimeout(r, 500));
    fs.writeFileSync(aOut, '');
    const [ra, rb, rd] = await Promise.all([a, b, d]);
    assert.equal(ra.code, 0, `A failed\n${ra.out}`);
    assert.equal(rb.code, 0, `B failed\n${rb.out}`);
    assert.equal(rd.code, 0, `D failed\n${rd.out}`);
    assert.deepEqual(fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).sort(), ['A', 'B', 'D']);
  } finally {
    fs.writeFileSync(bResume, ''); // never leave a child spinning
    fs.writeFileSync(aOut, '');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a holder that outlived the stale timeout does not release the lock of the process that took over', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-lock-'));
  const aOut = path.join(dir, 'a-release');
  const bOut = path.join(dir, 'b-release');
  try {
    const file = path.join(dir, 'state.json');
    const go = path.join(dir, 'go');
    const aIn = path.join(dir, 'a-in');
    const bIn = path.join(dir, 'b-in');
    const cTrying = path.join(dir, 'c-trying');
    const inside = path.join(dir, 'inside');
    const log = path.join(dir, 'log');
    fs.writeFileSync(go, '');
    const a = child(file, go, `withLock(file, () => { ${touch(aIn)}; ${until(aOut)}; });`);
    waitFor(aIn);
    age(`${file}.locks`); // A is now slower than the stale timeout
    const b = child(file, go, `withLock(file, () => { ${enter(inside, log, 'B')} ${touch(bIn)}; ${until(bOut)}; ${leave(inside)} });`);
    waitFor(bIn); // B took the lock over
    fs.writeFileSync(aOut, ''); // A finishes and releases
    const ra = await a;
    assert.equal(ra.code, 0, ra.out);
    // B still holds the lock: C, which tries now, enters only after B releases.
    const c = child(file, go, `${touch(cTrying)}; withLock(file, () => { ${enter(inside, log, 'C')} ${leave(inside)} });`);
    waitFor(cTrying);
    await new Promise((r) => setTimeout(r, 300));
    fs.writeFileSync(bOut, '');
    const [rb, rc] = await Promise.all([b, c]);
    assert.equal(rb.code, 0, rb.out);
    assert.equal(rc.code, 0, `C entered while B held the lock\n${rc.out}`);
    assert.deepEqual(fs.readFileSync(log, 'utf8').split('\n').filter(Boolean), ['B', 'C']);
  } finally {
    fs.writeFileSync(aOut, ''); // never leave a child spinning
    fs.writeFileSync(bOut, '');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
