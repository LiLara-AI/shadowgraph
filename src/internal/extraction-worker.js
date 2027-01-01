// One bounded item. No production trigger until PR41 and approved AG3.
import { createHash, randomUUID } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { createStorage } from '../storage.js';
import { createShadowGraph, MAX_PAGE_LIMIT } from '../shadowgraph.js';
import { extractionModel, QUOTED_RECIPE, CODEX_PROMPT_VERSION, CODEX_OUTPUT_SCHEMA_VERSION, TURN_PROMPT_VERSION, TURN_OUTPUT_SCHEMA_VERSION } from './extraction-contract.js';
import { sameExtractionBinding, validExtractionBinding } from './extraction-provenance.js';
import { isValidIsoInstant } from '../fact-validity.js';
import { repositoryOf } from './owner-files.js';
import { attachDeletionView, readLedger, storeIo } from './deletion-knowledge.js';
import { claimAuthorityInvalid, effectiveGeneration } from './capture-generation.js';
import { captureRawExpired } from './capture-retention.js';
import { privilegedClaimCapture, privilegedCompleteExtraction, privilegedExtractionStatus, privilegedLiveSnapshot, privilegedRetireCaptures, privilegedSetAsideCaptures, privilegedSettleExtraction, privilegedSnapshot } from './snapshot.js';
import { extractionSchema, OUTPUT_SCHEMA_VERSION, PROMPT_VERSION, TURN_EXTRACTION_SCHEMA, extractionPrompt, extractionText, prepareExtraction, quotedRecipe, turnPrompt } from './extraction-output.js';
import { FROZEN_WORKER_BUDGETS, withWorkerBudget } from './extraction-budget.js';
import { invokeWithRetry, awaitWorkerStep } from './extraction-policy.js';
import { coveringStop, isToolCall, sessionConversationCaptures, turnMembers, turnText, workerReason } from './extraction-session.js';
import { registerInvocation } from './extraction-identity.js';

const digest = value => createHash('sha256').update(value).digest('hex');
const promptVersion = options => quotedRecipe(options.provider, options.recipe) ? CODEX_PROMPT_VERSION : PROMPT_VERSION;
const schemaVersion = options => quotedRecipe(options.provider, options.recipe) ? CODEX_OUTPUT_SCHEMA_VERSION : OUTPUT_SCHEMA_VERSION;
// The model the activation selected; the provider's default otherwise.
const modelOf = options => options.model ?? extractionModel(options.provider);
const refusal = code => { throw Object.assign(new Error(`Extraction refused (${code})`), { code }); };
const clock = options => { const at = (options.now ?? (() => new Date().toISOString()))(); if (!isValidIsoInstant(at)) refusal('capture_clock_invalid'); return at; };
const owns = (item, options) => options.project ? item.attribution === 'project' && item.project === options.project
  : item.attribution === 'unattributed' && item.originId === options.originId;
const raw = (payload, item) => (payload.captureContent ?? []).find(entry => entry.contentRef === item.contentRef)?.text;
// On the quoted recipe a Stop is read with its whole turn (extraction-session.js);
// the turn's other conversation captures wait for it and are then set aside.
// A turn with no Stop yet waits this long before its items are read alone.
const TURN_WAIT_MS = 30 * 60_000;
// Claude Code only: the Codex wrapper records no Stop, so a Codex item has no turn to wait for.
const turnRead = options => options.provider !== 'codex' && options.recipe === QUOTED_RECIPE;
// The Stop's last read took this item in its turn: the receipt lists the members it read.
const readInTurn = (stop, item) => stop?.state === 'extracted' && stop.receipts?.at(-1)?.promptVersion === TURN_PROMPT_VERSION
  && (stop.receipts.at(-1).turnMembers ?? []).includes(item.id);
