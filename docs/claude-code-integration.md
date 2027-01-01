# Claude Code CLI: automatic experience memory

This guide covers ShadowGraph's native Claude Code hooks on **Windows, Claude Code CLI 2.x (2.1.288 or later)**. After a one-time setup:
- ordinary sessions are captured;
- captured work is extracted into decisions, attempts and memories by a separate, owner-selected Claude model;
- fresh sessions receive that experience at start and with relevant prompts.

Claude Desktop, the interactive TUI's resume flows and other platforms are outside what this guide's evidence covers. See [Support and evidence](#support-and-evidence).

## How it works

| Step | What runs | Notes |
| --- | --- | --- |
| Capture | `capture --hook` on UserPromptSubmit, PostToolUse, PostToolUseFailure, Stop, PreCompact and SessionEnd | Each event is redacted and kept in an owner-only spool before the store is touched (see below). |
| Extraction | Spawned after a prompt, Stop or SessionEnd as a detached one-shot worker; tool calls are kept as evidence and not sent to it | It runs `claude -p` as a **separate executor**, with no tools, MCP servers, hooks, skills or settings, on the model you selected. It never shares the host session's process. |
| Delivery | `deliver --hook` on SessionStart and UserPromptSubmit | SessionStart delivers the project's working set, each record as its line (the full record only when the line would drop a decisive part). A prompt receives what is relevant to it. |
| Sharing | `shadowgraph sharing …` | Project-only by default. |

The host assistant and the extractor are separate roles. The host can be any model you use. The extractor model is chosen once, at activation.

### Durable capture

A hook that meets a busy store (another writer, the extraction worker, a long delivery read) no longer loses the event:
1. The hook redacts the event's material fields and writes the event to `<SHADOWGRAPH_HOME>\capture-spool\` before it asks for the store. A tool's input and response are redacted by the same credential rules the stored text uses. The spool is owner-only and is never written inside a repository, however its path resolves. Each entry also names the store and origin it was kept for.
2. One hook at a time holds the drain. It writes every waiting event oldest first, its own included, so a session's events reach the store in order. A hook that finds the drain taken leaves its event to the drainer, which lists the spool again before it stops.
3. When the store stays busy, the events wait for the next hook. An entry kept for another store or origin (after a re-activation) is never written; it is dropped with a marker.
4. An entry leaves the spool only once the store has decided it: written, already held, refused, or not capturable.
5. Contention never counts as a failure. Other failures count attempts, and an entry is dropped after 8 attempts or 7 days. A content-free marker in `capture-dropped\` records when, why, which event and which session.
6. Delivery reports `capture_input_waiting` (with `inputWaiting` and `oldestInputAt`) and `capture_input_dropped` (with `inputDropped`) in its `processing` line.
7. Host events with identifiers (prompts, tool calls, session end) are written once however often they are replayed. A Stop replayed after a crash between write and removal is marked `possibleDuplicateOf`, not removed.
8. A tool call that touches the spool or the drop markers is ShadowGraph's own traffic and is not captured.

### Extraction on current hosts

Two host profiles exist:
- **Pinned** (2.1.288, and the traced 2.1.292 binary with its host-validation receipt). These run as before, with `claude-opus-5[1m]`.
- **Runtime evidence** (`claude-code-runtime-evidence-v1`). Every other 2.x host from 2.1.288 on runs on this profile, with a model you select explicitly: `claude-haiku-5-5`, `claude-sonnet-5-5` or `claude-opus-5-5`. Every invocation streams the host's own account of the session (`--output-format stream-json --verbose`). The output is used only when:
  - the init event lists no tool but `StructuredOutput`, and no MCP server, slash command, skill or non-builtin plugin;
  - `apiKeySource` is `none`;
  - the model and host version are the ones checked;
  - no hook ran;
  - no tool but `StructuredOutput` was called;
  - every usage entry is `firstParty`.

  Anything else is `runtime_confinement_unverified`, and nothing is recorded. The host may update in place; the executable path, model and account stay bound to the activation.

Managed policy is never bypassed:
- A system `managed-settings` file or folder, or a registry policy, refuses extraction (`managed_policy_present`).
- So does a remote policy cache larger than 5 bytes, unless the pinned 2.1.292 profile applies.
- A cache of at most 5 bytes can hold no setting (at most `{}`), so it is not counted. The host writes such a cache for accounts it reports ineligible for remote managed settings. Only its size is read; the file is never opened.

The runtime-evidence profile runs the quoted recipe with corrections:
- Fields quote the source exactly.
- A statement inside a longer message (an end-of-turn report, a multi-sentence prompt) is kept with the whole message attached. The claim verifier accepts a sentence as a quotation only when it is the whole source, so the checked quotation is the message, and which sentence was selected is the model's interpretation. The record says so: its line opens with `Model-proposed field interpretation, not verified facts` (in a delivery the line is marked `modelProposed` and the head says it once), and asks for expansion when the message does not fit the line. This applies to decisions, attempts and other experience (memories). A memory's selection covers a whole statement: a fragment cut out of a sentence, which could leave out that sentence's own negation, is not kept. A message that holds a question mark is kept the same way, word for word, but its record carries no checked claim, since the verifier does not class such a text as a statement; a question itself is never kept as a record. Messages over 8,192 characters are not kept this way.
- The prompt asks for what a later session needs: decisions, what was tried with its outcome and stated reason, and the conditions or limits that applied. It asks the model to leave out status lines, progress narration, plans not yet carried out and questions.
- A host message that arrives as a prompt is not recorded as the user's words. A subagent's final report (`<agent-message ...>`) is recorded as assistant text, and a host notification with no role. Only a user's own message can be kept whole as a decision or supersede an earlier one. Such a message does not get a second prompt-time delivery either.
- A later user message that explicitly corrects an earlier user decision proposes a correction. The kernel then supersedes the earlier decision and keeps its history. When the earlier decision was kept verbatim as the user's message, the correction is linked to it but not applied: the message may say more than the correction replaces. The message stays current, and every read names the decision that corrects it (`correctedBy`).
- A turn read whole can also make an earlier record untrue, whoever said it: "I moved the queue from SQLite to PostgreSQL" against the stored "I chose SQLite". The reader is offered up to 8 current decisions and 4 current memories of the project that this setup extracted, the closest to the turn and 600 characters long at most, and answers for each one whether the turn changed it, left it true or did not touch it; for a change it quotes the sentence that shows it. The record that holds that sentence, or the sentence itself kept as a memory, is linked with `applied: false`: nothing is closed on the model's reading, the earlier record stays, and every read and delivery says what corrects it. When the correcting record is itself replaced, its replacement takes over the mark; when it is deleted or abandoned, the mark goes. Records stored before an earlier activation are not offered.

### Which sessions are extracted

- A Claude Code CLI session names no account in its hooks. Its material is bound to the extraction activation only when all of these hold:
  - it runs under your default profile, with no `CLAUDE_CONFIG_DIR` or `CLAUDE_CODE_OAUTH_TOKEN`;
  - it has no provider-route variables (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_*`);
  - the CLI's current sign-in, as its `.claude.json` names it, is the account bound at activation. A keyed digest is compared and nothing is kept.

  A session after switching the default login to another account stays unbound. The activation also checks its account with `claude auth status` before every model call.
