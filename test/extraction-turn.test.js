import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createStorage } from '../src/storage.js';
import { createShadowGraph } from '../src/shadowgraph.js';
import { privilegedExpireCapture, privilegedLiveSnapshot, privilegedRebuild, privilegedRecordCapture, privilegedRequestReprocess, privilegedRetireCaptures, privilegedSnapshot, privilegedValidate } from '../src/internal/snapshot.js';
import { claimCapture, commitCapture, extractionRequest, setAsideToolCalls } from '../src/internal/extraction-worker.js';
import { prepareExtraction, TURN_EXTRACTION_SCHEMA } from '../src/internal/extraction-output.js';
import { coveringStop, turnBytes, turnMembers, turnText, TURN_TEXT_MAX } from '../src/internal/extraction-session.js';
import { withoutSourceCopies } from '../src/internal/source-availability.js';
import { QUOTED_RECIPE, TURN_PROMPT_VERSION } from '../src/internal/extraction-contract.js';
import { t1Line, t1Parts } from '../src/compact-tier.js';
import { scratchDirectory } from '../tools/scratch-directory.js';

const quoted = { provider: 'claude', recipe: QUOTED_RECIPE };
const admission = { limits: { maxStoreBytes: 2 ** 24, maxQueueDepth: 100, maxItemBytes: 65536, maxItemsPerSession: 100 }, storeBytes: 0 };
const START = '2026-12-11T10:00:00.000Z';
const ask = 'The CSV import drops empty fields. Fix it, and keep the fix small.';
const failing = 'tool: Bash\ninput.command:\nnpm test -- csv\ninput.description:\nRun the CSV tests\nerror:\nExit code 1\nexpected 4 fields, got 3';
const passing = 'tool: Bash\ninput.command:\nnpm test -- csv\ninput.description:\nRun the CSV tests again\nresponse.stdout:\n12 passing';
const midTurn = 'The filter step removes empty strings before the split, which is why the fields go missing.';
const chosen = 'I removed the filter step instead of rebuilding empty fields after the split';
const alternative = 'rebuilding empty fields after the split';
const reason = 'rebuilding empty fields after the split would lose their original positions';
const report = `The import keeps empty fields now. ${chosen}, because ${reason}. The CSV tests failed with "expected 4 fields, got 3" before the change and pass now.`;

// One recorded turn: a prompt, a failed and a passing tool call, the report, and its mid-turn text.
function recordTurn(graph, { session = 'session-1', at } = {}) {
  const record = (event, text, extra = {}) => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text, admission,
    source: { event, sessionId: session, role: event === 'UserPromptSubmit' ? 'user' : event.startsWith('PostToolUse') ? 'tool' : 'assistant', ...extra },
    observation: { host: 'claude-code', hostVersion: null, toolName: event.startsWith('PostToolUse') ? 'Bash' : null, cwd: null, outcome: null } });
  let n = 0; const tool = () => ({ toolCallId: `${session}-tool-${++n}` });
  void at;
  return [record('UserPromptSubmit', ask), record('PostToolUseFailure', failing, tool()), record('PostToolUse', passing, tool()), record('Stop', report), record('Transcript', midTurn)];
}
async function fixture(t) {
  const root = await scratchDirectory(t); let at = START;
  const options = { type: 'json', file: join(root, 'memory.json'), env: { SHADOWGRAPH_HOME: root }, project: 'fixture', now: () => at, ...quoted };
  const graph = createShadowGraph({ now: () => at });
  const items = recordTurn(graph);
  const store = await createStorage(options); await store.save(privilegedSnapshot(graph)); store.close();
  const read = async () => { const s = await createStorage(options); try { return await s.load(); } finally { s.close(); } };
  // Changes the stored graph as a later hook or owner command would.
  const change = async apply => {
    const s = await createStorage(options);
    try { const later = createShadowGraph({ now: () => at }); later.importData(await s.load()); const value = apply(later); await s.save(privilegedSnapshot(later)); return value; } finally { s.close(); }
  };
  return { options, items, read, change, clock: value => { at = value; } };
}
// The user's prompt is read alone first, as before the turn reading; nothing kept here.
async function readPrompt(f) {
  const claim = await claimCapture(f.options);
  assert.equal(claim.id, f.items[0].id);
  assert.equal(claim.turn, undefined);
  assert.equal((await commitCapture(f.options, claim, { status: 'success', value: { records: [] }, receipt: { invocationStarted: true, model: claim.model } })).status, 'committed');
}
// Reads the turn's Stop with one decision and commits it.
async function readTurn(f) {
  await setAsideToolCalls(f.options);
  await readPrompt(f);
  const claim = await claimCapture(f.options);
  assert.equal(claim.id, f.items[3].id);
  const value = { records: [{ kind: 'decision', fields: fields(claim.id, [['chosen', chosen], ['alternative', alternative], ['reason', reason]]) }] };
  assert.equal((await commitCapture(f.options, claim, { status: 'success', value, receipt: { invocationStarted: true, model: claim.model } })).status, 'committed');
  return claim;
}
const fields = (id, list) => list.map(([name, text]) => ({ name, text, sourceRef: id }));

test('a turn is read as one text: the ask, each tool call and how it ended, the mid-turn text, the report', () => {
  const graph = createShadowGraph();
  const items = recordTurn(graph);
  const live = privilegedLiveSnapshot(graph);
  const stop = items[3];
  assert.deepEqual(turnMembers(live, stop).map(item => item.id), items.map(item => item.id));
  for (const item of items) assert.equal(coveringStop(live, item)?.id, stop.id);
  const text = turnText(turnMembers(live, stop).map(item => ({ item, text: live.captureContent.find(entry => entry.contentRef === item.contentRef).text })));
  assert.ok(text.startsWith(`[user asked]\n${ask}`));
  assert.match(text, /\[tool 1\] Bash FAILED: npm test -- csv Run the CSV tests -- error: Exit code 1 expected 4 fields, got 3/);
  assert.match(text, /\[tool 2\] Bash ok: npm test -- csv Run the CSV tests again\n/);
  assert.ok(!text.includes('12 passing'), 'a successful call\'s output stays in its own capture');
  assert.ok(text.indexOf(midTurn) < text.indexOf(report), 'mid-turn text comes before the report');
  assert.ok(text.endsWith(`[assistant reported at the end of the turn]\n${report}`));
});

test('a second turn starts after the first Stop and its mid-turn text; a turn with no Stop has none yet', () => {
  const graph = createShadowGraph();
  const first = recordTurn(graph);
  const next = privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: 'Now add a test for quoted fields.', admission,
    source: { event: 'UserPromptSubmit', sessionId: 'session-1', role: 'user' } });
  const live = privilegedLiveSnapshot(graph);
  assert.equal(coveringStop(live, next), null, 'the second turn is still open');
  assert.ok(!turnMembers(live, first[3]).some(item => item.id === next.id));
  const end = privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: 'Added the test.', admission,
    source: { event: 'Stop', sessionId: 'session-1', role: 'assistant' } });
  assert.deepEqual(turnMembers(privilegedLiveSnapshot(graph), end).map(item => item.id), [next.id, end.id]);
});

test('a turn too long to read keeps every failure and drops successful calls from the middle', () => {
  const tool = (index, failed) => ({ item: { source: { event: failed ? 'PostToolUseFailure' : 'PostToolUse' } },
    text: `tool: Bash\ninput.command:\nstep ${index} ${'x'.repeat(220)}\n${failed ? 'error:\nExit code 2' : 'response.stdout:\nok'}` });
  const members = [{ item: { source: { event: 'UserPromptSubmit' } }, text: ask },
    ...Array.from({ length: 200 }, (_, index) => tool(index, index === 100)), { item: { source: { event: 'Stop' } }, text: report }];
  const text = turnText(members);
  assert.ok(turnBytes(text) <= TURN_TEXT_MAX);
  assert.match(text, /\[tool 101\] Bash FAILED: step 100/);
  assert.match(text, /more tool calls ended ok; not shown/);
  assert.equal(turnText(members.slice(0, -1)), null, 'no report, no turn');
  // Counted in prompt bytes: 12,000 three-byte characters are 36 KB, not 12,000.
  assert.equal(turnText([members[0], { item: { source: { event: 'Stop' } }, text: '\u6f22'.repeat(12000) }]), null);
});

