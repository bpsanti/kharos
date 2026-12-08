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

const old = (p: string): void => fs.utimesSync(p, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));

test('a process that found the lock stale does not take over the fresh lock another process created in its place', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-lock-'));
  try {
    const file = path.join(dir, 'state.json');
    const lock = `${file}.lock`;
    const go = path.join(dir, 'go');
    const bSaw = path.join(dir, 'b-saw-stale');
    const aIn = path.join(dir, 'a-in');
    const inside = path.join(dir, 'inside');
    fs.mkdirSync(lock);
    old(lock); // a lock its dead holder left behind
    fs.writeFileSync(go, '');
    // Entering marks `inside` with mkdir, which fails if the other process is in there too.
    // B pauses right after its stat finds the lock stale, until A has taken it over and holds a fresh one.
    const b = child(
      file,
      go,
      `const stat = fs.statSync;
      let paused = false;
      fs.statSync = (p, ...rest) => {
        const s = stat(p, ...rest);
        if (!paused && p === ${JSON.stringify(lock)}) {
          paused = true;
          fs.writeFileSync(${JSON.stringify(bSaw)}, '');
          while (!fs.existsSync(${JSON.stringify(aIn)})) sleep(5);
        }
        return s;
      };
      withLock(file, () => { fs.mkdirSync(${JSON.stringify(inside)}); fs.rmdirSync(${JSON.stringify(inside)}); });`,
    );
    waitFor(bSaw);
    const a = child(
      file,
      go,
      `withLock(file, () => { fs.mkdirSync(${JSON.stringify(inside)}); fs.writeFileSync(${JSON.stringify(aIn)}, ''); sleep(500); fs.rmdirSync(${JSON.stringify(inside)}); });`,
    );
    const [ra, rb] = await Promise.all([a, b]);
    assert.equal(ra.code, 0, `A failed\n${ra.out}`);
    assert.equal(rb.code, 0, `B entered while A held the lock\n${rb.out}`);
    assert.ok(!fs.existsSync(lock), 'the lock is released at the end');
  } finally {
    fs.writeFileSync(path.join(dir, 'a-in'), ''); // never leave a child spinning
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a holder that outlived the stale timeout does not delete the lock of the process that took over', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kharos-lock-'));
  try {
    const file = path.join(dir, 'state.json');
    const go = path.join(dir, 'go');
    const aIn = path.join(dir, 'a-in');
    const aOut = path.join(dir, 'a-release');
    const bIn = path.join(dir, 'b-in');
    const bDone = path.join(dir, 'b-release');
    fs.writeFileSync(go, '');
    const w = (f: string): string => `fs.writeFileSync(${JSON.stringify(f)}, '')`;
    const until = (f: string): string => `while (!fs.existsSync(${JSON.stringify(f)})) sleep(5)`;
    const a = child(file, go, `withLock(file, () => { ${w(aIn)}; ${until(aOut)}; });`);
    waitFor(aIn);
    old(`${file}.lock`); // A is now slower than the stale timeout
    const b = child(file, go, `withLock(file, () => { ${w(bIn)}; ${until(bDone)}; });`);
    waitFor(bIn); // B took the lock over
    fs.writeFileSync(aOut, ''); // A finishes and releases
    const ra = await a;
    assert.equal(ra.code, 0, ra.out);
    if (!fs.existsSync(`${file}.lock`)) {
      fs.writeFileSync(bDone, '');
      await b;
      assert.fail("A released B's lock");
    }
    fs.writeFileSync(bDone, '');
    const rb = await b;
    assert.equal(rb.code, 0, rb.out);
    assert.ok(!fs.existsSync(`${file}.lock`), 'the lock is released at the end');
  } finally {
    fs.writeFileSync(path.join(dir, 'b-release'), ''); // never leave a child spinning
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