- A Desktop-hosted session names its account (`CLAUDE_CODE_USER_EMAIL`), and only the bound account's sessions are bound.
- Sessions under another profile are refused before capture. Sessions on their own provider route are captured but stay unbound and are not extracted.

### Budgets and throughput

Extraction makes one model call per capture item, within the frozen worker budgets: 4 items and 4 calls per drain, 12 calls per rolling hour, and a 240 s wall time per worker. A worker that stops at its per-drain limit, or sees a trigger that arrived while it ran, runs another bounded round, so no trigger is lost.

A short coding session produces about 10 items, so roughly one such session per hour is extracted promptly. Under heavier use the queue lags, and the delivery `processing` line shows the backlog (`pending`, `oldestPendingAt`).

## One-time setup

All commands use the pinned runtime's `src\cli.js`. The pinned runtime is installed from a reviewed commit with `node scripts\install-runtime.mjs --commit <sha>`. Outside a scratch location, each command that changes configuration asks you to confirm at a terminal.

```powershell
$rt = "$env:USERPROFILE\.shadowgraph\runtime\<commit>\src\cli.js"
$store = "$env:LOCALAPPDATA\ShadowGraph\memory.json"   # private, outside every repository
$env:SHADOWGRAPH_FILE = $store
node $rt setup
node $rt install-hooks --runtime (Split-Path (Split-Path $rt))
node $rt install-hooks --capture --runtime (Split-Path (Split-Path $rt))
node $rt activate delivery --evidence <note> --store $store --runtime (Split-Path (Split-Path $rt))
node $rt activate capture  --evidence <note> --store $store --runtime (Split-Path (Split-Path $rt)) [--only <project,...>]
# In each project you want captured, once:
node $rt bind '{\"project\":\"<name>\"}'          # answer: worktree, then confirm
node $rt activate extraction --evidence <note> --store $store --runtime (Split-Path (Split-Path $rt)) `
  --executable "$env:USERPROFILE\.local\bin\claude.exe" --model claude-haiku-5-5 --no-overage-confirmed true
