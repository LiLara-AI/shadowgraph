# Changelog

## 0.45.0 (2027-01-02)

### Added

- One command updates a setup in service, with nothing to confirm: `node scripts/install-runtime.mjs --update`. It installs the newest published version and carries over what you approved at setup: the store, projects, sharing, model and account. Before, every version needed the whole activation and its confirmations again, and captures still waiting to be read were then never read. You are asked again only when a version would capture, send or share more than you approved.
- An update removes the versions it no longer needs. Each one stayed installed, about 6 MB apiece: 30 versions and 170 MB on one machine. The version in service and the one before it stay, and so does one whose files were changed; any published version can be installed again.

### Fixed

- `uninstall-hooks --settings <file>` no longer turns off extraction that belongs to the setup in another settings file. Removing test hooks from a scratch file, as the package smoke does, turned off the owner's extraction without a word.
- A decision or memory said again in other words, or in another language, no longer counts as a new lesson. The turn reader names the earlier record it repeats; the repeat is stored as derived from it and delivered last, so it takes no other lesson's place. What later corrects the original now marks the repeat too, also a word-for-word one. Of 21 such repeats read with the real model none was stored as new, against 12 before; no new lesson was taken for a repeat.
- Repeats stored before that are delivered last too. Of two delivered records, the older one goes last when the newer one holds nearly all its words (at least 65%) or is the same statement; the newer one always keeps its place, since it may say that the older one no longer holds. An older record also keeps its place when the prompt names a word only it has, when it gives a reason the newer one lacks, when the newer one is itself over, or when the two are attempts that ended differently. This compares words on your machine at delivery: nothing is sent to a model and nothing stored is changed. On a real store the model confirmed 15 repeated pairs among 205 records: the rule puts the older one last in 8, keeps it in 4 for its reason, and misses 3 said too differently; over ten deliveries, a repeat and its original came together 3 times instead of 5. Repeats in quite different words or in another language are found only when a turn is read.
- A lesson stated in a bold sentence is kept when more text follows it on the line and the reader quotes it without the asterisks. It was refused as a fragment of its sentence, and reports often open that way. A decision's correction quoted so was lost too.
- A decision or memory that later work made untrue is no longer delivered as if it still held. The turn reader never saw earlier records, so "I moved the queue from SQLite to PostgreSQL" was stored beside "I chose SQLite" with nothing between them. It is now offered the closest ones and answers for each whether the turn changed it; one that changed is delivered marked as corrected, with what corrects it. Nothing is closed on the model's reading, and only records from the current activation are offered. The model does not find every one: of reversals put as one line into real long reports it found 49 of 56, and it took one plan for a change in 42 reports without one.
- A session start or a prompt receives more lessons in the same 8 000 bytes: 48 instead of 33 over eight deliveries measured on a real store. What every line repeated is now said once: the model-proposed notice in the head, the shared part of the expansion handle in the pointer. A decision whose choice is its title gives it once, a memory leaves out the key made for it and a validity that only repeats when it was recorded, and the head no longer says in words what the `processing:` line says in codes.
- A record quoted from directly after a bold heading is delivered with that heading: "they no longer push out other lessons" now comes `under the heading "Repeats go last"`, and a statement under "What to avoid" says so. Stored records gain it too, where their excerpt kept the heading.
- The source excerpt beside a record learned from a turn that a host's own message started (a finished background task) no longer spends its 240 characters on that message's tags and file paths. A request that opens with a tag of the user's own (`<my-element> renders twice`) counts as the user's.
- A record that repeats another delivered record word for word is now delivered last, unless it gives the reason the other lacks. Bold and link targets no longer hide a repeat. The newest came first, so when a session quoted earlier decisions, the quotes took the place of other lessons: two of four records at one session start.
- A long session keeps being learned from. Its ceiling of 128 conversation captures sent to the model counted over its whole life, so a session worked in for days was not read again once it got there. It now counts the last 24 hours. The ceiling of twelve calls an hour across all sessions is unchanged.
- The source excerpt beside a decision or an attempt opens with up to 80 characters of what the user asked, within the same 240: "I chose the regular expression" now comes with "Write `chunkParagraphs(text, max)`".
- A prompt or a recall finds what was learned from an earlier request by the words of that request, and a decision by its stated reason. Only the record's own wording was searched before, so "add trimming to uniqueLines" did not find the decision made for `uniqueLines` when the answer had said "I chose the `Set` version". Common request and reply words ("write", "yes") and a host's own messages do not count. New records keep up to 600 characters of the request, 160 before; stored records are found by what they kept.
- A process killed while it cleared a dead process's lock no longer blocks that lock for good. It left a `.lock.reclaim` guard that nothing removed: on the capture spool, waiting events stayed there until they expired; on a store, every write would have timed out. The guard now names its owner and is reclaimed when that owner is dead. An empty guard an earlier version left is reclaimed once it is an hour old.
- A delivered reason can be understood without expanding its record. The source excerpt beside a decision or an attempt is now the text around its reason; before, it was the text around the choice, which the line already gives whole. The turn reader is also asked for the user's own words the reason points at, kept as the decision's `goal`: "speed on the case you named" now comes with the case. The excerpt changes for stored records too; a goal is recorded for new decisions only.
- The store no longer waits out the retention period while it fills to its 16 MiB capture ceiling. Once it passes three quarters of it, each extraction worker run removes the older half of the tool calls already read with their turn, raw text included. Prompts, reports, tool calls not read yet and learned records stay.
- A decision keeps the reason it was made when the reason names no rejected option ("I rejected it for speed"). It is delivered with the decision as its `stated reason`, labelled `model-proposed, not verified`. Before, only a reason that could be linked to the wording of one rejected option was kept, and any other was dropped from the record. Decisions already stored are not changed.
- Removing old captures no longer takes the source excerpt from the records learned from their turn, or marks that source unavailable. An excerpt already removed is not restored.
- A Claude Code session that quotes a decision or memory delivered to it no longer adds it as independent experience. A record whose statement repeats, word for word, a current record the store held before that turn is marked as derived from it, as Codex's already are, and is no longer delivered once the original is superseded. A turn's own new decisions and the user's own words stay independent. Repeats already stored are not changed.
- Capture no longer stops for good after a few thousand items. What was left of a capture after its raw text expired (its record, its retry value and a copy in each journal entry) stayed in the store until the 16 MiB capture ceiling refused everything new. The extraction worker now removes it one retention period after expiry, unless a record cites the capture or came from it. Its journal entries stay as content-free skeletons, so the journal still rebuilds. The JSON store is also written without indentation, about a quarter smaller.
- A full capture spool is drained by the next hook. Before, a hook that found it full wrote directly and never drained, so 512 waiting events blocked the spool for good.
- A tool call from a folder with no project binding no longer locks and imports the whole store to find that out, so a busy unbound project does not hold up the bound ones.
- Extraction no longer sends tool calls to the model. Each one cost a model call and could only become a copy of its own recorded input and output, and in strict capture order they kept the conversation, where decisions and reasons are stated, from being reached. The worker now settles a tool call `extracted` by code, with no records, no usage charged and a receipt that says no model ran; its raw stays as evidence for normal retention. An owner's `extract --reprocess` still sends one.
- The 128-per-session extraction ceiling counts conversation captures only, not tool calls or journal entries, and a session over it is passed over instead of stopping the drain: other sessions and projects are extracted, the scope's status still names `session_journal`, and `extractionAvailable` stays true. A capture sent to the model more than once counts once per send. One long session had stopped all extraction until its captures expired.
- A prompt now starts the extraction worker as a Stop or SessionEnd does, so work the hourly limit left waiting drains when the session is used again instead of waiting for a turn to end.
- Redact cookie headers in linear time: a long run of `cookie:` text no longer stalls capture past its deadline and drops its own event.
- Scrub the old bytes on SQLite when expiry blanks unsupported extraction output in place, as the API reference promises.
- Keep only redacted host output in the Codex wrapper's private `turn-N-host.json` files.
- A scratch-folder cleanup failure (for example a Windows scanner lock) is retried and no longer replaces a finished extraction result.
- A destructive SQLite save no longer reports `sqlite_save_compaction_unconfirmed` after committing when an imported journal was out of SQLite's read order.
- A capture spool entry whose failed attempt cannot be recorded is dropped with an `attempt_unrecorded` marker instead of holding the whole queue until it expires.
- List the binding and access commands in `shadowgraph --help`; correct stale version headers, the CLI-versus-MCP default store guidance, and notes that called v0.44.4 incomplete.
- Update the MCP gate test tooling to hono 4.13.18 and @hono/node-server 2.1.8 (seven Dependabot alerts).
- A session start that delivers nothing now says why and what changes it: `extraction_not_active` when capture is on but extraction is not (captured work expires unread), `extraction_pending` when items wait for the worker. The Claude Code guide lists `raw_expired`, `maxItemsPerSession`, `maxStoreBytes` and `tool_calls_not_captured`.
- A record whose full form can never fit the delivery payload is delivered as its line, with the omitted parts declared, instead of not at all.
- An attempt whose reason the extractor kept without verifying it shows that reason, labelled `model-proposed, not verified`, instead of `reason unknown`.
- A session start delivers a correction kept verbatim directly after the record it corrects, and the corrected record says in words that a later message corrects it. Nothing is closed automatically, as before.
- A prompt whose only shared words are keyword stopwords ("use", "using", the Arabic particles), for example "ok, use that", no longer delivers a payload of unrelated records. Every term still ranks.
- The spool-wait redaction test accepts `out_of_time` as well as `store_busy`, as the other spool deadline tests do on slow Windows runners.
- `shadowgraph_context` keeps its advisory collections to the own project when `includeCrossProject: false` is passed with a `task`.
- Add `shadowgraph --version` (`-v`).
- On the quoted recipe, a statement inside a longer message is kept as a memory with the whole message attached, labelled as the model's selection, as decisions and attempts already were. Before, an end-of-turn report, where reasons and conditions are stated, produced no record: no single sentence of it is a quotation by itself. The claim verifier is unchanged.
- An assistant report's decision that states a reason but names no rejected alternative keeps its choice; the reason stays in the attached message. Before, the decision was dropped. A user's such message is kept whole as a memory, as before.
- A message that holds a question mark keeps its statements the same way, with the message word for word and no checked claim. A question is never kept as a record.
- A memory selected on this path covers a whole statement. A fragment cut out of a sentence, which could drop that sentence's own negation, is refused.
- A decision the model also listed as a memory of the same sentence is kept as the decision, whichever came first.
- Capture inspection reads a receipt from the earlier quoted prompt version as the quoted recipe, and reports only `promptVersion` as changed.
- The quoted prompt asks for decisions, attempts with their outcome and stated reason, and conditions, and to leave out status lines and questions. Prompt version `capture-quoted-fields-corrections-v3`.
- A subagent's final report or a host notification that arrives as a prompt is no longer recorded as the user's words, and no longer triggers a second delivery of the same records.

## 0.44.4 (2026-11-12)

### Fixed

- Search stored fact keys and values with explicit `fact key` / `fact value` match provenance, and remove the incorrect Arabic synonym that mapped «اتصال» to `local`.
- Clarify expansion input instructions, review-context persistence, attempt-to-decision linking, and project-scope descriptions while preserving MCP description budgets.
- Report healthy store-wide doctor checks as complete when no project was requested, without treating unresolved project coverage as a failed store.
- Improve setup guidance, shell-quoting hints, SQLite experimental-warning handling, loopback-token warning, and dashboard reconsideration visibility.
- Correct the Codex tarball filename and document which memory-search and onboarding fixes are included in this preview.

## 0.44.3 (2026-11-10)

*Note: Release versioned as v0.44.3 to prevent collision with prior Glama release 0.44.2 (release id 86431, commit 3758827).*

### Fixed

- **Decision Lifecycle in Compact Profile (R1)**: Enable hosts operating under the compact profile (`SHADOWGRAPH_MCP_COMPACT=1`) to complete the entire decision lifecycle (record, advance status, supersede, record outcome) without calling excluded tools. Decision lifecycle status transitions can be executed via `shadowgraph_record_outcome` using `decisionStatus` or `lifecycleStatus`, and superseding is executed via `shadowgraph_record_decision` using `supersedes`.
- **Compact Tool Descriptions & Route Verification (R2)**: Removed all dangling references in compact tool descriptions that previously pointed to tools excluded from the compact profile. Added an automated route verification test suite enforcing that every tool and route advertised in compact mode references only callable tools within that profile. Maintained wire-size budgets and Glama TDQS local self-estimate quality within calibrated headroom limits.
- **Actionable Caller-Facing Validation Errors (R3)**: Enhanced caller-visible validation error messages across all profiles to explicitly identify the offending `fieldPath` and supply actionable guidance (including allowed enum values) directly in the message string. Preserved structured error metadata across both legacy `error.data` and modern `result._meta['shadowgraph/error']` while strictly preventing leakage of internal filesystem paths, stack traces, or credentials.
- **Attempt Parameter Usability (R4)**: Restored `resultClass` as optional in `shadowgraph_record_attempt` (`required: ['solution', 'result']`). When omitted, attempt records are created cleanly and categorized in context queries via the wording-based failure heuristic; when provided, input is strictly validated against allowed values (`failed`, `succeeded`, `inconclusive`).
- **Safe Integration Configurations & Storage Fallbacks (R5)**: Hardened storage path resolution in `src/storage.js` to detect exact shipped sentinels and unexpanded template syntax in `SHADOWGRAPH_FILE` (such as `/absolute/path/to/shared-shadowgraph/data.json`, `${VAR}`, or `<...>` whole segments) without over-matching real user paths (such as custom shared-shadowgraph directories or paths containing brackets). When a placeholder is detected, it falls back to user home (`~/.shadowgraph/data.json`), emits a clear stderr warning naming the fallback location, and surfaces the warning in `shadowgraph doctor`. Sanitized integration configuration templates (`integrations/*.mcp.*`) to omit unreplaced placeholders by default and documented safe configuration practices in `integrations/README.md`.