// The text an item is extracted from: its own, or for a Stop its turn's, with the turn's other members.
function sourceOf(live, item, options) {
  const own = raw(live, item);
  if (typeof own !== 'string') return null;
  if (turnRead(options) && item.source?.event === 'Stop') {
    const members = turnMembers(live, item) ?? [];
    const text = turnText(members.map(member => {
      const content = member.id === item.id ? own : raw(live, member);
      return { item: member, text: typeof content === 'string' ? extractionText(content) : null };
    }));
    if (text !== null) return { text, turn: { memberRefs: members.filter(member => member.id !== item.id).map(member => member.id) } };
  }
  return { text: extractionText(own) };
}
// An item of a turn whose Stop carries it, or will: it is not read alone.
function heldForTurn(live, item, options, at) {
  // A user's prompt is read alone, as before, with its corrections; the turn quotes it as context only.
  // An owner's reprocess request reads the item alone.
  if (!turnRead(options) || isToolCall(item) || ['Stop', 'UserPromptSubmit'].includes(item.source?.event) || item.reprocessRequest !== undefined) return false;
  const stop = coveringStop(live, item);
  if (!stop) return Date.parse(at) - Date.parse(item.observedAt) < TURN_WAIT_MS;
  // A Stop with no readable text is never read, so its turn does not wait for it;
  // an item recorded after its Stop was read is not in that read, and is read alone.
  const report = raw(live, stop);
  return (['pending', 'processing'].includes(stop.state) && typeof report === 'string' && extractionText(report).trim() !== '') || readInTurn(stop, item);
}
export function extractionRequest(item, text, options, { turn, correctionCandidates = [] } = {}) {
  return turn ? { prompt: turnPrompt(item, text, correctionCandidates), schema: TURN_EXTRACTION_SCHEMA }
    : { prompt: extractionPrompt(item, text, { ...options, correctionCandidates }), schema: extractionSchema(options.provider, options.recipe) };
}
// A correction is offered at most this many earlier decisions, the most
// relevant of those it may name, found among this many records of the read.
const MAX_CORRECTION_CANDIDATES = 4;
const CANDIDATE_READ = 50;
// A turn may make untrue anything this setup recorded, so it is offered more,
// each a short statement, in a bounded share of the prompt. The read puts every
// decision before the first memory, so each kind has places of its own.
const MAX_TURN_CANDIDATES = { decision: 8, memory: 4 }, TURN_CANDIDATE_CHARS = 600, TURN_CANDIDATES_BYTES = 12000;
// The earlier records a source may correct. A user's message: only this
// setup's independently sourced user decisions, a decision or a user's decision
// kept verbatim as a memory (its whole message is its prior wording). A turn:
// any current decision or memory this setup extracted, since its correction is
// only linked, never applied. No historical/foreign/private cross-project
// material enters this route. The read is filtered before it is cut to the
// candidates offered: records from another setup, or not a user's, can share
// more words with the correction and would otherwise fill the places (live
// proof run 3, case Cx2).
function candidatesFor(graph, live, item, text, options, turn) {
  if (!quotedRecipe(options.provider, options.recipe) || (item.source?.role !== 'user' && !turn)) return [];
  const sameSetup = source => !options.extractionBinding || sameExtractionBinding(source.observation?.extractionBinding, options.extractionBinding);
  const asked = new Set();
  const found = graph.context({ project: item.project, query: text, limit: turn ? MAX_PAGE_LIMIT : CANDIDATE_READ, compact: false }).relevant.items.flatMap(({ record: matched, correctedBy }) => {
    // A repeat in other words is asked about as the record it repeats, once: what changes that one marks both.
    const original = live.records.find(value => value.id === (matched?.interpretation?.repeats ?? matched?.id)), record = matched?.interpretation?.repeats ? original : matched;
    const source = live.records.find(value => value.id === record?.captureRef);
    if (asked.has(record?.id)) return [];
    asked.add(record?.id);
    // A sentence the model selected from a message is no decision kept verbatim.
    const prior = record?.kind === 'decision' ? record.chosen : record?.kind === 'memory' && record.status === 'active' && (turn || !record.interpretation) ? record.text : null;
    if (typeof prior !== 'string' || !prior || !original || !source || record.memoryDependencies?.length || ['superseded', 'archived', 'abandoned', 'stale'].includes(record.status)) return [];
    // Already corrected by another turn: said. By this one, read again: asked again.
    const settled = (correctedBy ?? []).some(id => live.records.find(value => value.id === id)?.captureRef !== item.id);
    if (turn ? settled || prior.length > TURN_CANDIDATE_CHARS || !sameSetup(source)
      : source.source?.role !== 'user' || !sameExtractionBinding(source.observation?.extractionBinding, options.extractionBinding)) return [];
    return [{ kind: record.kind, candidate: { recordId: record.id, priorChosen: prior, expectedHash: digest(JSON.stringify(original)) } }];
  });
  if (!turn) return found.slice(0, MAX_CORRECTION_CANDIDATES).map(({ candidate }) => candidate);
  let room = TURN_CANDIDATES_BYTES;
  return ['decision', 'memory'].flatMap(kind => found.filter(entry => entry.kind === kind).slice(0, MAX_TURN_CANDIDATES[kind]))
    .map(({ candidate }) => candidate).filter(({ recordId, priorChosen }) => (room -= Buffer.byteLength(JSON.stringify([recordId, priorChosen]))) >= 0);
}
// Tool calls one scope sets aside in one transaction; the rest wait for the next round.
const SET_ASIDE_BATCH = 64;
const newLease = (options, at) => {
  const leaseMs = options.leaseMs ?? 180000;
  if (!Number.isSafeInteger(leaseMs) || leaseMs <= 0 || leaseMs > 300000) refusal('capture_lease_invalid');
  return { leaseId: randomUUID(), ownerId: options.ownerId ?? `worker-${process.pid}`, ownerBootId: options.ownerBootId ?? randomUUID(),
    leaseExpiresAt: new Date(Date.parse(at) + leaseMs).toISOString(), ...(options.accessId ? { accessId: options.accessId } : {}) };
};
// What every claim respects: the scope, this setup's binding, no cancel request, unexpired raw text.
const claimable = (item, options, ledger, at) => item.kind === 'capture' && owns(item, options)
  && (!options.extractionBinding || sameExtractionBinding(item.observation?.extractionBinding, options.extractionBinding))
  && ['pending', 'processing'].includes(item.state) && !item.cancelRequested
  && !captureRawExpired(item, ledger?.retentionOverrides ?? [], at);

