// A tool call is captured as evidence, never sent to the model (owner decision
// D2, 2026-11-21): the worker sets it aside by code (extraction-worker.js).
export const isToolCall = item => ['PostToolUse', 'PostToolUseFailure'].includes(item?.source?.event);
// What one captured session has cost against its ceiling: each conversation
// capture (a creation entry of that origin and session whose item is
// not a tool call; owner decision D3, 2026-11-21) counts as many times as it
// has been sent to the model, so an item sent again and again still uses the
// session up, and the item about to be sent counts once. A turn's member that
// its Stop carried to the model is never sent itself and costs nothing.
// Tool calls and derived records do not count. Read from the
// journal: no counter in a payload that carries its journal grants more calls.
// Only the last day's sends count: over its whole life, a session worked in for
// days reached the ceiling and was never learned from again. What extraction
// costs in all is bounded by the hourly ceiling of calls.
const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;
const recorded = type => type === 'capture.recorded';
export function sessionConversationCaptures(journal, item, at) {
  const sent = new Map(), earlier = new Map(), since = Date.parse(at) - SESSION_WINDOW_MS;
  for (const { type, payload } of journal) {
    if (payload?.kind !== 'capture' || payload.originId !== item.originId || payload.source?.sessionId !== item.source.sessionId || isToolCall(payload)) continue;
    if (recorded(type)) sent.set(payload.id, sent.get(payload.id) ?? 0);
    else if (sent.has(payload.id) && Number.isSafeInteger(payload.attempts)) {
      sent.set(payload.id, Math.max(sent.get(payload.id), payload.attempts));
      if (Date.parse(payload.updatedAt) <= since) earlier.set(payload.id, sent.get(payload.id));
    }
  }
  return [...sent].reduce((sum, [id, count]) => sum + Math.max(count - (earlier.get(id) ?? 0), id === item.id ? 1 : 0), 0);
}
// A turn: what one Stop closes, read as one source, so the model sees what was
// asked, what was tried and how each tool call ended, and what was reported
// (owner goal 2026-12-11: learn from failures and successes, and why). The
// members are this origin and session's captures after the previous Stop and
// that Stop's own transcript text, through this Stop and its transcript text
// (the cursor records a turn's mid-turn text in the Stop's commit, after it).
const ordered = (live, item) => {
  const seq = new Map();
  for (const entry of live.journal ?? []) if (recorded(entry.type) && !seq.has(entry.entityId)) seq.set(entry.entityId, entry.seq);
  return live.records.filter(value => value.kind === 'capture' && value.originId === item.originId && value.source?.sessionId === item.source?.sessionId
    && Number.isSafeInteger(seq.get(value.id))).sort((a, b) => seq.get(a.id) - seq.get(b.id));
};
const event = item => item.source?.event;
export function turnMembers(live, stop) {
  if (event(stop) !== 'Stop') return null;
  const session = ordered(live, stop), at = session.findIndex(value => value.id === stop.id);
  if (at < 0) return null;
  let start = at;
  while (start > 0 && event(session[start - 1]) !== 'Stop') start -= 1;
  if (start > 0) while (start < at && event(session[start]) === 'Transcript') start += 1;
  let end = at + 1;
  while (end < session.length && event(session[end]) === 'Transcript') end += 1;
  return session.slice(start, end);
}
// The Stop whose turn holds this item, or null while its turn is still open.
export function coveringStop(live, item) {
  const session = ordered(live, item), at = session.findIndex(value => value.id === item.id);
  if (at < 0) return null;
  if (event(item) === 'Transcript') for (let back = at - 1; back >= 0 && ['Transcript', 'Stop'].includes(event(session[back])); back -= 1) if (event(session[back]) === 'Stop') return session[back];
  return session.slice(at).find(value => event(value) === 'Stop') ?? null;
}