## 0.44.1 — Phase 1A Technical Preview (2026-11-09)

### Changed

- **The 16-tool compact, 20-tool workflow, and 35-tool full inventories remain unchanged.** New MCP attempt writes require `resultClass`; CLI and JavaScript callers and older stored attempts retain the wording-based fallback when it is absent. The MCP write schemas also require fact `value` and each alternative `label`, matching the existing runtime requirements.
- **Structured MCP conditions now advertise operands and aliases.** Decision and attempt condition items accept legacy/symbolic strings and object rules with `key`/`value` or `target`/`expected`, including explicit null, false, zero, and empty-string operands.
- **Caller-safe MCP errors retain era-specific locations.** Constructed safe details appear in legacy JSON-RPC `error.data` and modern `result._meta['shadowgraph/error']`; unknown failures, including non-Error throws and non-string messages, use the generic safe response without exposing internal details.

## 0.44.0 (2026-11-07)

- **MCP Schema Completeness & Function Exposure**: Expose all underlying lifecycle, retry, search, and memory management capabilities across MCP schemas without altering profile inventory:
  - `shadowgraph_record_attempt`: Expose `reusableWhen`, `relatedTo`, `task`, `tags`, and `visibility` in input schema; optional `task`, `tags`, `visibility` in attempt record output schema.
  - `shadowgraph_record_decision`: Expose `status`, `supersedes`, `reviewAfter`, `failedAttempts`, `reason`, `changeSummary`, `task`, `tags`, and `visibility` in input schema; optional fields in record output schema.
  - `shadowgraph_record_outcome`: Expose `autoTransition`, `decisionStatus`, and `lifecycleStatus` both inside `outcome` object schema and as top-level MCP aliases.
  - `shadowgraph_recall`: Expose inputs `includeHistory`, `includeCrossProject`, and `expandSynonyms`; expose `historyChain` on recall hit schema.
  - `shadowgraph_context`: Expose `includeCrossProject` input on default context input schema; enrich `advisoryItemSchema` with optional fields (`sourceProject`, `crossProject`, `reusableNow`, `conditionSummary`, `changeSummary`, `summary`, `detail`, `score`, `title`, `chosen`, `solution`, `result`, `text`, `key`, `tags`).
  - `shadowgraph_remember` & `shadowgraph_record_fact`: Expose `visibility`, `reason`, `changeSummary`, `allowHistorical`, and `backfill` (`validFrom`, `validTo`, `observedAt`, `tags`) with optional `visibility` and `changeSummary` on memory/fact record schemas. Enforce `value` as required on `shadowgraph_record_fact`. Expose optional `reason` and `changeSummary` on `shadowgraph_supersede`.
  - `shadowgraph_search` & `shadowgraph_retrieve`: Expose inputs `matchMode` (`'all' | 'partial' | 'any'`) and `expandSynonyms`; expose outputs `partialMatch`, `matchedTermCount`, `totalQueryTerms` on search hit schema.
- **Fixed Profile Invariants**: Profile inventories remain exactly 16 Compact, 20 Workflow, and 35 Full (36 with verifier).
- **Tool Description Alignment**: Sharpen tool descriptions to document exact engine semantics: Arabic stemming, 3+-term partial match fallback, symbolic condition operators (`>=`, `<=`, `==`, `!=`, `>`, `<`), plain `changedFacts` keys for conditions, and `autoTransition`/`decisionStatus` lifecycle side-effects in `shadowgraph_record_outcome`.
- **Condition Normalization Aliases**: Accept `target` and `expected` as aliases for `key` and `value` in rule condition normalization, rejecting conflicting inputs.
- **Safe AI Error Recovery & Domain Messages**: Replace generic `Tool execution failed` with actionable, non-leaking domain error messages (`publicErrorDetails` / `PUBLIC_DOMAIN_MESSAGES`), protecting filesystem paths and store internals.
- **Profile-Hidden Tool Guidance**: Return structured guidance when tools outside the active Compact or Workflow profile are invoked, retaining JSON-RPC code -32601.
- **Consistent Project Defaulting**: Add follow-up tools (`shadowgraph_record_outcome`, `shadowgraph_update_status`, `shadowgraph_confidence_evidence`, `shadowgraph_supersede`, `shadowgraph_link`, `shadowgraph_ack_review`, `shadowgraph_reconsider`, `shadowgraph_review_context`) to `PROJECT_DEFAULTED_TOOLS`.
- **Parameter Aliases**: Accept `reviewSignalId` as alias for `id` in `shadowgraph_ack_review`.
- **CLI Ergonomics & Help**: Intercept `shadowgraph --help`, `-h`, and `help` to display help text and exit with status 0; provide syntax feedback in JSON CLI parsing; document `SHADOWGRAPH_MCP_PROFILE=workflow` in `doctor`.
- **Wire Budgets**: Measure `workflow` profile in `scripts/mcp-wire-size.mjs`; re-baseline `WIRE_BUDGETS` and `DESCRIPTION_TOTALS` with ~2% measured headroom in test metadata.
- **Visual Documentation**: Add Mermaid diagrams for multi-tier architecture, profile hierarchy, decision-to-attempt lifecycle loops, and consequential work patterns across `README.md`, `docs/mcp-compatibility.md`, and `integrations/agent-policy.md`.

## 0.43.4 — Technical Preview (2026-11-05)

- Clarify 13 MCP tool descriptions in `src/mcp-tools.js` across the read, review and decision-lifecycle clusters while keeping all 23 other tool descriptions unchanged.
- Describe `shadowgraph_retrieve` single-pass ordered graph expansion faithfully (`ordered graph neighbours` / `follows graph links in order`) without promising one-hop-only or complete transitive closure, and add forward/reverse relation-order chain regressions.
- Resolve the `shadowgraph_repair_plan` routing contradiction (`there is no apply or unlink tool, so repairs require owner or store-level action`) so callers are not instructed to remove relations with non-existent ordinary tools.
- Standardize the advertised MCP tool catalog on `review signals` (0 occurrences of `reminder` in `src/mcp-tools.js`), state upfront that `shadowgraph_context` evaluates without saving signals, and state that `shadowgraph_ack_review`, `shadowgraph_record_outcome` and `shadowgraph_confidence_evidence` do not transition decision lifecycle state.
- Preserve all public tool names, schemas, permissions, handlers, wire/character ceilings (`11,692 / 11,700` Full, `6,643 / 7,000` Compact, `12,041 / 12,050` Verifier) and truthful `destructiveHint` annotations across Full 35/36, Compact 16 and Workflow 20. Fix deterministic reader clock injection in `test/capture-status-prior-setup.test.js` so 7-day retention fixtures do not expire against the wall clock. No model-selection win or TDQS score increase is claimed.
- Add task-driven `userMemories`, `successfulApproaches`, `crossProjectExperience`, `relevantToTask` and `digest` sections to `context({ task })`, flexible symbolic/natural condition parsing via `parseConditionString`, automatic `changeSummary` evolution tracking, and `includeHistory` / `allowHistorical` timeline support.

## 0.43.3 — Technical Preview (2026-11-03)

- Send the same tool-navigation and effect guidance through all four supported `initialize` revisions and modern `server/discover`. Handshake clients previously received no server instructions.
- Describe review signals as saved reminders. Distinguish reading existing reminders from reevaluating conditions and saving signals; explain due-only versus all-verdict evaluation and the `reviewSignalId` to `id` acknowledgement mapping in the actual MCP catalog.
- Preserve all public tool names, schemas, effect annotations, permissions and handlers: Full 35/36, Compact 16 and Workflow 20. Review evaluation still commits a revision on repeats; access-key reads still save their bounded audit. Automatic memory, correction and sharing are unchanged.
- Add real-stdio handshake regressions with disposable stores and classify both guides as factual interface metadata; existing advice checks remain unchanged. This is a client-guidance repair, not evidence of improved model selection or a predicted TDQS score. The v0.43.2 release and its assets remain available.

## 0.43.2 — Technical Preview (2026-11-03)

- Reject unsupported or unrelated automatic correction statements while retaining genuine corrections, new decisions and history.
- Retry transient lock-release and JSON/SQLite backup/restore rename failures; preserve completed-operation diagnostics if release retries are exhausted. Sync JSON candidates before replacement, without claiming physical power-cut immunity.
- Keep valid spool input on I/O read failures, record unreadable hook input as a content-free gap, and report loss-marker saturation honestly without deleting unowned files.
- Reject a defined empty HTTP token while retaining optional authentication for the documented local interface.
- Retain the accurate Destructive hint on review acknowledgement. Mark existing-state replacements as potentially destructive even when a journal preserves history; no capabilities, time semantics, protections or support claims are removed.
- Preserve schema 7, Full 35/36, Compact 16, Workflow 20, `private: true`, and all published releases. The bundled SDK follow-up remains a declared upstream tooling limitation.

## 0.43.1 — Technical Preview (2026-11-02)

- Publish a complete destination-lock ownership token atomically using an exclusive hard link, so a writer paused before writing its token cannot later enter beside a replacement owner. PID liveness protects long-running owners without a heartbeat.
- Serialize stale-lock reclamation without expiring a held reclaim guard. Guard recovery after a crash requires stopped writers; live owner locks are never stolen by age.
- Count capture retry attempts by the stable spool key for the entire hook, including when another hook renames the same entry between drain rounds. Keep the existing eight-attempt, age and capacity bounds, durable replay and loss reporting.
- Include PR #50's already-merged command-bound short-password redaction and its regression checks unchanged. This patch performs no new security/redaction audit.
- Include the accepted PR #51 MCP gate tooling maintenance (Inspector 2.11.0 and its locked updates). The bundled dependency follow-up and audit findings 4–18 remain deferred; this release does not resolve them.
- Add focused suspended-writer, reclaim-guard, replacement-identity, concurrent-update, interleaved-retry, exhaustion and process-restart regressions. Preserve Full 35/36, Compact 16 and Workflow 20 tools and `private: true`.

## 0.43.0 — Technical Preview (2026-10-29)

