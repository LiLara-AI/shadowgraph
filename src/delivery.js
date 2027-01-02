// Plan v1.4.4 §18.2-§18.4, §22.7 and §23 F-2/F-4/F-16 (PR-30; programme plan
// revision 6 §3.4, VAR-11): host delivery. `shadowgraph deliver` reads the
// hook's JSON on stdin and writes one `hookSpecificOutput.additionalContext`
// line on stdout: the store's relevant experience, head first, within 8 000
// bytes, redacted before it reaches stdout and framed as data. It is strictly
// write-free: the store is read as it is, whatever its schema version, with no
// save, lock, stamp, migration or runtime-miss persistence, so a hook can never
// change what it reads. It never exits non-zero, never writes to stderr and
// never emits a field that could block or steer the host (§18.4, PC-15).
import { lstat, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { readExtractionAvailability } from './internal/extraction-availability.js';
import { RAW_EXPIRED, RAW_RETENTION_DAYS } from './internal/capture-retention.js';
import { extractionSupersession } from './internal/extraction-supersession.js';
import { activeCapture, promptRole, storeRepository, userWords } from './capture-hook.js';
import { spoolDirectory, spoolStatus } from './internal/capture-spool.js';
import { createShadowGraph, MAX_PAGE_LIMIT, SCHEMA_VERSION } from './shadowgraph.js';
import { MODEL_PROPOSED, show, t1Line } from './compact-tier.js';
import { accessContext, discoverWorkspace } from './internal/access-transport.js';
import { DELIVERY_CAP_BYTES, DELIVERY_FRAME, deliveryEndLine } from './internal/delivery-marker.js';
import { attachDeletionView, DELETION_PENDING_UNSUPPORTED, DELETION_VIEW, readUnfenced } from './internal/deletion-knowledge.js';
import { fenceLockPath } from './revision-store.js';
import { flaggedText, jsonLiterals, redactText, redactValue } from './internal/redaction.js';
import { captureNotes } from './internal/capture-notes.js';
import { repeatsRecord, statementKey, statementText } from './internal/transcript.js';

export { DELIVERY_CAP_BYTES, DELIVERY_FRAME, redactText, redactValue };
const PROCESSING = 'processing: {"capture":"not_active","extraction":"not_active"}';
// With capture active, or capture state in the store, the line says so and
// carries the scope's capture status (plan v1.4.4 §24.1, M-9; PR-36b); without
// either it is the constant it always was.
const processingLine = (processing, redact = redactValue) => (processing === undefined ? PROCESSING : `processing: ${show(redact(processing))}`);
const SERVED_EVENTS = new Set(['SessionStart', 'UserPromptSubmit']);
const HOOK_INPUT_LIMIT_BYTES = 1024 * 1024;
const HOOK_INPUT_WAIT_MS = 3000;
const GIT_TIMEOUT_MS = 3000;
// Below this, no item line can fit; the rest are not redacted or scanned. Past
// this many, no further item is examined: a few thousand bytes hold far fewer.
const SMALLEST_ITEM_BYTES = 64;
const MOST_ITEMS_EXAMINED = 200;
const bytes = (text) => Buffer.byteLength(text, 'utf8');

function flagged(line, item) {
  if (flaggedText(line)) return true;
  const strings = [];
  const collect = (value) => {
    if (typeof value === 'string') strings.push(value);
    else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) { strings.push(key); collect(entry); }
  };
  collect(item);
  return strings.some((value) => flaggedText(value) || jsonLiterals(value).some((literal) => {
    try { return flaggedText(JSON.parse(literal)); } catch { return false; }
  }));
}

// The closing self-check line: the byte count of everything before it. A
// verification aid, not runtime truncation detection (§18.2).
function framed(lines) {
  const body = `${lines.join('\n')}\n`;
  return `${body}${deliveryEndLine(bytes(body))}`;
}

