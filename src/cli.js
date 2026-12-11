#!/usr/bin/env node
import { constants as fsConstants } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readExtractionAvailability } from './internal/extraction-availability.js';
import { createStorage, isPlaceholderPath, resolveStoragePath } from './storage.js';
import { createShadowGraph } from './shadowgraph.js';
import { backupFile, restoreFile } from './backup.js';
import { createRestoreValidator } from './restore-validation.js';
import { syncMarkdownWorkspace } from './markdown-workspace.js';
import { downgradeStore, migrateStore } from './schema-conversion.js';
import { getRuntimeCapabilities } from './runtime-capabilities.js';
import { VERSION } from './version.js';
import { privilegedSnapshot } from './internal/snapshot.js';
import * as privileged from './internal/snapshot.js';
import { accessContext, bindWorkspaceProject, currentAccessOperation, discoverWorkspace, hasAccessReference } from './internal/access-transport.js';
import { confirmOwnerAction, ownerAnswer } from './internal/owner-confirmation.js';
import { applyQuarantine, quarantineSelection } from './internal/quarantine.js';
import { changeHookSettings, defaultSettingsPath, pinnedRuntime, runtimeHookCommand } from './host-hooks.js';
import { activateCapture, activateDelivery, activateExtraction, deactivateCapture, deactivateDelivery, deactivateExtraction } from './activation.js';

// On Windows a program is otherwise looked for in the working directory before
// the path, so a `git.exe` a repository ships would run when a hook reads its
// workspace (PR-32 review). Set before anything, a worker thread included, is
// started.
if (process.platform === 'win32') process.env.NoDefaultCurrentDirectoryInExePath = '1';

function formatUsageHelp() {
  return [
    'Usage: shadowgraph <command> [options] [arguments]',
    '',
    'Local-first decision and experience memory for AI coding agents, through MCP, HTTP, and CLI.',
    '',
    'Commands:',
    '  mcp                           Start Model Context Protocol (MCP) stdio server',
    '  serve                         Start HTTP API server (default port 8787)',
    '  setup                         Initialize storage backend',
    '  doctor                        Verify environment, storage, graph validity, and MCP configuration',
    '',
    'Cognitive & Memory Operations:',
    '  remember <JSON>               Record structured memory or execute memory plan',
    '  decision <JSON>               Record an architectural or operational decision',
    '  attempt <JSON>                Record an attempt with solution, result, and reusable conditions',
    '  outcome <JSON>                Record decision outcome with optional autoTransition',
    '  status <JSON>                 Update decision status',
    '  fact <JSON>                   Record a bi-temporal fact',
    '  supersede <JSON>              Supersede an existing decision with replacement',
    '  recall <JSON>                 Retrieve ranked memories and facts by semantic query',
    '  search <JSON>                 Search decisions, attempts, and facts (supports matchMode and Arabic stemming)',
    '  retrieve <JSON>               Retrieve graph entities matching query',
    '  context <JSON>                Get contextual summary and advisory items for a project',
    '  review-context <JSON>         Evaluate active conditions and persist state',
    '  link <JSON>                   Create relationship link between graph entities',
    '  traverse <JSON>               Traverse graph relationships from a starting entity',
    '  redact <JSON>                 Redact sensitive information from graph records',
    '',
    'Lifecycle & Governance:',
    '  review [JSON]                 Evaluate decision review conditions against recorded facts',
    '  reconsider [JSON]             Reconsider decisions flagged for review',
    '  signals [JSON]                List active review signals',
    '  ack <JSON>                    Acknowledge a review signal (accepts id or reviewSignalId)',
    '  maintain [JSON]               Run maintenance passes on the memory graph',
    '  journal [JSON]                Inspect chronological event journal',
    '  rebuild [JSON]                Rebuild graph indexes from event journal',
    '  stats [JSON]                  Display summary statistics of the graph',
    '  list [JSON]                   Export graph data in structured format',
    '  validate                      Validate graph integrity and consistency',
    '  repair-plan                   Generate a repair plan for detected graph issues',
    '',
    'Storage & Workspace:',
    '  backup [path]                 Create a backup copy of current storage',
    '  restore <path> [--memory-only] Restore storage from a backup file',
    '  migrate [JSON]                Migrate store to current schema version',
    '  downgrade [JSON]              Downgrade store to previous schema version',
    '  markdown-sync <JSON>          Synchronize bidirectional markdown workspace',
    '  purge <JSON>                  Purge records by project or originId',
    '  purge-preview <JSON>          Preview records to be purged',
    '  quarantine <verb> [JSON]      Inspect, release, or purge quarantined records',
    '',
    'Hook & Runtime Integration:',
    '  deliver [--hook]              Hook delivery worker for Claude Code / coding assistants',
    '  capture --hook                Hook capture worker for session events',
    '  extract [options]             Run extraction pipeline on captured sessions',
    '  install-hooks [options]       Install host assistant hooks',
    '  uninstall-hooks [options]     Uninstall host assistant hooks',
    '  activate <capability> ...     Activate delivery, capture, or extraction',
    '  deactivate <capability>       Deactivate delivery, capture, or extraction',
    '  sharing <mode> ...            Configure delivery project sharing',
    '',
    'Binding & Access:',
    '  bind <JSON>                   Bind this worktree or repository to a project (owner-confirmed)',
    '  attribute <JSON>              Record an explicit project attribution (owner-confirmed)',
    '  confidence-evidence <JSON>    Record confidence evidence for a record',
    '  request-access <JSON>         Request access to another scope',
    '  issue-access <JSON>           Issue a requested access grant (owner)',
    '  delegate-access <JSON>        Delegate an issued access grant',
    '  revoke-access <JSON>          Revoke an access grant (alias: access revoke)',
    '  discard-access <JSON>         Discard an access request (alias: access discard)',
    '  access-status [JSON]          Inspect access grants (alias: access status)',
    '',
    'Options & Flags:',
    '  --help, -h                    Show this help message and exit (code 0)',
    '  --version, -v                 Print the version and exit (code 0)',
    '  --args, -a <JSON>             Provide command payload as JSON string',
    '  --settings <path>             Path to assistant hook settings',
    '  --runtime <dir>               Pinned runtime directory for hooks',
    '  --memory-only                 Exclude authority collections during restore',
    '',
    'Environment Variables:',
    '  SHADOWGRAPH_FILE              Path to storage database (default: ./.shadowgraph/data.json)',
    '  SHADOWGRAPH_STORAGE           Storage backend: "json" or "sqlite" (default: "json")',
    '  SHADOWGRAPH_PROJECT           Default project identifier for graph operations',
    '  SHADOWGRAPH_MCP_PROFILE       MCP tool profile: set to "workflow" (20 tools); unset for full (35/36) or compact',
    '  SHADOWGRAPH_MCP_COMPACT       MCP compact flag: 1 for compact (16 tools, profile unset); 0 or unset for full (35/36)',
    '  PORT                          HTTP server port for `serve` command (default: 8787)'
  ].join('\n');
}