```

Choose the least costly model that extracts your work adequately. Re-activating with another model is an ordinary owner change.

## Updating

From the checkout, one command, with nothing to confirm:

```powershell
node scripts\install-runtime.mjs --update
```

It fetches the published `main` branch, installs its newest commit and moves the hooks and every active capability to it under the approval you gave at setup. The store, projects, sharing, model, account and setup identity stay the same, so captures waiting to be read are still read. A capability you turned off stays off. It takes only a commit that is published on `main` and newer than the one in service.

You are asked again only when a new version would capture, send or share more than you approved (`update_requires_new_approval`): nothing changes until you activate it as above. If the new version does not accept the recorded setup, the earlier one stays in service.

An update keeps the version in service and the one before it, which a session still open may be running, and removes the older ones. Any published version can be installed again with `--commit <sha>`. A version whose files you changed is not removed.

## Everyday commands

| Command | Purpose |
| --- | --- |
| `shadowgraph extract --status` | Queue counts, blocked reasons and worker status |
| `shadowgraph capture inspect` | Capture items, sessions and retention |
| `shadowgraph sharing status` | Current sharing mode and grant |
| `shadowgraph sharing selected --projects a,b [--expires <ISO>]` | Share these projects' memory with every bound project |
| `shadowgraph sharing all-permitted [--exclude a]` | Share every bound project's memory, less those excluded |
| `shadowgraph sharing project` | Back to project-only; revokes the grant in the store |
| `shadowgraph deactivate extraction\|capture\|delivery` | Turn a capability off; extraction waits for its worker to stop |

Sharing uses one CLI grant with the Codex route's meaning. A revoked or expired grant leaves each project reading only its own memory. Hook reads under a grant are not audited in the store, because delivery never writes. Issue and revocation are audited.

## Troubleshooting

The delivery `processing` line names these states and reasons. A SessionStart with no record says why in its `limitation` (`extraction_not_active` or `extraction_pending`).

| Reason | Meaning |
| --- | --- |
| `extraction: not_active` | No extraction activation names the delivered store and runtime. Captured items stay pending and are never turned into records, and their raw text expires after the retention period. Turn extraction on with `shadowgraph activate extraction` (One-time setup). |
| `raw_expired` | Captured items reached the end of their raw-text retention (7 days by default; `shadowgraph capture retention` shows a project's window) before extraction read them. Their text is gone and they never become records. Keep extraction active so items are extracted within the window. |
| `maxItemsPerSession` | A session reached the per-session capture limit (1 000 items), and its further material was refused, not recorded. The limit is fixed and never raised to clear the gap. A new session is admitted afresh. |
| `maxStoreBytes` | The store reached its capture ceiling (16 MiB), so new material is refused until an item is accepted or a purge runs; the next capture checks afresh. The extraction worker frees space by itself: 7 days after a capture's raw text expired it removes the rest of it, unless a record cites it. Once the store passes three quarters of the ceiling, each worker run also removes the older half of the tool calls already read with their turn, raw text included, before their retention ends, so reprocessing such a turn (`shadowgraph extract --reprocess`) no longer sees them; prompts, reports, tool calls not read yet and learned records are not touched. Free more with `shadowgraph capture expire` (expired raw text) or `shadowgraph capture delete` (pending items). |
| `tool_calls_not_captured` | The session's transcript holds tool calls with results that no `PostToolUse` or `PostToolUseFailure` capture recorded, so their outcomes are not in memory. Check that the capture hooks are installed (`install-hooks --capture`) and run for that session. |
| `capture_input_waiting` | Events wait in the spool for a busy store. They replay at the next hook. |
| `capture_input_dropped` | Events were lost. Read `capture-dropped\` for when and why. |
| `managed_policy_present` | An administrator policy source exists. Extraction does not run. |
| `model_not_selectable` | The model does not belong to the host's profile. Select a current model on a current host. |
| `restriction_switch_unavailable` | The host lacks a required switch (including `--verbose` on the runtime-evidence profile). |
| `runtime_confinement_unverified` | The host's own stream showed something other than the confined session. The output was discarded. |
| `activated_account_changed` | `auth status` names a different account than the one bound at activation. |

## Known limits

These limits were found by independent review or by the live proof, and are not closed:
- **Account.** A CLI hook carries no session identity. The binding uses the CLI's sign-in when the hook runs, so if the default login is switched back and forth during a running session, the hook judges by the login it sees.
- **Order.** Events are written oldest first by one drainer, with two gaps:
  - an event whose spool write is still in progress, for milliseconds, is not yet visible to a concurrent drain;
  - when the spool itself cannot be written, an event takes the direct path and can land ahead of waiting ones.
- **Waiting input.** A hook that reaches its deadline with entries still in the spool leaves them for the next hook. They are durable and reported as `capture_input_waiting` until then.
- **Destination.** An entry names its store path and origin, not the store's identity. A store deleted and recreated at the same path while entries wait receives them.
- **Sharing.** A crash between issuing a grant and saving the activation record, or a failed rollback, can leave a live grant the record does not name. It expires at its `--expires` time (30 days by default) and is listed by `shadowgraph access status`, where `shadowgraph access revoke <id>` removes it.
- **Hand-off.** A trigger is answered if the running worker exits within 5 seconds of its last check. A worker stalled longer leaves the request to the next trigger. Every Stop sends one.
- **Throughput.** Extraction makes one model call per capture item within 12 calls per hour (see Budgets).
- **Order behind a block.** A session's items are extracted in order. An item whose output is refused twice, or one blocked by the route itself, stays pending, and so do the items after it, until a later trigger (normally the next Stop). Delivery reports them as pending, and the executor's specific reason is reported only as `executor_blocked`.
- **Host exit on Windows depends on the Claude Code version.** Up to 2.1.302, the CLI waited on exit for every process its hooks started, including a detached one and one started through PowerShell's `Start-Process`, so `claude -p` exited only when the extraction worker had finished (about 1 to 2 minutes after printing its result, at most the worker's 4-minute wall time). Two ShadowGraph-side remedies did not remove that wait. On **2.1.312** the CLI exits without waiting: in a live probe a detached 25 s child of a Stop hook outlived the host, and in a live session `claude -p` exited 4 seconds before the worker finished its first extraction, and the worker went on for about 2 minutes more. Use 2.1.312 or later. Versions between 2.1.302 and 2.1.312 were not tested.
- **A user's decision kept as memory.** The extractor may propose a user's decision with fields that the claim verifier cannot establish as exact, unqualified quotations. The decision is then kept as the user's whole message, verbatim, as a memory: faithful, delivered and searchable, but not a decision. This happened to the Arabic decision in the live proof and to a one-sentence English one. The English decision frame does not read Arabic, and a sentence quoting code with dots in it (`Math.round(...)`) can defeat it in English too.
- **Delivered experience is not always applied.** A fresh session receives the earlier decision, but the host model decides whether to apply it. In the ninth live run a session named the earlier minutes format and still implemented only what its own sample showed. In the seventh, on a fresh store, a session applied the earlier decision before its first check. Use is therefore shown, but not guaranteed when the session's own files do not show the case the experience is about.
- **Memories are not in the SessionStart working set, except a correction.** It holds current decisions, attempts and facts. A memory that corrects one of them is delivered directly after the record it corrects, which says in words that a later message corrects it. Any other decision or correction kept verbatim as a memory reaches a session at prompt time, when relevant. Corrections delivered this way take room in the 8 000-byte payload, so fewer other records may fit.
- **Corrections and verbatim decisions.** A user's correction supersedes an earlier user **decision**, with history kept. A decision kept verbatim as a memory (above) may hold more than the correction replaces, for example a standing instruction in the same message, and nothing shows how much, so it is not guessed: the correcting decision records the link with `applied: false` and says so in its line, the memory keeps its text and stays current, and every read, expansion and delivery names it as corrected (`correctedBy`). A correction whose own fields fail the claim checks is kept verbatim too, and links what it corrects the same way, closing nothing. An export carries the link on the correcting record (`correction.recordId`, `applied: false`), not on the memory. A fresh session therefore receives both, linked. An assistant's or a tool's memory is never a correction target.
- **Reprocessing keeps an identical record as it was.** When a capture is reprocessed and a proposed record matches an existing one field for field, the existing record is reused with its correction link, or its lack of one, unchanged. A correction kept verbatim before this release therefore gains no link on reprocessing.
- **Pending items and a new activation.** The worker extracts only items captured under the current extraction activation. Items left pending when extraction is deactivated stay pending after it is activated again. Capture status counts them as `priorSetup`, with a `prior_setup` gap, not as pending work.
- **Replay time.** An event that waited in the spool carries the time it was written to the store as `observedAt`, not the time its hook received it. Order is kept.

## Support and evidence

Verified live (2026-10-27/28, nine runs) on Windows 11 with Claude Code CLI **2.1.302**, and **2.1.312** from the third run, in print mode (`claude -p`, stream-json), host model `claude-haiku-5-5`, extractor `claude-haiku-5-5` then `claude-sonnet-5-5`, on synthetic projects and fresh stores:

| Function | Result |
| --- | --- |
| Capture under a held store lock (25 s) and a held worker fence | Host work completed; delivery reported waiting input; every event reached the store once, in order; none dropped |
| Automatic extraction after Stop | Ran without any command; Sonnet kept a decision with the rejected alternative and the reason, quoted; Haiku did so in one of two runs. In the fifth run a session's decision was lost because its proposed reason did not name the alternative. After the fix, in the sixth run on the merged build, the same task kept the decision with the rejected alternative, and the reason in its quoted source |
| Recovery of pending extraction | Items left pending by a held worker were extracted by the next session's trigger. In the fifth run: six items held while the host exited, extracted by the next session, with no duplicates. On the final build (recovery check after the seventh run), a session ran while the worker was held, exited normally and left its items pending. The next ordinary session's own trigger extracted them, with no duplicates |
| Fresh session receives experience | SessionStart delivered the decision with its rejected alternative to a fresh session (Arabic prompt). In the seventh run the store was fresh: the decision delivered was the only one it held |
| Fresh session uses experience | Asked in English what was already decided, a fresh session answered from the delivered records alone. On the first Arabic coding task, use was not shown: the task could be solved from the repository alone. On a second Arabic task (third run, 2.1.312), whose earlier experience could not be found in the repository, the fresh session wrote exact cent arithmetic before its first check, giving the earlier session's reason, where a no-memory control on the same prompt used float arithmetic. On the merged build (sixth run), a fresh session on that Arabic task received the new decision first at SessionStart and wrote exact arithmetic before its first check; the store also held the third run's decision, and the session did not name either. In the ninth run, on a subject the store had not seen (cells such as `90m` written in minutes), a fresh session received the earlier decision first and named that format, but implemented only the plain hours its own sample showed, as a no-memory control did: delivered and acknowledged, not applied. In the seventh run, on a fresh store and the final build, the earlier session failed the pay check, repaired it and kept the decision with its rejected alternative. A fresh session given the Arabic task received only that decision at SessionStart and wrote exact integer arithmetic before its first check, where the no-memory control used float, and referred to the earlier work |
| Correction | Arabic decision, then an English correction in a later session: the correction superseded the decision, which had been kept verbatim as memory, with history, and SessionStart then delivered only the correction as current (second run). On the final build (fourth run, 2.1.312), an Arabic decision kept verbatim and an English correction in a later session: the correction linked it without closing it, reads and the next SessionStart marked it as corrected, and the correction was delivered first. On the final build (eighth run), with both the decision and the correction kept verbatim, reads, expansion and prompt-time delivery marked the decision as corrected |
| Sharing | `selected`, `all-permitted` (with `--exclude`) and `project` changed what another bound project receives; each change revoked the previous grant. Repeated on the final build (eighth run) |

Not verified: Claude Desktop, the interactive TUI, resume flows, macOS and Linux hosts, and languages other than English and Arabic. Desktop support is not inferred from these CLI tests. The review package accompanying the change keeps executed, inferred and untested results apart.