async function fenced(options, action) {
  const check = () => { if (options.signal?.aborted) refusal('drain_stopped'); };
  check();
  if (!isAbsolute(options.file) || await repositoryOf(options.file)) refusal('capture_store_inside_repository');
  if (!(typeof options.project === 'string' && options.project.trim()) && !(typeof options.originId === 'string' && options.originId.trim())) refusal('capture_scope_required');
  const store = await awaitWorkerStep(() => (options.openStore ?? createStorage)(options), options.signal, late => late.close());
  try {
    check();
    const io = storeIo(store);
    return await io.run(async ({ read, commit }) => {
      check();
      const payload = await read(); if (!payload) return { status: 'idle' };
      check();
      await attachDeletionView(payload, io.file, { env: io.env, pending: 'refuse' });
      const at = clock(options), ledger = await readLedger(io.file);
      check();
      const graph = createShadowGraph({ now: () => at }); graph.importData(payload);
      return action({ payload, graph, ledger, at, commit: async next => {
        if (options.guard && !await awaitWorkerStep(options.guard, options.signal)) refusal('drain_stopped');
        check(); return commit(next);
      } });
    });
  } finally { store.close(); }
}

export async function claimCapture(options) {
  const model = modelOf(options);
  if (options.provider === 'codex' && !validExtractionBinding(options.extractionBinding)) refusal('capture_provenance_required');
  return fenced(options, async ({ graph, ledger, at, commit }) => {
    const live = privilegedLiveSnapshot(graph);
    // A tool call reaches the model only on an owner's reprocess request (setAsideToolCalls settles the rest).
    const queue = live.records.filter(item => claimable(item, options, ledger, at) && (!isToolCall(item) || item.reprocessRequest !== undefined));
    // Journal order survives wall-clock reversal. Imported/baselined work with
    // no unique creation witness cannot be ordered by inventing a timestamp or
    // occurrence-ordinal substitute; leave it untouched and fail closed.
    const order = new Map(), wanted = new Set(queue.map(item => item.id));
    for (const entry of live.journal ?? []) if (entry.type === 'capture.recorded' && wanted.has(entry.entityId)) {
      if (order.has(entry.entityId) || !Number.isSafeInteger(entry.seq) || entry.seq <= 0) refusal('capture_order_unavailable');
      order.set(entry.entityId, entry.seq);
    }
    if (queue.some(item => !order.has(item.id)) || new Set(order.values()).size !== order.size) refusal('capture_order_unavailable');
    queue.sort((a, b) => order.get(a.id) - order.get(b.id));
    const sessions = new Set(); let overCeiling = false;
    for (const item of queue) {
      // Pending alone is not an owner reprocessing request. Require the
      // explicit local request and its journal witness before any invocation.
      if (item.reprocessRequest !== undefined) {
        const request = item.reprocessRequest;
        if (!request || Object.keys(request).sort().join(',') !== 'actor,at,id,surface'
          || request.actor !== 'owner' || request.surface !== 'cli' || typeof request.id !== 'string' || !request.id
          || !isValidIsoInstant(request.at) || !live.journal.some(entry => entry.type === 'capture.state_changed'
            && entry.entityId === item.id && entry.payload?.state === 'pending' && entry.payload.lease === null
            && ['id', 'at', 'actor', 'surface'].every(key => entry.payload.reprocessRequest?.[key] === request[key]))) {
          refusal('capture_reprocessing_unsupported');
        }
      }
      if (heldForTurn(live, item, options, at)) continue;
      // An item with nothing to read is passed over before it takes its session's turn.
      const source = sourceOf(live, item, options); if (!source || !source.text.trim()) continue;
      const session = JSON.stringify([item.originId, item.source.sessionId]);
      if (sessions.has(session)) continue; sessions.add(session);
      // A session over its ceiling is passed over, its items left pending; other sessions go on (owner decision D3).
      const conversation = sessionConversationCaptures(live.journal, item, at);
      if (options.journalCeiling !== undefined && conversation > options.journalCeiling) { overCeiling = true; continue; }
      if (item.state === 'processing' && Date.parse(item.lease?.leaseExpiresAt) > Date.parse(at)) continue;
      const { text, turn } = source;
      const lease = newLease(options, at), selected = { ...item, lease };
      if (claimAuthorityInvalid(selected, live, at)) continue;
      const generation = effectiveGeneration(selected, ledger, live, at);
      const correctionCandidates = candidatesFor(graph, live, item, text, options, turn);
      options.beforeClaim?.({ inputBytes: Buffer.byteLength(extractionRequest(item, text, options, { turn, correctionCandidates }).prompt), journalEntries: conversation });
      const claimed = privilegedClaimCapture(graph, { id: item.id, project: options.project, originId: options.originId, lease });
      if (!claimed) continue;
      await commit(privilegedSnapshot(graph));
      const token = item.erasureToken;
      return { status: 'claimed', id: item.id, token, leaseId: lease.leaseId, lease: structuredClone(lease), generation, rawHash: digest(text), text,
        item: claimed, correctionCandidates, ...(turn ? { turn } : {}), promptVersion: turn ? TURN_PROMPT_VERSION : promptVersion(options),
        schemaVersion: turn ? TURN_OUTPUT_SCHEMA_VERSION : schemaVersion(options), model, provider: options.provider ?? 'claude' };
    }
    return { status: 'idle', ...(overCeiling ? { passedOver: 'session_journal' } : {}) };
  });
}