// §18.2 order: the head (scope, request state, completeness, limitation), the
// processing block, the items in order, then the expansion pointer. Every line
// is JSON with line and paragraph separators, C1 and bidirectional controls
// escaped, so no delivered text can start a line of its own (AC-043). Items
// are taken in order while they fit; one that does not is left out whole and
// the next is tried, and the head counts every one left out (§23 F-4). The
// part of the expansion handle every line shares is said once, in the pointer:
// a line's whole handle is its own `expansion` with the pointer's `handle`.
const sharedHandle = (expansions) => {
  const handles = expansions.filter(Boolean).map(({ recordId, digest, operation, ...shared }) => shared);
  return handles.length > 0 && handles.every((shared) => isDeepStrictEqual(shared, handles[0])) ? handles[0] : null;
};
export function assemblePayload({ head, items, capBytes = DELIVERY_CAP_BYTES, redact = redactValue, processing, handle = sharedHandle(items.map((item) => (item.tier === 'T1' ? item.expansion : null))) }) {
  const total = head.total ?? items.length;
  const brief = (item) => (handle && item.tier === 'T1' && item.expansion ? { ...item, expansion: { recordId: item.expansion.recordId, digest: item.expansion.digest } } : item);
  let withheld = 0;
  let examined = 0;
  const render = (kept) => {
    const delivered = kept.length;
    const shown = { ...head, complete: head.complete === true && delivered === items.length && withheld === 0, delivered, omitted: total - delivered, omittedForSize: examined - delivered - withheld, withheld, notExamined: items.length - examined };
    return framed([
      DELIVERY_FRAME, `head: ${show(redact(shown))}`, processingLine(processing, redact), ...kept,
      `expansion: ${show({ operation: 'shadowgraph_expand', ...(handle ? { handle: redact(Object.fromEntries(Object.entries(handle).filter(([, value]) => value !== null))) } : {}), notDelivered: total - delivered, fullRead: 'shadowgraph_context' })}`
    ]);
  };
  // The room for items: the cap, less the payload without them, less a margin
  // that covers every way the head and the byte count can grow as items are
  // taken (a digit or two, and `complete` turning true).
  // (`notExamined` shrinks as `examined` grows, so it widens nothing.)
  let room = capBytes - bytes(render([])) - 16;
  const kept = [];
  for (const [index, item] of items.entries()) {
    if (room < SMALLEST_ITEM_BYTES || index >= MOST_ITEMS_EXAMINED) break;
    examined += 1;
    const shown = redact(brief(item));
    const line = `item: ${show(shown)}`;
    if (flagged(line, shown)) {
      withheld += 1;
      continue;
    }
    if (bytes(line) + 1 <= room) {
      kept.push(line);
      room -= bytes(line) + 1;
    }
  }
  // Whatever the lines hold together, the checker must pass the whole payload,
  // as delivered and as escaped on stdout: first without the items, and then,
  // if the head itself is the reason, with a head that holds only counts.
  const passes = (text) => !flaggedText(text) && !flaggedText(JSON.stringify(text));
  let text = render(kept);
  if (!passes(text)) {
    withheld += kept.length;
    kept.length = 0;
    text = render(kept);
  }
  const reduced = (code, detail) => framed([DELIVERY_FRAME, `head: ${show({ trigger: head.trigger, store: head.store, complete: false, limitation: { code, detail }, total, delivered: 0, omitted: total })}`, processingLine(processing, redact)]);
  if (!passes(text)) text = reduced('head_withheld', 'The head held something the credential check flags, so it is shortened and no record is delivered.');
  else if (bytes(text) > capBytes) {
    kept.length = 0;
    text = reduced('head_too_large', 'The head alone exceeded the payload cap, so it is shortened and no record is delivered.');
  }
  return { text, delivered: kept.length, omittedForSize: examined - kept.length - withheld, withheld, notExamined: items.length - examined };
}

// §22.7, §23 F-2: a store that is missing, unreadable, in use, newer than this
// build or not readable by this runtime is reported unavailable, never empty
// and complete. This payload has its own reduced shape: no scope was resolved
// and nothing was counted, so its head says why and there is no pointer.
const UNAVAILABLE_DETAIL = {
  not_initialized: 'No ShadowGraph store exists here yet. Nothing was read, and none was created.',
  unreadable: 'The ShadowGraph store could not be read. Nothing was delivered from it.',
  busy: 'Another ShadowGraph process had the store open (its journal or lock was present, or the file changed while it was read). It was not read, so nothing torn or stale is delivered.',
  newer_schema: 'The ShadowGraph store was written by a newer build than this one, which does not read it. Nothing was delivered from it.',
  sqlite_unavailable: 'This runtime cannot read the SQLite store. Nothing was delivered from it.',
  unsupported_storage: 'The configured storage type is not supported. Nothing was read.'
};

function unavailablePayload(trigger, reason, processing) {
  const head = { trigger, store: 'unavailable', reason, complete: false, limitation: { code: 'memory_unavailable', detail: UNAVAILABLE_DETAIL[reason] } };
  return framed([DELIVERY_FRAME, `head: ${show(head)}`, processingLine(processing)]);
}