test('fields must quote the turn exactly once; an outcome belongs to an attempt; the excerpt keeps the ask', () => {
  const graph = createShadowGraph();
  const items = recordTurn(graph);
  const live = privilegedLiveSnapshot(graph);
  const stop = items[3];
  const text = turnText(turnMembers(live, stop).map(item => ({ item, text: live.captureContent.find(entry => entry.contentRef === item.contentRef).text })));
  const turn = { memberRefs: items.filter(item => item.id !== stop.id).map(item => item.id) };
  const value = { records: [
    { kind: 'decision', fields: fields(stop.id, [['chosen', chosen], ['alternative', alternative], ['reason', reason]]) },
    { kind: 'attempt', outcome: 'failed', fields: fields(stop.id, [['solution', 'Run the CSV tests -- error: Exit code 1 expected 4 fields, got 3'], ['result', 'The CSV tests failed with "expected 4 fields, got 3" before the change'], ['reason', midTurn]]) },
    { kind: 'memory', fields: fields(stop.id, [['text', 'The import keeps empty fields now.']]) },
    { kind: 'memory', fields: fields(stop.id, [['text', midTurn]]) },
    { kind: 'memory', fields: fields(stop.id, [['text', 'The importer loses empty fields.']]) },
    { kind: 'decision', outcome: 'succeeded', fields: fields(stop.id, [['chosen', chosen]]) },
    // The user's own words are read alone, with their corrections: the turn does not take them as its statement.
    { kind: 'memory', fields: fields(stop.id, [['text', 'Fix it, and keep the fix small.']]) }
  ] };
  const { records, unsupported } = prepareExtraction(stop, text, value, { ...quoted, turn });
  assert.deepEqual(records.map(record => record.kind), ['decision', 'attempt', 'memory']);
  const [decision, attempt] = records;
  assert.deepEqual(decision.alternatives, [{ label: alternative, reasonRejected: reason }]);
  assert.equal(attempt.reportedOutcome, 'failed');
  assert.equal(attempt.values.reason, midTurn);
  for (const record of records) {
    assert.equal(record.interpretation.status, 'model_proposed');
    assert.equal(record.interpretation.sourceExcerpt, true);
    assert.deepEqual(record.interpretation.turn.memberRefs, turn.memberRefs);
    assert.ok(record.interpretation.sourceText.includes(ask), 'what was asked travels with the record');
    assert.ok(record.interpretation.sourceText.length < text.length);
    assert.deepEqual(record.claims, []);
  }
  assert.ok(unsupported.some(entry => entry.text === 'The importer loses empty fields.'), 'a paraphrase is not kept');
  assert.ok(unsupported.some(entry => entry.text === 'Fix it, and keep the fix small.'), 'the user\'s ask is not a turn record');
  assert.throws(() => prepareExtraction(stop, text, { records: [{ kind: 'attempt', outcome: 'maybe', fields: [] }] }, { ...quoted, turn }), { code: 'extraction_schema_invalid' });
});

test('a Stop is claimed with its turn, the mid-turn text waits for it, and the stored attempt carries the reported outcome', async t => {
  const f = await fixture(t);
  const [prompt, , , stop, transcript] = f.items;
  // Tool calls are set aside; the prompt is read alone; the mid-turn text waits for its Stop.
  assert.equal((await setAsideToolCalls(f.options)).settled, 2);
  await readPrompt(f);
  const claim = await claimCapture(f.options);
  assert.equal(claim.id, stop.id, 'the Stop is read first, with its turn');
  assert.equal(claim.promptVersion, TURN_PROMPT_VERSION);
  assert.deepEqual(claim.turn.memberRefs, [prompt.id, f.items[1].id, f.items[2].id, transcript.id]);
  const request = extractionRequest(claim.item, claim.text, f.options, claim);
  assert.equal(request.schema, TURN_EXTRACTION_SCHEMA);
  assert.match(request.prompt, /one turn of work/);
  // Unprompted, the model titled most records itself and each was rejected whole (2026-12-12).
  assert.match(request.prompt, /attempt uses solution, result and reason; memory uses text\. Use no other field and no title/);
  assert.match(request.prompt, /character for character, with backticks/);
  assert.match(request.prompt, /or a command or tool input on its own/, 'a bare shell command is not a memory');
  const value = { records: [
    { kind: 'decision', fields: fields(claim.id, [['chosen', chosen], ['alternative', alternative], ['reason', reason]]) },
    { kind: 'attempt', outcome: 'failed', fields: fields(claim.id, [['solution', 'Run the CSV tests -- error: Exit code 1 expected 4 fields, got 3'], ['result', 'The CSV tests failed with "expected 4 fields, got 3" before the change'], ['reason', midTurn]]) }
  ] };
  const result = await commitCapture(f.options, claim, { status: 'success', value, receipt: { invocationStarted: true, model: claim.model } });
  assert.deepEqual([result.status, result.produced], ['committed', 2]);
  // Its mid-turn text is then set aside, never sent alone.
  assert.equal((await setAsideToolCalls(f.options)).settled, 1);
  assert.equal((await claimCapture(f.options)).status, 'idle');
  const data = await f.read();
  const reloaded = createShadowGraph(); reloaded.importData(data);
  const captures = data.records.filter(record => record.kind === 'capture');
  assert.ok(captures.every(record => record.state === 'extracted'));
  assert.deepEqual(captures.filter(record => record.receipts.at(-1).notSent === 'turn_member').map(record => record.id), [transcript.id]);
  const attempt = data.records.find(record => record.kind === 'attempt');
  assert.equal(attempt.resultClass, 'failed');
  assert.deepEqual(attempt.outcomeEvidence, { state: 'reported', source: { sourceRef: stop.id, field: 'result' } });
  assert.equal(attempt.reason, midTurn);
  assert.equal(attempt.captureRef, stop.id);
  const line = t1Line(attempt).line;
  assert.match(line, /result class failed \(as the session reported it, model-read\)/);
  assert.match(t1Parts(attempt).find(part => part.name === 'sourceContext').text, /^source (?:context )?excerpt /);
  // A failure reported by the session is one a later session is told to avoid.
  const context = reloaded.context({ project: 'fixture' });
  assert.ok(context.failedAttemptsToAvoid.some(item => item.id === attempt.id));
  assert.ok(context.activeDecisions.some(item => item.chosen === chosen));
  // Deleting a member of the turn removes the excerpt drawn from it.
  const decision = data.records.find(record => record.kind === 'decision');
  assert.equal(withoutSourceCopies(decision, new Set([prompt.id])).interpretation.sourceText, undefined);
});

test('mid-turn text with no Stop yet waits; after the wait it is read alone', async t => {
  const root = await scratchDirectory(t); let at = START;
  const options = { type: 'json', file: join(root, 'memory.json'), env: { SHADOWGRAPH_HOME: root }, project: 'fixture', now: () => at, ...quoted };
  const graph = createShadowGraph({ now: () => at });
  const prompt = privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: midTurn, admission,
    source: { event: 'Transcript', sessionId: 'session-1', role: 'assistant' } });
  const store = await createStorage(options); await store.save(privilegedSnapshot(graph)); store.close();
  assert.equal((await claimCapture(options)).status, 'idle', 'the turn may still end with a Stop');
  at = '2026-12-11T10:31:00.000Z';
  const claim = await claimCapture(options);
  assert.equal(claim.id, prompt.id);
  assert.equal(claim.turn, undefined);
  assert.notEqual(claim.promptVersion, TURN_PROMPT_VERSION);
});

test('the older recipe reads each capture alone, as before', async t => {
  const f = await fixture(t);
  const options = { ...f.options, recipe: undefined };
  const claim = await claimCapture(options);
  assert.equal(claim.id, f.items[0].id);
  assert.equal(claim.turn, undefined);
});

test('a capture recorded after its Stop was read is read alone, not settled as part of that turn', async t => {
  const f = await fixture(t);
  await readTurn(f);
  const late = await f.change(graph => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: 'The late transcript names the fixture file.', admission,
    source: { event: 'Transcript', sessionId: 'session-1', role: 'assistant' } }));
  assert.equal((await setAsideToolCalls(f.options)).settled, 1, 'only the mid-turn text the Stop read');
  const claims = [await claimCapture(f.options)];
  assert.equal(claims[0].id, late.id);
  const stop = (await f.read()).records.find(record => record.id === f.items[3].id);
  assert.deepEqual(stop.receipts.at(-1).turnMembers, [f.items[0].id, f.items[1].id, f.items[2].id, f.items[4].id]);
});