- Keep native capture hook input durable while the store is busy. Each event is redacted and spooled owner-only, outside every repository, and one drainer replays the spool oldest first. Losses are recorded as content-free markers. Delivery reports waiting and dropped input as `capture_input_waiting` and `capture_input_dropped` (independent review 2026-10-26, §5).
- Extract on current Claude Code 2.x hosts through a runtime-evidence profile. Each invocation's own `stream-json` session account must show the confined session before its output is used. The owner selects the extraction model at activation (`--model`), choosing among current models.
- Do not count a remote-settings cache of 5 bytes or less (at most `{}`) as managed policy. Every policy source with content still blocks.
- Bind Claude Code CLI sessions for extraction only while the CLI's own current sign-in is the activation's account. A session with a profile selector is refused; one on its own provider route is captured but not extracted.
- Run the quoted extraction recipe with corrections on the Claude route, and apply proposed user corrections as supersessions with history.
- Add `shadowgraph sharing project|selected|all-permitted`, an owner-confirmed, revocable grant for Claude hook delivery, with the Codex route's meaning.
- An extraction worker runs further bounded rounds while work remains, and a trigger that arrives during a drain is answered. The frozen per-drain and hourly budgets are unchanged.
- Deliver the SessionStart working set as lines, falling back to the full record only when the line would drop a decisive part. Before this, one large decision could fill the 8 000-byte cap, and a newer, smaller record could crowd out the decision that said what was rejected and why (live proof 2026-10-27, case B).
- Ask an item once more when the call ran but the executor's own checks refused its output (an unrecognised stream, an unverified turn count or session account), within the same budgets. A session's items are extracted in order, so one refused output used to leave the rest of that session pending until the next session ended (live proof 2026-10-27, case A').
- At UserPromptSubmit, deliver lines before full records, and offer a full record first as a longer line, so a large tool call ranked first no longer crowds out the relevant decisions behind it (live proof run 2, case C3r).
- Let a user's correction reach the user's earlier decision when that decision was kept verbatim as a memory (live proof 2026-10-27, case C2). The correction is linked with `applied: false` and the memory is not closed, since the message may say more than the correction replaces (independent review); every read names it as corrected (`correctedBy`). A correction that is itself kept verbatim keeps its link the same way. Assistant and tool memories are never offered as targets.
- Keep the read's own expansion handle when delivery shortens a full record to a line, so its links stay as the read shows them and expansion reports the record current (independent review).
- Let the capture spool's drainer take the drain again for entries that arrived while it held it, so a burst of hooks leaves none waiting.
- Offer a correction the earlier decisions it may name even when other records share more words with it: the candidate read is filtered before it is cut to four. Before this, older corrections from another setup could fill every place, and a live correction found no target (live proof run 3, case Cx2).
- Document that Claude Code 2.1.312 no longer waits on exit for the extraction worker a hook started (2.1.302 did), and the third live run's Arabic coding task, where a fresh session applied earlier experience the repository did not hold.
- Keep a decision organized from a multi-sentence message (the whole message is the checked quotation) when the proposed reason names none of its alternatives: the choice and the alternatives stay, and the reason is not linked to either, but stays in the quoted source. Before this, the whole decision was dropped, as the field-by-field path never did. In the fifth live run, on the final build, a session's decision and rejected alternative were lost this way.
- Report captures the current extraction setup will never process apart from its backlog. While extraction is active, unextracted items bound to an earlier setup (or to none) are counted as `priorSetup` with a `prior_setup` gap, not as `pending`, and no longer set `oldestPendingAt`. A worker stop recorded on a session holding only such items no longer shows as a `workerErrors` entry or keeps `extractionAvailable` false; a stop on the current setup's work still does. The worker's provenance rule is unchanged: those items are still never extracted (live run 7, 2026-10-28).
- Add the [Claude Code CLI guide](docs/claude-code-integration.md), including its live evidence and the limits found by review and by the live proof that remain open.

## 0.42.3 — Technical Preview (2026-10-26)

- Clarify evaluation versus persisted signals, rule-input interactions, scoped
  retrieval and context diagnostics without changing existing tool contracts.
- Add an explicitly selected `workflow` MCP profile: the compact 16 plus existing
  supersession, lifecycle, confidence-evidence and stored-signal handlers. Full and
  compact defaults are unchanged; this does not add administrative permissions.
- Keep local selection/behavior evidence separate from TDQS. No candidate published
  assessment or score improvement is claimed.


## 0.42.2 — Technical Preview (2026-10-25)

- Qualify full-only tools referenced from compact-mode descriptions, including parameter and output-schema prose, with operator restart guidance. Preserve 35 default full tools, 16 compact tools, and 36 full tools with a configured verifier.
- Clarify tool selection, scoped read/write and review effects, record expansion parameters, maintenance and outcome behavior. Preserve callable names, validation constraints, output schema constraints and effect annotations.
- Correct compatibility documentation and identify the pinned local proxy gate as historical; do not change the proxy implementation.
- This metadata issue does not demonstrate an automatic-memory regression. Automatic-memory implementation and its accepted scope are unchanged; this patch does not repeat live memory validation.
- No new TDQS result is claimed by this release. A fresh Glama assessment, when available, is separate from release and deployment verification.

## 0.42.1 — Technical Preview (2026-10-25)

- Include the extraction operation and safety guide in the installation artifact and require it in the package check.
- Document the publicly obtainable, checksum-pinned Windows extraction executor and distinguish its identity from required host validation.
- Add an optional installed Codex terminal host and subscription extraction adapter, explicit executor/account binding, automatic per-turn capture and delivery, and queue inspection.
- Display completed host answers before extraction and permit the next task during memory delay/failure. Persist accepted turns in a replayable outbox; retain source identities across restart and commit/replay boundaries. Keep finite worker limits and optional test-batch limits separate from everyday interactive use.
- Select the Windows restricted-token sandbox explicitly without disabling managed policy or execution rules. Prioritize relevant current decisions before verbose diagnostic results and have the host assess applicable experience before acting.
- Separate capture coverage from project-only, selected-project and all-permitted sharing. Preserve source conditions and uncertainty; revoke access transitively through memory-informed answers.
- Hold legacy, unknown-account and foreign-setup captures instead of draining them through the selected account/provider. Refuse unsupported Claude session profiles before capture.
- Preserve exact full source quotations alongside explicitly model-proposed decision/attempt fields. Link supported user correction proposals to prior decisions, retain history and invalidate stale derived delivery.
- Preserve the original negative host evidence. A later installed Windows workspace run demonstrates actual command failure, repair and passing check; automatic recovery from an extraction timeout and fresh-session reuse have separate evidence. Desktop UI observation remains unproved.

### Additional changes since 0.42.0

- **Automatic extraction from desktop sessions.** The worker a Stop or SessionEnd hook requests no longer inherits the hook's environment. A Claude Code desktop session sets `ANTHROPIC_BASE_URL` and session tokens in the environment its hooks inherit; the executor refused them (`provider_environment`, shown as `executor_blocked`), so an automatic drain requested from a desktop session stopped before any model call (reproduced in isolation with those names). The worker now gets the executor's own environment names and `SHADOWGRAPH_*` only.
- **Isolated end-to-end check.** `tools/automatic-e2e/run.mjs` installs one commit's packed runtime into a scratch home, activates it once, runs each hook as the settings file lists it and reports capture, the Stop-requested drain, the stored experience, delivery to a fresh session, duplicate Stops, the budget ceiling and the pending state. It uses a stand-in host program; real-host evidence is separate.
- **README.** A table of what the MCP server provides and what needs the Claude Code integration.
- **Decisions from conversation.** A decision said in one sentence that stands alone in its message ("For the config loader we will use the streaming tokenizer instead of the per-line regex parser, because …") is now kept as a typed decision: its chosen part, its rejected alternative and the stated reason (`reasonRejected`), each the sentence's own words (`decision-frame-v1`). The sentence itself must still be quoted by the unchanged claim verifier; no part is read from a negated, hedged, conditional, questioned or other actor's sentence. A decision the sentence does not establish, such as one stated beside other sentences, is kept as the whole user message, verbatim and cited, instead of being dropped when the model proposed only its fields (assistant and tool text are unchanged). A verified decision `reason` is no longer refused when the decision names one alternative.
- **Account binding for extraction.** Activation binds the account the executor's `auth status` names (a keyed digest, not the values); an invocation under another account is refused before any model call (`activated_account_changed`). A hook from a session under another profile (`CLAUDE_CONFIG_DIR`) or a session token (`CLAUDE_CODE_OAUTH_TOKEN`) does not start the automatic worker, and neither does a desktop session whose own account (`CLAUDE_CODE_USER_EMAIL`) is not the bound one. A decision reason is kept only as one clause that names the alternative it rejects. Existing extraction activations must be renewed.

## 0.42.0 — Technical Preview / Early Access (GitHub release, not published to npm)

See the [release notes](RELEASE_NOTES.md) for scope, what was demonstrated and known limitations. Read
[Moving between 0.41.0 and 0.42.0](README.md#moving-between-0410-and-0420) before moving a store
between them.

### Breaking for 0.41.0 users

- Stores are written at schema 7. 0.41.0 reads schemas 1 to 5 only and refuses a store this build has saved; `downgrade` forks a schema-5 copy (the default) or a schema-6 copy and never changes the store.
- Every write names a project, a workspace binding (`shadowgraph bind`), or a capture-origin id; a write with none of them is refused (`write_scope_unresolved`) instead of landing in `default`. A by-id change (an outcome, a status, confidence evidence, a supersession, a fact verification, a review acknowledgement) without one is refused the same way, and one naming another project's id is answered as for a missing id.
- Reads are project-only: `search`, `retrieve`, `recall`, `context`, `traverse`, the journal, `stats`, the public export (`list`, `GET /records`), `redact` and review signals return only the selected project's records, and nothing when no project is selected, reported as incomplete (`scoped_coverage`).
- Schema 6 records ownership (`attribution`). Records stored in `default`, or with no project, before schema 6 are legacy (`legacy_ambiguous`, `legacy_unattributed`) and no project read returns them, not even one naming `default`; the kernel's `legacyAttributionReview()` lists them and `attribute` reassigns named records. `migrate` backfills attribution and erasure tokens after a verified preservation copy.
- New owner CLI verbs: `bind` and `attribute`, each confirmed at a terminal; the wider-access verbs `request-access`, `issue-access`, `delegate-access`, `revoke-access`, `discard-access` and `access-status`; `migrate` and `downgrade`; and the hook, capture, activation and extraction verbs in the entries below.
- MCP advertises 35 tools in full mode (28 in 0.41.0) and 16 in compact mode (14 in 0.41.0).
- `review()` and `getReviewSignals()` return `{ items, completeness }`, and `context()` renames its collections and no longer persists review signals (entries below).

### Security

- `git` and `claude` are run only from absolute PATH entries, so a workspace's own `git` is no longer found through the working directory during hook delivery. On Windows under Node 20 a workspace's `git.exe` was found first; on other platforms an empty or relative PATH entry (a trailing `:`, `::` or `.`) named the workspace. An absolute PATH entry that points into a workspace is still searched. Both security entries concern code added since 0.41.0, which runs no program and has no activation record.
- A backup, a `migrate` preservation copy and a `downgrade` output are refused over the activation record and the extraction state files beside the deletion registry, and over their locks, as they already were over deletion records (`deletion_file_destination_refused`). A store copy carries unknown members byte for byte, so one written there could otherwise stand in for an owner's activation.
- From the post-merge security review of `46579c3`: a store copy is also refused over any lock file and, on Windows, over a name ending in a dot or a space or naming a stream, which Windows writes into the file it folds onto; a SQLite backup or `downgrade` output is refused when a `-wal`, `-shm` or `-journal` file already sits beside it, which SQLite would replay over the copy; MCP and HTTP `backup` and `restore` refuse a missing or non-string path; an HTTP error no longer repeats a restore source's bytes, nor the path in a platform file error; a malformed tar size is refused instead of looping.
- Capture: the hook's own save removes the temporary copy a killed save left beside the store, which could hold raw text past its expiry; redaction also covers Stripe webhook secrets, Google OAuth access tokens, Slack app tokens, Docker and Grafana tokens.
- Extraction: on Windows the executable must be an `.exe` (a `.cmd` or `.bat` runs through `cmd.exe`); the managed-policy check also looks in the default `Program Files` folder whatever `ProgramFiles` says, and runs `reg.exe` from the default `Windows` folder when `SYSTEMROOT` is empty or relative.
- Extraction host profile: Claude Code 2.1.292 is accepted on its one profiled binary only, and an extraction activation on it needs `--host-validation <receipt>`, the receipt of a passing real-host validation of that binary under the installed runtime (confinement, routing, recursion, shutdown). A version string never trusts a host by itself; 2.1.288 is unchanged.
- Extraction names a provider safeguard refusal `provider_refusal` instead of `unknown_terminal`. The evidence is the host's own result: an error result whose `stop_reason` is `refusal`. The result text is neither classified nor kept, and every other error result is still `unknown_terminal`. A refusal now belongs to the refused item, not to the worker:
  - the item is settled `blocked` with `blockedReason: provider_refusal` and charged once in the usage ledger, even when the drain is stopped before its commit;
  - no drain claims it again, unless its capture is superseded first (for example, an owner change to the project bumps its generation), a backup taken before the refusal is restored, or the commit cannot be written (the item then waits out its claim, as any item does);
  - the drain goes on to other eligible items and projects;
  - the capture status names `provider_refusal` after a drain that settled one, also when that drain then stopped on a budget, until a later drain of that scope settles none (an automatic drain visits only projects with pending work, so with none left the owner's `extract --project <project>`, run while extraction is active, clears it); `extract --status` lists each refused item;
  - no record is written from it, and its raw stays under the normal retention policy.
  Before this, a refusal ended the whole drain and left the item pending at the head of its queue, so every later drain sent it again (within the 12-calls-per-hour window) and held back extraction for every later project in that drain until its raw expired. Every other blocked response still ends the drain as before. A first-time refused item cannot be queued for reprocessing (a refused reprocessing request can be queued again, as any reprocessing request can); `capture cancel` and `capture delete` apply to it as to any uncompleted item.
- Full-mode MCP `shadowgraph_bind` and `shadowgraph_attribute` only propose (owner decision D3): they write, apply and look up nothing and return the CLI input the owner runs and confirms at a terminal. An MCP client that relied on them to bind or attribute must hand the proposal to the owner. Bindings and attributions applied through MCP before this stay as recorded.

### Changes, as each landed

Each entry below was written when its change landed. Where one says that nothing calls, captures or writes something yet, a later change in this list adds that caller or writer, and "as before" means the build before that change, not 0.41.0.

- `bind` refuses, before opening or creating any store, to bind in a store other than the one active delivery or capture reads (`binding_store_not_active`, naming that store and the `SHADOWGRAPH_FILE`/`SHADOWGRAPH_STORAGE` to set), and shows the store it writes before asking; the comparison uses the store's real path, as activation records it. Before, a `bind` run without `SHADOWGRAPH_FILE` created `./.shadowgraph/data.json` in the workspace and bound there, which the hooks never read. `doctor` adds `hooks: { activeStore, sameStore }`.
- CI only: the delivery-budget performance step first waits, within five minutes, for ext4's background initialisation of a fresh runner disk and writes out pending file-system writes, so other processes' disk writes are not timed with a delivery's own; the 250 ms budget, every case and all of a delivery's own I/O are still measured. Interference from the runner is reduced, not eliminated.
- Extraction on the profiled Claude Code 2.1.292 binary no longer refuses only because `~/.claude/remote-settings.json` exists, when the host's own `doctor` reports exactly one remote-settings line: not fetched because the subscription is not Enterprise or Team. Any other report, or none, is refused (`remote_policy_unverified`), and a cache that appears or disappears before the call is refused (`configuration_changed_before_invoke`). System and registry policy, other host versions and other binaries still refuse on existence alone; the cache is never read. Every host now needs exactly one such remote-settings report.
- Each extraction call is capped at two host turns (`--max-turns 2`); a call that needs more is stopped and blocked.
- A tool call recorded from here on can carry `toolInputBoundary` and `toolInputBoundaryHash`: the length of its redacted input side, and the SHA-256 of that side, written only when the capture writer renders each side on its own and the stored redacted text is exactly the redacted input side, a newline, and the redacted, non-empty outcome side, so a secret or delivered block that redaction or stripping runs across the join stores no split. Raw expiry removes the pair with the text; a pair beside expired text, as a build before this one leaves it, still loads and is never used. Extraction then keeps an attempt whose solution and result are exactly those two sides (`tool-call-coverage-v1`), and no other attempt shape from that call. The attempt stays `unverified`. Its outcome evidence and result class still come only from what capture observed, so text such as "Exit code 1" sets neither, and a copied reason is not a cause. Items captured earlier have neither field; extraction does not invent the split by reading labels. A prompt or an answer is unchanged: copied sentences are not a decision, an alternative, or a cause. The extraction prompt version stays `capture-fields-v1`. The extra sentence is added only for a call that carries a proved split, so earlier receipts are not marked for reprocessing. A hook payload, a `recordCapture` argument, and an extraction proposal cannot supply the index: the writer computes it. Loading or restoring a store trusts the stored pair the same way it trusts `contentHash`; changing the pair means changing that owner file. This does not close the zero-derived-memory blocker: older captures, including the exercise failure item, still yield no attempt, and no live run was done.
- The claim verifier keeps a parenthesis or square bracket that belongs to a claim. It took every closing `)` and `]` off the end of a claim's text, so a claim ending in a parenthetical, such as `cannot read line 3 (nested quote)`, no longer matched its source: `unsupported` with `scope`, or `no_span` when its span covered the bracket. A source ending in one could not be quoted even in full. A bracket pair now comes off only when the bracket at one edge closes the one at the other, as an outer `( … )` or `[ … ]` wrapper does. A lone, unmatched bracket at a claim's edge is no longer removed either, so such a claim must now match its source with it; this is only stricter. A claim is still quoted only when its source states it in full and says nothing else.
- Complete the P6–P8 capture lifecycle: policy-driven uncited raw expiry, inspection and pending-item deletion; generation-guarded, budgeted extraction through the separately approved subscription executor; owner correction and explicit reprocessing that supersedes prior extraction output while preserving owner edits. Delivery remains a bounded project read, and all capabilities require their activation procedures.
- Extend deletion to exact unattributed origins, controlled source-evidence copies and explicit tracked Markdown pruning. Reader, pending-read, recovery and worker floors are separate; unknown-member preservation is not semantic compatibility. Backups, restore recovery files and host/user-held copies remain outside complete-erasure claims.
- Regression-test, with a synthetic extraction executor and fixture activation (not real-host or acceptance evidence), the integrated JSON/SQLite capture-to-extraction-to-delivery, correction/reprocessing, retention/deletion, backup/restore, restart and deactivation lifecycle. Correct keyed journal-less overwrite parity after legitimate lifecycle changes, and keep every retry alias replayable after index-only refresh with atomic journal-capacity checks. See the [integrated contract](docs/contracts/integrated-lifecycle-contract.md) and [data lifecycle map](docs/data-lifecycle.md).

- A standalone capture-retention reader validates project windows and enforces effective raw expiry at consumption. It preserves persistence data and unknown ledger members, reports expired backlog honestly, and refuses retention-sensitive restore/merge until lifecycle reconciliation is available. Older readers that merely preserve controls do not meet this semantic floor.

- A JSON purge or pending-purge completion now refuses before durable writes when a store named `restore` has ambiguous save/recovery temporaries. Historical and current save filenames stay compatible; recovery files remain untouched. Ordinary saves with already-committed purge intents remain supported. The corrective build is the safe purge/recovery floor for this case.

- A purge writes deletion records (OD-DP1 = Option A): every purge, both modes, writes a content-free tombstone -- the erasure tokens of everything it removed, withheld items included, its marker's instant and position, and whether material may have moved into the project -- into the store's ledger and, with lineage ids, into the per-user `deletion-registry.json`, through one commit point per backend, before the store changes and under the registry's own lock. A later restore of an earlier backup, into the store, a new path, a recreated folder or another store under the same home, then removes the purged material by token, or quarantines what it cannot prove, instead of bringing it back. A purge interrupted after its records were written is withheld as a whole by every load and completed by the next write, never by a load, read, delivery or the capture hook; a read that carries an access reference refuses while such a record, or a restore's, waits, since its audit is a save, and so do `review-context`, `review`, `reconsider` and `maintain` when they carry one. A purge refuses, writing nothing, a store with another hard link, a registry folder that is unusable or inside a repository, and an unreadable registry; every save refuses a store named as the registry, its lock or a ledger; a JSON purge removes the temporary files killed saves left beside the store; and a purge refuses while a file that is not the registry's lock lies at its lock's name. The purge result and preview count capture items, captured texts and capture sessions, and apart from them the items deletion records withhold; every purge result says `backups: "Earlier backups still contain the purged material."`, and the purge tool no longer calls itself irreversible without a backup. The registry and its lock are ShadowGraph's own artefacts to the capture hook. Tests now give every test file, and its child processes, a home of their own.
- A restore honours the deletion records that reach it instead of refusing (OD-DP1 = Option A): it merges the destination's, the backup's and the registry's applicable tombstones and quarantine, lifts the destination's own purge markers into its ledger, and then removes what a tombstone names by token, removes what the backup's own history proves the destination purged since, and quarantines -- withholds, counts, never deletes -- anything else a tombstone may reach. Running graphs never see the raw backup, a content-free record in the ledger makes a crash between the restore and its deletion step complete at the next write, and every restore result says `deletionKnowledge` and, when present, `reapplied` counts (`completion: 'pending'` when the deletion step must finish later). It still refuses, writing nothing, a destination with another hard link or named through a symbolic link to the store file or its 8.3 name, an unreadable destination or deletion record, a transcript cursor, and a legacy item that would have to be quarantined but cannot take an erasure token. Every read of a scope counts its quarantined items (`completeness.quarantined`, `quarantine_withheld`) and is not complete while a restore is unfinished (`restore_pending`); the owner alone lists, releases or purges quarantine with the new CLI verb `quarantine list|release|purge`, confirmed at a terminal and reached by no MCP tool or HTTP route. The store fence's lock now sits beside the store's final name however its path is spelled, beside a new `<store>.restore.lock`, and a JSON save writes over that final name, so a save through such a link keeps it a link and the store beside its ledger; a restore that merges no deletion record is the unchanged restore alone; a downgrade's output gets a ledger holding only its `tokensStripped` flag; capture sessions record when they started, so one started after a project's tombstone captures; `expand` answers `purged` from the ledger once a restore wiped a purge's marker; and the MCP restore text no longer says a restore recovers purged material.
- Capture redacts before it writes (still inert until capture is activated): every captured prompt, tool call, final message and transcript text, and what the hook observed of it, is redacted with delivery's redactor after ShadowGraph's own delivered blocks are stripped, so its hash covers the redacted text; whatever a credential-named key or pair holds in a tool's input or response is redacted whole; an item the credential check still flags is kept with no content (`credential_withheld`). The capture store is owner-only, with its lock; a manual store keeps its mode, or is owner-only when new. While delivery is active on the same store, its processing line says when capture is unavailable, and why. Redaction is pattern-based; the coverage manifest names what it does not recognise. Delivery shares the redactor, so delivered text also loses a cookie header's value pairs, `*-key-data` values, `--auth` and `--pw` values, and a private key's body lines that run on into other text.
- The store reads deletion records before anything writes them: `<store>.control.json` beside the store and the per-user `deletion-registry.json`, both content-free, are read and never written (PR-37 writes them). What they withhold -- entities whose erasure token a tombstone or quarantine entry names, with their relations, signals, retry values, events, misses, capture content and journal entries, and a tombstoned project's own earlier entries -- is in no read, write, search or export, while the store keeps it and every save writes it back; a purge preview still counts its journal entries, and a hard purge's marker names their positions. A purge reaches it; the purge's result and marker count the entities it removed from live memory. A ledger that is malformed, newer or holds a pending record refuses the load, and delivery reports memory unavailable. Backups carry the ledger byte for byte and never land on a ledger or the registry, however the path is spelled or cased; a downgrade leaves withheld material out and counts it. Every restore entry, and a merge import, refuses with `purge_aware_restore_unsupported_at_this_build` wherever deletion records, a transcript cursor or a purge marker would have to be merged, or a backup's records cannot be found or read, leaving the store unchanged; a store whose ledger cannot be loaded cannot be opened at all. A new journal type, `restore.reapplied` (26 replayable types), is read; nothing writes it yet.
- The capture hook also reads the session's transcript (still inert until capture is activated): its handlers now run at PreCompact and SessionEnd too, and at Stop, PreCompact and SessionEnd a transcript cursor on the session's record reads the assistant's text no hook delivers -- the text between tool calls, and a turn whose Stop carries no final message -- as items labelled `Transcript`, identified by the entry's uuid. The transcript's format is not documented by the host, so it is read as a hypothesis the capture gate confirms, and the first line it does not recognise stops that session's transcript for good; so does an event of the session from another project or an uncovered directory, and ShadowGraph's own sessions are never read. The cursor is anchored where the session was first captured and again at each re-activation or rewrite, so nothing from before capture was on is read; a Stop's final message found in the transcript (by the Stop's own read or the next, whitespace folded) is that Stop's copy and is not recorded again; a tool call the transcript shows but no capture holds is declared as a period capture missed. Every scoped read's `completeness.capture.gaps` gains the reasons `transcript_unrecognised`, `session_left_project`, `transcript_rewritten`, `transcript_reanchored`, `transcript_incomplete_at_end`, `transcript_line_oversized` and `tool_calls_not_captured`, each counted by session and never named; the coverage manifest declares what the cursor reads and never reads.
- New CLI verb `capture --hook`, run by a new capture hook block (`install-hooks --capture`; `integrations/claude-code.capture-hooks.json`): synchronous command handlers at UserPromptSubmit, PostToolUse, PostToolUseFailure and Stop that record each event's immediate material -- the prompt, a tool call's input and result, the final assistant message -- into the private store the capture activation names, under one hold of its lock, and nothing else. It is silent and exits 0 on every path, and inert until capture is activated; a project is captured only when it is resolved from a worktree binding that store recorded and covered by the activation, ShadowGraph's own traffic is counted and never captured, a Bash or PowerShell outcome is observed only as a single command's success, and a SQLite store is never captured into. `install-hooks` and `uninstall-hooks` now handle delivery's and capture's handlers separately (`--capture`); `activate capture` takes `--mcp-servers`, refuses a SQLite store and a pinned runtime whose build cannot capture, and requires every installed handler, of either kind, to run it; `activate delivery` refuses a runtime that cannot read capture for a store holding it. The coverage manifest declares what capture covers and never captures. Stores gain `update(change)`, a load, change and write under one hold of the fence.
- Internal (capture, still inert): every capture is admitted inside its own write against the activation's four limits (item bytes, items per session, the queue of items not yet understood, the store's bytes); a crossing writes no item and evicts nothing, and `capture_limited` records a start and an end only (one `capture.limited` entry per store limit in the events carrier, naming no project or content, and a `limited` record on a session at its limit). A session another project owns refuses a capture rather than filing it under the wrong project, and that project's reads declare the gap; an ordinal-identified item repeating the session's previous material of the same event is marked `possibleDuplicateOf`; an item can carry what was observed of its event (`observation`: host, version, tool, working directory and an exit-status outcome, never inferred). When the store holds capture state, every scoped read declares the scope's own capture status (`completeness.capture`, never another project's counts): it is not complete while captured material in scope is not yet understood, and it says -- without becoming incomplete -- which store limits refuse material now (`limited`) and what capture refused (`gaps`). The relevance head's `processing` and `capture` carry the same status, and on the hook path the delivery head's `processing` line says capture is active only when it writes the store delivery reads, with the scope's counts and the names of its limits and gaps. A store without capture state reads exactly as before.
- New CLI verbs `activate capture` and `deactivate capture` record the owner's one explicit enablement of automatic capture in the activation record (`capabilities.capture`): the store it will write, which must lie outside every git repository and working tree (refused otherwise, with nothing that permits it, and whenever git cannot rule a repository out) and be delivery's store while delivery is active, with the same pinned runtime, an origin minted once and kept, the projects it covers (all by default; `--exclude` or `--only` narrow it) and the frozen admission limits, with each activation's coverage and limits kept in the history. Activation needs the owner's confirmation at a terminal outside a scratch location; deactivation never asks. Reads are unaffected, and nothing captures yet.
- Internal: capture tells ShadowGraph's own traffic apart from the user's. S-1 is a call to its MCP server (also through a plugin); a run of its `shadowgraph` binary (matched by name after assignments, `env`, an npx-style runner or a package manager's exec verb; in any case only on Windows) or of its installed runtime's entry points (only as the program a command runs, never a read or edit of files beside them); or a touch, through a tool's path field or a shell command's words, of its store (with its lock, SQLite and restore side files), activation record or marker files. A command is read by its own shell's quoting rules (Bash or PowerShell), so quoted text, here-documents, here-strings and comments are data, not commands. S-2 is a correlation token it minted, found in an event's arguments; S-3 a session its own worker recorded. Such a self-event is counted on its session record (`selfEvents`, declared operational metadata: one count per signal and event, a fixed set however many arrive, carried as it is at import and restore, so a merge of an earlier copy replaces them with that copy's) and never recorded: no capture item, record, journal entry, retry key or ordinal. A session a self-event opens takes the owner of its first capture. An event with no signal is captured and marked `unattributed_observer`, so developing ShadowGraph itself is captured like any other work, and whatever S-1 does not recognise (such as a command inside a quoted `sh -c`, or a Grep of the store's folder) is captured, never excluded. A delivered ShadowGraph block is removed from captured text before it is stored, from its frame line to the first closing line after it that starts a line and counts the bytes between them (as delivered, or with CRLF line ends folded), and each removal is counted; a frame with no such closing line, such as a quote of it or a block inside a JSON-escaped transcript, is left in place with everything after it. Nothing calls capture yet.
- Internal: a privileged capture writer records a capture item in the shape the store reads, and moves it along the plan's §12.5 edges (pending to processing, processing to extracted or failed, failed to pending or blocked), each journalled as its one type. An item's `occurrenceSeq` is its session's next, allocated inside the write from the session record; a host identifier (`hostEventId`, `toolCallId`, or a `Stop` turn number) makes a re-delivery the same occurrence, and without one two identical submissions are two. A session keeps the owner of its first capture. The identity key is a digest that carries no content, and the raw text is kept outside the journal under a random `contentRef`. Identity follows the source contract's table: `UserPromptSubmit` by `hostEventId`, `PostToolUse` and `PostToolUseFailure` by `toolCallId`, `Stop` by its turn number, `PreCompact` by its ordinal, and one `SessionEnd` per session; an event outside the table is not captured. A purge of a session's project removes its session record with the rest, so the count restarts there; every identity key of the purged session goes with it. Nothing calls the writer yet, and nothing it writes is shown on a public read.
- The store reads capture before anything writes it: a capture item (a `records[]` entry of kind `capture`, in the frozen shape `docs/api-reference.md` lists), its four journal types (`capture.recorded`, `capture.state_changed`, `extraction.completed`, `extraction.failed`, 25 replayable types in all) and the `captureContent` and `captureSessions` collections are checked at import and restore, carried by every store path in both backends, rebuilt, and shown on no public read. A project's purge removes its capture items (counted in `removed`), their retry values, journal entries and collection entries in both modes, scrubbed from SQLite; a downgrade leaves them out and reports them; a capture skeleton may carry `redactedReason: 'capture_deleted'`. Attribution refuses (`attribution_capture_unsupported`) an origin that holds a capture item, and a record a capture names. A future-schema `entity.attributed` entry is now carried whatever it names, as a future `entity.token_assigned` entry already was. Stores without capture behave exactly as before. A build before this one refuses a store that holds a capture item.
- The default read's relevance no longer rests on a common word: a lexical match counts only through a content word, so a record that shares only English function words such as "the", "is", "must" or "without" with a query is not relevant to it, and host delivery at a prompt delivers nothing for it; every term still orders the records found. Such a query now runs the declared fallback, and on reads other than the hook records its runtime misses as any fallback does. Names, keywords, months and acronyms that fold to such a word ("IT", "US", "May", "None") and other languages' function words are not handled. `recall()` is unchanged.
- New CLI verbs `activate delivery` and `deactivate delivery` write the per-user activation record (`<SHADOWGRAPH_HOME or ~/.shadowgraph>/activation.json`): the gate's evidence reference, the one store the hook reads, the host version, the deadline, the payload cap and the hook timeout, the settings file and whether the hooks are installed, the pinned runtime, and a history of every change; configuration and references, never memory. Activation needs the owner's confirmation at a terminal outside a scratch location; deactivation never asks. With `--hook`, `deliver` now reads only the pinned store, selects a project only through a worktree binding that store has also recorded, and only inside the work tree git names, reports the host version as verified or unverified against `integrations/claude-code.coverage.json`, and (with or without `--hook`) runs in a worker thread under a 5 000 ms deadline, below the hook's 10-second timeout, past which it exits 0 having printed nothing. The coverage manifest places the seven stages at each trigger and declares the same-turn gap; `check-integrations` checks it and that the deadline stays below the hook timeout. `install-hooks --runtime` and `scripts/install-runtime.mjs` pin a commit's packed build as the hook's runtime. `scripts/context-size.mjs --deliver` measures the hook's latency against a matched no-op process. A JSON save whose rename a reader briefly blocks on Windows is retried, and a failed one leaves no temporary file.
- New CLI verbs `install-hooks` and `uninstall-hooks` add or remove the Claude Code hook block (`integrations/claude-code.hooks.json`: a command handler running `shadowgraph deliver --hook`, with a timeout, at `SessionStart` and `UserPromptSubmit` only) in `~/.claude/settings.json` or the file `--settings` names. Every other setting and hook is kept, exactly one ShadowGraph generation is registered, an install followed by an uninstall gives back the same settings in effect, and nothing is written when nothing would change. The path is resolved to the file it reaches (a short name, junction or link), and every change needs the owner to confirm at a terminal, except for a scratch file under the system's temporary directory. Installing is not activating: the hooks stay silent until delivery is activated. `check-integrations` checks the hook template.
- New CLI verb `deliver`: reads one hook event on stdin (`SessionStart`, `UserPromptSubmit`) and writes one `hookSpecificOutput.additionalContext` line -- the relevant records (at a session's start, the working set newest first), head first, within 8 000 bytes, credential-shaped values redacted, every line framed as data, closing with a byte count. The session start also says whether memory is available and whether a project was resolved; a prompt delivers only what is relevant. It is a strict read: the store is never written, created, locked or migrated. It always exits 0 and never writes to stderr. With `--hook` it stays silent unless the per-user activation record says delivery is active.
- Each record the `relevant` block delivers carries `temporalEvidence`: when it was recorded, whether an event time was stored apart from that (otherwise it is stated unknown, never taken from the recording order), and whether it holds at the read's instant -- current, historical, not yet valid, undetermined where no event time places it, or unresolved when the recording order alone tells two versions apart -- with the basis and the records that decide it. `shadowgraph_expand` no longer resolves such a pair. The head counts the items with an unknown event time and those resting on the recording order only. Presentation only: nothing is written.
- A `context()` read with a `query` that no signal can answer, so the working set is delivered instead, records what it delivered as runtime misses: one per read, each record once per query, scope and record, none over 1 KB, 100 kept, a digest of the query and never its text, and none for a query naming a stored entity. An own-scope read saves nothing, the process's next save writing them; a grant-bearing read writes them in the save it already makes. `recall()`'s `signals.semantic` gains `indexed`. `scripts/retrieval-eval.mjs` evaluates the default read too, counts records reached only by expansion, keeps a ledger of every grounded miss with its signals (a record only the fallback delivered included), checks two delivered lines for the phrases their meaning rests on, and reports whether the semantic signal was populated (EVG-10).
- The store reads a runtime miss ledger (`runtimeMisses`) before anything writes one: its entry shape is frozen and checked at import and restore, it is carried by every store path and returned by no public read, a project's purge removes and counts, in both modes, the entries recorded in the project or naming its entities (scrubbed from SQLite), and a downgrade leaves it out and reports only how many entries it held.
- New MCP tool `shadowgraph_expand` (full and compact; no CLI verb or HTTP route): a claim line's handle expands to the full record it came from, inside the scope of the read that produced it. A changed record is served as the current one and says so; a record removed after the line by a logical purge of the read's own project answers `purged`, anything outside the scope answers exactly as an unknown id, and nothing stands in for a record that is not served. The record's structural counterparts (same-key facts, supersession links) are investigated within a declared budget, resolved on a stated basis, unresolved, or declared uninvestigated, with both positions delivered. The default read's `relevant.expansion.available` is now `true`.
- `context()` takes an optional `query` (and `focalId`, `asOf`, `compact`). With one it adds `relevant`, ahead of the working set: every record in scope -- decisions, attempts (successes included), project-wide memories, facts valid now or at `asOf` -- ranked by the lexical, graph and temporal signals, with a head that declares scope, counts by kind, `total`/`omitted`/`hasMore`, `complete`, `limitation` (no semantic signal is computed on this read), the claim class of each delivered line, the processing state and the expansion path, before the items. `compact: true` delivers each as a derived claim line (T1); a line that cannot carry its decisive meaning is delivered as the full record. When no signal finds anything, the working set is delivered in full with `fallback: { used: true, reason: 'relevance_not_established' }`. Without a query or focalId `context()` is unchanged; `reviewContext()` takes no query. A legacy fact stored with no kind is now found by `recall()` and gated by validity like any other fact, and `recall()`'s graph signal no longer walks through another memory scope's memory.
- Whether an attempt failed has three answers: failed, not failed and undetermined. A captured attempt (one with a `captureRef` or `outcomeEvidence`, which only capture writes) with no `resultClass` is undetermined: it is in no `context()` collection and is counted as `undetermined` on the failed collection's completeness entry. Every other attempt classifies as before, and `resultClass` keeps its three literals.
- Every attempt carries a `causalClaim`: `recorded` (its reason, attributed `agent_claimed` apart from the attempt's own `sourceClass`), `not_recorded`, `unknown`, or `legacy_freetext` for a reason stored by an earlier build, shown but never stored, so earlier builds can still restore the store. `reason` is unchanged. A classed `causalClaim` must name its `verifierVersion`.
- Import and restore refuse a stored claim that is `unsupported`, names no `verifierVersion`, or lacks what its class needs: its text and `sourceRef`, a `rule` if entailed, `readings` if ambiguous, a well-formed `span`.
- Stores are written at schema 7. Every decision, attempt, memory and fact carries an internal `erasureToken`, which no public result returns; `migrate` backfills it for older records, and `downgrade {"toSchemaVersion": 6}` forks a schema-6 copy. A store this build has saved needs a build that reads schema 7; to go further back, fork a copy with `downgrade`.
- Breaking: the default read `context()` (MCP `shadowgraph_context`, the `shadowgraph://context` resource, CLI `context`, HTTP `POST /context`) names its collections for what they hold. `failedAttemptsToAvoid` is `failedAttempts`, `openReviews` is `firedConditions`, and an entry's `alternativesToReconsider` is `affectedAlternatives`; the `completeness.collections` keys follow. The generated `suggestedQuestions` is replaced by `belowConfidenceThreshold`, one `{ decisionId, title, status, confidence, threshold }` per decision whose recorded confidence is below 0.5, whatever its status. Every record is kept. `reviewContext()` (`shadowgraph_review_context`, `review-context`, `POST /review-context`) keeps the original keys, including `suggestedQuestions`. The MCP server instructions and prompt now state what ShadowGraph holds rather than when to call it.
- Breaking: `context()` is a read and persists no review signal; `reviewContext()` evaluates and persists, as `context()` used to. The read carries a declared `notice` naming the replacement.

- Normal read results declare the resolved request boundary and limitations. Unresolved project requests are incomplete even with an exact origin; known candidate counts do not promise total semantic recall.
- Breaking: `review()` and `getReviewSignals()` return `{ items, completeness }`. Migrate array operations to `result.items`; their MCP results now have object output schemas.
- Own historical signals with hidden evidence expose bounded identity/lifecycle projections and partial coverage. Stored evidence and acknowledgement behavior are preserved.
- Public journal, redaction and rebuild envelopes omit global activity counters. Canonical journal entry sequences and privileged persistence/restore metadata remain unchanged.
- Hermes Python wrapper (`integrations/hermes-agent.py`): `shadowgraph_record_outcome`, `shadowgraph_update_status` and `shadowgraph_confidence_evidence` take a trailing `project="default"` and send it, so their by-id changes are no longer refused as id-only writes. `shadowgraph_search`, `shadowgraph_retrieve` and `shadowgraph_maintain` now default to `project="default"` like the other helpers, instead of `None`, which reads nothing. Pass the project your records belong to; `project=None` names none, so reads return nothing (`complete: false`) and changes are refused.


## 0.41.0 — Technical Preview (2026-09-20; GitHub release, not published to npm)

### Added

- **`reconsider()`, and `shadowgraph_reconsider` in both MCP modes.** `review()` answered one
  question — which decisions are due — and said nothing about the decisions it passed over. A caller
  could not tell "checked, and nothing fired" from "could not check". `reconsider()` gives the three
  readings the product actually needs: `review_recommended` when a rule definitely fired,
  `unchanged` when evaluation was **complete** and nothing fired, and `manual_review` when nothing
  definitely fired but something could not be settled. `unchanged` is reported **only** with
  `evaluationCompleteness: 'complete'`; a rule firing while another is unknown is
  `review_recommended` **and** `partial`, with both sets of evidence visible so neither hides the
  other.

  It is a **projection of the same pass** `review()` runs, not a second evaluation. One pass, one
  evaluator (`src/condition-eval.js`), one set of verdicts, so the two cannot disagree about whether
  a stored rule fires, does not fire, or cannot be evaluated. A separate operator table on the
  reconsideration side would have meant a rule using `gte` — or any operator only one route
  understood — reporting `unchanged` with complete confidence on one route and a breach on the
  other. `test/reconsideration.test.js` proves the agreement operator by operator, driven from the
  canonical `RULE_OPERATORS` export rather than a second list that could drift.

  Each decision carries the evidence behind all three outcomes: `triggeredRules`, `triggeredBy`,
  `groundedConditions` (the rules that definitely did *not* fire, so `unchanged` rests on something
  rather than on an empty list), `rulesNotEvaluated`, `contestedConditions`, `affectedAlternatives`
  and `factsConsidered`. Signals are raised under the identity `review()` already uses, so a repeat
  adds none and an acknowledgement holds. Nothing is written to decision status, confidence or
  lifecycle state, and no stored rule is rewritten. Key matching stays **literal**: a near-miss key
  is `unknown`, never a match. Reaching it: `shadowgraph_reconsider` (full and compact),
  `POST /reconsider`, and `shadowgraph reconsider` on the CLI.

  `decisionId` **fails closed**. An unknown id, an id belonging to another project, and a closed
  decision are each an error rather than an empty result, because an empty `unchanged` + `complete`
  for a mis-addressed decision reads exactly like a healthy one. A focused call evaluates only its
  decision and raises no signal for any other.
- **MCP writes carry a session the runtime knows.** `sessionId` was caller-owned in every direction:
  two unrelated clients could claim the same one, and a client that sent none left a `null` where
  the grouping belonged. The MCP server now mints one id per process and records it on every write
  it performs. A caller-supplied `sessionId` is still **accepted** — never an error, no existing
  client breaks — but it is superseded rather than merged, because asserted provenance does not
  outrank observed provenance. This covers the per-operation `sessionId` inside an `applyMemoryPlan`
  batch too. `actor` and `client` are untouched, CLI and HTTP callers are unaffected, and the
  field's type and default are unchanged, so no migration is involved.
- **A local workspace for raw development material, outside the repository.** Repository hygiene
  used to offer only one place for internal handoffs, session state, backups, debugging logs and
  private benchmark material: an ignored directory *inside* the repository, one forced add away
  from publication. `npm run local:workspace:init` creates an external workspace instead, and
  `npm run local:workspace:status` reports where it resolves without touching anything. It resolves
  from `SHADOWGRAPH_LOCAL_WORKSPACE` or defaults to the repository's sibling `shadowgraph-local`;
  the repository root and every path inside it are refused by canonical, symlink-resolved comparison
  rather than a string prefix test. `init` checks every directory it would create and the README for
  a symlink, a Windows junction or a hardlink before it creates anything, so a workspace it refuses
  is a workspace it did not modify; it creates only what is missing, never overwrites an existing
  README, and creates no Git metadata. `status` only reads, and importing the module does nothing at
  all.

  Placing material in the workspace is **manual** in this release: no repository command copies,
  moves, deletes or rewrites raw data, and nothing indexes it. An automated preservation command was
  intentionally not shipped — copying into an external directory safely on every supported platform,
  while the filesystem underneath may be concurrently substituted, needs machinery out of proportion
  to a convenience `cp` already provides. The ignored directories named in `.gitignore` remain a
  fallback against an accidental `git add`, not the place raw material belongs. No runtime behaviour
  changes and no dependency is added.
- **The public hygiene check says what to do with a finding.** It reported the violation and left
  the developer to guess, which invites deleting the offending material. The diagnostic now states
  that raw data is meant to be preserved outside the repository and only a sanitized copy tracked,
  and names the workspace commands. The gate itself is unchanged in what it touches: it reports,
  and never deletes, moves, sanitizes, backs up or rewrites anything.

### Fixed

- **A stored string reopen rule that did not match is no longer silent.** A token rule matches
  `changedFacts` only, and durable facts are deliberately never fed into that list, so when a caller
  supplies nothing there is no evidence either way. Such a rule previously produced neither a `due`
  entry nor a diagnostic — the last silent path on the reopen side, indistinguishable from a checked
  and healthy decision. It is now `unknown`, with the reason
  `Legacy string condition this evaluator cannot settle from stored facts`, exactly as `reusableWhen`
  already treats legacy free text. The text is preserved verbatim and never interpreted; no meaning
  is invented for it. It stays out of `matches` and `coverage`, so it raises **no** review signal and
  changes **no** signal identity, and `review()`'s own return is byte-identical. The entry is
  additive on `context().conditionDiagnostics` and `maintain().diagnostics`.
- **Stale MCP tool counts across the documentation and the CI label.** `docs/mcp-compatibility.md`
  advertised compact as 12 in its mode table while the same document said 13 in five other places,
  its compact inventory table was missing `shadowgraph_ack_review` (listing it as full-mode-only),
  and the `2024-11-05` compatibility guarantee quoted "27/12/28". `integrations/README.md` claimed 12
  workflow tools and misdescribed what `smoke:package` verifies, and the CI step was labelled
  "27 full / 12 compact" while the gate it runs asserted 13. Every count is now derived from
  `buildToolCatalog()` and `npm run check:mcp` rather than restated by hand: **28 full, 14 compact,
  29 with a verifier configured.** Historical measurements are left as they were taken and labelled
  with the surface they were measured on, rather than re-labelled to match today's.
- **A rule that states no operand is `unknown`, for every operator.** Only the ordered, range and
  set operators noticed a missing `value`. `equals` and `contains` compared against `undefined` and
  returned a confident `false`; `not_equals` returned **`true`**, because `500 !== undefined`, so a
  stored rule that said nothing read as a genuine breach and could raise a review signal. One
  shared predicate, `ruleOperandIssue()`, now decides this for all ten operators and for review
  coverage reconstruction, so the two cannot drift apart. An *absent* operand is not `value: null`
  — null is a legitimate comparison target that JSON preserves — and presence is tested rather than
  truthiness, so `0`, `false` and `''` remain real operands that decide. The stored rule is
  reported as it is, never given an operand it did not have.
- **An absent operand is no longer written as `undefined`.** `normalizeRules` emitted
  `{key, operator, value: undefined}` for a rule carrying no operand. Stored state is plain JSON
  and `undefined` is not, so every later `clone()` of that record threw: one such rule arriving
  through the lenient import path took `exportData()` and `context()` down for the whole graph.
  The field is now omitted. A caller write was already refused by that same throw but reported
  `Values must be plain JSON data`; strict mode now says
  `A structured rule requires a value for operator <operator>`. **Affects existing stored data:** a
  graph holding such a rule becomes readable again, and that rule now reports `unknown` instead of
  a verdict.
- **Legacy acknowledgement reconstruction fails closed on incomplete history.** Coverage rebuilt
  from a pre-`coverage` signal's `violatedConditions` accepted an entry whose `expected` operand
  was missing. `JSON.stringify` drops an `undefined` field, so the reconstructed identity silently
  shrank to a shorter shape that could match a current rule stating no operand, and the old
  acknowledgement was reused for a breach it never covered. Reconstruction now refuses any entry
  with an absent or malformed operand, an absent / non-string / unsupported `operator`, or an
  unrecognised `unit`, and the current breach set gets its own `open` signal. A historical
  `expected` of `0`, `false`, `''` or `null` still reconstructs. The legacy signal is preserved
  unchanged either way.
- **Returned condition details no longer alias stored state.** Every field of a caller-visible
  detail on `violatedConditions`, `conditionDiagnostics`,
  `reusableAttempts[].satisfiedConditions` and `maintain().due` / `.diagnostics` was a reference
  into the stored rule or the stored fact whenever the value was an object or an array. Mutating a
  returned value therefore rewrote canonical state with **no journal entry**, so live state and the
  journal diverged silently and a rebuild put the old value back. They are copies now — the copy
  walks the detail's own keys rather than a list of fields expected to hold objects, because
  write-time validation rejects an object `operator` or `unit` but **import is lenient** and
  preserves stored records verbatim, so a rule written by another build can carry an object
  anywhere. A key whose value is `undefined` is preserved, since `observed: undefined` is how "no
  fact recorded for this key" is reported. No response field was added, removed or renamed.
- **Legacy free-text `reusableWhen` conditions are no longer discarded.** String conditions were
  filtered out before the ALL decision, making it an ALL over a subset:
  `reusableWhen: ["approval required", {key: "ready", value: true}]` with `ready = true` reported
  the attempt reusable even though nothing had settled the approval. Free text is now counted and
  evaluates to `unknown` — this evaluator is deterministic and cannot prove prose — which keeps the
  attempt out of `reusableAttempts` and surfaces the unresolved text verbatim in
  `conditionDiagnostics`. The stored condition is never interpreted, migrated or rewritten.
  **Affects existing stored data:** an attempt previously reported reusable may no longer be.
- **A newly applicable breach no longer inherits an old acknowledgement.** Review signal identity
  was `(decisionId, reason)`, and `reason` is a cause list built from fact keys, so two rules on
  one key collapsed to one reason. With alternatives carrying `lag >= 500` and `lag >= 1000`, an
  acknowledgement made at `lag = 600` silently covered the second alternative when `lag = 1200`
  breached it too. Identity is now `(decisionId, coverage)`, where the additive `coverage` field
  lists stable per-condition ids (the carrying alternative's persisted `id` plus the rule by
  canonical content, so reordering `reopenWhen` does not reopen a settled review). `reason` is
  **not** part of the identity: besides being too coarse, it is built in stored-rule order, so
  re-importing a decision with its alternatives reversed turned `lag, load` into `load, lag` and
  reopened an acknowledged review covering exactly the same breaches. Coverage already
  distinguishes everything `reason` does and more, so `reason` was dropped from the identity rather
  than canonicalised — sorting the cause list would misreport the order rules are stored in.
  `reason` is still reported, exactly as built. An unchanged breach set stays acknowledged, a
  broadened one raises a separate `open` signal, and narrowing back returns to the acknowledged
  signal. **Backward compatible, without widening:** a signal stored before `coverage` existed is
  left exactly as stored — never re-keyed, stamped or deleted — and is matched to a current breach
  set only when its own recorded `violatedConditions` reconstruct to precisely that set;
  reconstruction can only under-state history, never over-state it, so an old acknowledgement can
  be honoured but never widened. Where history is missing, partial, ambiguous or different, the
  current breach set is `open` and visible. No schema version bump: both stores persist the signal
  payload whole. **Affects existing stored data:** a decision with two rules on one fact key can
  now raise a second, open signal where it previously reused the first, and a pre-`coverage` signal
  with no recorded conditions no longer suppresses anything.
- **Expired evidence no longer satisfies conditions until `maintain()` runs.** Read-time evaluation
  consulted only the marks `maintain()` writes (`status`, `temporal.validTo`), so a fact whose
  expiration boundary had already passed still counted, and the same evidence gave `context()` one
  `reusableAttempts` entry before a maintenance run and none after. Evaluation now reads the
  canonical `effectiveFactExpirationBoundary()` — the same policy `maintain()` uses, not a second
  copy of the rules — and the boundary instant itself is already expired. A condition whose
  applicable evidence has all expired is `unknown` and reported, never a pass; `maintain()`
  afterwards changes persisted housekeeping only, never the answer. **Affects existing stored
  data:** an already-expired fact stops satisfying conditions before the next `maintain()`.

### Changed

- **Compact mode advertises 13 tools instead of 12.** `shadowgraph_ack_review` was promoted into
  compact. A compact client could already see reviews through `shadowgraph_context` but had no
  advertised route to acknowledge one, so signals accumulated with no way to clear them. The only
  path to a signal id was `shadowgraph_maintain`, which also stales decisions and expires facts —
  a maintenance write, not a listing route. No new tool was added; an existing one became reachable.
- `review()` / `maintain().due` / `context().openReviews` entries gained **`reviewSignalId`** and
  **`reviewSignalStatus`** (`open` | `acknowledged`), both additive. The id is what
  `shadowgraph_ack_review` takes. The status is included because entries are recomputed from current
  evidence on every call and an acknowledged one still appears, so a caller must check before
  acting. Existing fields are unchanged.
- **Behaviour change in ranking.** For `search()` and `retrieve()`, a match on the caller's original
  unfolded text now outranks a match that only survived Unicode folding. Folding decided whether a
  record matched but nothing about order, so a record holding the word the caller typed scored
  identically to one holding only its near-twin — `على` against `علي`, `آمن` against `امن`. Order
  only: no record is admitted or excluded, recall is unchanged, stored text is untouched, scope
  isolation is unaffected, and an exact identifier can only be reinforced. Case is still ignored.
  `recall()`'s RRF fusion is deliberately **not** changed and keeps its documented behaviour, so the
  two paths differ here; see `docs/contracts/search-contract.md`.
- **Arabic and accented text are now findable.** The `recall()` tokenizer matched `[\p{L}\p{N}]+`,
  and Arabic harakat are `\p{Mn}`, so diacritics acted as token *separators*: `مُحَمَّد` tokenised to
  four single letters and could never match `محمد`. Records written with tashkeel were unreachable
  by BM25, and on the substring path `résumé` and `resume` were different strings. One shared
  `foldText()` in `src/hybrid-search.js`, used by both search paths, now folds diacritics and the
  Arabic `أ/إ/آ/ٱ`, `ى`, `ة` and tatweel variants. Folding only widens what counts as the same
  character: it can add a match but not remove one, and `cach` still matches `cache`. Measured on 15
  cases: `search` 7→11, `retrieve` 7→11, `recall` 10→13, with Arabic orthography 0/3 → 3/3 on all
  three. Paraphrase and cross-language are unchanged — folding does not reach meaning. See
  `docs/retrieval-decision-2026-09-13.md`.
  **Precision cost, disclosed:** widening matching admits false positives, and two folds collapse
  genuinely different words — `ى`→`ي` merges `على` ("on/about") with `علي` (the name Ali), and
  `آ`→`ا` merges `آمن` ("safe/believed") with `امن` ("security"). Taken deliberately, because an
  unreachable record is worse than a rankable false positive; both are asserted in
  `test/retrieval-folding.test.js` so they stay known.
- `recall()` no longer deep-clones the entire graph on every call. It ranked over `exportData()`,
  which copies every record, fact, relation, review signal, idempotency entry, event and the whole
  journal; ranking reads three of those. It now ranks over live entities and clones only the page
  returned, so a caller still never holds a reference into live state. Measured on a 70-record
  corpus: 2.31 ms → 0.70 ms.
- New measurement scripts, kept separate on purpose: `scripts/context-size.mjs` (retrieved-context
  bytes, phase timings and factual coverage) and `scripts/retrieval-eval.mjs` (a 15-case retrieval
  evaluation with dev/held-out splits, scored per category). Tool-definition bytes stay in
  `scripts/mcp-wire-size.mjs` and are never inferred from context bytes. No token measurement is
  taken anywhere, so no token claim is made.
- Reconsideration conditions are evaluated with three verdicts instead of a boolean. `true` means
  review is due, `false` means the condition is genuinely unmet, and `unknown` means it could not
  be evaluated from the evidence available. `unknown` opens no review signal but is always
  reported, so uncertainty is no longer indistinguishable from safety. See
  `docs/contracts/review-conditions-contract.md`.
- **Behaviour change on existing stored data.** Rules using `gte`, `lte`, `between`, `in` or
  `not_in` were silently inert — the evaluator recognised five operators and returned `false` for
  everything else — and they now evaluate. A stored condition that never fired may now fire. Stored
  operators this build still does not recognise are preserved verbatim and evaluate to `unknown`;
  they are never rewritten.
- **Behaviour change.** An ordered comparison against a value that is not a finite number, such as
  `"250ms" > 200`, was `false` because `Number("250ms")` is `NaN`. It is now `unknown`, or decidable
  when the rule declares `unit: 'ms'`. `null`, empty strings and non-numeric values against ordered
  operators are likewise `unknown` rather than `false`.
- A caller-supplied `unit` on a rule is preserved instead of being dropped by `normalizeRules`, and
  participates in comparison through an explicit conversion whitelist. A bare number is read in the
  rule's declared unit; an unannotated rule is never assumed to mean milliseconds.
- `addDecision()` and `addAttempt()` now reject an unsupported operator, an unsupported unit, or an
  empty rule key, so a typo fails at the write instead of becoming a condition that can never fire.
  Legacy free-text conditions are still accepted, and import/migration stays lenient.
- `context()` gained a `conditionDiagnostics` collection and `maintain()` a `diagnostics` key, both
  additive, carrying conditions that are unresolved or resting on facts that disagree. The
  diagnostics collection is bounded and declared by the existing completeness contract.
  `review()` still returns a bare array of due decisions, unchanged.
- `openReviews[]` entries gained `violatedConditions`, naming the operator, expected value, observed
  value, unit and the fact the verdict was computed from. Existing fields are unchanged. Fields a
  fact does not record are omitted rather than synthesised.
- `attempts[].reusableWhen` is evaluated for the first time. The field has been normalised and
  persisted since schema 4 with nothing reading it; it now surfaces as `context().reusableAttempts`.
  Its rules combine with **ALL**, not `any` — the opposite of `reopenWhen` — and any unresolved or
  contested condition blocks the result, because uncertainty must not read as permission to retry.
  A reported attempt may be reconsidered; it is not authorised to retry, and it still appears in
  `failedAttemptsToAvoid` with its recorded failure untouched.
- `addAttempt()` accepts an optional `resultClass` of `failed`, `succeeded` or `inconclusive`.
  Deliberately not called an outcome: `outcome` is a decision-only, single-slot concept that weights
  confidence and writes an `outcome.recorded` journal entry, none of which applies to an attempt.
  A declared class decides which attempts reach `failedAttemptsToAvoid`; with none, the legacy
  `/fail|regression|error/i` wording test still classifies, so no stored attempt changes meaning.
  An inferred classification is never written back as though declared.

- MCP tool metadata now has one source, `src/mcp-tools.js`, which also supplies the advertised tool
  list, the unknown-tool guard, and the set of tools that persist after a successful call. Tool
  names and the 27/12/28 inventories are unchanged, as is what every tool does to the store.
- Every tool description states what it does, which sibling to use instead, and what it persists,
  destroys, or does on a retry, in at most 350 characters. Field rules moved into the input-schema
  property descriptions, result shapes into the output schemas, and longer explanations into
  `docs/mcp-compatibility.md`. Every input property, including nested ones, carries a description:
  top-level coverage went from 29% to 100%.
- `tools/list` is materially smaller. In full mode it is now 41,680 bytes bare, 44,514 annotated and
  155,847 structured, down from 52,215 / 55,043 / 166,376 on this branch; compact mode is 28,254 and
  90,356, down from 33,454 and 95,553. Description text across the 27 full-mode tools fell from
  18,429 to 8,515 characters. All figures are UTF-8 bytes of `JSON.stringify(result.tools)`, the same
  boundary used for the 17,839-byte pre-metadata baseline, and exclude the constant 44-byte JSON-RPC
  envelope. `npm run size:mcp` reproduces them with a per-member breakdown, and the metadata tests
  enforce per-tool, aggregate, and per-tier budgets.
- Output schemas were not changed. They account for 111,308 of the 155,847 structured bytes, and an
  advertised schema is a promise a validating client enforces, so none was trimmed to reduce a number.
- Tools declare `readOnlyHint`, `destructiveHint`, `idempotentHint`, and `openWorldHint`, derived
  from what each handler actually does, and 25 of the 27 full-mode tools declare an `outputSchema`
  and return matching `structuredContent` beside the unchanged serialized text.
  `shadowgraph_review` and `shadowgraph_review_signals` return bare JSON arrays and therefore
  declare neither; the omission is documented and asserted by tests.
- Tool annotations were corrected against what the handlers observably do. Every tool that persists,
  and `shadowgraph_restore`, is now `idempotentHint: false`: each successful call commits a new
  durable revision even when the domain result is a no-op, and that revision is the concurrency token
  other writers compare. That changes `shadowgraph_review`, `shadowgraph_context`,
  `shadowgraph_remember`, `shadowgraph_confidence_evidence`, `shadowgraph_update_status`,
  `shadowgraph_supersede`, `shadowgraph_ack_review`, and `shadowgraph_verify_fact`.
  `shadowgraph_ack_review` is additionally `destructiveHint: true`, because it rewrites a signal's
  status and `acknowledgedAt` in place with no journal entry, so the previous acknowledgement cannot
  be recovered. `shadowgraph_verify_fact` is additionally `openWorldHint: true`, because the caller
  chooses the evidence path the server reads, as with backup and restore.
- `test/mcp-tool-effects.test.js` now proves those annotations rather than restating them: it drives
  the real stdio server, calls every advertised tool twice with identical arguments, records the
  durable revision, the journal, the stored entities, the timestamps, and the files written, and
  derives all four hints from what changed. An annotation that stops matching the handler fails the
  suite.
- `initialize` now genuinely negotiates the protocol revision. A request for `2025-11-25`,
  `2025-06-18`, `2025-03-26`, or `2024-11-05` is echoed, and any other value is answered with
  `2025-11-25`, the latest revision this server implements. `protocolVersion` is required: a missing,
  non-string, or empty value is `-32602` rather than a revision to guess from. Previously every
  handshake answered `2024-11-05` no matter what was asked for.
- Optional tool members follow the revision the server returned, not the one the client asked for:
  `annotations` from `2025-03-26`, `outputSchema` and `structuredContent` from `2025-06-18`, and both
  for modern `_meta` requests. A future or unrecognised value can no longer unlock metadata by
  itself, because it first negotiates a revision both peers agree on. See
  `docs/mcp-compatibility.md` §4.
- A session negotiated at `2024-11-05` keeps the top-level tool members (`name`, `description`,
  `inputSchema`), the tool names and counts, and the serialized text result. Tool objects are not
  byte-identical to earlier releases: descriptions were rewritten and input-schema properties gained
  descriptions, as the bullets above and below describe.
- The stdio server accepts JSON-RPC batches in a session negotiated at `2025-03-26`, whose base
  protocol requires it, and only there: 2024-11-05 never defined batching and 2025-06-18 removed it.
  Responses for members carrying an `id` come back as one array on one line, and a batch of
  notifications alone produces no output.
- `server/discover` and the `-32022` error data now list every implemented revision, newest first:
  `2026-07-28`, `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`. Only `2026-07-28` is usable
  as a per-request `_meta` version.
- `shadowgraph_traverse` now documents its `project` and `scope` parameters, which the handler
  already accepted, and `shadowgraph_maintain` declares that `changedFacts` holds strings, which
  the server already enforced. No constraint was added or removed anywhere else.
- The strict official Inspector gate additionally fails when a tool is missing an annotation or an
  expected output schema.
- `npm run check:mcp` now also runs `scripts/check-glama-proxy.mjs` (`npm run check:glama`), which
  starts the pinned `mcp-proxy@6.4.3` that fronts Glama’s generated container, puts a transparent
  stdio recorder between it and the server, and scans over streamable HTTP as Glama does. It asserts
  that the proxy requests `2025-11-25`, that this server negotiates `2025-11-25` with it, and that
  the 27-tool list the scanner receives, annotations and output schemas included, is deep-equal to
  the one the server wrote. No dependency was added: the proxy is fetched through `npx`, exactly as
  the Inspector already is. What used to be a dated sentence in the compatibility document is now a
  gate that fails when it stops being true.
- `npm run size:mcp` reports `tools/list` wire sizes with a per-member breakdown, and
  `test/check-glama-proxy.test.js` covers the new gate’s recorder, event-stream parser, and
  assertions offline.

## 0.40.0 — Technical Preview (unreleased on npm)

This release keeps ShadowGraph's decision-first model and adds the everyday memory capabilities needed for user personalization, temporal recall, hybrid retrieval, and human-readable Markdown workflows. The implementation is independent; no competitor source code was copied.

### Breaking

- **`SCHEMA_VERSION` is now `5`** and imports schemas 1–5. Schema 4 added memory records; schema 5 adds the canonical lifecycle and signed-verification migration boundary.
- Compact MCP mode now advertises **12** workflow tools (previously 10), adding `shadowgraph_remember` and `shadowgraph_recall`. Full mode advertises 27 tools.

### Added

- Scoped memory for project plus `userId` / `agentId` / `runId`, with `preference`, `profile`, `goal`, `instruction`, `procedure`, `episode`, and `note` types.
- Deterministic reconciliation outcomes: `ADD`, `UPDATE`, `DELETE`, and `NOOP`; previous versions are retained and journalled rather than overwritten.
- Validated memory operation plans that preflight the complete batch before mutation.
- Bi-temporal validity and record-time fields for memory, facts, and relations; point-in-time `asOf` recall.
- Explainable hybrid candidate union over BM25-style lexical rank, optional cosine vector rank, graph distance, and temporal rank, fused with weighted RRF. Every response declares unavailable signals.
- Localhost-first OpenAI-compatible embedding adapter. Remote embedding endpoints require `allowRemote=true` / `SHADOWGRAPH_ALLOW_REMOTE_EMBEDDINGS=1`.
- Deterministic Markdown rendering and explicit push/pull synchronization with atomic writes, stable identity paths, Unicode round trips, content hashes, dry-run support, and conflict refusal.
- JavaScript, CLI (`remember`, `recall`, `markdown-sync`), HTTP (`POST /memories`, `POST /recall`), and MCP workflow surfaces.
- JSON/SQLite restart parity and journal rebuild coverage for scoped memories.
- Architecture decision record with grounded competitor research: `docs/adr/0006-unified-memory-kernel.md`.
- Canonical replay-baseline placement ADR: `docs/adr/0007-canonical-journal-baseline-placement.md`.
- Frozen seven-arm/ten-scenario benchmark preregistration, deterministic validation/aggregation harness, and measured 1k/10k/100k local journal evidence. Comparative lifecycle values remain unavailable because the common local/free LLM-and-embedding prerequisite was absent; dependency import probes are not performance evidence.
- Installed-package commands: `shadowgraph setup`, `shadowgraph doctor`, `shadowgraph serve`, and `shadowgraph mcp`.
- Real-tarball clean-install smoke coverage for paths containing spaces, including installed CLI, MCP full/compact, HTTP health, dashboard, and restart persistence workflows.
- Copy-ready Claude Code, Cursor, Codex, and Hermes MCP configurations, with compact mode recommended and full mode preserved.

### Fixed

- Replay baselines can no longer reset fact lifecycle history. Duplicate, ordinary midstream, rewind, wrong-epoch, and terminal-rewriting baselines reject atomically as `invalid_projection_baseline_placement`; pure rebuild skips them and reports incomplete instead of reactivating an expired or superseded signed fact. Schema 1–5 migration baselines, proven monotonic migration extensions, baseline-only snapshots, and hard-purge leading gaps remain supported.
- Scoped recall now fails closed: omitted project/scope means only the `default` project and all-null scope, never every project/user/agent/run. Supplied memory projects must be non-empty strings. Memory idempotency keys include the full scope/type/key identity.
- Schema-4 runtime writes/imports enforce globally unique record/fact/relation/alternative IDs so JSON and SQLite accept the same graph; new links reject missing endpoints; direct merge import rebuilds current-memory/current-fact indexes instead of retaining overwritten payload objects.
- Memory plans preflight retry keys, IDs, temporal ordering, and invalidation bounds. Re-adding an invalidated identity continues its monotonic version history.
- Same-content writes validate explicit temporal changes; temporal fields must be strings/null; supersession, deletion, and fact replacement never extend an interval that had already ended. Current recall keeps the prior value until a future-effective replacement starts. Fact expiry closes valid time before reconsideration.
- Derived embeddings can be refreshed without creating a semantic version, are journalled as `memory.indexed`, require model+dimension compatibility, reject redirects, and fall back honestly when a configured MCP query embedder fails.
- Schema-4 persisted memory/fact/relation envelopes receive full temporal validation, globally unique IDs are enforced, and journal-bearing schemas 1–3 are compared after symmetric migration during restore.
- Hard purge now persists an exact `removedJournalSequences` ledger; an unrelated or empty hard-purge marker can no longer excuse arbitrary restore gaps.
- Project purge clears the in-memory scoped-memory index; a later write cannot accidentally supersede or re-journal a purged payload. A tracked stale Markdown file cannot resurrect a purged memory.
- Markdown paths use stable bounded identity segments; immutable IDs and frontmatter identity edits are rejected. Pull rolls back the whole graph on a later-file error and advances sync state only after an optional canonical persistence callback succeeds.
- The MCP stdio server supports legacy `2024-11-05` initialization and modern `2026-07-28` per-request metadata/discovery semantics without falsely advertising one contract as the other.
- CLI/HTTP/MCP context paths now persist generated review signals. HTTP and MCP mutators reconcile live state to the last readable durable snapshot after ordinary persistence failures.
- MCP serializes complete tool/restore calls, preventing concurrent acknowledged writes from being erased by restore or conflict recovery.
- Schema-4 imports reject malformed projects/scopes/IDs before merge, reject collisions against live collections, validate stored fact/relation intervals and journal identity, and preserve nested-alternative links through rebuild.
- Markdown persistence callbacks now require durable read-back, resolving both pre-commit failures and commit-then-throw ambiguity.
- Explicit empty projects fail closed across search, retrieval, review, journal, redaction, and context instead of becoming cross-project wildcards.
- Temporal strings are validated as real timestamps and compared by instant, including equivalent timezone-offset representations.
- Restore/import validates review-signal references and IDs, idempotency references/namespaces, and schema-3/4 journal identities; legacy collection-local ID collisions migrate to deterministic schema-4 IDs.
- Direct writes preflight lossless plain-JSON serializability, large journal imports avoid argument-spread limits, and merge imports cannot decrease live revision or journal sequence high-water marks.
- Memory isolation now applies consistently to recall, search, retrieve, and traverse; omitted project/scope resolves to the default/all-null memory scope.
- Merge/restore validation covers final relation endpoints, duplicate review/idempotency semantic identities, journal type/entity consistency in both import and direct replay, strict calendar timestamps, and bounded hard-purge gap arithmetic.
- Review identities use tuple encoding rather than delimiter concatenation, and legacy idempotency keys are collision-checked again after canonicalization.
- Review/maintenance inputs are fully preflighted before mutation, and MCP restores its pre-call graph snapshot for domain-operation exceptions so a later write cannot persist rejected state.
- Logical and hard purge markers no longer retain caller-controlled entity IDs. Logical replay derives project/entity/relation deletion structurally; hard markers retain only sequence-gap evidence. JSON/SQLite restart and restore preserve erasure.
- Every valid no-id JSON-RPC message is response-suppressed after execution, including successful `initialize`, `tools/list`, and `tools/call`; explicit `id:null` requests and parse errors still respond.
- JSON and SQLite saves/restores now share one destination lock domain across store handles and processes. A writer overlapping restore waits and is revision-checked against the installed state or fails explicitly; it can no longer return success and disappear after replacement. The fence has bounded timeout, heartbeat-backed stale-lock recovery, and immediate same-chain reentry errors for validation/activation callbacks.

### Honest limits

- Semantic retrieval is available only when embeddings are supplied or an embedding endpoint is explicitly configured; lexical fallback is never labelled semantic.
- No default LLM extractor, background file watcher, hosted cloud sync, competitor-parity claim, or measured comparative token/cost/answer-quality result is included. All seven preregistered arms are `NOT_MEASURED` in the retained comparative run because no common local/free LLM and embedding endpoint was available.
- Dependency installation/import success is setup evidence only and must not be described as a benchmark win. The word `best` and equivalent overall-superiority wording are prohibited for the current evidence.
- Confidence calibration remains unresolved. Optional verification is restricted to a separately configured local Ed25519 trust boundary and is not a general remote attestation system.
- Version 0.40.0 is a Technical Preview and remains `private: true`. Independent security review and actual preregistered comparative measurement remain release gates; package/install hardening and the measured local journal run do not satisfy either gate.

## 0.31.0 (unreleased — review candidate)

Closes the eight architectural gaps G1–G8 proven by the 2026-08-25 audit. Versioning note: this project is `0.x` and `private: true`, so per semver's pre-1.0 allowance the breaking input-contract change below ships as a **minor** bump rather than a major one, consistent with the project's existing 0.26 → 0.27 → 0.30 feature-bump history.

### Breaking

- **`addFact()` now rejects caller-supplied `verificationStatus: 'verified'` and `'expired'`** with an error. Previously both were accepted verbatim, and `source: 'human-confirmed'` or `'tool_observed'` silently auto-promoted a fact to `verified`. Trust is no longer self-assertable from tool input. `'contradicted'` is still accepted because it lowers trust. `'expired'` is owned by `maintain()`.
  **Migration:** stop passing `verificationStatus`. A fact's trust is now derived, not declared. If you relied on auto-verification, note that **nothing in this build reaches `verified` from tool input** — see `docs/contracts/provenance-contract.md` §2 and open question U-1.
- **The no-source default changed from `model_inferred` to `agent_claimed`.** `model_inferred` is no longer producible. Unrecognised labels now downgrade to `agent_claimed` with the original string preserved in `sourceRaw` (audit only, not evidence).
  **Migration:** read `sourceClass`, not `source`. Stored legacy facts are backfilled on import; `source` is retained as a mirror for compatibility.
- **`SCHEMA_VERSION` is now `3`** (was `2`). v1 and v2 files still import — `SUPPORTED_SCHEMA_VERSIONS` is `[1, 2, 3]`.
- **`validate()` is stricter and returns severity-classified issues.** Legacy records with an unknown or missing decision `status` now surface as issues instead of validating clean. Data is **reported, never silently rewritten**.
- **Read paths return envelopes instead of bare arrays.** `search()`, `retrieve()`, and `context()` now return `{ items, page, completeness }`. See `docs/contracts/completeness-contract.md`.
- **`addConfidenceEvidence()` now REQUIRES a `key`.** Previously an omitted key was synthesised from a timestamp, which silently defeated the documented retry-idempotency: the same observation retried a few milliseconds later got a different key and was counted twice.
  **Migration:** pass a stable `key` identifying the observation (e.g. `ci-run-4821`). Reuse it for retries of the same observation; use a new key for a genuinely new one. The MCP schema marks it required.
- **`importData()` now refuses an envelope `schemaVersion` outside `SUPPORTED_SCHEMA_VERSIONS`.** Previously an unknown future version was silently half-read. Individual future *records/facts* are still preserved verbatim and reported by `validate()` — only the whole-file envelope is refused.
- **Legacy facts without IDs now receive deterministic content-derived IDs.** Re-importing the same legacy payload preserves restart parity; an occurrence ordinal keeps identical duplicate facts distinct.
- **MCP behaviour changes a strict client may notice:** `resources/read` with an unknown URI and `prompts/get` with an unknown name now return `-32602` instead of the default context/policy payload; unknown methods return `-32601` instead of `{}`; notifications receive no response at all.

### Added

- Append-**oriented** journal carrying complete post-operation snapshots, plus a pure `rebuildProjection()` replay (`src/journal.js`). Rebuild is a fold over snapshots — it runs no domain logic, so a replay cannot mint trust.
- `journalEpoch` migration boundary. Pre-existing metadata-only events are retained and marked non-replayable rather than being claimed as replayable history.
- Logical/tombstone purge as the **default**, with hard purge as a separate explicit operation. Hard purge creates sequence gaps, which `journalGaps()` and `validate()` **declare** rather than hide.
- Evidence-weighted bounded confidence model with an auditable `basis` (`src/confidence.js`), replacing hardcoded ±0.1/−0.2 deltas.
- Declared-content-field search. Schema key names and internal metadata no longer match as content, and every hit cites the real field that matched.
- `shadowgraph_journal` MCP tool; provenance, pagination, and completeness surfaced across MCP/HTTP/CLI.

### Fixed

- **G1:** `review()` now evaluates `reopenWhen` rules against **stored** facts, so reconsideration survives a restart. Previously it only saw facts the caller re-supplied, meaning it worked only when the caller already knew the answer.
- **G7:** `search()` no longer reports `reason: 'Matched record content'` when no content field matched.

### Fixed — independent review findings (2026-08-25)

An independent review of the G1–G8 work found 18 further issues. All are closed, each with a regression test that fails on the pre-fix behaviour (`test/review-findings.test.js`, `test/review-interfaces.test.js`).

- **P0-1 purge left the idempotency cache intact.** `purgeProject()` deleted records, facts, relations, signals and journal payloads but not the idempotency entries — which hold *cloned payloads*. A purged decision's full content survived in `exportData().idempotency`, and replaying its key **returned the deleted entity**. Both `logical` and `hard` modes are fixed; purge now reports `idempotencyRemoved`.
- **P0-2 a failed replace destroyed the live graph.** `replaceData()` cleared every map *before* parsing, so a malformed payload left nothing to fall back on — worst possible behaviour in a recovery path (`restore`, revision-conflict reload). Data is now built in an independent staging graph and validated first. Additionally, the **envelope-level `schemaVersion` was never checked at all**, so a payload from an unknown future build was silently half-read; it is now refused.
- **P1-3** `/health` returned a hardcoded `0.30.0` while `package.json` and `src/mcp.js` each held their own literal. All three now read `src/version.js`.
- **P1-4** GET query parameters arrived as strings, so `?limit=2` was rejected as a non-integer and `minConfidence` would have compared a string. Typed parameters are coerced at the transport boundary; an uncoercible value is a specific `400`.
- **P1-5** every MCP failure was flattened to `-32000`. Codes are preserved: `-32601` unknown tool/method, `-32602` invalid params, `-32700` parse error, `-32000` genuine application errors.
- **P1-6** an unrecognised method replied `{"id":null,"result":{}}` to JSON-RPC *notifications*. Notifications are now never answered.
- **P1-7** `resources/read` returned the real context payload for **any** URI and `prompts/get` returned the policy text for **any** name — telling a client its request succeeded when the server had ignored it. Both validate their target and return `-32602`.
- **P1-8** confidence is `clamp(initial + sum(deltas), 0, 1)` — summed first, clamped **once**. Per-step clamping made the result depend on the order evidence arrived in. Permutation invariance is now tested.
- **P1-9** omitting `key` on confidence evidence synthesised a timestamped key, so a retry milliseconds later counted twice — the documented retry-idempotency was false exactly when it mattered. **`key` is now REQUIRED.**
- **P1-10** SQLite/JSON parity for the whole nested confidence structure (`current`, `initial`, `basis`, `contributions`, `history`, `policy`) is now proven by close/reopen tests on both backends, compared canonically.
- **P1-11** JSON restore now applies mandatory shared domain/journal validation even for direct JavaScript calls; malformed or unsupported input cannot replace the old file.
- **P1-14** SQLite restore no longer destroys the old database when the installed replacement fails to reopen or prepare. Source and live committed WAL state are folded into verified standalone snapshots with `VACUUM INTO`; the old snapshot is retained until replacement open/prepare/load/domain-validation succeeds. Recovery checks an existing destination read-only before any write-capable open, so inspection cannot fabricate an empty database. Corrupt journal folds, unexplained sequence gaps without a persisted hard-purge marker, and journal/live projection divergence are refused. Caught rename, post-rename, `DatabaseSync`, and preparation failures restore and reopen the old payload. Direct JavaScript, HTTP, CLI, and MCP restore all use mandatory shared validation; HTTP blocks writes and mutating context requests before graph change, and MCP no longer performs a second save after restore commits. Cleanup failure re-inspects the artifact family before reporting retained paths, so a delete-that-then-throws does not produce a false retained-artifact claim. Recovery failure is explicit with the rollback artifact preserved, and HTTP latches degraded mode so every authenticated non-health route request returns `503` until restart/manual recovery. This is process-level rollback safety, not crash or power-loss durability.
- **P2-19** project-scoped redaction now excludes other projects' review signals as well as idempotency payloads and secret-like keys.
- **P2-11** an unnumbered journal produced `Math.min(...[]) === Infinity`, an epoch that excluded every entry while reporting success. Now finite-or-null, with entries reported as non-replayable legacy.
- **P2-12** duplicate `seq` values made the fold order-dependent. Detected, `rebuildable: false`, and reported by `validate()` as an error.
- **P2-13** `isReplayable()` existed but was never called, so an entry explicitly marked `replayable: false` was replayed anyway. Now honoured, with diagnostic and status agreeing.
- **P2-14** future *record/fact* schemas are preserved verbatim and reported as `unsupported` — never silently downgraded. (Contrast P0-2: a future *envelope* is refused, because one uninterpretable entity is survivable and an uninterpretable file is not.)
- **P2-15** duplicate active fact scopes resolved by array order, so the same file reordered gave different reconsideration results. Recency is now `observedAt` with `id` as a total tie-break; the ambiguity is still reported.
- **P2-16/17/18** `completeness-contract.md` claimed invalid limits fall back to defaults when the code throws; the benchmark rejected `--sizes=…` equals form; and the report mixed journal performance with confidence calibration. All corrected.

### Documentation

- New contracts: provenance, lifecycle, journal, completeness, search, confidence.
- `integrations/agent-policy.md` no longer instructs agents to key off `model_inferred`, which the code cannot produce.
- README no longer describes the journal as "append-only" — hard purge deletes entries.

## 0.30.0 (public repository release candidate)

- Added persistent review signals, maintenance/aging, fact verification and expiry, idempotency, graph-aware retrieval, validation, repair planning, and backup/restore helpers.
- Added normalized relational SQLite tables, transactional legacy-envelope migration, repeated-save revision synchronization, and revision conflict detection for JSON and SQLite saves.
- Added MCP resources/prompts, local dashboard, agent policy assets, and expanded interface parity.
- This version is intentionally not published or pushed as a release.

## 0.27.0

- Added bounded relationship traversal with direction, depth, and relation filters.
- Added explicit same-project decision supersession with persisted `supersedes` relationships.
- Added privacy-safe redacted exports and permanent project purge controls across HTTP, CLI, and MCP.
- Added multi-term explainable search and matching HTTP, CLI, and MCP surfaces.

## 0.26.0

- Rewrote the user-facing README and integration guide to explain the context, decision, work, observe, evaluate, and reconsider workflow.
- Added practical setup guidance for MCP clients, HTTP clients, JSON/SQLite storage, and optional Bearer authentication.
- Added optional Bearer-token authentication for shared local HTTP deployments.
- Added constant-time token comparison and SQLite WAL verification.
- Added project-scoped fact supersession, localhost port compatibility, no-store headers, and CLI search filters.
- Added final release hardening and v0.26 documentation parity.

## 0.25.0

- Added selectable JSON/SQLite storage through `SHADOWGRAPH_STORAGE`, including WAL mode and a 5-second busy timeout for concurrent SQLite writers.
- Added decision lifecycle statuses, relationships, retrieval filters, and expanded MCP tools.
- Added concurrency-safe JSON saves and broader integration tests.

## 0.2.0 - 2026-08-24

- Redesigned the core as a versioned decision graph.
- Added project scopes, structured facts, evidence provenance, outcomes, confidence history, and event history.
- Added explainable search and the `shadowgraph_context` MCP tool.
- Added migration compatibility for v0.1 decision records.
- Added fact, outcome, context, and review HTTP/CLI surfaces.
- Added an optional Node 22.5+ `node:sqlite` storage adapter; JSON remains the zero-dependency default.

## 0.1.0 - 2026-01-01

- Added unified decision and rejected-alternative graph.
- Added persistent JSON storage.
- Added CLI, local HTTP API, and MCP stdio server.
- Added integration templates for MCP and generic HTTP clients.
