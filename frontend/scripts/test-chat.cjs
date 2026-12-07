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
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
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

function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  return value && typeof value === 'object' ? [value, ...nodes(value.props?.children)] : [];
}

test('actual API → ChatView message → parser → rendered rows preserves source positions', async () => {
  const cases = [
    { sources: ['', { title: 'Guide', url: 'https://example.com' }], numbers: [2] },
    { sources: [null, 'mock', { title: null, url: 'https://www.rhs.org.uk/roses' },
      '[9] RHS · Roses | http://example.com/rose'], numbers: [3, 9] },
    { sources: [{}, '', { publisher: 'RHS', title: null },
      { title: 'Unsafe', url: 'javascript:alert(1)' }], numbers: [3, 4] },
    { sources: [], numbers: [] },
    { sources: ['mock', '', null], numbers: [] },
  ];
  const jsx = (type, props) => ({ type, props });
  for (const example of cases) {
    const reply = { answer: '관리법 [2]', sources: example.sources,
      resolved_flower_ids: [], needs_clarification: false };
    const client = load('src/api/client.ts', { '@/lib/user-id': { getUserId: async () => 'test' } }, {
      fetch: async () => ({ status: 200, ok: true, text: async () => JSON.stringify(reply) }),
    });
    const api = load('src/api/index.ts', {
      'expo-file-system': {}, 'expo-image-manipulator': {}, './client': client,
    });
    const parser = load('src/lib/chat-sources.ts', {});
    let open = false;
    const opened = [];
    const native = { View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView',
      TextInput: 'TextInput', ActivityIndicator: 'ActivityIndicator', Keyboard: { dismiss() {} } };
    const sourceComponent = load('src/components/chat-sources.tsx', {
      react: { useState: () => [open, next => { open = typeof next === 'function' ? next(open) : next; }] },
      'react/jsx-runtime': { jsx, jsxs: jsx },
      'react-native': { ...native, Linking: { openURL: url => { opened.push(url); return Promise.resolve(); } } },
      '@/components/ui/icon': { Icon: 'Icon' }, '@/components/ui/text': { Text: 'Text' },
      '@/lib/chat-sources': parser,
    });
    let cursor = 0;
    const states = [];
    const hooks = {
      useEffect() {}, useRef: value => ({ current: value }),
      useState: initial => {
        const slot = cursor++;
        if (!(slot in states)) states[slot] = slot === 2 ? '관리법' : typeof initial === 'function' ? initial() : initial;
        return [states[slot], next => { states[slot] = typeof next === 'function' ? next(states[slot]) : next; }];
      },
    };
    const { ChatView } = load('src/components/chat-view.tsx', {
      react: hooks, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
      'expo-router': { router: {} },
      'react-native-keyboard-controller': { KeyboardAvoidingView: 'KeyboardAvoidingView' },
      '@/api': api, '@/components/chat-sources': sourceComponent,
      '@/components/flower-art': { BouquetArt: 'BouquetArt', FlowerArt: 'FlowerArt' },
      '@/components/ui/icon': { Icon: 'Icon' }, '@/components/ui/nav-bar': { NavBar: 'NavBar', PageTitle: 'PageTitle' },
      '@/components/ui/text': { Text: 'Text', FONT: { regular: 'regular' } },
      '@/lib/ai-history': { newAiSessionId: () => 'test', addAiTurn: async () => {} },
      '@/lib/format': { dayCount: () => 1 },
    });
    const first = ChatView({});
    const input = nodes(first).find(n => typeof n.type === 'function' && n.type.name === 'InputBar');
    await input.props.onSend();
    const message = states[1].find(m => m.from === 'bot');
    assert.equal(message.failed, undefined);
    assert.equal(message.text, reply.answer);
    assert.equal(JSON.stringify(message.sources), JSON.stringify(reply.sources));
    cursor = 0;
    const tree = ChatView({});
    const bubble = nodes(tree).find(n => typeof n.type === 'function' && n.type.name === 'BotBubble');
    const sourceNode = nodes(bubble.type(bubble.props)).find(n => n.type === sourceComponent.ChatSources);
    const collapsed = sourceNode ? sourceNode.type(sourceNode.props) : null;
    if (!example.numbers.length) {
      assert.equal(collapsed, null);
      continue;
    }
    nodes(collapsed).find(n => n.type === 'Pressable').props.onPress();
    const expanded = sourceNode.type(sourceNode.props);
    const rows = nodes(expanded).filter(n => n.type === 'Pressable').slice(1);
    assert.deepEqual(rows.map(row => nodes(row).find(n => n.type === 'Text').props.children), example.numbers);
    for (const row of rows) row.props.onPress();
    const expectedUrls = Array.from(parser.parseSources(example.sources), s => s.url).filter(Boolean);
    assert.deepEqual(opened, expectedUrls);
  }
});
