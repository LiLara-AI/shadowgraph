// Expired captures used to stay in the store for good, several KB each in the
// record, its retry value and every journal entry, until the store passed its
// capture ceiling and nothing was captured any more (2026-12-27).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createStorage } from '../src/storage.js';
import { createShadowGraph } from '../src/shadowgraph.js';
import { privilegedExpireCapture, privilegedRebuild, privilegedRecordCapture, privilegedRetireCaptures, privilegedSnapshot, privilegedValidate } from '../src/internal/snapshot.js';
import { claimCapture, commitCapture, retireCaptures } from '../src/internal/extraction-worker.js';
import { ledgerPath } from '../src/internal/deletion-knowledge.js';
import { getRuntimeCapabilities } from '../src/runtime-capabilities.js';
import { scratchDirectory } from '../tools/scratch-directory.js';

const admission = { limits: { maxStoreBytes: 2 ** 40, maxQueueDepth: 1000, maxItemBytes: 2 ** 20, maxItemsPerSession: 1000 }, storeBytes: 0 };
const TEXT = 'The fixture completed in staging.';
const record = (graph, text, sessionId) => privilegedRecordCapture(graph, { project: 'p', originId: 'o', text, admission, source: { event: 'UserPromptSubmit', sessionId } });
const captureIds = (data) => data.records.filter((item) => item.kind === 'capture').map((item) => item.id);
const sqlite = (await getRuntimeCapabilities()).nodeSqlite;

for (const type of ['json', 'sqlite']) {
  test(`${type}: uncited captures leave the store a retention period after they expire; cited and recent ones stay`, type === 'sqlite' && !sqlite.available ? { skip: sqlite.reason } : {}, async (t) => {
    const root = await scratchDirectory(t), file = join(root, 'memory');
    let at = '2026-10-01T00:00:00.000Z';
    const options = { type, file, env: { SHADOWGRAPH_HOME: root }, now: () => at, project: 'p', leaseMs: 60000 };
    const withGraph = async (change) => {
      const store = await createStorage(options);
      try { const graph = createShadowGraph({ now: () => at }); graph.importData(await store.load()); change(graph); await store.save(privilegedSnapshot(graph)); } finally { store.close(); }
    };
    const read = async () => { const store = await createStorage(options); try { return await store.load(); } finally { store.close(); } };
    let cited, recent;
    await withGraph((graph) => { cited = record(graph, TEXT, 's1'); for (let i = 0; i < 40; i += 1) record(graph, `old ${i}`, 's1'); });
    const claim = await claimCapture(options);
    assert.equal(claim.id, cited.id);
    assert.equal((await commitCapture(options, claim, { status: 'success', value: { records: [{ kind: 'memory', fields: [{ name: 'text', text: TEXT, sourceRef: cited.id }] }] }, receipt: { invocationStarted: true, model: 'claude-opus-5[1m]' } })).status, 'committed');

    at = '2026-10-14T23:59:59.000Z';
    await withGraph((graph) => { recent = record(graph, 'recent', 's2'); privilegedExpireCapture(graph); });
    assert.deepEqual(await retireCaptures(options), { retired: 0 }, 'expired, but inside the second retention period');

    at = '2026-10-15T00:00:00.000Z';
    const before = (await stat(file)).size;
    assert.deepEqual(await retireCaptures(options), { retired: 40 });
    const data = await read();
    assert.deepEqual(captureIds(data).sort(), [cited.id, recent.id].sort());
    assert.equal(data.records.filter((item) => item.kind === 'memory').length, 1, 'what was learned stays');
    assert.ok(!JSON.stringify(data.journal).includes('"occurrenceSeq":30'), 'journal copies go too');
    if (type === 'json') assert.ok((await stat(file)).size < before / 3, 'the store shrinks');
    assert.equal(data.captureSessions.find((entry) => entry.sessionId === 's1').cursor?.blocked ?? null, null, 'the session is not marked as deleted');
    const graph = createShadowGraph({ now: () => at });
    graph.importData(data);
    assert.equal(privilegedValidate(graph).valid, true);
    assert.equal(privilegedRebuild(graph).rebuildable, true);
    assert.equal(record(graph, 'later', 's1').occurrenceSeq, 42, 'an ordinal is never given twice');
    assert.equal(privilegedRetireCaptures(graph).retired, 0);
  });
}