const rawArgs = process.argv.slice(2);
function isHelpRequested(args) {
  if (!args || args.length === 0) return false;
  if (args[0] === 'help' || args[0] === '--help' || args[0] === '-h') return true;
  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') return true;
    if (arg === '--args' || arg === '-a') break;
    if (typeof arg === 'string' && (arg.startsWith('{') || arg.startsWith('['))) break;
  }
  return false;
}
if (isHelpRequested(rawArgs)) {
  console.log(formatUsageHelp());
  process.exit(0);
}

if (rawArgs[0] === '--version' || rawArgs[0] === '-v') {
  console.log(VERSION);
  process.exit(0);
}

const [requestedCommand, ...arguments_] = rawArgs;
let command = ({ grant: 'issue-access', delegate: 'delegate-access' })[requestedCommand] ?? requestedCommand;
let rest = arguments_;
if (requestedCommand === 'access' && ['discard', 'revoke', 'status'].includes(rest[0])) {
  command = ({ discard: 'discard-access', revoke: 'revoke-access', status: 'access-status' })[rest[0]];
  rest = rest[0] === 'status' ? rest.slice(1) : [JSON.stringify({ accessId: rest[1] })];
} else if (['issue-access', 'delegate-access'].includes(command) && rest[0] === '--request' && rest.length === 2) {
  rest = [JSON.stringify({ requestId: rest[1] })];
}

let input;
const argsFlagIndex = rest.findIndex((arg) => arg === '--args' || arg === '-a');
if (argsFlagIndex !== -1 && argsFlagIndex + 1 < rest.length) {
  input = rest.slice(argsFlagIndex + 1).join(' ');
  rest = rest.filter((_, idx) => idx !== argsFlagIndex && idx !== argsFlagIndex + 1);
} else {
  input = rest.join(' ');
}
const storageType = process.env.SHADOWGRAPH_STORAGE ?? 'json';
const file = resolve(resolveStoragePath(process.env.SHADOWGRAPH_FILE, { type: storageType, preferLocal: !process.env.SHADOWGRAPH_FILE }));

function assertStorageType() {
  if (!['json', 'sqlite'].includes(storageType)) {
    throw new Error(`Unsupported SHADOWGRAPH_STORAGE "${storageType}". Use "json" or "sqlite".`);
  }
}

function parse(value) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    throw new Error('Expected a JSON argument');
  }
  try {
    return JSON.parse(value);
  } catch (error) {
    const trimmed = typeof value === 'string' ? value.trim() : String(value);
    const snippet = trimmed.length > 50 ? `${trimmed.slice(0, 47)}...` : trimmed;
    const msg = error?.message ? error.message.replace(/^SyntaxError:\s*/i, '') : 'Invalid JSON';
    const shellHint = trimmed.includes('\\"') ? ' In bash, wrap the JSON in single quotes; PowerShell-style \\" escaping is not JSON input here.' : '';
    throw new Error(`Invalid JSON argument: ${msg}. Input: "${snippet}"${shellHint}`);
  }
}