async function present(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

// Another process at the store: a journal beside the database, or the store's
// own destination fence held. The fence's lock is looked for by its one name,
// beside the store's canonical path, so a read through an alias of the store
// sees a fence held through any spelling (PR-37c design §3.1); SQLite keeps its
// journals beside the name it was given.
const inUse = async (file, lock) => (await present(`${file}-wal`)) || (await present(`${file}-journal`)) || (await present(lock));
const fingerprint = async (file) => { const { size, mtimeMs } = await stat(file); return `${size}:${mtimeMs}`; };

// The store as it is. JSON is read whole; SQLite is opened immutable and
// read-only, so no schema, pragma, sidecar or lock is created. A SQLite store
// another process has open -- a journal or the fence present before or after
// the read, or the file changed while it was read -- is busy rather than read.
// `afterRead` lets a test act between the read and the check that follows it;
// `afterPayloadRead`, between the payload read and the ledger read.
export async function readStoreForDelivery({ file, storage, afterRead, afterPayloadRead }) {
  if (!['json', 'sqlite'].includes(storage)) return { unavailable: 'unsupported_storage' };
  try {
    if (!(await present(file))) return { unavailable: 'not_initialized' };
    // The payload, then the deletion records beside it, which the graph
    // honours; records it cannot honour leave memory unavailable (PR-37a). The
    // per-user registry is never read here. No fence is held, so the ledger
    // read is bracketed by the payload's identity, and a read that keeps
    // losing that race is busy (PR-37c design §8.1, §8.5).
    if (storage === 'json') {
      const payload = await readUnfenced(file, async () => {
        const text = await readFile(file, 'utf8');
        return { text, payload: JSON.parse(text) };
      }, { afterPayloadRead });
      return payload === null ? { unavailable: 'busy' } : { payload };
    }
    const lock = await fenceLockPath(file);
    if (await inUse(file, lock)) return { unavailable: 'busy' };
    let DatabaseSync, exportSqlitePayload;
    try { ({ DatabaseSync } = await import('node:sqlite')); ({ exportSqlitePayload } = await import('./sqlite-storage.js')); }
    catch { return { unavailable: 'sqlite_unavailable' }; }
    const before = await fingerprint(file);
    let database, legacy, payload = null;
    try {
      database = new DatabaseSync(new URL(`${pathToFileURL(file).href}?immutable=1`), { readOnly: true });
      const table = (name) => database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
      // A single-payload store not yet converted to tables: the live store
      // converts it on its next open, and the payload wins, so it is read here.
      legacy = table('shadowgraph_state') ? database.prepare('SELECT payload FROM shadowgraph_state WHERE id = 1').get()?.payload : undefined;
      if (legacy === undefined && table('shadowgraph_entities')) payload = exportSqlitePayload(database, { tolerant: true });
    } finally {
      database?.close();
    }
    await afterPayloadRead?.();
    // The ledger is read before the check below, which is this branch's
    // bracket: a commit after the fingerprint was taken changes the file or
    // leaves a journal or the fence's lock, so a view pairing this payload
    // with a later ledger is never served, and a view error stands only when
    // the check passes (PR-37c design §8.5, re-review NF-6 (c)).
    let viewed = null;
    if (legacy !== undefined || payload !== null) {
      try { viewed = { value: await attachDeletionView(legacy === undefined ? payload : JSON.parse(legacy), file) }; }
      catch (error) { viewed = { error }; }
    }
    await afterRead?.();
    if ((await inUse(file, lock)) || (await fingerprint(file)) !== before) return { unavailable: 'busy' };
    if (viewed === null) return { unavailable: (await stat(file)).size === 0 ? 'not_initialized' : 'unreadable' };
    if (viewed.error) throw viewed.error;
    return { payload: viewed.value };
  } catch (error) {
    // A pending deletion record is named, for the capture line (PR-37b).
    return { unavailable: 'unreadable', ...(error?.code === DELETION_PENDING_UNSUPPORTED ? { pending: true } : {}) };
  }
}

// The per-user activation record (plan §26; programme plan revision 6 §5):
// `<SHADOWGRAPH_HOME, or ~/.shadowgraph>/activation.json`, written by
// `shadowgraph activate` (src/activation.js). A relative root is never trusted.
export function activationFile(env = process.env) {
  const root = env.SHADOWGRAPH_HOME || join(homedir(), '.shadowgraph');
  return isAbsolute(root) ? join(root, 'activation.json') : null;
}

// The delivery capability, when the record is a regular file saying delivery
// is active and naming the store it pins by absolute path; otherwise null,
// which leaves the hook path inert.
export async function activeDelivery(env = process.env) {
  try {
    const file = activationFile(env);
    if (!file || !(await lstat(file)).isFile()) return null;
    const delivery = JSON.parse(await readFile(file, 'utf8'))?.capabilities?.delivery;
    const pinned = delivery?.state === 'active' && typeof delivery.store?.file === 'string' && isAbsolute(delivery.store.file) && ['json', 'sqlite'].includes(delivery.store.storage);
    return pinned ? delivery : null;
  } catch {
    return null;
  }
}

// The hook's deadline, below the template's 10-second hook timeout (§18.4):
// past it the hook prints nothing and exits 0. SHADOWGRAPH_DELIVERY_DEADLINE_MS
// can only shorten it.
export const DELIVERY_DEADLINE_MS = 5000;
export function deliveryDeadlineMs(env = process.env) {
  const requested = Number(env.SHADOWGRAPH_DELIVERY_DEADLINE_MS);
  return requested > 0 ? Math.min(requested, DELIVERY_DEADLINE_MS) : DELIVERY_DEADLINE_MS;
}

// The hook's input: one JSON object, a leading byte-order mark allowed. Reading
// stops as soon as it parses, at the size limit, or after a short wait, so a
// host that leaves stdin open never holds the hook. Past the limit it resolves
// '' -- or, with `keepPrefix`, the limit's worth of text, which never parses
// and still names its event for the loss marker capture records.
const unmarked = (text) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
export function readHookInput(stream = process.stdin, { limit = HOOK_INPUT_LIMIT_BYTES, waitMs = HOOK_INPUT_WAIT_MS, keepPrefix = false } = {}) {
  if (stream.isTTY) return Promise.resolve('');
  return new Promise((done) => {
    const chunks = [];
    let size = 0, settled = false;
    const finish = (text) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stream.removeAllListeners('data');
      stream.destroy();
      done(unmarked(text));
    };
    const timer = setTimeout(() => finish(Buffer.concat(chunks).toString('utf8')), waitMs);
    stream.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) return finish(keepPrefix ? Buffer.concat([...chunks, chunk]).subarray(0, limit).toString('utf8') : '');
      chunks.push(chunk);
      const text = Buffer.concat(chunks).toString('utf8');
      try { JSON.parse(unmarked(text)); finish(text); } catch {}
    });
    stream.on('end', () => finish(Buffer.concat(chunks).toString('utf8')));
    stream.on('error', () => finish(''));
  });
}