test('an owner reprocess of a turn member reads it alone', async t => {
  const f = await fixture(t);
  await readTurn(f);
  assert.equal((await setAsideToolCalls(f.options)).settled, 1);
  await f.change(graph => privilegedRequestReprocess(graph, { id: f.items[4].id, project: 'fixture' }));
  const claim = await claimCapture(f.options);
  assert.equal(claim.id, f.items[4].id);
  assert.equal(claim.turn, undefined);
});

test('a Stop with no text holds nothing and does not take its session\'s place in a drain round', async t => {
  const root = await scratchDirectory(t);
  const options = { type: 'json', file: join(root, 'memory.json'), env: { SHADOWGRAPH_HOME: root }, project: 'fixture', now: () => START, ...quoted };
  const graph = createShadowGraph({ now: () => START });
  // Recorded first, so it is first in the queue: an unreadable item must not block the session behind it.
  privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: '', admission, source: { event: 'Stop', sessionId: 'session-1', role: 'assistant' } });
  const prompt = privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: midTurn, admission,
    source: { event: 'Transcript', sessionId: 'session-1', role: 'assistant' } });
  const store = await createStorage(options); await store.save(privilegedSnapshot(graph)); store.close();
  assert.equal((await claimCapture(options)).id, prompt.id);
});

// 2026-12-30: the first live retirement took the excerpt from 11 learned records, because the
// prompt and tool calls of their turns were old enough to go. Nobody had deleted anything.
test('retiring a turn\'s old captures leaves the record learned from it whole', async t => {
  const f = await fixture(t);
  await readTurn(f);
  const learned = data => data.records.find(record => record.kind === 'decision');
  const before = learned(await f.read());
  f.clock('2027-03-01T10:00:00.000Z');
  const retired = await f.change(graph => { privilegedExpireCapture(graph); return privilegedRetireCaptures(graph).retired; });
  assert.ok(retired > 0);
  const data = await f.read();
  assert.ok(before.interpretation.turn.memberRefs.some(ref => !data.records.some(record => record.id === ref)), 'a member of the turn is gone');
  assert.deepEqual(learned(data), before);
  const graph = createShadowGraph(); graph.importData(data);
  assert.equal(privilegedValidate(graph).valid, true);
  assert.equal(privilegedRebuild(graph).rebuildable, true);
  assert.deepEqual(learned(privilegedSnapshot(graph)).interpretation, before.interpretation);
});

test('deleting a turn member marks the record\'s source unavailable and drops the excerpt line', async t => {
  const f = await fixture(t);
  await readTurn(f);
  const decision = (await f.read()).records.find(record => record.kind === 'decision');
  const parts = t1Parts(withoutSourceCopies(decision, new Set([f.items[0].id])));
  assert.ok(parts.some(part => part.name === 'sourceAvailability'));
  assert.ok(!parts.some(part => part.name === 'sourceContext'));
});

// 2026-12-30 live turn: asked about an earlier choice, a session quoted the decision delivered to it,
// and the quote was stored as a second decision with nothing linking it to the first.
test('a turn that repeats a stored decision word for word is marked as derived from it; its own decisions and the user\'s words are not', async t => {
  const f = await fixture(t);
  await readTurn(f);
  const original = (await f.read()).records.find(record => record.kind === 'decision');
  const fresh = 'For quoted fields I chose a small parser over a new dependency.';
  const later = async (session, at, prompt, stop, ids = {}) => {
    f.clock(at);
    const record = (event, role, text) => f.change(graph => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text, admission,
      source: { event, sessionId: session, role }, observation: { host: 'claude-code', hostVersion: null, toolName: null, cwd: null, outcome: null } }));
    ids.prompt = (await record('UserPromptSubmit', 'user', prompt)).id;
    ids.stop = (await record('Stop', 'assistant', stop)).id;
    const commit = async (id, list) => {
      let claim;
      do {
        claim = await claimCapture(f.options);
        assert.equal(claim.status, 'claimed');
        const records = claim.id === id ? list.map(text => ({ kind: 'decision', fields: fields(id, [['title', text], ['chosen', text]]) })) : [];
        assert.equal((await commitCapture(f.options, claim, { status: 'success', value: { records }, receipt: { invocationStarted: true, model: claim.model } })).status, 'committed');
      } while (claim.id !== id);
      return (await f.read()).records.filter(record => record.kind === 'decision' && record.captureRef === id);
    };
    return { ids, commit };
  };

  const answer = `A record of this was delivered.\n\n- **Chosen:** the record says: "${chosen}".\n- **New:** ${fresh}`;
  const asked = await later('session-2', '2026-12-11T11:00:00.000Z', 'What did we choose for empty fields?', answer);
  const [echo, own] = await asked.commit(asked.ids.stop, [chosen, fresh]);
  assert.deepEqual([echo.chosen, own.chosen], [chosen, fresh]);
  assert.deepEqual(echo.memoryDependencies, [original.id]);
  assert.equal(echo.evidenceIndependence, 'derived_from_delivered_memory');
  assert.match(t1Line(echo).line, /Derived from delivered memory; not independent corroboration/);
  assert.equal(own.memoryDependencies, undefined, 'a new decision in the same turn stands on its own');
  assert.equal(own.evidenceIndependence, undefined);

  // A second repeat names the original, not the first repeat; the user saying it is the user's own decision.
  const again = await later('session-3', '2026-12-11T12:00:00.000Z', `${chosen}.`, `Noted. ${answer}`);
  const [said] = await again.commit(again.ids.prompt, [`${chosen}.`]);
  assert.equal(said.memoryDependencies, undefined);
  const repeat = await later('session-4', '2026-12-11T13:00:00.000Z', 'And for empty fields?', `Noted, with a link and bold: **[${chosen}](https://example.invalid/98)**.`);
  assert.deepEqual((await repeat.commit(repeat.ids.stop, [`**[${chosen}](https://example.invalid/98)**`]))[0].memoryDependencies, [original.id]);

  // Once the original is replaced, choosing it again is a new decision, and a repeat of the replaced one is no longer read.
  await f.change(graph => {
    const replacement = graph.addDecision({ project: 'fixture', title: 'Import', chosen: 'Rebuild the empty fields.' });
    graph.supersedeDecision({ project: 'fixture', decisionId: original.id, replacementId: replacement.id });
  });
  const back = await later('session-5', '2026-12-11T14:00:00.000Z', 'Go back to the first fix.', `Done. ${chosen}.`);
  const [returned] = await back.commit(back.ids.stop, [chosen]);
  assert.equal(returned.memoryDependencies, undefined);
  const graph = createShadowGraph(); graph.importData(await f.read());
  const current = graph.context({ project: 'fixture' }).activeDecisions.map(record => record.id);
  assert.ok(current.includes(returned.id) && current.includes(own.id) && !current.includes(echo.id));
});

test('Codex mid-turn text never waits for a Stop: the Codex wrapper records none', async t => {
  const root = await scratchDirectory(t);
  const binding = { provider: 'codex', accountFingerprint: 'a'.repeat(64), setupId: '00000000-0000-4000-8000-000000000001' };
  const options = { type: 'json', file: join(root, 'memory.json'), env: { SHADOWGRAPH_HOME: root }, project: 'fixture', now: () => START, provider: 'codex', extractionBinding: binding };
  const graph = createShadowGraph({ now: () => START });
  const prompt = privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: midTurn, admission, source: { event: 'Transcript', sessionId: 'session-1', role: 'assistant' },
    observation: { host: 'codex-cli', hostVersion: '0.161.0', toolName: null, cwd: null, outcome: null, extractionBinding: binding } });
  const store = await createStorage(options); await store.save(privilegedSnapshot(graph)); store.close();
  const claim = await claimCapture(options);
  assert.equal(claim.id, prompt.id);
  assert.equal(claim.turn, undefined);
});