// A tool call is set aside by code, never sent to the model (owner decision D2,
// 2026-11-21): the acceptance rules can only turn one into a copy of its own
// recorded input and output. It settles extracted with no records through the
// ordinary claim and completion, with a receipt that says no model ran; its raw
// stays as evidence for its normal retention. No usage is reserved and no item
// of the drain is charged. An owner's reprocess request still sends one
// (claimCapture). At most SET_ASIDE_BATCH per call, in one commit.
export async function setAsideToolCalls(options) {
  if (options.provider === 'codex' && !validExtractionBinding(options.extractionBinding)) refusal('capture_provenance_required');
  return fenced(options, async ({ graph, ledger, at, commit }) => {
    const live = privilegedLiveSnapshot(graph);
    // Nothing of the text is read, so a call with none (only a delivered block) is settled too.
    const batch = [];
    for (const item of live.records) {
      if (batch.length >= SET_ASIDE_BATCH) break;
      // A turn member is settled once its Stop was read with the turn that holds it.
      const member = !isToolCall(item) && turnRead(options) && !['Stop', 'UserPromptSubmit'].includes(item.source?.event) && readInTurn(coveringStop(live, item), item);
      if (!claimable(item, options, ledger, at) || !(isToolCall(item) || member) || item.reprocessRequest !== undefined
        || (item.state === 'processing' && Date.parse(item.lease?.leaseExpiresAt) > Date.parse(at))) continue;
      const lease = newLease(options, at), selected = { ...item, lease };
      if (claimAuthorityInvalid(selected, live, at)) continue;
      batch.push({ claim: { id: item.id, project: options.project, originId: options.originId, lease },
        completion: { id: item.id, leaseId: lease.leaseId, prepared: { records: [], unsupported: [] }, key: item.id,
          receipt: { at, generation: effectiveGeneration(selected, ledger, live, at), invocationStarted: false, notSent: member ? 'turn_member' : 'tool_call' }, attemptCount: 0 } });
    }
    // One transaction for the batch: the store's lock is held for one pass, not one per item.
    const settled = batch.length ? privilegedSetAsideCaptures(graph, batch) : 0;
    if (settled) await commit(privilegedSnapshot(graph));
    return { settled, more: batch.length >= SET_ASIDE_BATCH };
  });
}