// At SessionStart the read ranks nothing and hands over the working set as full
// records. A decision with its claims and source runs to several kilobytes, so
// the cap held one, the newest, whatever it said. Each is delivered as its line
// instead, with room for a decision's alternatives and source context, and in
// full only where even that line would leave out a decisive part. A prompt's
// read gives a record whose short line drops a decisive part in full too, and
// it gets the same longer line first.
const SESSION_LINE_CEILING = 2048;

// A line is rendered again from the redacted record, so its text never holds
// what redaction removed; its handle stays the read's own, bound to the record
// as stored, so expansion finds the very revision.
const CORRECTED = 'A later message corrects this record (correctedBy); nothing was closed automatically, and the correction is a model interpretation, not verified.';
// The extractor's lines are derived without their notice, which the head's
// `modelProposed` gives once, and each is marked instead.
const mark = (record) => (record.interpretation?.status === 'model_proposed' ? { modelProposed: true } : {});
function itemOf({ tier, line, record, expansion, temporalEvidence, correctedBy }, records, longer = false, room = Infinity) {
  // A record a correction names without closing it says so beside its state.
  const time = { eventTime: temporalEvidence?.eventTime?.state ?? null, currentState: temporalEvidence?.currentState ? { state: temporalEvidence.currentState.state, basis: temporalEvidence.currentState.basis } : null,
    ...(correctedBy ? { correctedBy, corrected: CORRECTED } : {}) };
  if (tier !== 'T1' && longer && expansion) {
    // The read's record holds only the links its scope shows, so the line is
    // derived from it under the read's instant and scope, and kept only where
    // it names the very revision the read's handle does.
    const context = { asOf: expansion.asOf, scope: expansion.scope, derivedAt: expansion.derivedAt, ceiling: SESSION_LINE_CEILING, visible: () => true, notice: false };
    const bound = t1Line(record, context), rendered = t1Line(redactValue(record), context);
    const whole = !bound.decisiveOmitted.length && !rendered.decisiveOmitted.length;
    // A full record the payload can never hold is delivered as this line too,
    // declaring what it leaves out, rather than not at all.
    if (bound.expansion.digest === expansion.digest && (whole || bytes(`item: ${show(redactValue({ tier, record, ...time }))}`) >= room)) {
      const omitted = rendered.decisiveOmitted;
      return { tier: 'T1', ...mark(record), line: rendered.line, claimClass: bound.claimClass, requiresExpansion: bound.requiresExpansion || !whole, ...(omitted.length ? { omitted } : {}), ...time, expansion };
    }
  }
  if (tier !== 'T1') return { tier, record, ...time };
  const full = records.get(line.recordId);
  if (!full) return null;
  // The one link a line renders is shown exactly when the read's own line
  // showed it; a part the redacted line cannot hold is declared, and the line
  // then asks for expansion.
  const rendered = t1Line(redactValue(full), {
    notice: false,
    asOf: line.expansion.asOf, scope: line.expansion.scope, derivedAt: line.expansion.derivedAt,
    visible: (id) => (Array.isArray(line.status?.supersededBy) ? line.status.supersededBy : [line.status?.supersededBy]).includes(id)
  });
  const omitted = rendered.decisiveOmitted;
  return { tier, ...mark(full), line: rendered.line, claimClass: line.claimClass, requiresExpansion: line.requiresExpansion || omitted.length > 0, ...(omitted.length ? { omitted } : {}), ...time, expansion: line.expansion };
}

