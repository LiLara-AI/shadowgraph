// What a scope's capture status (statusOf in src/shadowgraph.js) means for a
// read, in words. Delivery leaves these sentences out of its head: its
// `processing:` line carries the same counts and reasons as codes.
import { RAW_EXPIRED } from './capture-retention.js';
import { PRIOR_SETUP } from './extraction-provenance.js';
import { TRANSCRIPT_GAP_REASONS } from './transcript.js';

// The states an item holds until it is understood (§24.1).
export const UNEXTRACTED_STATES = Object.freeze(['pending', 'processing', 'failed', 'blocked']);
export const captureBacklog = (capture) => (capture ? UNEXTRACTED_STATES.reduce((sum, state) => sum + capture[state], capture.priorSetup ?? 0) : 0);
const reasonsOf = (capture, transcript) => [...new Set((capture?.gaps ?? []).map((entry) => entry.reason)
  .filter((reason) => reason !== RAW_EXPIRED && reason !== PRIOR_SETUP && TRANSCRIPT_GAP_REASONS.includes(reason) === transcript))];
// Whether capture refused or did not read something.
export const captureMissed = (capture) => reasonsOf(capture, false).length + reasonsOf(capture, true).length > 0;

export function captureNotes(capture) {
  const notes = [], backlog = captureBacklog(capture), refused = reasonsOf(capture, false), unread = reasonsOf(capture, true);
  if (backlog) notes.push(`${backlog} captured ${backlog === 1 ? 'item is' : 'items are'} not yet understood in this scope: captured is not stored experience.`);
  if (capture?.priorSetup) notes.push(`${capture.priorSetup} of them ${capture.priorSetup === 1 ? 'was' : 'were'} captured under no or an earlier extraction setup, which the current setup does not extract.`);
  if (capture?.limited.length) notes.push(`Capture is at a limit (${capture.limited.map((entry) => entry.limit).join(', ')}): new material is refused, and nothing accepted is removed.`);
  if (refused.length) notes.push(`Capture refused material (${refused.join(', ')}); what it refused is not here.`);
  if (unread.length) notes.push(`Capture did not read part of a session's transcript (${unread.join(', ')}); what it did not read is not here.`);
  if (capture?.gaps.some((entry) => entry.reason === RAW_EXPIRED)) notes.push('Capture raw has reached its retention deadline and is unavailable for re-extraction.');
  if (capture?.gaps.some((entry) => entry.reason === RAW_EXPIRED && entry.sessions > 0)) notes.push('Transcript capture remains blocked for affected sessions because expired Stop material cannot safely reconcile delayed transcript copies; direct hook capture can continue.');
  return notes;
}