test('a reason said as the rejected option\'s own is kept even when it names no word of it', () => {
  // The live turn of 2026-12-12: the reason shares no content word with the option it rejects.
  const option = 'replacing only the comma with a dot';
  const why = '`"1.234,56"` turns into `"1.234.56"`, which is still `NaN`.';
  const stop = { id: 'capture_stop', source: { event: 'Stop', role: 'assistant' } };
  const text = `[user asked]\nParse "1.234,56".\n\n[assistant reported at the end of the turn]\n**Decision:** remove the thousands dots, then swap the comma for a dot.\n**Rejected:** ${option}, because ${why}\nPlain parsing returns NaN for both inputs.`;
  const turn = { memberRefs: ['capture_ask'] };
  const decide = reason => prepareExtraction(stop, text, { records: [{ kind: 'decision', fields: fields(stop.id, [
    ['chosen', 'remove the thousands dots, then swap the comma for a dot.'], ['alternative', option], ['reason', reason]]) }] }, { ...quoted, turn }).records[0];
  assert.deepEqual(decide(why).alternatives.map(({ label, reasonRejected }) => ({ label, reasonRejected })), [{ label: option, reasonRejected: why }]);
  assert.equal(decide(`because ${why}`).alternatives[0].reasonRejected, `because ${why}`);
  // Words said elsewhere, not as the option's reason, are not linked to it.
  assert.equal(decide('Plain parsing returns NaN for both inputs.').alternatives[0].reasonRejected, undefined);
});

// 2026-12-30 live turn: "I rejected it for speed: ..." names the option only as "it", so the
// reason was linked to nothing and dropped, and a fresh session was told the choice without its why.
test('a decision\'s reason that is no named option\'s own is kept as the reason it states, and delivered', () => {
  const picked = 'The final version walks both strings and remembers only the most recent `*`.';
  const other = 'I also wrote the regex version with escaping fixed.';
  const why = 'I rejected it for speed: on a name that does not match, each extra `*` made it far slower.';
  const stop = { id: 'capture_stop', source: { event: 'Stop', role: 'assistant' } };
  const text = `[user asked]\nMatch file names.\n\n[assistant reported at the end of the turn]\n${picked}\n\n${other} It got every sample right. ${why}`;
  const decide = given => prepareExtraction(stop, text, { records: [{ kind: 'decision', fields: fields(stop.id, given) }] }, { ...quoted, turn: { memberRefs: ['capture_ask'] } }).records[0];
  const kept = decide([['chosen', picked], ['alternative', other], ['reason', why]]);
  assert.deepEqual(kept.alternatives, [{ label: other }], 'it is still not linked to the option');
  assert.equal(Object.hasOwn(kept.values, 'reason'), false);
  assert.equal(kept.interpretation.statedReason, why);
  // With no rejected option named, the choice keeps its reason too.
  assert.equal(decide([['chosen', picked], ['reason', why]]).interpretation.statedReason, why);
  // A reason linked to its option is said once.
  const linked = 'the regex version was far slower on long names';
  assert.equal(Object.hasOwn(prepareExtraction(stop, `${text} ${linked}`, { records: [{ kind: 'decision', fields: fields(stop.id, [['chosen', picked], ['alternative', other], ['reason', linked]]) }] },
    { ...quoted, turn: { memberRefs: ['capture_ask'] } }).records[0].interpretation, 'statedReason'), false);

  const record = { id: 'decision_1', kind: 'decision', project: 'fixture', status: 'proposed', createdAt: START, title: picked, chosen: picked, alternatives: kept.alternatives, interpretation: kept.interpretation };
  const parts = t1Parts(record);
  assert.equal(parts.find(part => part.name === 'statedReason').text, `stated reason ${JSON.stringify(why)} (model-proposed, not verified)`);
  assert.ok(parts.findIndex(part => part.name === 'statedReason') > parts.findIndex(part => part.name === 'alternatives[0]'));
  // Its negation is read like any other decisive text.
  assert.ok(t1Line(record).polarity.span.some(({ field }) => field === 'statedReason'));
  // It is a copy of the turn's words: deleting a member of the turn removes it.
  const without = withoutSourceCopies(record, new Set(['capture_ask']));
  assert.equal(Object.hasOwn(without.interpretation, 'statedReason'), false);
  assert.ok(!t1Parts(without).some(part => part.name === 'statedReason'));
});

// 2026-12-30 live turn: "speed on the case you named." reached a new session beside 240 characters
// around the choice, which the line already gave whole, and none around the reason.
test('a delivered record\'s source excerpt is the text around its reason, whichever way the reason is kept', () => {
  const picked = 'I settled on the single-pass version.', why = 'speed on the case you named.';
  const source = `[user asked]\nA large array and a small k. [...] ${picked} ${'It keeps the best numbers seen so far. '.repeat(8)}[...] On a million numbers it took 9 ms, sorting 310 ms. **Why:** ${why} ${'Both give the same result. '.repeat(8)}`;
  const excerptOf = fields => t1Parts({ id: 'record_1', project: 'fixture', status: 'proposed', createdAt: START, ...fields,
    interpretation: { status: 'model_proposed', sourceText: source, sourceExcerpt: true, ...fields.interpretation } }).find(part => part.name === 'sourceContext').text;
  const decision = { kind: 'decision', title: picked, chosen: picked };
  for (const record of [{ ...decision, interpretation: { statedReason: why } },
    { ...decision, alternatives: [{ label: 'sorting a copy' }, { label: 'sorting', reasonRejected: why }] },
    { kind: 'attempt', solution: picked, result: 'It took 9 ms.', reason: why }]) {
    assert.match(excerptOf(record), /sorting 310 ms\. \*\*Why:\*\* speed on the case you named\./);
    assert.match(excerptOf(record), /\(240 of \d+ characters; full text via shadowgraph_expand\)$/);
  }
  // With no reason, or one the kept source does not hold, it is the text around the record's own words.
  for (const record of [decision, { ...decision, interpretation: { statedReason: 'words the source does not hold' } }]) assert.ok(excerptOf(record).includes(picked));
});

