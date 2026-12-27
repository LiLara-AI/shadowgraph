// Expired captures used to stay in the store for good, several KB each in the
// record, its retry value and every journal entry, until the store passed its
// capture ceiling and nothing was captured any more (2026-12-27).
import test from 'node:test';
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createStorage } from '../src/storage.js';
import { createShadowGraph } from '../src/shadowgraph.js';
import { privilegedExpireCapture, privilegedRebuild, privilegedRecordCapture, privilegedRetireCaptures, privilegedSnapshot, privilegedValidate } from '../src/internal/snapshot.js';
import { claimCapture, commitCapture, retireCaptures } from '../src/internal/extraction-worker.js';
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
