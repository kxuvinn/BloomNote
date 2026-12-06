// Offline tests of the actual API modules. No Expo runtime or network is needed.
/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, {
    exports, require: (name) => {
      assert.ok(name in imports, `Unexpected import ${name}`);
      return imports[name];
    },
    process: { env: {} }, URLSearchParams, FormData, AbortController, Error,
    setTimeout, clearTimeout, ...globals,
  }, { filename: file });
  return exports;
}

test('only chat overrides the API timeout to 35 seconds', async () => {
  const calls = [];
  const api = load('src/api/index.ts', {
    'expo-file-system': {}, 'expo-image-manipulator': {},
    './client': { api: async (...args) => { calls.push(args); } },
  });
  await api.chat({ message: '관리법', record_id: 'record-1' });
  await api.getFlowers();
  assert.equal(calls[0][0], '/chat');
  assert.equal(calls[0][1].timeoutMs, 35_000);
  assert.equal(calls[1][1].timeoutMs, undefined);
});

test('backend 504 AI_TIMEOUT survives API parsing', async () => {
  const timers = [];
  const client = load('src/api/client.ts', { '@/lib/user-id': { getUserId: async () => 'test' } }, {
    fetch: async () => ({ status: 504, ok: false,
      text: async () => JSON.stringify({ error_code: 'AI_TIMEOUT', message: '시간 초과' }) }),
    setTimeout: (fn, delay) => { timers.push(delay); return setTimeout(fn, delay); },
  });
  await assert.rejects(client.api('/chat', { timeoutMs: 35_000 }), (e) =>
    e instanceof client.ApiError && e.status === 504 && e.code === 'AI_TIMEOUT' && e.message === '시간 초과');
  assert.deepEqual(timers, [35_000]);
});

test('local deadline aborts fetch and uses the existing TIMEOUT error; default stays 20 seconds', async () => {
  const timers = [];
  let aborted = false;
  const client = load('src/api/client.ts', { '@/lib/user-id': { getUserId: async () => 'test' } }, {
    setTimeout: (fn, delay) => { timers.push(delay); return setTimeout(fn, 5); },
    fetch: async (url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => {
        aborted = true;
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      });
    }),
  });
  await assert.rejects(client.api('/flowers'), (e) => e.status === 0 && e.code === 'TIMEOUT');
  assert.equal(aborted, true);
  assert.deepEqual(timers, [20_000]);
});