// 2026-12-31 live: a session was given the decision made for `chunkParagraphs` and could not say it was that one.
test('an excerpt opens with what the user asked for, in the same length', () => {
  const picked = 'I chose the regular expression.', why = 'the loop is twice as long.', task = 'Write chunkParagraphs(text, max) for a text message service.';
  const excerptOf = asked => t1Parts({ id: 'decision_1', kind: 'decision', project: 'fixture', status: 'proposed', createdAt: START, title: picked, chosen: picked,
    interpretation: { status: 'model_proposed', sourceExcerpt: true, statedReason: why, sourceText: `[user asked]\n${asked} [...] ${picked} ${'It was timed on random text. '.repeat(12)}${why} ${'Both agree. '.repeat(20)}` } }).find(part => part.name === 'sourceContext').text;
  for (const asked of [task, `Background (from the session that started this one):\nA small task.\n\nTask:\n${task}`]) {
    assert.match(excerptOf(asked), /^source context excerpt "asked: Write chunkParagraphs\(text, max\) for a text message service\. \.\.\./);
    assert.ok(excerptOf(asked).includes(why)); assert.match(excerptOf(asked), /\(240 of \d+ characters/);
  }
  assert.ok(excerptOf(`${task} ${'More detail. '.repeat(20)}`).includes(why));
  // Wherever the reason's window starts, the request is in the excerpt: in the window or before it.
  for (let gap = 0; gap < 200; gap += 7) {
    const text = t1Parts({ id: 'decision_1', kind: 'decision', project: 'fixture', status: 'proposed', createdAt: START, title: picked, chosen: picked,
      interpretation: { status: 'model_proposed', sourceExcerpt: true, statedReason: why, sourceText: `[user asked]\nWrite chunkParagraphs(text, max). [...] ${'x'.repeat(gap)} ${why} ${'Both agree. '.repeat(30)}` } }).find(part => part.name === 'sourceContext').text;
    assert.ok(text.includes('Write chunkParagraphs(text, max).') && text.includes(why), `gap ${gap}: ${text}`);
  }
  // An app preamble cut before its task, as earlier records kept it, says nothing the user asked.
  assert.doesNotMatch(excerptOf(`Background (from the session that started this one):\n${'Context. '.repeat(60)}`), /asked: /);
  // A host's own message is not what the user asked.
  assert.doesNotMatch(excerptOf('<task-notification>chunkParagraphs is done</task-notification>'), /asked: /);
  // Nor does it take the excerpt's room when the record's words follow it directly.
  for (const [after, words] of [[` [...] ${why} ${'Both agree. '.repeat(30)}`, why], [`\n\n[user asked]\n${task}\n\n[assistant report, end of turn]\n${why} ${'Both agree. '.repeat(30)}`, task], [` [...] ${why}`, why]]) {
    const text = t1Parts({ id: 'decision_1', kind: 'decision', project: 'fixture', status: 'proposed', createdAt: START, title: picked, chosen: picked,
      interpretation: { status: 'model_proposed', sourceExcerpt: true, statedReason: why, sourceText: `[user asked]\n<task-notification>\n<task-id>b7</task-id>\n<output-file>${'x'.repeat(200)}</output-file>\n</task-notification>${after}` } }).find(part => part.name === 'sourceContext').text;
    assert.ok(text.includes(words) && !/output-file|x{9}/.test(text), text);
  }
  // A reason quoted from the host's message keeps the words around it, and a user's own message may open with any tag.
  assert.ok(excerptOf(`<task-notification>\n<result>The Map version reorders keys, and ${why}</result>\n</task-notification>`).includes('reorders keys, and'));
  assert.match(excerptOf('<my-element> renders twice; keep the Set dedupe.'), /asked: <my-element> renders twice; keep the Set dedupe\./);
});

// 2026-12-31 live: 27 of 102 records were quoted from just after a bold heading, which the line left out:
// "I tried a prompt sentence for these" had stood under "Reworded repeats", and one under "What to avoid".
test('a record quoted from after a bold heading is delivered with that heading before it', () => {
  const lineOf = (sourceText, fields) => t1Line({ id: 'record_1', project: 'fixture', status: 'proposed', createdAt: START, ...fields, interpretation: { status: 'model_proposed', sourceExcerpt: true, sourceText } }).line;
  const said = 'they no longer push out other lessons.', decision = { kind: 'decision', title: said, chosen: said };
  for (const lead of ['- **Repeats go last:** ', '**Repeats go last**: ', 'One more. **Repeats go last.** ']) {
    assert.match(lineOf(`[user asked]\nGo on. [...] ${lead}${said}`, decision), /; under the heading "Repeats go last"; Decision "they no longer push out/, lead);
  }
  assert.match(lineOf(`**What to avoid:** ${said}`, { kind: 'attempt', solution: said, result: 'r' }), /; under the heading "What to avoid"; Attempt /);
  assert.match(lineOf(`**What to avoid:** ${said}`, { kind: 'memory', key: 'k', text: said }), /; under the heading "What to avoid"; Memory /);
  // Only what stands directly before the statement, on its line, is its heading.
  for (const source of [`**Repeats go last:** Yes. And ${said}`, `**Foo** then **${said}**`, `Do **not** ${said}`, `The activation is **not done yet.** ${said}`, `**Repeats go last**\n\nSome text.\n${said}`, `**${'x'.repeat(90)}:** ${said}`, said, 'The statement is not in the kept source.']) {
    assert.doesNotMatch(lineOf(source, decision), /under the heading/, source);
  }
  // It takes only the room the record's own parts leave, and is named when there is none.
  const tried = { id: 'record_1', kind: 'attempt', project: 'fixture', createdAt: START, solution: said, result: 'r'.repeat(200), reason: 'the quota is per tenant', causalClaim: { state: 'unknown' }, interpretation: { status: 'model_proposed', sourceExcerpt: true, sourceText: `**What to avoid ${'x'.repeat(60)}:** ${said}` } };
  const cut = t1Line(tried);
  assert.match(cut.line, /reason "the quota is per tenant"/);
  assert.ok(cut.decisiveOmitted.includes('heading') && !cut.decisiveOmitted.includes('reason'), cut.decisiveOmitted.join());
});

// The case that reason points at was in the user's request, and the turn reader, never told what a
// goal is for, gave none in any of 13 live decisions.
test('the turn reader is asked for the goal a reason points at, and the goal is kept and delivered', () => {
  const stop = { id: 'capture_stop', source: { event: 'Stop', role: 'assistant' } };
  const goal = 'one array of a million random numbers with `k` of 10', picked = 'I settled on the single-pass version.', why = 'speed on the case you named';
  const text = `[user asked]\nTime both on ${goal}, then keep one. Which is faster?\n\n[assistant reported at the end of the turn]\n${picked} **Why:** ${why}.`;
  const turn = { memberRefs: ['capture_ask'] };
  assert.match(extractionRequest(stop, text, quoted, { turn }).prompt, /as goal the user's own words for what the choice had to serve/);
  const decide = given => prepareExtraction(stop, text, { records: [{ kind: 'decision', fields: fields(stop.id, [['chosen', picked], ['goal', given], ['reason', why]]) }] }, { ...quoted, turn }).records[0];
  const { values, interpretation } = decide(goal);
  const line = t1Line({ id: 'decision_1', kind: 'decision', project: 'fixture', status: 'proposed', createdAt: START, ...values, interpretation }, { ceiling: 4096 }).line;
  assert.ok(line.includes(`goal ${JSON.stringify(goal)}`) && line.includes(`stated reason ${JSON.stringify(why)}`), line);
  // Requests are often questions: a goal that cannot be kept costs the goal, not the decision and its reason.
  for (const unusable of ['Which is faster?', 'the user wants speed', '[withheld]']) {
    const kept = decide(unusable);
    assert.equal(kept?.values.chosen, picked, unusable);
    assert.equal(kept.interpretation.statedReason, why);
    assert.equal(Object.hasOwn(kept.values, 'goal'), false);
    assert.ok(!kept.interpretation.fieldMapping.some(mapping => mapping.name === 'goal'));
  }
});

// 2026-12-31 live: a question naming the function ranked its own decision 15th of 22. The user
// named it; the assistant's answer ("I chose the `Set` version") did not.
test('a decision is found by what the user asked for and by its stated reason, not by a host message in the request\'s place', () => {
  const found = (query, asked, statedReason) => {
    const graph = createShadowGraph({ now: () => START });
    graph.addDecision({ project: 'fixture', title: 'Queue library', chosen: 'I chose the older queue library.' });
    const { id } = graph.addDecision({ project: 'fixture', title: 'I chose the Set version.', chosen: 'I chose the Set version.' });
    const stored = privilegedSnapshot(graph);
    stored.records.find(record => record.id === id).interpretation = { status: 'model_proposed', statedReason, sourceExcerpt: true,
      sourceText: `[user asked]\n${asked} [...] I chose the Set version. It also touches the scheduler.` };
    const later = createShadowGraph({ now: () => START }); later.importData(stored);
    const { relevance, items } = later.context({ project: 'fixture', query, compact: true }).relevant;
    return relevance.established && (items[0].line?.id ?? items[0].line?.expansion.recordId ?? items[0].record.id) === id;
  };
  const why = 'sorting loses the original order';
  assert.equal(found('add trimming to uniqueLines', 'Write uniqueLines(lines) for a log.', why), true);
  assert.equal(found('does sorting matter here?', 'Write it.', why), true);
  assert.equal(found('add trimming to uniqueLines', '<task-notification>uniqueLines finished</task-notification>', why), false);
  // Words most requests and replies share name no topic.
  for (const [query, asked] of [['write a haiku', 'Write uniqueLines(lines) for a log.'], ['yes do it', 'yes, do it'], ['ok now the next one', 'ok now do the next one'],
    ['can you read the file', 'read the file'], ['fix the tests', 'run the tests'], ['good, continue', 'good, continue'], ['commit and push', 'commit it']]) assert.equal(found(query, asked, why), false, query);
  // Every request of the turn is searched, whole.
  for (const asked of ['My log shows:\n\n[ERROR] bad\n\nFix uniqueLines.', 'Start on the parser.\n\n[user asked]\nNow uniqueLines too.',
    '<task-notification>x</task-notification>\n\n[user asked]\nFix uniqueLines.', '<textarea> repeats lines, use uniqueLines']) assert.equal(found('add trimming to uniqueLines', asked, why), true, asked);
  assert.equal(found('restart the scheduler', 'Write it.\n\n[tool calls, in order]\n1. Bash: scheduler', why), false);
  // The rest of the kept excerpt is delivered beside the record; it does not say what the record is about.
  assert.equal(found('restart the scheduler', 'Write uniqueLines(lines) for a log.', why), false);
});

test('a record keeps the start of a request of several paragraphs, not only its first', () => {
  const stop = { id: 'capture_stop', source: { event: 'Stop', role: 'assistant' } }, picked = 'I chose the Set version.';
  const keptOf = asked => {
    const text = `[user asked]\n${asked}\n\n[tool calls, in order]\n- Bash: node\n\n[assistant reported at the end of the turn]\n${picked}`;
    return prepareExtraction(stop, text, { records: [{ kind: 'decision', fields: fields(stop.id, [['chosen', picked]]) }] }, { ...quoted, turn: { memberRefs: ['capture_ask'] } }).records[0].interpretation.sourceText;
  };
  const asked = `${'Some background first. '.repeat(10)}\n\nWrite uniqueLines(lines).`;
  assert.equal(keptOf(asked), `[user asked]\n${asked} [...] ${picked}`);
  assert.equal(keptOf(`Background (from the session that started this one):\n${'Context. '.repeat(200)}\n\nTask:\nWrite uniqueLines(lines).`), `[user asked]\nWrite uniqueLines(lines). [...] ${picked}`);
  assert.equal(keptOf('x'.repeat(5000)), `[user asked]\n${'x'.repeat(600)} [...] ${picked}`);
});

// 2026-12-15 live turn: the chosen sentence quoted a regex, `^P(nW)?(nD)?...$`, and the
// whole decision was dropped as a question. A ? inside inline code asks nothing.
test('a ? inside inline code is no question; a question outside code is still left out', () => {
  const chosenRegex = 'I replaced the loose match with one regex that must match the whole string: `^P(\\d+D)?(T(\\d+H)?)?$`.';
  const text = `[user asked]\nParse ISO durations.\n\n[assistant reported at the end of the turn]\n${chosenRegex} I rejected \`parseInt\` on the whole string. Should I also accept negative durations? Is \`a?.b\` safe here?`;
  const item = { id: 'capture_q', observedAt: START, source: { role: 'assistant' } };
  const turn = { memberRefs: [] };
  const value = { records: [
    { kind: 'decision', fields: fields(item.id, [['chosen', chosenRegex], ['alternative', 'I rejected `parseInt` on the whole string.']]) },
    { kind: 'memory', fields: fields(item.id, [['text', 'Should I also accept negative durations?']]) },
    { kind: 'memory', fields: fields(item.id, [['text', 'Is `a?.b` safe here?']]) }
  ] };
  const { records, unsupported } = prepareExtraction(item, text, value, { ...quoted, turn });
  assert.deepEqual(records.map(record => [record.kind, record.values.chosen]), [['decision', chosenRegex]]);
  assert.deepEqual(unsupported.map(entry => entry.text), ['Should I also accept negative durations?', 'Is `a?.b` safe here?']);
});

// A later turn that reverses a stored decision (2027-01-01: "you must type confirm
// yourself" was still delivered as current after it had been withdrawn).
const reversal = 'The import no longer keeps the filter removed: I put the filter step back and mark empty fields before the split.';
const kept = 'I put the filter step back and mark empty fields before the split.';
async function reversingTurn(t) {
  const f = await fixture(t);
  await readTurn(f);
  const first = (await f.read()).records.find(record => record.kind === 'decision');
  f.clock('2026-12-11T11:00:00.000Z');
  const stop = await f.change(graph => {
    const record = (event, role, text) => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text, admission, source: { event, sessionId: 'session-2', role },
      observation: { host: 'claude-code', hostVersion: null, toolName: null, cwd: null, outcome: null } });
    record('UserPromptSubmit', 'user', 'Large files got slow. Look at the CSV import filter step again.');
    return record('Stop', 'assistant', `Large files are fast again. ${reversal}`);
  });
  const prompt = await claimCapture(f.options);
  await commitCapture(f.options, prompt, { status: 'success', value: { records: [] }, receipt: { invocationStarted: true, model: prompt.model } });
  const claim = await claimCapture(f.options);
  assert.equal(claim.id, stop.id);
  const commit = async (correction, list = [['chosen', kept]], kind = 'decision') => {
    const result = await commitCapture(f.options, claim, { status: 'success', value: { records: list ? [{ kind, fields: fields(claim.id, list) }] : [], earlier: [JSON.parse(JSON.stringify({ now: 'changed', ...correction }))] }, receipt: { invocationStarted: true, model: claim.model } });
    assert.equal(result.status, 'committed');
    const data = await f.read();
    return { data, old: data.records.find(record => record.id === first.id), made: data.records.filter(record => record.captureRef === claim.id) };
  };
  return { f, first, claim, commit };
}
test('a turn that reverses a stored decision is linked to it: the old one stays, and every read names what corrects it', async t => {
  const { first, claim, commit } = await reversingTurn(t);
  assert.deepEqual(claim.correctionCandidates.map(({ recordId, priorChosen }) => [recordId, priorChosen]), [[first.id, first.chosen]]);
  const { prompt } = extractionRequest(claim.item, claim.text, quoted, claim);
  assert.deepEqual(JSON.parse(prompt.slice(prompt.lastIndexOf('\n') + 1)).earlierRecords, [{ recordId: first.id, statement: first.chosen }]);
  const { data, old, made: [fresh, ...more] } = await commit({ recordId: first.id, statement: reversal });
  assert.deepEqual([fresh.chosen, more], [kept, []], 'the record that says what holds now carries it');
  assert.deepEqual([fresh.correction.recordId, fresh.correction.statement, fresh.correction.applied, fresh.correction.status], [first.id, reversal, false, 'model_proposed']);
  assert.equal(old.status, first.status, 'nothing is closed on the model\'s word');
  const graph = createShadowGraph(); graph.importData(data);
  const item = graph.context({ project: 'fixture', query: 'CSV import filter step', compact: true }).relevant.items.find(entry => (entry.line?.recordId ?? entry.record?.id) === first.id);
  assert.deepEqual(item.correctedBy, [fresh.id]);
  assert.ok(privilegedValidate(graph));
});
test('a change no record of the turn states is kept as its own sentence, which carries the correction', async t => {
  for (const list of [null, [['solution', kept], ['result', 'Large files are fast again.']]]) {
    const { first, commit } = await reversingTurn(t);
    const { made } = await commit({ recordId: first.id, statement: reversal }, list, 'attempt');
    const memory = made.find(record => record.kind === 'memory');
    assert.deepEqual([memory.text, memory.correction.recordId, memory.correction.applied], [reversal, first.id, false]);
    assert.ok(made.every(record => record.kind !== 'attempt' || !record.correction), 'an attempt corrects nothing');
  }
});
test('an answer that names no offered record, quotes nothing the work said, or calls it still true corrects nothing, and the turn\'s record is kept', async t => {
  for (const correction of [{ recordId: 'decision_unknown' }, { statement: 'The old rule is gone.' }, { statement: 'Large files got slow.' }, { statement: undefined }, { now: 'still_true' }, { now: 'not_touched' }]) {
    const { first, commit } = await reversingTurn(t);
    const { made, data } = await commit({ recordId: first.id, statement: reversal, ...correction });
    assert.deepEqual(made.map(record => record.chosen), [kept], JSON.stringify(correction));
    assert.ok(!data.records.some(record => record.correction));
  }
});
test('the turn reader is asked about every earlier record it is offered, and about none when there is none', async t => {
  const { first, claim } = await reversingTurn(t);
  const asked = extractionRequest(claim.item, claim.text, quoted, claim).prompt, bare = extractionRequest(claim.item, claim.text, quoted, { ...claim, correctionCandidates: [] }).prompt;
  assert.match(asked, /one entry for every one of them/u);
  assert.ok(asked.includes(first.id) && !bare.includes('earlierRecords'));
  assert.equal(Object.keys(TURN_EXTRACTION_SCHEMA.properties)[0], 'earlier', 'answered before the records are written');
});
test('a mark outlives its correcting record when that one is replaced, and goes when it is withdrawn', async t => {
  const correctorsOf = (data, id) => {
    const graph = createShadowGraph(); graph.importData(data);
    return graph.context({ project: 'fixture', query: 'CSV import filter step', compact: true }).relevant.items.find(entry => (entry.line?.recordId ?? entry.record?.id) === id)?.correctedBy;
  };
  const { f, first, commit } = await reversingTurn(t);
  const { made: [second] } = await commit({ recordId: first.id, statement: reversal });
  const third = await f.change(graph => {
    const next = graph.addDecision({ project: 'fixture', originId: 'fixture-origin', title: 'third', chosen: 'The CSV import has no filter step; the parser skips empty fields.' });
    graph.supersedeDecision({ project: 'fixture', originId: 'fixture-origin', decisionId: second.id, replacementId: next.id });
    return next;
  });
  assert.deepEqual(correctorsOf(await f.read(), first.id), [third.id], 'a newer choice does not make the first one true again');
  const data = await f.read();
  Object.assign(data.records.find(record => record.id === second.id), { status: 'abandoned', supersededBy: null });
  assert.equal(correctorsOf(data, first.id), undefined);
});
test('an empty statement, or an answer given twice, does not cost the turn its records', () => {
  const item = { id: 'capture_extra', observedAt: START, source: { role: 'assistant' } }, correctionCandidates = [{ recordId: 'a', priorChosen: 'Retries stop after three attempts.', expectedHash: 'x' }];
  const earlier = Array.from({ length: 13 }, () => ({ recordId: 'a', now: 'not_touched', statement: '' })).concat({ recordId: 'a', now: 'changed', statement: '' });
  const { records } = prepareExtraction(item, '[user asked]\nGo on.\n\n[assistant reported at the end of the turn]\nThe parser skips empty rows.',
    { earlier, records: [{ kind: 'memory', fields: fields(item.id, [['text', 'The parser skips empty rows.']]) }] }, { ...quoted, turn: { memberRefs: [] }, correctionCandidates });
  assert.deepEqual(records.map(({ values, correction }) => [values.text, correction]), [['The parser skips empty rows.', undefined]]);
});
test('a part of a sentence stands for its whole sentence when it shows a change', () => {
  const item = { id: 'capture_part', observedAt: START, source: { role: 'assistant' } }, correctionCandidates = [{ recordId: 'a', priorChosen: 'Retries stop after three attempts.', expectedHash: 'x' }];
  const linked = (line, statement) => prepareExtraction(item, `[user asked]\nGo on.\n\n[assistant reported at the end of the turn]\nAll done.\n${line}\nThe docs follow.`,
    { records: [], earlier: [{ recordId: 'a', now: 'changed', statement }] }, { ...quoted, turn: { memberRefs: [] }, correctionCandidates }).records.map(({ values, correction }) => [values.text, correction.recordId, correction.statement]);
  const said = 'they now get five attempts before they are marked failed.';
  // The label before it negates something, so the part alone is no whole statement.
  assert.deepEqual(linked(`- **Jobs that fail:** ${said}`, said), [[`**Jobs that fail:** ${said}`, 'a', `**Jobs that fail:** ${said}`]]);
  assert.deepEqual(linked('We checked. After the change, jobs get five attempts, not three. Good.', 'jobs get five attempts'), [['After the change, jobs get five attempts, not three.', 'a', 'After the change, jobs get five attempts, not three.']]);
  // Left out when the sentence is not sure to be the one meant, or to say what it says.
  for (const [line, part] of [['The docs say five attempts are planned. Jobs now get five attempts.', 'five attempts'], ['Jobs get five now.', 'five now'],
    ['We did not adopt the idea that, e.g. jobs get five attempts now.', 'jobs get five attempts'], [`${'x, '.repeat(300)}jobs get five attempts`, 'jobs get five attempts'],
    ['[tool 7] Bash ok: grep -r "jobs get five attempts" notes', 'jobs get five attempts']]) assert.deepEqual(linked(line, part), [], line.slice(0, 60));
});
test('one sentence that ends two records is kept once and marks both', () => {
  const both = 'One parser replaces both the filter step and the split step.', item = { id: 'capture_both', observedAt: START, source: { role: 'assistant' } };
  const text = `[user asked]\nTidy the import.\n\n[assistant reported at the end of the turn]\n${both}`;
  const correctionCandidates = ['a', 'b'].map(id => ({ recordId: id, priorChosen: `step ${id}`, expectedHash: id }));
  const earlier = [...correctionCandidates, correctionCandidates[0]].map(({ recordId }) => ({ recordId, now: 'changed', statement: both }));
  const { records } = prepareExtraction(item, text, { records: [], earlier }, { ...quoted, turn: { memberRefs: [] }, correctionCandidates });
  assert.deepEqual(records.map(({ values, correction }) => [values.text, correction.recordId, correction.also.map(link => link.recordId)]), [[both, 'a', ['b']]]);
  assert.match(t1Line({ id: 'm', kind: 'memory', text: both, correction: { status: 'model_proposed', recordId: 'a', alsoCorrects: ['b'], applied: false, statement: both } }, { ceiling: 4096 }).line, /corrects "a", "b", which/);
});
test('a choice said again after it was corrected is a new record, not a repeat of the corrected one', async t => {
  const { f, first, commit } = await reversingTurn(t);
  await commit({ recordId: first.id, statement: reversal });
  f.clock('2026-12-11T12:00:00.000Z');
  await f.change(graph => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: `Back to the first way. ${chosen}.`, admission, source: { event: 'Stop', sessionId: 'session-3', role: 'assistant' } }));
  const claim = await claimCapture(f.options);
  await commitCapture(f.options, claim, { status: 'success', value: { records: [{ kind: 'decision', fields: fields(claim.id, [['chosen', chosen]]) }] }, receipt: { invocationStarted: true, model: claim.model } });
  const again = (await f.read()).records.find(record => record.captureRef === claim.id);
  assert.deepEqual([again.chosen, again.memoryDependencies], [chosen, undefined]);
});
// One later turn read with the output given; the store after it and what it made.
async function laterTurn(f, session, at, said, output) {
  f.clock(at);
  await f.change(graph => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: said, admission, source: { event: 'Stop', sessionId: session, role: 'assistant' } }));
  const claim = await claimCapture(f.options);
  const { records, earlier } = output(claim);
  assert.equal((await commitCapture(f.options, claim, { status: 'success', value: { records: records.map(({ list, kind = 'decision', ...more }) => ({ kind, fields: fields(claim.id, list), ...more })), ...(earlier ? { earlier } : {}) }, receipt: { invocationStarted: true, model: claim.model } })).status, 'committed');
  const data = await f.read();
  return { claim, data, made: data.records.filter(record => record.captureRef === claim.id) };
}
const reworded = 'Empty CSV fields survive because the filter step is gone.';
test('a decision said again in other words is marked as a repeat of the one it repeats, and is corrected with it', async t => {
  const f = await fixture(t);
  await readTurn(f);
  const first = (await f.read()).records.find(record => record.kind === 'decision');
  const fresh = 'The CSV import filter step now has a test for empty fields.';
  const again = await laterTurn(f, 'session-2', '2026-12-11T11:00:00.000Z', `${reworded} ${fresh}`, () => ({ records: [{ list: [['chosen', reworded]], repeats: first.id }, { list: [['chosen', fresh]] }] }));
  const [repeat, own] = again.made;
  assert.deepEqual([repeat.chosen, repeat.memoryDependencies, repeat.evidenceIndependence, repeat.interpretation.repeats], [reworded, [first.id], 'derived_from_delivered_memory', first.id]);
  assert.match(t1Line(repeat, { ceiling: 4096 }).line, new RegExp(`^Model-proposed repeat of "${first.id}" in other words; not independent corroboration`, 'u'));
  assert.deepEqual([own.memoryDependencies, own.interpretation.repeats], [undefined, undefined]);
  const graph = createShadowGraph(); graph.importData(again.data);
  assert.ok(privilegedValidate(graph));

  // Asked about once, under the record it repeats, also where only the repeat's words are in the turn.
  const change = 'Empty CSV fields no longer survive: they are dropped while parsing.';
  const ended = await laterTurn(f, 'session-3', '2026-12-11T12:00:00.000Z', change, claim => {
    assert.deepEqual(claim.correctionCandidates.filter(({ recordId }) => recordId !== own.id).map(({ recordId, priorChosen }) => [recordId, priorChosen]), [[first.id, first.chosen]]);
    return { records: [{ list: [['chosen', change]] }], earlier: [{ recordId: first.id, now: 'changed', statement: change }] };
  });
  const later = createShadowGraph(); later.importData(ended.data);
  const read = later.context({ project: 'fixture', query: 'empty CSV fields filter step', compact: true }).relevant.items;
  for (const id of [first.id, repeat.id]) assert.deepEqual(read.find(entry => (entry.line?.recordId ?? entry.record?.id) === id).correctedBy, [ended.made[0].id], id);
  assert.equal(read.find(entry => (entry.line?.recordId ?? entry.record?.id) === own.id).correctedBy, undefined);
});
test('a repeat is not taken on an unknown record, an attempt, or a record the same turn changed; an empty one costs nothing', async t => {
  const first = async f => { await readTurn(f); return (await f.read()).records.find(record => record.kind === 'decision').id; };
  for (const make of [() => ({ records: [{ list: [['chosen', reworded]], repeats: 'decision_unknown' }] }), () => ({ records: [{ list: [['chosen', reworded]], repeats: '' }] }),
    id => ({ records: [{ kind: 'attempt', list: [['solution', reworded], ['result', 'It works.']], repeats: id }] }),
    id => ({ records: [{ list: [['chosen', reworded]], repeats: id }], earlier: [{ recordId: id, now: 'changed', statement: reworded }] })]) {
    const f = await fixture(t), id = await first(f);
    const { made } = await laterTurn(f, 'session-2', '2026-12-11T11:00:00.000Z', `${reworded} It works.`, () => make(id));
    assert.deepEqual([made.length, made[0].memoryDependencies, made[0].interpretation.repeats], [1, undefined, undefined], String(make));
  }
});
test('a turn read again does not mark its new record as a repeat of the one it replaces, nor an older turn as a repeat of a newer one', async t => {
  const f = await fixture(t);
  await readTurn(f);
  const old = (await f.read()).records.find(record => record.kind === 'decision');
  const again = async () => {
    await f.change(graph => privilegedRequestReprocess(graph, { id: f.items[3].id, project: 'fixture', originId: 'fixture-origin' }));
    const claim = await claimCapture(f.options);
    assert.equal(claim.id, f.items[3].id);
    return claim;
  };
  const commit = async (claim, list, repeats) => {
    assert.equal((await commitCapture(f.options, claim, { status: 'success', value: { records: [{ kind: 'decision', fields: fields(claim.id, list), repeats }] }, receipt: { invocationStarted: true, model: claim.model } })).status, 'committed');
    return (await f.read()).records.findLast(record => record.kind === 'decision' && record.captureRef === claim.id);
  };
  const claim = await again();
  assert.ok(claim.correctionCandidates.some(({ recordId }) => recordId === old.id));
  const replacement = await commit(claim, [['chosen', chosen]], old.id);
  assert.notEqual(replacement.id, old.id);
  assert.deepEqual([replacement.memoryDependencies, replacement.interpretation.repeats], [undefined, undefined]);
  const graph = createShadowGraph(); graph.importData(await f.read());
  assert.deepEqual(graph.context({ project: 'fixture' }).activeDecisions.map(({ id }) => id), [replacement.id]);

  const { made: [newer] } = await laterTurn(f, 'session-2', '2026-12-11T11:00:00.000Z', reworded, () => ({ records: [{ list: [['chosen', reworded]] }] }));
  const third = await commit(await again(), [['chosen', chosen], ['reason', reason]], newer.id);
  assert.deepEqual([third.chosen, third.memoryDependencies], [chosen, undefined]);
});
test('a record that changes one earlier record is no mere repeat of another', () => {
  const both = 'The filter step is gone, so the split step runs first now.', item = { id: 'capture_two', observedAt: START, source: { role: 'assistant' } };
  const correctionCandidates = ['a', 'b'].map(id => ({ recordId: id, priorChosen: `step ${id}`, expectedHash: id }));
  const { records } = prepareExtraction(item, `[user asked]\nTidy the import.\n\n[assistant reported at the end of the turn]\n${both}`,
    { records: [{ kind: 'decision', fields: fields(item.id, [['chosen', both]]), repeats: 'a' }], earlier: [{ recordId: 'a', now: 'still_true' }, { recordId: 'b', now: 'changed', statement: both }] }, { ...quoted, turn: { memberRefs: [] }, correctionCandidates });
  assert.deepEqual(records.map(({ correction, repeats }) => [correction.recordId, repeats]), [['b', undefined]]);
});
test('the turn reader is asked which records only repeat an earlier one, when it is offered any', async t => {
  const { claim } = await reversingTurn(t);
  const asked = extractionRequest(claim.item, claim.text, quoted, claim).prompt, bare = extractionRequest(claim.item, claim.text, quoted, { ...claim, correctionCandidates: [] }).prompt;
  assert.ok(/gives repeats, that earlier record's recordId/u.test(asked) && !bare.includes('repeats, that'));
});
test('the earlier records offered to a turn are current, short, from extraction, and hold to their share of the prompt', async t => {
  const f = await fixture(t);
  await readTurn(f);
  f.clock('2026-12-11T11:00:00.000Z');
  await f.change(graph => privilegedRecordCapture(graph, { project: 'fixture', originId: 'fixture-origin', text: reversal, admission, source: { event: 'Stop', sessionId: 'session-2', role: 'assistant' } }));
  const data = await f.read(), first = data.records.find(record => record.kind === 'decision');
  const like = (id, fields) => data.records.push({ ...structuredClone(first), id, erasureToken: randomUUID(), alternatives: [], ...fields });
  for (let index = 0; index < 20; index += 1) like(`decision_like_${index}`, { chosen: `The import filter step rule ${index}: ${'\u6f22'.repeat(480)}` });
  for (let index = 0; index < 60; index += 1) like(`decision_more_${index}`, { chosen: `The import filter step note ${index} ${'y'.repeat(600)}` });
  like('memory_late', { kind: 'memory', memoryType: 'episode', key: 'late', text: 'The import filter step stays out.', status: 'active', scope: {}, chosen: undefined, title: undefined, temporal: { validFrom: first.createdAt, validTo: null } });
  like('decision_long', { chosen: `The import filter step ${'x'.repeat(700)}` });
  like('decision_old', { chosen: 'The import filter step of old', status: 'superseded' });
  like('decision_manual', { chosen: 'The import filter step by hand', captureRef: undefined });
  await writeFile(f.options.file, JSON.stringify(data));
  const claim = await claimCapture(f.options), offered = claim.correctionCandidates;
  assert.ok(offered.length >= 6 && offered.length <= 12, `${offered.length} offered`);
  assert.ok(offered.some(({ recordId }) => recordId === 'memory_late'), 'however many decisions match, a memory has its places');
  assert.ok(Buffer.byteLength(JSON.stringify(offered.map(({ recordId, priorChosen }) => [recordId, priorChosen]))) <= 12100);
  for (const id of ['decision_long', 'decision_old', 'decision_manual']) assert.ok(!offered.some(({ recordId }) => recordId === id), id);
});

// 2027-01-01 live turn: reports open with a bold sentence, and the model quotes it
// without the asterisks; with more text on its line it was refused as a fragment.
test('a bold sentence quoted without its asterisks is whole, also with more text after it on the line', () => {
  const item = { id: 'capture_bold', observedAt: START, source: { role: 'assistant' } };
  const keptText = (line, text) => prepareExtraction(item, `[user asked]\nGo on.\n\n[assistant reported at the end of the turn]\n${line}`,
    { records: [{ kind: 'memory', fields: fields(item.id, [['text', text]]) }] }, { ...quoted, turn: { memberRefs: [] } }).records.map(record => record.values.text);
  const said = 'The parser skips empty rows.';
  for (const line of [`**${said}** It is merged.`, `_${said}_ It is merged.`, `**${said}**`, `${said} It is merged.`]) assert.deepEqual(keptText(line, said), [said], line);
  assert.deepEqual(keptText('**القرارات اللي اتلغت مبقتش توصل.** التعديل اتدمج.', 'القرارات اللي اتلغت مبقتش توصل.'), ['القرارات اللي اتلغت مبقتش توصل.']);
  // Still a fragment: words of its own sentence before or after it are left out.
  for (const line of [`It is not true that **${said}** It is merged.`, `**${said}**but only in tests.`, `He claimed: "${said}" as a joke.`]) assert.deepEqual(keptText(line, said), [], line);
});