// Removes the captures whose retention is long over, of every project, and, once the
// store passes three quarters of its ceiling, older read tool calls (retireCaptures, shadowgraph.js).
export async function retireCaptures(options) {
  return fenced(options, async ({ graph, commit }) => {
    const result = privilegedRetireCaptures(graph, { pressed: options.storeBytes > options.maxStoreBytes * 0.75 });
    if (result.retired) await commit(privilegedSnapshot(graph));
    return result;
  });
}

export async function commitCapture(options, claim, response) {
  const model = modelOf(options);
  return fenced(options, async ({ graph, ledger, at, commit }) => {
    const live = privilegedLiveSnapshot(graph), item = live.records.find(value => value.kind === 'capture' && value.id === claim.id);
    const settle = async reason => {
      const result = privilegedSettleExtraction(graph, { id: claim.id, leaseId: claim.leaseId, reason, attemptCount: options.attemptCount, blockedReason: response?.blockedReason });
      await commit(privilegedSnapshot(graph)); return result;
    };
    if (!item || !owns(item, options) || item.state !== 'processing' || item.cancelRequested || item.lease?.leaseId !== claim.leaseId
      || item.erasureToken !== claim.token || ['leaseId', 'ownerId', 'ownerBootId', 'leaseExpiresAt', 'accessId'].some(key => item.lease[key] !== claim.lease?.[key])
      || Date.parse(item.lease.leaseExpiresAt) <= Date.parse(at) || captureRawExpired(item, ledger?.retentionOverrides ?? [], at)
      || claimAuthorityInvalid(item, live, at) || effectiveGeneration(item, ledger, live, at) !== claim.generation
      || digest(sourceOf(live, item, options)?.text ?? '') !== claim.rawHash || typeof raw(live, item) !== 'string') return settle('superseded_result');
    if (response?.status !== 'success') return settle(response?.status === 'worker_blocked' ? 'worker_blocked' : response?.status === 'schema_invalid' ? 'schema_invalid' : response?.status === 'blocked' ? (response.blockedReason === 'provider_refusal' ? 'provider_refusal' : 'executor_blocked') : 'executor_failed');
    if (response.receipt?.invocationStarted !== true || response.receipt.model !== model || claim.model !== model
      || (options.provider === 'codex' && (response.receipt.provider !== 'codex' || !sameExtractionBinding(item.observation?.extractionBinding, options.extractionBinding)))) return settle('executor_failed');
    let prepared;
    const source = sourceOf(live, item, options);
    try { prepared = prepareExtraction(item, source.text, response.value, { ...options, correctionCandidates: claim.correctionCandidates ?? [], turn: claim.turn && source.turn }); }
    catch (error) { if (error.code !== 'extraction_schema_invalid') throw error; return settle('schema_invalid'); }
    const versions = claim.turn ? [TURN_PROMPT_VERSION, TURN_OUTPUT_SCHEMA_VERSION] : [promptVersion(options), schemaVersion(options)];
    const key = digest(JSON.stringify([item.id, claim.generation, ...versions, model]));
    // A receipt contains declared method/configuration and numeric usage only.
    const receipt = { promptVersion: versions[0], schemaVersion: versions[1], model,
      ...(options.provider === 'codex' ? { provider: 'codex' } : {}),
      ...(claim.turn ? { turnMembers: source.turn.memberRefs } : {}),
      at, generation: claim.generation, invocationStarted: response.receipt?.invocationStarted === true,
      usage: Object.fromEntries(Object.entries(response.receipt?.usage ?? {}).filter(([name, value]) => ['inputTokens', 'outputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens'].includes(name) && Number.isSafeInteger(value) && value >= 0)) };
    let result;
    try { result = privilegedCompleteExtraction(graph, { id: item.id, leaseId: claim.leaseId, prepared, key, receipt, attemptCount: options.attemptCount, journalCeiling: options.journalCeiling }); }
    catch (error) { if (error.code !== 'session_journal') throw error; response = { blockedReason: 'session_journal' }; return settle('worker_blocked'); }
    await commit(privilegedSnapshot(graph));
    return result;
  });
}