async function exists(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function startMcp() {
  assertStorageType();
  await import('./mcp.js');
}

async function startHttp() {
  assertStorageType();
  const port = Number(process.env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 through 65535');
  const { createShadowGraphServer } = await import('./server.js');
  if (!process.env.SHADOWGRAPH_API_TOKEN) console.error('ShadowGraph: SHADOWGRAPH_API_TOKEN is not set; local processes can read and write this loopback API.');
  const app = await createShadowGraphServer({ file, storage: storageType });
  app.server.listen(port, '127.0.0.1', () => {
    const address = app.server.address();
    console.log(`ShadowGraph listening on http://127.0.0.1:${address.port}`);
  });
}

// Host delivery (PR-30, plan v1.4.4 §18.4) has its own exit path: it never
// reaches the generic error below, never writes to stderr, never sets an exit
// code, and opens no store for writing. A reader that has gone away (EPIPE) is
// not an error of the hook's. The deadline (PR-32, §18.4) is kept here, on a
// thread that stays free: the work runs in a worker (src/delivery-worker.js),
// and at the deadline the process exits 0 unless the one line has been
// written. With --hook and delivery not active, no input is read.
async function deliverFromHook() {
  try {
    process.removeAllListeners('warning');
    for (const stream of [process.stdout, process.stdin]) stream.on('error', () => {});
    const { activeDelivery, deliveryDeadlineMs, readHookInput } = await import('./delivery.js');
    const deadlineMs = deliveryDeadlineMs();
    const deadline = Date.now() + deadlineMs;
    const backstop = setTimeout(() => process.exit(0), deadlineMs);
    backstop.unref();
    if (rest.includes('--hook') && !(await activeDelivery())) return;
    const input = await readHookInput();
    const { Worker } = await import('node:worker_threads');
    const worker = new Worker(new URL('./delivery-worker.js', import.meta.url), { workerData: { args: rest, input, file, storage: storageType, deadline }, stdout: true, stderr: true });
    // The one line is the whole answer: once written, the worker is stopped,
    // so nothing it might leave running can hold the process.
    worker.on('message', (text) => {
      if (Date.now() >= deadline) return;
      clearTimeout(backstop);
      process.stdout.write(text);
      void worker.terminate();
    });
    worker.on('error', () => {});
    await new Promise((settle) => worker.once('exit', settle));
  } catch {}
}

// Automatic capture (PR-36c, plan §12.1): `capture --hook` only -- without
// `--hook` it is a usage error, and no variable selects its store, which only
// the capture record names. Silent on every path like delivery: nothing on
// stdout or stderr and no exit code. Inert, reading no input, unless the
// record says capture is active. The work runs in a worker
// (src/capture-worker.js) under the deadline this thread keeps; once the
// worker is inside the store it may finish, up to a hard cap below the hook
// timeout (superviseCapture in src/capture-hook.js).
async function captureFromHook() {
  if (rest[0] !== '--hook') {
    if (rest.length < 1 || rest.length > 2 || !['inspect', 'expire', 'cancel', 'delete', 'retention'].includes(rest[0]) || (rest[0] === 'expire' && rest.length !== 1)) throw new Error('Usage: shadowgraph capture --hook | inspect [JSON] | expire | cancel|delete JSON | retention JSON');
    const { captureLifecycle } = await import('./internal/capture-lifecycle.js');
    console.log(JSON.stringify(await captureLifecycle(rest[0], rest[1] === undefined ? {} : parse(rest[1])), null, 2));
    return;
  }
  if (rest.length !== 1) throw new Error('Usage: shadowgraph capture --hook');
  try {
    process.removeAllListeners('warning');
    for (const stream of [process.stdout, process.stderr, process.stdin]) stream.on('error', () => {});
    const { activeCapture, captureDeadlineMs, superviseCapture, CAPTURE_HARD_CAP_MS } = await import('./capture-hook.js');
    const started = Date.now();
    const deadline = started + captureDeadlineMs();
    const backstop = setTimeout(() => process.exit(0), deadline - started);
    backstop.unref();
    const capture = await activeCapture();
    if (!capture) return;
    const { activationFile, readHookInput } = await import('./delivery.js');
    const input = await readHookInput(process.stdin, { keepPrefix: true });
    const { Worker } = await import('node:worker_threads');
    const worker = new Worker(new URL('./capture-worker.js', import.meta.url), { workerData: { capture, input, deadline, record: activationFile() }, stdout: true, stderr: true });
    clearTimeout(backstop);
    await superviseCapture(worker, { deadline, hardCap: started + CAPTURE_HARD_CAP_MS });
  } catch {}
}

// `activate` and `deactivate` for delivery and capture (plan §26; OD-3): the
// per-user activation record, opening no store for writing.
async function changeActivation() {
  const [capability, ...flags] = rest;
  const usage = command === 'activate'
    ? 'Usage: shadowgraph activate delivery --evidence <ref> --store <path> [--storage json|sqlite] [--host-version <version>] [--settings <path>] [--runtime <directory>]\n'
      + '       shadowgraph activate capture --evidence <ref> --store <path> [--storage json] [--only <project,...> | --exclude <project,...>] [--mcp-servers <name,...>] [--host-version <version>] [--settings <path>] [--runtime <directory>]'
      + '\n       shadowgraph activate extraction --evidence <ref> --store <path> --runtime <directory> --executable <absolute-path> --model <model> --no-overage-confirmed true [--host-validation <receipt>] [--settings <path>]'
    : 'Usage: shadowgraph deactivate delivery|capture|extraction';
  if (!['delivery', 'capture', 'extraction'].includes(capability)) throw new Error(usage);
  if (command === 'deactivate') return ({ delivery: deactivateDelivery, capture: deactivateCapture, extraction: deactivateExtraction })[capability](flagsOf(flags, {}, usage));
  const names = { '--evidence': 'evidence', '--store': 'store', '--storage': 'storage', '--host-version': 'hostVersion', '--settings': 'settings', '--runtime': 'runtime' };
  if (capability === 'extraction') return activateExtraction(flagsOf(flags, { ...names, '--executable': 'executable', '--no-overage-confirmed': 'noOverageConfirmed', '--host-validation': 'hostValidation', '--model': 'model' }, usage));
  if (capability === 'delivery') return activateDelivery(flagsOf(flags, names, usage));
  return activateCapture(flagsOf(flags, { ...names, '--only': 'only', '--exclude': 'exclude', '--mcp-servers': 'mcpServers' }, usage));
}

// `sharing`: which projects a project's Claude hook delivery may read
// (src/activation.js changeDeliverySharing); `sharing status` reads the record.
async function changeSharing() {
  const usage = 'Usage: shadowgraph sharing status | project | selected --projects <a,b,...> | all-permitted [--exclude <a,...>] [--expires <ISO instant>]';
  const [mode, ...flags] = rest;
  if (mode === 'status' && flags.length === 0) {
    const { activeDelivery } = await import('./delivery.js');
    const delivery = await activeDelivery();
    return { delivery: delivery ? 'active' : 'not_active', sharing: delivery?.sharing ?? { mode: 'project', projects: [] } };
  }
  if (!['project', 'selected', 'all-permitted'].includes(mode)) throw new Error(usage);
  const options = flagsOf(flags, { '--projects': 'projects', '--exclude': 'exclude', '--expires': 'expiresAt' }, usage);
  const list = (value) => (value === undefined ? [] : value.split(',').map((name) => name.trim()).filter(Boolean));
  const { changeDeliverySharing } = await import('./activation.js');
  return changeDeliverySharing({ mode, projects: list(options.projects), exclude: list(options.exclude), ...(options.expiresAt ? { expiresAt: options.expiresAt } : {}) });
}

async function extractOnce() {
  const automatic = rest.includes('--automatic');
  const status = rest.includes('--status');
  const usage = 'Usage: shadowgraph extract [--status | --reprocess <captureId>] [--project <project> | --origin <origin>]';
  const options = flagsOf(rest.filter(value => !['--automatic', '--status'].includes(value)), { '--project': 'project', '--origin': 'originId', '--reprocess': 'id' }, usage);
  if (['--automatic', '--status'].some(flag => rest.filter(value => value === flag).length > 1)) throw new Error('duplicate extract flag');
  if ((automatic && (status || options.id)) || (status && options.id)) throw new Error(usage);
  if (status || options.id) {
    const { captureLifecycle } = await import('./internal/capture-lifecycle.js');
    return captureLifecycle(status ? 'inspect' : 'reprocess', options);
  }
  const { runActivatedExtraction } = await import('./extraction-runtime.js');
  const controller = new AbortController(), stop = () => controller.abort();
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
  try { return await runActivatedExtraction({ ...options, automatic, signal: controller.signal }); }
  finally { process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop); }
}

// The Claude Code hook blocks (plan rev6 PR-31; PR-36c) are written into one
// settings file, the user's by default, and open no store; the owner confirms
// every change at a terminal, a scratch file apart (src/host-hooks.js).
// `install-hooks` installs delivery's and `--capture` capture's, each
// replacing only its own kind; `uninstall-hooks` removes both, or with
// `--capture` capture's only.
async function changeHooks() {
  const install = command === 'install-hooks';
  const kind = rest.includes('--capture') ? 'capture' : undefined;
  const options = flagsOf(rest.filter((argument) => argument !== '--capture'), { '--settings': 'settings', ...(install ? { '--runtime': 'runtime' } : {}) },
    `Usage: shadowgraph ${command} [--capture] [--settings <path>]${install ? ' [--runtime <directory>]' : ''}`);
  const runtime = options.runtime ? await pinnedRuntime(options.runtime) : null;
  if (install && kind === 'capture' && runtime && !runtime.captures) throw new Error(`runtime_cannot_capture (${runtime.path} is ${runtime.commit}, a build without the capture verb)`);
  if (install && kind === 'capture' && runtime && !runtime.captureLifecycle) throw new Error(`runtime_cannot_capture_lifecycle (${runtime.path} does not declare the required capture lifecycle)`);
  return changeHookSettings(options.settings ?? defaultSettingsPath(), install ? 'install' : 'uninstall', { kind, ...(runtime ? { command: runtimeHookCommand(runtime.path, undefined, kind ?? 'deliver') } : {}) });
}

// `--name value` pairs, each named once, no value a flag.
function flagsOf(list, names, usage) {
  const options = {};
  for (let at = 0; at < list.length; at += 2) {
    const name = names[list[at]];
    const value = list[at + 1];
    if (!name || !value || value.startsWith('-') || Object.hasOwn(options, name)) throw new Error(usage);
    options[name] = value;
  }
  return options;
}

// Hooks honour a binding only when the active delivery/capture store records it, so a bind
// into any other store would silently do nothing for them (run record 30). Checked before
// any store is opened or created.
async function hookStores() {
  const { activeDelivery } = await import('./delivery.js');
  const { activeCapture } = await import('./capture-hook.js');
  const { canonicalPath } = await import('./internal/owner-files.js');
  // Activation records the store's real path; compare real paths so a short name or link to it is the same store.
  const here = await canonicalPath(file).catch(() => resolve(file));
  const same = (a) => (process.platform === 'win32' ? a.toLowerCase() === here.toLowerCase() : a === here);
  const stores = [await activeDelivery(), await activeCapture()].map((capability) => capability?.store).filter(Boolean);
  return { stores, other: stores.find((store) => !same(store.file) || store.storage !== storageType) };
}
async function assertBindStoreActive() {
  const { other } = await hookStores();
  if (other) throw new Error(`binding_store_not_active: this command would bind in ${file} (${storageType}), but the active store is ${other.file} (${other.storage}). Set SHADOWGRAPH_FILE=${other.file} and SHADOWGRAPH_STORAGE=${other.storage}, then run bind again.`);
}

async function runOneShot() {
  assertStorageType();
  if (command === 'bind') await assertBindStoreActive();
  const initializedBeforeOpen = await exists(file);
  if (command === 'doctor' && storageType === 'sqlite') {
    const { nodeSqlite } = await getRuntimeCapabilities();
    if (!nodeSqlite.available) throw new Error(nodeSqlite.reason);
  }
  if (command === 'doctor' && !initializedBeforeOpen) {
    throw new Error(`Storage is not initialized at ${file}. Run \`shadowgraph setup\` first. (Configured MCP profiles: compact, workflow, full via SHADOWGRAPH_MCP_PROFILE).`);
  }
  const restoreValidator = createRestoreValidator();
  const store = await createStorage({ type: storageType, file, restoreValidator });
  try {
    const graph = createShadowGraph({ extractionAvailable: await readExtractionAvailability({ file, storage: storageType, store }) });
    graph.importData(await store.load());
    const workspace = await discoverWorkspace();
    const prepared = (value = {}) => accessContext(graph, value, 'cli', workspace);
    const refuseIssuance = async (reason, error, value = {}) => {
      await currentAccessOperation(graph, store, () => privileged.privilegedAccessRefusal(graph, { requestId: value.requestId, surface: 'cli', reason }));
      throw error;
    };

    if (['request-access', 'issue-access', 'delegate-access', 'revoke-access', 'discard-access', 'access-status', 'bind', 'attribute'].includes(command)) {
      let value;
      try { value = parse(input || '{}'); }
      catch (error) {
        if (['issue-access', 'delegate-access'].includes(command)) return await refuseIssuance('grant_bounds_invalid', error);
        throw error;
      }
      if (['issue-access', 'delegate-access'].includes(command) && (!value || typeof value !== 'object' || Array.isArray(value))) {
        return await refuseIssuance('grant_bounds_invalid', new Error('Issuance requires a JSON object'));
      }
      if (command === 'access-status') return privileged.privilegedAccessInspection(graph);
      if (command === 'bind') {
        if (typeof value.project !== 'string' || !value.project.trim()) throw new Error('bind requires a non-empty project');
        process.stdout.write(`Store: ${file}\nWorktree mapping: ${workspace.worktreeRoot}\nShared repository mapping: ${workspace.commonDir ?? '(not a Git repository)'}\n`);
        const choice = await ownerAnswer('Select worktree or shared_repository: ');
        if (!['worktree', 'shared_repository'].includes(choice) || (choice === 'shared_repository' && !workspace.commonDir)) throw new Error('binding_requires_owner_confirmation');
        const binding = { type: choice, path: choice === 'worktree' ? workspace.worktreeRoot : workspace.commonDir, project: value.project, reason: value.reason, surface: 'cli' };
        if (!await confirmOwnerAction('Confirm project binding', binding)) throw new Error('binding_requires_owner_confirmation');
        return await bindWorkspaceProject(graph, store, workspace, binding);
      }
      if (command === 'attribute') {
        const attribution = { ...value, surface: 'cli' };
        if (!await confirmOwnerAction('Confirm explicit attribution', attribution)) throw new Error('attribution_requires_owner_confirmation');
        return await currentAccessOperation(graph, store, () => graph.attribute(attribution));
      }
      if (command === 'request-access') return await currentAccessOperation(graph, store, () => graph.requestAccess(prepared(value)));
      if (command === 'revoke-access') return await currentAccessOperation(graph, store, () => graph.revokeAccess(prepared(value)));
      if (command === 'discard-access') return await currentAccessOperation(graph, store, () => graph.discardAccess(prepared(value)));
      const type = command === 'delegate-access' ? 'delegation' : 'grant';
      // A delegation may issue a grant only. The kernel rechecks all limits and
      // consumes its issuance budget in the same saved payload as the witness.
      if (type === 'grant' && value.delegationId) {
        const result = await currentAccessOperation(graph, store, () => graph.issueAccess(prepared({ ...value, type })));
        if (!result.ok) process.exitCode = 1;
        return result;
      }
      if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) {
        const result = await currentAccessOperation(graph, store, () => graph.issueAccess(prepared({ ...value, type, delegationId: undefined })));
        process.exitCode = 1;
        return result;
      }
      const { normalizeAccessScope, normalizeSurfaces } = await import('./access.js');
      const request = value.requestId ? privileged.privilegedAccessInspection(graph).access?.entries?.find((entry) => entry.accessId === value.requestId && entry.type === 'request') : null;
      if (value.requestId && !request) return await refuseIssuance('access_request_not_available', new Error('Access request not found'), value);
      let scope, surfaces;
      try { scope = normalizeAccessScope(value.scope ?? request?.scope); surfaces = normalizeSurfaces(value.surfaces ?? request?.surfaces); }
      catch (error) { return await refuseIssuance('grant_bounds_invalid', error, value); }
      const resolved = {
        type, scope, surfaces,
        expiresAt: value.expiresAt ?? request?.expiresAt, reason: value.reason ?? request?.reason,
        ...(value.requestId ? { requestId: value.requestId } : {}),
        ...(value.idempotencyKey ? { idempotencyKey: value.idempotencyKey } : {}),
        ...(type === 'delegation' ? { issuanceLimit: value.issuanceLimit } : {})
      };
      if (!Number.isFinite(Date.parse(resolved.expiresAt)) || Date.parse(resolved.expiresAt) <= Date.now()) return await refuseIssuance('grant_bounds_invalid', new Error('A future expiresAt is required'), value);
      if (type === 'delegation' && (!Number.isSafeInteger(resolved.issuanceLimit) || resolved.issuanceLimit < 1)) return await refuseIssuance('delegation_budget_invalid', new Error('issuanceLimit must be a positive safe integer'), value);
      if (!await confirmOwnerAction(`Issue ${type}`, resolved)) {
        const result = await currentAccessOperation(graph, store, () => graph.issueAccess(prepared(resolved)));
        process.exitCode = 1;
        return result;
      }
      const result = await currentAccessOperation(graph, store, () => privileged.privilegedIssueAccess(graph, prepared(resolved)));
      if (!result.ok) process.exitCode = 1;
      return result;
    }

    // `quarantine list|release|purge` (PR-37c design §9.1): the owner's only
    // way to see, release or purge what a restore withheld as possibly
    // purged. Without a terminal it refuses before the selection is read, so
    // nothing is resolved or written and the refusal is one code whatever the
    // selection names (review finding 8). At a terminal the selection is
    // resolved first, so the owner confirms the exact items; without the
    // typed confirm nothing more is written. No MCP tool or HTTP route
    // reaches it.
    if (command === 'quarantine') {
      if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) throw new Error('quarantine_requires_owner_confirmation');
      const [verb, ...value] = rest;
      const selection = await quarantineSelection(store, verb, parse(value.join(' ') || '{}'));
      if (!await confirmOwnerAction(`Confirm quarantine ${verb}`, selection)) throw new Error('quarantine_requires_owner_confirmation');
      return verb === 'list' || !selection.ids.length ? selection : await applyQuarantine(store, verb, selection.ids);
    }

    const readCommands = {
      stats: (value) => graph.stats(value), list: (value) => graph.exportData(value), search: (value) => graph.search(value.query ?? '', value),
      retrieve: (value) => graph.retrieve(value.query ?? '', value), recall: (value) => graph.recall(value.query ?? '', value),
      context: (value) => graph.context(value), 'review-context': (value) => graph.reviewContext(value),
      review: (value) => graph.review(value), reconsider: (value) => graph.reconsider(value),
      maintain: (value) => graph.maintain(value), traverse: (value) => graph.traverse(value), redact: (value) => graph.redact(value),
      journal: (value) => graph.getJournal(value), rebuild: (value) => graph.rebuild(value), signals: (value) => graph.getReviewSignals(value),
      validate: (value) => graph.validate(value), 'repair-plan': (value) => graph.repairPlan(value)
    };
    if (readCommands[command]) {
      const value = parse(input || '{}');
      if (hasAccessReference(value)) return await currentAccessOperation(graph, store, () => readCommands[command](prepared(value)), { read: true });
      // Existing owner-scope evaluation writes remain unchanged. Ordinary reads
      // do not gain a save merely because grant-bearing calls are audited.
      const result = readCommands[command](prepared(value));
      // context is the default-path read and saves nothing (plan v1.4.4 §13.2);
      // review-context carries the evaluate-and-persist behaviour it used to have.
      if (['review-context', 'review', 'reconsider', 'maintain'].includes(command)) await store.save(privilegedSnapshot(graph));
      return result;
    }

    if (command === 'setup') {
      if (!initializedBeforeOpen) {
        const revision = await store.save(privilegedSnapshot(graph));
        graph.setRevision(revision);
      }
      return {
        ok: true,
        command: 'setup',
        created: !initializedBeforeOpen,
        storage: { type: storageType, path: file },
        next: 'Run `shadowgraph doctor`, then follow the decision/fact/review demo in docs/manual-usage.md.'
      };
    }

    if (command === 'doctor') {
      await access(file, fsConstants.R_OK | fsConstants.W_OK);
      const validation = privileged.privilegedValidate(graph);
      const scopedValidation = graph.validate();
      const doctorCompleteness = { ...scopedValidation.completeness, complete: true };
      delete doctorCompleteness.limitation;
      const storageDiagnostics = await store.validate?.();
      const mcpPath = fileURLToPath(new URL('./mcp.js', import.meta.url));
      await access(mcpPath, fsConstants.R_OK);
      const nodeMajor = Number.parseInt(process.versions.node.split('.')[0], 10);
      const nodeSupported = nodeMajor >= 20;
      const graphValid = validation.valid === true;
      // Which store the activated hooks read; a different one here is legitimate (a per-project MCP store) but never implied.
      const hooks = await hookStores();
      const placeholderConfigured = (typeof process.env.SHADOWGRAPH_FILE === 'string' && isPlaceholderPath(process.env.SHADOWGRAPH_FILE))
        ? process.env.SHADOWGRAPH_FILE.trim()
        : null;
      return {
        ok: nodeSupported && graphValid && storageDiagnostics?.valid !== false,
        command: 'doctor',
        version: VERSION,
        node: { version: process.versions.node, supported: nodeSupported, requirement: '>=20' },
        storage: { type: storageType, path: file, initialized: true, readable: true, writable: true,
          ...(placeholderConfigured ? {
            placeholder: placeholderConfigured,
            fallbackPath: file,
            warning: `Configured SHADOWGRAPH_FILE "${placeholderConfigured}" is a template placeholder; using fallback storage at "${file}".`
          } : {}),
          ...(storageDiagnostics?.issues?.length ? { diagnostics: storageDiagnostics } : {}) },
        graph: { valid: graphValid, issues: validation.issues?.length ?? 0, scope: 'store', completeness: doctorCompleteness },
        hooks: hooks.stores.length ? { activeStore: hooks.stores[0].file, sameStore: !hooks.other } : { activeStore: null },
        extraction: {
          platformSupported: process.platform === 'win32',
          detail: process.platform === 'win32'
            ? 'Automatic extraction requires separate activation and a supported Claude Code host.'
            : 'Automatic extraction is unavailable on this platform; use the manual memory tools.'
        },
        mcp: {
          available: true,
          defaultMode: 'full',
          recommendedMode: 'compact',
          workflowMode: 'Set SHADOWGRAPH_MCP_PROFILE=workflow for 20 tools.',
          fullMode: 'Set SHADOWGRAPH_MCP_COMPACT=0 (or unset) with SHADOWGRAPH_MCP_PROFILE unset for 35/36 tools (default).',
          profiles: {
            compact: '16 tools (preferred agent list, SHADOWGRAPH_MCP_COMPACT=1 with SHADOWGRAPH_MCP_PROFILE unset)',
            workflow: '20 tools (balanced lifecycle, SHADOWGRAPH_MCP_PROFILE=workflow with SHADOWGRAPH_MCP_COMPACT unset or 0)',
            full: '35/36 tools (default comprehensive administrative & review, SHADOWGRAPH_MCP_PROFILE unset and SHADOWGRAPH_MCP_COMPACT=0 or unset)'
          }
        }
      };
    }

    let result;
    if (command === 'remember') { const value = prepared(parse(input)); result = Array.isArray(value.operations) ? graph.applyMemoryPlan(value) : graph.remember(value); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'markdown-sync') {
      const value = parse(input);
      const persist = value.mode === 'pull' && value.dryRun !== true ? async (data) => store.save(data) : undefined;
      const loadPersisted = persist ? async () => store.load() : undefined;
      result = await syncMarkdownWorkspace({ graph, ...value, ...(persist ? { persist, loadPersisted } : {}) });
    }
    else if (command === 'fact') { result = graph.addFact(prepared(parse(input))); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'outcome') { const value = prepared(parse(input)); result = graph.setOutcome(value.decisionId, value.outcome, value); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'status') { const value = prepared(parse(input)); result = graph.updateDecisionStatus(value.decisionId, value.status, value); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'link') { result = graph.link(prepared(parse(input))); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'supersede') { result = graph.supersedeDecision(prepared(parse(input))); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'purge-preview' || command === 'purge') {
      const value = parse(input);
      if (!value || typeof value !== 'object' || Array.isArray(value)
        || Object.hasOwn(value, 'project') === Object.hasOwn(value, 'originId')) {
        throw new Error('Purge requires exactly one explicit project or originId');
      }
      const origin = Object.hasOwn(value, 'originId');
      if (command === 'purge-preview') result = origin ? graph.originSummary(value.originId) : graph.projectSummary(value.project);
      else {
        result = origin ? graph.purgeOrigin(value.originId, { mode: value.mode }) : graph.purgeProject(value.project, { mode: value.mode });
        await store.save(privilegedSnapshot(graph));
      }
    }
    else if (command === 'confidence-evidence') { result = graph.addConfidenceEvidence(prepared(parse(input))); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'ack') { const value = prepared(parse(input)); result = graph.acknowledgeReview(value.id, value); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'backup') result = await backupFile(file, input || `${file}.backup`, { store });
    else if (command === 'restore') {
      // `--memory-only` excludes authority collections; ordinary restore keeps
      // the destination-bound narrowing rules (R16 / PR12).
      const memoryOnly = rest.includes('--memory-only');
      const source = rest.filter((argument) => argument !== '--memory-only').join(' ');
      result = store.restore
        ? await store.restore(source, { memoryOnly, validate: restoreValidator, afterReplace: (payload) => graph.replaceData(payload) })
        : await restoreFile(source, file, { memoryOnly, storage: storageType, validate: restoreValidator, afterReplace: (payload) => graph.replaceData(payload) });
    }
    else if (command === 'migrate' || command === 'downgrade') {
      // Both write a verified preservation copy of the store first (plan v1.4.4
      // §19.3.2); the default sits beside the store.
      const value = parse(input || '{}');
      const preservationCopy = value.preservationCopy ?? `${file}.preservation-${Date.now()}${storageType === 'sqlite' ? '.db' : '.json'}`;
      result = command === 'migrate'
        ? await migrateStore({ graph, store, file, storageType, batchSize: value.batchSize, preservationCopy })
        : await downgradeStore({ graph, store, file, storageType, output: value.output, preservationCopy, toSchemaVersion: value.toSchemaVersion });
    }
    else if (command === 'decision') { result = graph.addDecision(prepared(parse(input))); await store.save(privilegedSnapshot(graph)); }
    else if (command === 'attempt') { result = graph.addAttempt(prepared(parse(input))); await store.save(privilegedSnapshot(graph)); }
    else {
      throw new Error('Usage: shadowgraph <setup|doctor|serve|mcp|stats|list|search|retrieve|recall|remember|markdown-sync|context|review-context|deliver|capture|extract|install-hooks|uninstall-hooks|activate|deactivate|review|reconsider|maintain|signals|ack|validate|repair-plan|backup|restore|migrate|downgrade|decision|attempt|fact|outcome|status|link|traverse|redact|supersede|purge-preview|purge|quarantine|request-access|issue-access|delegate-access|revoke-access|discard-access|access-status|bind|attribute> [JSON/path] (restore <path> [--memory-only]; quarantine list|release|purge [JSON]; install-hooks and uninstall-hooks [--capture] [--settings <path>]; activate delivery|capture|extraction --evidence <ref> --store <path> [--runtime <directory>]; deactivate delivery|capture|extraction; extract [--project <project> | --origin <origin>]; capture --hook). Writes require project or originId (or confirmed workspace binding). Creation IDs are generated: omit id, retain returned IDs, and use idempotencyKey for retries. Reference IDs remain supported.');
    }
    return result;
  } finally {
    store.close?.();
  }
}

try {
  if (command === 'mcp') await startMcp();
  else if (command === 'serve') await startHttp();
  else if (command === 'deliver') await deliverFromHook();
  else if (command === 'capture') await captureFromHook();
  else if (command === 'extract') console.log(JSON.stringify(await extractOnce(), null, 2));
  else if (command === 'install-hooks' || command === 'uninstall-hooks') console.log(JSON.stringify(await changeHooks(), null, 2));
  else if (command === 'activate' || command === 'deactivate') console.log(JSON.stringify(await changeActivation(), null, 2));
  else if (command === 'sharing') console.log(JSON.stringify(await changeSharing(), null, 2));
  else {
    const result = await runOneShot();
    if (result !== null && result !== undefined) console.log(JSON.stringify(result, null, 2));
    if (command === 'doctor' && result?.ok !== true) process.exitCode = 1;
  }
} catch (error) {
  console.error(`ShadowGraph ${command || 'command'} failed: ${error.message}`);
  process.exitCode = 1;
}