// No prompt at SessionStart: the working set, newest first within each kind and
// the kinds taken in turn, so neither the oldest decisions nor one kind fill
// the payload.
const recordedAt = (record) => String(record.temporal?.recordedAt ?? record.createdAt ?? record.recordedAt ?? record.observedAt ?? '');
function sessionOrder(items) {
  const byKind = new Map();
  for (const item of items) {
    const kind = item.record?.kind ?? 'fact';
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push(item);
  }
  const queues = [...byKind.values()].map((queue) => queue.sort((left, right) => recordedAt(right.record).localeCompare(recordedAt(left.record))));
  const ordered = [];
  while (queues.some((queue) => queue.length)) for (const queue of queues) if (queue.length) ordered.push(queue.shift());
  return ordered;
}

// At the session start a line that corrects a delivered record follows it
// directly, so the two are read together. A correction delivered as a full
// record keeps its place behind the lines (C3r above). Each item is taken
// once, so records that name each other are still all delivered.
const idOf = (item) => item.expansion?.recordId ?? item.record?.id;
function correctionsAfter(items) {
  const byId = new Map(items.map((item) => [idOf(item), item]));
  const moved = new Set(items.flatMap((item) => (item.correctedBy ?? []).filter((id) => byId.get(id)?.tier === 'T1')));
  const ordered = new Set();
  const take = (item) => {
    if (ordered.has(item)) return;
    ordered.add(item);
    for (const id of item.correctedBy ?? []) if (moved.has(id)) take(byId.get(id));
  };
  for (const item of items) if (!moved.has(idOf(item))) take(item);
  for (const item of items) take(item);
  return [...ordered];
}