test('a withheld capture is left for the owner, and a session whose Stop is retired drops its old transcript position', async (t) => {
  const root = await scratchDirectory(t), file = join(root, 'memory');
  let at = '2026-10-01T00:00:00.000Z';
  const options = { type: 'json', file, env: { SHADOWGRAPH_HOME: root }, now: () => at, project: 'p' };
  const graph = createShadowGraph({ now: () => at });
  const kept = record(graph, 'withheld', 's1');
  const stop = (sessionId) => privilegedRecordCapture(graph, { project: 'p', originId: 'o', text: 'done', admission, source: { event: 'Stop', sessionId, role: 'assistant' } });
  stop('s2'); stop('s3');
  privilegedExpireCapture(graph);
  at = '2026-10-08T00:00:00.000Z';
  privilegedExpireCapture(graph);
  const data = privilegedSnapshot(graph);
  const cursor = { project: 'p', marker: 'old position' }, blocked = { reason: 'raw_expired', at };
  data.captureSessions = data.captureSessions.map((entry) => (entry.sessionId === 's2' ? { ...entry, cursor } : entry.sessionId === 's3' ? { ...entry, cursor: { ...cursor, blocked } } : entry));
  await writeFile(file, JSON.stringify(data));
  const token = data.records.find((item) => item.id === kept.id).erasureToken;
  await writeFile(ledgerPath(file), JSON.stringify({ version: 1, tombstones: [], quarantine: [{ token, at }], pending: [] }));
  at = '2026-10-15T00:00:00.000Z';
  assert.deepEqual(await retireCaptures(options), { retired: 2 });
  const after = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(captureIds(after), [kept.id]);
  const session = (id) => after.captureSessions.find((entry) => entry.sessionId === id);
  assert.equal(session('s2').cursor, undefined);
  assert.deepEqual(session('s3').cursor.blocked, blocked, 'a refusal to read stays');
});

// 2026-12-30: one busy day records several hundred tool calls at about 16 KB each, so the
// store could pass its ceiling long before their two retention periods are over.
test('a store near its ceiling gives up the older half of the tool calls whose turn was read, and nothing else', async (t) => {
  const root = await scratchDirectory(t), file = join(root, 'memory');
  const at = '2026-10-01T00:00:00.000Z';
  const options = { type: 'json', file, env: { SHADOWGRAPH_HOME: root }, now: () => at, project: 'p' };
  const graph = createShadowGraph({ now: () => at });
  const capture = (event, sessionId, n = 0) => privilegedRecordCapture(graph, { project: 'p', originId: 'o', text: `${event} ${n}`, admission,
    source: { event, sessionId, role: event === 'Stop' ? 'assistant' : event === 'PostToolUse' ? 'tool' : 'user', ...(event === 'PostToolUse' ? { toolCallId: `${sessionId}-${n}` } : {}) } }).id;
  const turn = (sessionId, first, count) => [capture('UserPromptSubmit', sessionId, first), ...Array.from({ length: count }, (_, i) => capture('PostToolUse', sessionId, first + i))];
  const [ask, ...read] = turn('s1', 0, 6);
  const stop = capture('Stop', 's1');
  const [, ...unread] = turn('s1', 10, 2);
  const waiting = capture('Stop', 's1', 1);
  const [, ...open] = turn('s2', 20, 2);
  const [, ...tooLong] = turn('s3', 30, 2);
  const alone = capture('Stop', 's3');
  const data = privilegedSnapshot(graph);
  // Every tool call is set aside as soon as it is seen; the first Stop was read with
  // its turn, the second waits, s2's turn is still open, and s3's was too long, so its Stop was read alone.
  for (const item of data.records) if (item.id !== waiting) item.state = 'extracted';
  data.records.find((item) => item.id === stop).receipts = [{ turnMembers: [ask, ...read] }];
  data.records.find((item) => item.id === alone).receipts = [{}];
  await writeFile(file, JSON.stringify({ ...data, journal: [] }));
  const MiB = 2 ** 20;
  assert.deepEqual(await retireCaptures({ ...options, storeBytes: 12 * MiB, maxStoreBytes: 16 * MiB }), { retired: 0 }, 'at three quarters nothing goes early');
  assert.deepEqual(await retireCaptures(options), { retired: 0 }, 'nor without a size');
  assert.deepEqual(await retireCaptures({ ...options, storeBytes: 12 * MiB + 1, maxStoreBytes: 16 * MiB }), { retired: 3 });
  const left = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(captureIds(left).filter((id) => read.includes(id)), read.slice(3), 'the oldest go first');
  for (const id of [ask, stop, waiting, ...unread, ...open, ...tooLong, alone]) assert.ok(captureIds(left).includes(id));
  assert.equal(left.captureContent.length, left.records.length, 'their text goes with them');
  const after = createShadowGraph({ now: () => at });
  after.importData(left);
  assert.equal(privilegedValidate(after).valid, true);
  assert.equal(privilegedRebuild(after).rebuildable, true);
});