// The turn as one text. Tool calls are condensed to one numbered line: what was
// run, and, for a failure, the start of its error; their output stays in their
// own captures. Every line is labelled, so equal commands stay distinct quotes.
// The bound is bytes as the turn sits in the prompt (UTF-8, JSON-escaped), under
// the worker's 64 KiB input budget: an item that cannot be admitted would stall the queue.
export const TURN_TEXT_MAX = 32000;
export const turnBytes = text => Buffer.byteLength(JSON.stringify(text));
const TOOL_INPUT_MAX = 240, TOOL_ERROR_MAX = 400, TOOLS_KEPT_AT_ENDS = 6;
const flat = (text, max) => { const one = text.replace(/\s+/gu, ' ').trim(); return one.length > max ? `${one.slice(0, max - 3)}...` : one; };
function toolLine(text, number, failed) {
  const lines = text.split('\n'), name = (lines[0] ?? '').replace(/^tool: /u, '');
  const outcomeAt = lines.findIndex((line, index) => index > 0 && /^(?:response|error)(?:[.:[]|$)/u.test(line));
  const input = flat(lines.slice(1, outcomeAt < 0 ? undefined : outcomeAt).join(' ').replace(/(?:^| )input[.\w[\]]*:/gu, ' '), TOOL_INPUT_MAX);
  const errorAt = lines.findIndex(line => /^error:/u.test(line));
  const error = failed && errorAt >= 0 ? flat(lines.slice(errorAt).join(' ').replace(/^error:/u, ''), TOOL_ERROR_MAX) : '';
  return `[tool ${number}] ${name} ${failed ? 'FAILED' : 'ok'}: ${input}${error ? ` -- error: ${error}` : ''}`;
}
// members: the turn's captures, each with its prepared text (extractionText of its raw). Null when it does not fit.
export function turnText(members) {
  const asked = [], tools = [], said = [], reported = [];
  let number = 0;
  for (const { item, text } of members) {
    if (typeof text !== 'string' || !text.trim()) continue;
    if (isToolCall(item)) tools.push({ line: toolLine(text, number += 1, event(item) === 'PostToolUseFailure'), failed: event(item) === 'PostToolUseFailure' });
    else if (event(item) === 'UserPromptSubmit') asked.push(`[user asked]\n${text.trim()}`);
    else if (event(item) === 'Stop') reported.push(`[assistant reported at the end of the turn]\n${text.trim()}`);
    else if (!said.includes(text.trim()) && !members.some(other => event(other.item) === 'Stop' && other.text?.trim() === text.trim())) said.push(text.trim());
  }
  const build = shown => [...asked, ...(shown.length ? [`[tool calls, in order]\n${shown.join('\n')}`] : []),
    ...(said.length ? [`[assistant during the turn]\n${said.join('\n\n')}`] : []), ...reported].join('\n\n');
  let shown = tools.map(tool => tool.line), text = build(shown);
  // Too long: successful calls in the middle go first; every failure stays.
  if (turnBytes(text) > TURN_TEXT_MAX && tools.length > 2 * TOOLS_KEPT_AT_ENDS) {
    const middle = tools.slice(TOOLS_KEPT_AT_ENDS, -TOOLS_KEPT_AT_ENDS), hidden = middle.filter(tool => !tool.failed).length;
    shown = [...tools.slice(0, TOOLS_KEPT_AT_ENDS), ...middle.filter(tool => tool.failed), `[${hidden} more tool calls ended ok; not shown]`, ...tools.slice(-TOOLS_KEPT_AT_ENDS)].map(tool => tool.line ?? tool);
    text = build(shown);
  }
  return reported.length && turnBytes(text) <= TURN_TEXT_MAX ? text : null;
}

export const WORKER_REASONS =Object.freeze(['input_bytes', 'session_journal', 'drain_items', 'drain_calls', 'window_calls',
  'drain_time', 'drain_stopped', 'worker_usage_unavailable', 'worker_clock_invalid', 'worker_budgets_invalid', 'executor_blocked', 'unknown_terminal', 'provider_refusal']);
export const workerReason = reason => WORKER_REASONS.includes(reason) ? reason : 'executor_blocked';