// What a record says, with the subject and the reason it says it for: two
// records may share a choice ("PostgreSQL") and nothing else.
function saying(record, reason = reasonOf(record)) {
  const said = record?.kind === 'attempt' ? record.solution : record?.chosen ?? record?.text;
  if (typeof said !== 'string') return null;
  return [record.title === said ? '' : record.title, record.task, said, record.result, reason].filter((part) => typeof part === 'string').join(' ');
}
const reasonOf = (record) => record?.interpretation?.statedReason ?? record?.reason;
const wordsOf = (text) => new Set(statementText(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
// Whether a newer record says an older one again, by its words alone: the same
// statement, or nearly every word of it in a statement of like length. Nothing
// is sent or stored, so records no model may read again are covered too. Two
// records alike but for a name or a number pass for one; that only costs the
// older one its place, and not when the prompt names what it alone says.
// shortcut: other words or another language are not seen here; the turn reader marks those when it stores them.
// A record of more words than the most is not compared: the hook has seconds.
const SAID_AGAIN = 0.65, SAID_AGAIN_WORDS = 6, SAID_AGAIN_MOST = 400;
function mostlyIn(words, others, asked) {
  let spare = words.size * (1 - SAID_AGAIN);
  for (const word of words) if (!others.has(word) && (asked.has(word) || (spare -= 1) < 0)) return false;
  return true;
}
function saidAgain(older, newer, asked) {
  if (older.key === newer.key || older.key === newer.bare) return true;
  const size = older.words.size;
  if (size < SAID_AGAIN_WORDS || size > SAID_AGAIN_MOST || newer.words.size > 3 * size || newer.words.size < size * SAID_AGAIN) return false;
  // The same step that failed for another reason is another lesson.
  return mostlyIn(older.words, newer.words, asked) && mostlyIn(older.why, newer.words, asked);
}

// A record that only repeats another one delivered with it says nothing new, so
// it takes room only when everything else has had its turn. A repeat that gives
// the reason its original lacks is no mere repeat. Of two nobody marked, the
// older goes last: the newer one may say that it no longer holds.
function repeatsLast(items, records, prompt) {
  const explained = (id) => Boolean(reasonOf(records.get(id))) || (records.get(id)?.alternatives ?? []).length > 0;
  const listed = new Set(items.map(idOf));
  const repeat = (item) => { const record = records.get(idOf(item)); return (record?.memoryDependencies ?? []).some((id) => listed.has(id) && repeatsRecord(record, records.get(id)) && (explained(id) || !explained(record.id))); };
  const first = items.filter((item) => !repeat(item)), asked = wordsOf(prompt);
  const told = first.slice(0, MOST_ITEMS_EXAMINED).flatMap((item) => {
    const record = records.get(idOf(item)), said = saying(record);
    return said === null || item.correctedBy?.length ? [] : [{ item, record, at: Date.parse(recordedAt(record)), key: statementKey(said), bare: statementKey(saying(record, null)), words: wordsOf(said), why: wordsOf(String(reasonOf(record) ?? '')) }];
  });
  // One that is over replaces nothing: what it says may still hold in the other.
  const standing = told.filter(({ item }) => !item.currentState || item.currentState.state === 'current');
  const old = new Set(told.filter((older) => standing.some((newer) => newer.at > older.at && newer.record.project === older.record.project
    && (newer.record.kind === 'attempt') === (older.record.kind === 'attempt') && newer.record.resultClass === older.record.resultClass
    && (explained(newer.record.id) || !explained(older.record.id)) && saidAgain(older, newer, asked))).map(({ item }) => item));
  return [...first.filter((item) => !old.has(item)), ...items.filter(repeat), ...first.filter((item) => old.has(item))];
}

const PROJECT_UNRESOLVED = { code: 'project_unresolved', detail: 'No project was resolved for this workspace, so no project memory was searched.' };
// A session start with no record says why, where the capture status shows it,
// and what changes it; otherwise its own limitation stands. Extraction is
// named only for a project that has captured items: a store with nothing
// captured, or holding only what a session start never carries, has another reason.
function emptyReason(capturing, extracting, status) {
  const held = ['pending', 'processing', 'failed', 'blocked', 'expired', 'priorSetup'].reduce((sum, name) => sum + (status?.[name] ?? 0), 0);
  if (capturing && !extracting && held) {
    const expired = status?.expired ? ` (${status.expired} captured item${status.expired === 1 ? ' has' : 's have'} already expired unread)` : '';
    return { code: 'extraction_not_active', detail: `No memory is delivered because capture is on but extraction is not: captured work is never turned into records${expired}, and its raw text expires after the retention period (${RAW_RETENTION_DAYS} days by default); turn extraction on with \`shadowgraph activate extraction\` (docs/claude-code-integration.md).` };
  }
  const waiting = (status?.pending ?? 0) + (status?.processing ?? 0);
  if (extracting && waiting) return { code: 'extraction_pending', detail: `No memory is delivered yet because ${waiting} captured item${waiting === 1 ? ' of this project is' : 's of this project are'} not yet processed by extraction; the worker runs after each session's Stop, and \`shadowgraph extract --status\` shows the queue.` };
  return null;
}
// The read says in words what the `processing:` line below the head says in
// counts and codes; the room goes to records instead.
function withoutCaptureNotes(limitation, capture) {
  const notes = captureNotes(capture);
  if (!limitation || notes.length === 0) return limitation;
  return { ...limitation, detail: [notes.reduce((detail, note) => detail.replace(note, ''), limitation.detail).replace(/ {2,}/gu, ' ').trim(), 'What capture has not read or has missed is in `processing`.'].filter(Boolean).join(' ') };
}
const NOT_ASSESSED = { code: 'relevance_not_assessed', detail: `No prompt has been given yet, so relevance was not assessed: the working set follows, newest first and mixed by kind among its first ${MAX_PAGE_LIMIT} records (current decisions, failed and reusable attempts, then stale facts, a correction after the record it corrects, and a repeat of another listed record last), as far as the payload cap allows. The semantic signal is unavailable on this path.` };

// SessionStart delivers the working set, the read's declared fallback when no
// signal can establish relevance (G-5 §9), and says what state memory is in:
// available, unavailable, or unresolved for this workspace. UserPromptSubmit
// ranks the prompt and delivers only what is relevant; otherwise it delivers
// nothing, the state having been said at the session's start (§18.4: degraded
// status is data, not a repeated alert; PC-09: no history dump).
//
// With `--hook` the capability must be active, and the store it pins is the
// one read, whatever SHADOWGRAPH_FILE or the workspace holds; a workspace
// binding then selects a project only when that store has recorded it too, so
// files a cloned repository ships choose nothing (FND-P5-07). Nothing is
// printed once the deadline has passed.
export async function runDeliver({ args = [], readInput = () => '', file, storage = 'json', env = process.env, deadline = Infinity, write }) {
  let trigger = null, emitted = false, quiet;
  const emit = (text) => {
    if (Date.now() >= deadline) return;
    emitted = true;
    write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: trigger, additionalContext: text } })}\n`);
  };
  try {
    const pinned = args.includes('--hook') ? await activeDelivery(env) : null;
    if (args.includes('--hook') && !pinned) return;
    // Whether capture is on comes from the activation record, not the store,
    // and only on the hook path, for the store it pins: capture is said to be
    // active only when it writes the store delivered here.
    const capture = pinned ? await activeCapture(env) : null;
    const capturing = Boolean(capture) && capture.store.file === pinned.store.file && capture.store.storage === pinned.store.storage;
    // Capture on but unable to write its store says so, and why (PR-37b): a
    // store inside a repository, never written there (§21.3), or one the hook
    // cannot load. Found without any write.
    let refusal = capturing ? await storeRepository(capture.store.file).then((repository) => (repository ? 'store_inside_repository' : null), () => 'store_inside_repository') : null;
    const captureState = () => (refusal ? { capture: 'unavailable', reason: refusal } : { capture: 'active' });
    quiet = capturing ? { ...captureState(), extraction: 'not_active' } : undefined;
    let event;
    try { event = JSON.parse(unmarked(await readInput())); } catch { return; }
    if (!SERVED_EVENTS.has(event?.hook_event_name)) return;
    trigger = event.hook_event_name;
    const session = trigger === 'SessionStart';
    const prompt = session ? '' : typeof event.prompt === 'string' ? userWords(event.prompt) : '';
    // The host's own message arriving as a prompt (a subagent's report, a
    // notification) is not the user asking: it gets no second delivery.
    if (!session && (!prompt.trim() || promptRole(prompt) !== 'user')) return;
    const read = await readStoreForDelivery(pinned ? pinned.store : { file, storage });
    const unavailable = read.unavailable ?? (read.payload?.schemaVersion > SCHEMA_VERSION ? 'newer_schema' : null);
    const cannotLoad = (reason) => {
      if (!capturing || refusal) return;
      refusal = reason;
      quiet = { ...captureState(), extraction: 'not_active' };
    };
    if (unavailable === 'newer_schema') cannotLoad('newer_schema');
    else if (unavailable === 'unreadable') cannotLoad(read.pending ? 'deletion_pending' : 'store_unreadable');
    // A restore record the read could serve still stops the hook writing, so
    // the line says so while memory is served (PR-37c design §8.5).
    else if (!unavailable && read.payload?.[DELETION_VIEW]?.pending) cannotLoad('deletion_pending');
    if (unavailable) return session ? emit(unavailablePayload(trigger, unavailable, quiet)) : undefined;
    const extractionAvailability = await readExtractionAvailability(pinned ? pinned.store : { file, storage });
    const graph = createShadowGraph({ extractionAvailable: extractionAvailability });
    try { graph.importData(read.payload); }
    catch {
      cannotLoad('store_unreadable');
      return session ? emit(unavailablePayload(trigger, 'unreadable', quiet)) : undefined;
    }
    const workspace = await discoverWorkspace(process.cwd(), { timeout: GIT_TIMEOUT_MS });
    // At SessionStart the whole working set, up to the largest page, is read,
    // so the order below chooses among all of it.
    const own = accessContext(graph, { query: prompt, compact: true, ...(session ? { limit: MAX_PAGE_LIMIT } : {}) }, 'cli', workspace, { confirmedByStore: Boolean(pinned) });
    // The owner's sharing grant (activation.js changeDeliverySharing): the
    // shared projects' memory is read from any project the store has bound, as
    // on the Codex route; from no project at all, nothing is shared. The kernel
    // reads the project alone once the grant is revoked or expired.
    const sharing = pinned?.sharing;
    const shares = typeof sharing?.accessId === 'string' && sharing.accessId && Boolean(own.binding?.project);
    const input = shares ? { ...own, accessId: sharing.accessId } : own;
    const relevant = graph.context(input).relevant;
    const unresolved = relevant.scope.requestState !== 'project_selected';
    if (!session && (unresolved || !relevant.relevance.established)) return;
    // The records behind the lines, in this scope and as a read shows them,
    // looked up by id.
    const exported = session ? null : graph.exportData(input);
    const canonical = new Map(exported ? [...exported.records, ...exported.facts].map((record) => [record.id, record]) : []);
    const records = new Map([...canonical].map(([id, record]) => [id, extractionSupersession(record, canonical, exported.relations)]));
    const head = {
      trigger, store: 'available', scope: relevant.scope, complete: relevant.complete,
      limitation: unresolved ? PROJECT_UNRESOLVED : session ? (relevant.total === 0 && !relevant.quarantined && emptyReason(capturing && !refusal, extractionAvailability.active, relevant.capture)) || NOT_ASSESSED : withoutCaptureNotes(relevant.limitation, relevant.capture) ?? null,
      // What deletion records withhold from this scope as possibly purged,
      // counted as every read counts it (PR-37c design §9.3): the session
      // start's own limitation leaves the read's detail out, never the count.
      ...(relevant.quarantined ? { quarantined: relevant.quarantined } : {}),
      relevance: session ? 'not_assessed' : 'established',
      ...(relevant.items.some((item) => (item.record ?? records.get(item.line?.recordId))?.interpretation?.status === 'model_proposed') ? { modelProposed: MODEL_PROPOSED } : {}),
      total: relevant.total, hasMore: relevant.hasMore, limitSource: relevant.limitSource, byKind: relevant.byKind,
      temporal: { eventTimeUnknown: relevant.temporal.eventTimeUnknown, recordingOrderOnly: relevant.temporal.recordingOrderOnly },
      // The host version recorded at activation; one other than the verified
      // version is said to be unverified (§18.1, F-23).
      ...(pinned?.host ? { host: pinned.host } : {})
    };
    // The status in brief, bounded whatever the store holds: counts, and the
    // names of the limits and gaps the reads declare.
    const status = relevant.capture;
    // Hook input the store has not taken yet, and input that was lost: counted
    // from the spool's file names alone (src/internal/capture-spool.js).
    const spool = capturing ? await spoolStatus(spoolDirectory(activationFile(env))) : null;
    const spoolGaps = spool ? [...(spool.pending ? ['capture_input_waiting'] : []), ...(spool.dropped ? ['capture_input_dropped'] : []), ...(spool.droppedSaturated ? ['capture_drop_accounting_saturated'] : []), ...(spool.unreadable ? ['capture_spool_unreadable'] : [])] : [];
    const processing = capturing || status ? {
      ...(capturing ? captureState() : { capture: 'not_active' }), extraction: extractionAvailability.active ? 'active' : 'not_active',
      ...(status ? { pending: status.pending, processing: status.processing, failed: status.failed, blocked: status.blocked, oldestPendingAt: status.oldestPendingAt, ...(status.priorSetup ? { priorSetup: status.priorSetup } : {}), extractionAvailable: status.extractionAvailable, ...(status.workerErrors ? { workerErrors: status.workerErrors.map(entry => entry.reason) } : {}), limited: status.limited.map((entry) => entry.limit), ...(status.gaps.some((entry) => entry.reason === RAW_EXPIRED && entry.sessions > 0) ? { transcriptsBlocked: true } : {}), gaps: [...new Set([...status.gaps.map((entry) => entry.reason), ...spoolGaps])] } : {}),
      ...(!status && spoolGaps.length ? { gaps: spoolGaps } : {}),
      ...(spool && (spool.pending || spool.dropped) ? { inputWaiting: spool.pending, oldestInputAt: spool.oldestAt, inputDropped: spool.dropped, ...(spool.droppedSaturated ? { inputDroppedSaturated: true } : {}) } : {})
    } : undefined;
    // The room one item has alone, as assemblePayload measures it, less the
    // few bytes its head grows by once there are items to count.
    const room = DELIVERY_CAP_BYTES - bytes(assemblePayload({ head, items: [], processing, handle: sharedHandle(relevant.items.map((item) => item.expansion ?? item.line?.expansion)) }).text) - 24;
    // The working set is ordered on the records, then each becomes its line.
    const derived = (session ? sessionOrder(relevant.items) : relevant.items).map((item) => itemOf(item, records, true, room)).filter(Boolean);
    // Lines first, then full records, each in the read's order: a full record
    // of several kilobytes ranked first left no room for the relevant lines
    // behind it (live proof run 2, case C3r).
    const items = repeatsLast([...derived.filter((item) => item.tier === 'T1'), ...derived.filter((item) => item.tier !== 'T1')],
      session ? new Map(relevant.items.map((item) => [item.record?.id, item.record])) : records, prompt);
    emit(assemblePayload({ head, items: session ? correctionsAfter(items) : items, processing }).text);
  } catch {
    // Degraded, never blocking: nothing on stderr and no exit code (§18.4). A
    // session start that failed after the read still says memory is unavailable.
    try { if (trigger === 'SessionStart' && !emitted) emit(unavailablePayload(trigger, 'unreadable', quiet)); } catch {}
  }
}