export async function runExtractionItem(options) {
  const claim = await claimCapture(options); if (claim.status !== 'claimed') return claim;
  let response;
  try { response = await options.executor.invoke(extractionRequest(claim.item, claim.text, options, claim)); }
  catch { response = { status: 'failed' }; }
  return commitCapture(options, claim, response);
}

async function claimIsCurrent(options, claim) {
  return fenced(options, ({ graph, ledger, at }) => {
    const live = privilegedLiveSnapshot(graph), item = live.records.find(value => value.id === claim.id && value.kind === 'capture');
    return Boolean(item && owns(item, options) && item.state === 'processing' && !item.cancelRequested && item.erasureToken === claim.token
      && ['leaseId', 'ownerId', 'ownerBootId', 'leaseExpiresAt', 'accessId'].every(key => item.lease?.[key] === claim.lease[key])
      && Date.parse(item.lease.leaseExpiresAt) > Date.parse(at) && !claimAuthorityInvalid(item, live, at)
      && !captureRawExpired(item, ledger?.retentionOverrides ?? [], at) && effectiveGeneration(item, ledger, live, at) === claim.generation
      && typeof raw(live, item) === 'string' && digest(sourceOf(live, item, options)?.text ?? '') === claim.rawHash);
  });
}

async function recordWorkerStatus(options, reason) {
  return fenced(options, async ({ graph, commit }) => {
    if (!privilegedExtractionStatus(graph, { project: options.project, originId: options.originId, reason })) return false;
    await commit(privilegedSnapshot(graph)); return true;
  });
}

// A block's cleanup (release the claim, record the worker status) is bounded at
// one second. CLEANUP_BOUND_FOR_TESTS is a test-only seam for that bound: no
// production caller sets it, and a symbol key cannot arrive from a command line,
// a request, an environment variable, a workspace or a stored setting, so every
// production drain keeps one second (owner decision, PR #12).
const CLEANUP_BOUND_MS = 1000;
const BUDGET_STOPS = Object.freeze(['drain_items', 'drain_calls', 'window_calls', 'drain_time']);
export const CLEANUP_BOUND_FOR_TESTS = Symbol('extraction cleanup bound (tests only)');

// Capture hooks hold the store for a moment on every tool call. A drain step
// that meets one waits its turn instead of ending the drain: on 2026-12-12 a
// one-second lock wait that ran out right after a claim ended the drain with
// the claim still held, so its session's turn waited for the whole lease, and
// a trigger's drain ended before doing anything. The lock is taken before a
// step reads anything, so a step that timed out did nothing and is tried again;
// each try waits the lock bound again, and the drain's signal ends the tries.
const STORE_TRIES = 30;
async function whenStoreFree(step, signal) {
  for (let tries = 1; ; tries += 1) {
    try { return await step(); }
    catch (error) { if (error?.code !== 'storage_lock_timeout' || tries >= STORE_TRIES || signal.aborted) throw error; }
  }
}

// Internal bounded drain. PR41 supplies activation/deactivation checks and the
// production trigger; synthetic callers here never imply real-host approval.
export async function runExtractionDrain(options) {
  const cleanupMs = Number.isSafeInteger(options[CLEANUP_BOUND_FOR_TESTS]) && options[CLEANUP_BOUND_FOR_TESTS] > 0 ? options[CLEANUP_BOUND_FOR_TESTS] : CLEANUP_BOUND_MS;
  const controller = new AbortController(), budgets = options.budgets ?? FROZEN_WORKER_BUDGETS;
  const stop = () => controller.abort(); options.signal?.addEventListener('abort', stop, { once: true });
  if (options.signal?.aborted) stop();
  const timer = setTimeout(stop, Number.isSafeInteger(budgets.wallMs) && budgets.wallMs > 0 ? Math.min(budgets.wallMs, FROZEN_WORKER_BUDGETS.wallMs) : 1);
  const signal = controller.signal;
  const scopes = options.scopes ?? [{ project: options.project, originId: options.originId }];
  let scopeIndex = 0;
  const selectScope = () => { const scope = scopes[scopeIndex]; options = { ...options, project: scope?.project, originId: scope?.originId }; };
  selectScope();
  // held: a refusal not yet committed, so a block before its commit still settles it on its item.
  // overCeiling: a session over its ceiling was passed over in this scope (any: in this drain).
  // setAsideMore: a scope had more tool calls than one batch, so the caller may run another round.
  let completed = 0, claimed = null, attempts = 0, cleanupFailed = null, held = null, refusedInScope = false;
  let overCeilingInScope = false, overCeilingAny = false, setAsideMore = false;
  const more = () => (setAsideMore ? { setAsideMore } : {});
  const blocked = async reason => {
    reason = workerReason(reason);
    const cleanup = { ...options, guard: undefined, signal: AbortSignal.timeout(cleanupMs), lockTimeoutMs: Math.min(options.lockTimeoutMs ?? 1000, 1000) };
    try {
      if (claimed) {
        const settled = await commitCapture({ ...cleanup, attemptCount: attempts }, claimed, held ?? { status: 'worker_blocked', blockedReason: reason });
        if (settled?.status === 'provider_refusal') refusedInScope = true;
        claimed = null; held = null;
      }
      // A budget stop is ordinary operation; a refusal settled in this scope is the signal worth keeping.
      const shown = refusedInScope && BUDGET_STOPS.includes(reason) ? 'provider_refusal' : reason;
      const storeReceiptWritten = await recordWorkerStatus(cleanup, shown);
      return { status: 'blocked', blockedReason: reason, completed, storeReceiptWritten, ...more() };
    } catch (error) { cleanupFailed = reason; throw error; }
  };
  try {
    if (!Array.isArray(scopes) || scopes.some(scope => !scope || Boolean(scope.project) === Boolean(scope.originId)
      || (scope.project !== undefined && (typeof scope.project !== 'string' || !scope.project.trim()))
      || (scope.originId !== undefined && (typeof scope.originId !== 'string' || !scope.originId.trim())))) refusal('capture_scope_required');
    if (!scopes.length) return { status: 'idle', completed: 0 };
    return await withWorkerBudget({ ...options, now: () => Date.parse(clock(options)), signal }, async budget => {
      // Tool calls are set aside first, in every scope: no model call is made, so
      // neither the hourly window nor a budget stop later in this drain holds them.
      budget.check(); if (options.guard && !await awaitWorkerStep(options.guard, signal)) return blocked('drain_stopped');
      for (const scope of scopes) {
        budget.check();
        if ((await whenStoreFree(() => setAsideToolCalls({ ...options, project: scope.project, originId: scope.originId, signal }), signal)).more) setAsideMore = true;
      }
      for (;;) {
        budget.check(); if (options.guard && !await awaitWorkerStep(options.guard, signal)) return blocked('drain_stopped'); budget.check();
        claimed = await whenStoreFree(() => claimCapture({ ...options, signal, leaseMs: 300000, journalCeiling: budget.budgets.journalEntriesPerSession, beforeClaim: input => budget.admit(input) }), signal);
        if (claimed.status !== 'claimed') {
          if (claimed.passedOver) overCeilingInScope = true;
          claimed = null;
          // A scope that settled a refusal says so, so a provider refusing every item is visible, not a quiet idle;
          // a session passed over at its ceiling is named the same way, after the scope's other work is done.
          const storeReceiptWritten = await whenStoreFree(() => recordWorkerStatus({ ...options, signal }, refusedInScope ? 'provider_refusal' : overCeilingInScope ? 'session_journal' : null), signal);
          overCeilingAny ||= overCeilingInScope;
          if (++scopeIndex < scopes.length) { selectScope(); refusedInScope = false; overCeilingInScope = false; continue; }
          // A session left at its ceiling is ordinary operation, named here and in its scope's status, not a stop.
          return { status: 'idle', completed, storeReceiptWritten, ...(overCeilingAny ? { passedOver: 'session_journal' } : {}), ...more() };
        }
        attempts = 0;
        const correlationToken = `sgcorr_${randomUUID()}`;
        const response = await invokeWithRetry({ request: extractionRequest(claimed.item, claimed.text, options, claimed), signal, sleep: options.sleep,
          reserve: () => budget.reserve(), invoke: async request => {
            budget.check();
            if (options.guard && !await awaitWorkerStep(options.guard, signal) || !await whenStoreFree(() => claimIsCurrent({ ...options, signal }, claimed), signal)) return { status: 'blocked', blockedReason: 'drain_stopped' };
            budget.check();
            const identity = { invocationId: randomUUID(), correlationToken, leaseId: claimed.leaseId, from: clock(options), to: claimed.lease.leaseExpiresAt };
            await registerInvocation(identity, { env: options.env, now: () => Date.parse(clock(options)) });
            budget.check();
            if (options.guard && !await awaitWorkerStep(options.guard, signal)) return { status: 'blocked', blockedReason: 'drain_stopped' };
            budget.check(); attempts += 1;
            return options.executor.extract({ ...request, signal, identity });
          } });
        // A provider refusal belongs to this item, not to the worker: it is settled on the item below
        // (charged once, never claimed again) and the drain goes on to other eligible work.
        if (response.status === 'blocked' && response.blockedReason !== 'provider_refusal') return blocked(response.blockedReason);
        held = response.status === 'blocked' ? response : null;
        budget.check(); if (options.guard && !await awaitWorkerStep(options.guard, signal)) return blocked('drain_stopped'); budget.check();
        const result = await whenStoreFree(() => commitCapture({ ...options, signal, attemptCount: attempts, journalCeiling: budget.budgets.journalEntriesPerSession }, claimed, response), signal);
        claimed = null; held = null;
        if (result.status === 'provider_refusal') refusedInScope = true;
        // Its session passed the ceiling while the item was out (a capture recorded since the claim): the item is
        // back to pending and the next claim passes the session over, so other work goes on.
        if (result.status === 'worker_blocked') overCeilingInScope = true;
        if (result.status === 'committed') completed += 1;
      }
    });
  } catch (error) {
    // A block whose own bounded cleanup failed is not a new block: the
    // cleanup's error (its 1 s bound reads as drain_stopped) neither replaces
    // the reason nor runs the cleanup again. The answer is the one below for
    // a failed cleanup of that reason; a claim it could not release keeps its
    // lease until expiry, as after any failed commit.
    if (cleanupFailed === 'drain_stopped') return { status: 'blocked', blockedReason: 'drain_stopped', completed, storeReceiptWritten: false };
    if (cleanupFailed) return { status: 'unavailable', reason: 'worker_or_store_unavailable', completed, storeReceiptWritten: false };
    if (signal.aborted) {
      try { return await blocked('drain_stopped'); } catch { return { status: 'blocked', blockedReason: 'drain_stopped', completed, storeReceiptWritten: false }; }
    }
    if (['input_bytes', 'session_journal', 'drain_items', 'drain_calls', 'window_calls', 'drain_time', 'drain_stopped', 'worker_usage_unavailable', 'worker_clock_invalid', 'worker_budgets_invalid'].includes(error.code)) {
      try { return await blocked(error.code); } catch { /* failed medium cannot hold a receipt */ }
    }
    return { status: 'unavailable', reason: 'worker_or_store_unavailable', completed, storeReceiptWritten: false };
  } finally { clearTimeout(timer); options.signal?.removeEventListener('abort', stop); }
}
