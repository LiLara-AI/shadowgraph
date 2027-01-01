#!/usr/bin/env node
// The pinned runtime (programme plan revision 6 §5): the real host never runs a
// working tree. At an activation gate the gate commit's packed build is
// installed into `<SHADOWGRAPH_HOME or ~/.shadowgraph>/runtime/<commit>/`,
// exactly as `npm pack` builds it from that commit, with `runtime.json`
// naming the commit, its tree and the tarball's SHA-256, and the tarball kept
// beside it. `shadowgraph install-hooks --runtime <dir>` and
// `shadowgraph activate delivery --runtime <dir>` then name it.
//
// `--update` is the one command for every later version: it fetches the
// published main branch, installs its newest commit (or `--commit`) and moves
// the active setup to it under the approval the owner already gave, so it asks
// nothing (src/activation.js updateActivation). It takes only a commit that is
// published there and newer than the one in service. It then removes the older
// builds, keeping the one before it: a session still open may run that one.
//
// usage: node scripts/install-runtime.mjs [--update] [--commit <revision>] [--home <directory>]
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { pinnedRuntime, runtimeHookCommand } from '../src/host-hooks.js';
import { confirmOwnerAction } from '../src/internal/owner-confirmation.js';
import { canonicalPath, isScratchFile } from '../src/internal/owner-files.js';
import { tarEntries } from '../src/internal/tar.js';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));

// Files and directories only, inside the target, a leading component dropped
// when asked (`package/` in an npm tarball).
async function extract(archive, target, strip = 0) {
  for (const { name, type, body } of tarEntries(archive)) {
    const parts = name.split('/').filter(Boolean).slice(strip);
    if (parts.length === 0 || parts.some((part) => part === '..')) continue;
    const path = resolve(target, ...parts);
    if (!path.startsWith(resolve(target) + sep)) continue;
    if (type === '5') await mkdir(path, { recursive: true });
    else if (type === '0') {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
    }
  }
}

function npmCli() {
  const candidates = [process.env.npm_execpath, join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'), join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')];
  const found = candidates.find((candidate) => candidate && candidate.endsWith('.js') && existsSync(candidate));
  if (!found) throw new Error('npm_not_found');
  return found;
}

// Only a build this script can install again is removed: published, older than the one in service, and holding exactly
// what its tarball holds. Anything else in the directory stays, as does a build that cannot be removed now.
async function removeOlderRuntimes(runtimes, home, commit, within) {
  const { capabilities = {}, history = [] } = JSON.parse(await readFile(join(home, 'activation.json'), 'utf8'));
  const previous = history.findLast((entry) => entry.change === 'update' && entry.runtimeCommit === commit)?.fromCommit;
  const removed = [];
  if (!previous) return removed;
  const kept = new Set([commit, previous, ...Object.values(capabilities).map((capability) => capability?.runtime?.commit)]);
  for (const entry of await readdir(runtimes, { withFileTypes: true })) {
    const path = join(runtimes, entry.name);
    if (!entry.isDirectory()) continue;
    try {
      // Renamed first, so that a removal cut short never leaves half a build under a commit's name.
      if (/^[0-9a-f]{40}\.removed$/u.test(entry.name)) await rm(path, { recursive: true, force: true });
      if (!/^[0-9a-f]{40}$/u.test(entry.name) || kept.has(entry.name) || !await within(entry.name, commit) || (await pinnedRuntime(path)).commit !== entry.name) continue;
      await rename(path, `${path}.removed`);
      await rm(`${path}.removed`, { recursive: true, force: true });
      removed.push(entry.name);
    } catch { /* The next update tries again. */ }
  }
  return removed;
}

const update = process.argv.includes('--update');
const args = process.argv.slice(2).filter((argument) => argument !== '--update');
const options = {};
for (let at = 0; at < args.length; at += 2) {
  const name = { '--commit': 'commit', '--home': 'home' }[args[at]];
  if (!name || !args[at + 1] || Object.hasOwn(options, name)) throw new Error('Usage: node scripts/install-runtime.mjs [--update] [--commit <revision>] [--home <directory>]');
  options[name] = args[at + 1];
}
const home = options.home ?? process.env.SHADOWGRAPH_HOME ?? join(homedir(), '.shadowgraph');
if (!isAbsolute(home)) throw new Error('runtime_home_not_absolute');
const git = async (...gitArgs) => (await run('git', gitArgs, { cwd: root, maxBuffer: 1024 ** 3, encoding: 'buffer' })).stdout;
if (update) await git('fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main');
const commit = (await git('rev-parse', '--verify', `${options.commit ?? (update ? 'refs/remotes/origin/main' : 'HEAD')}^{commit}`)).toString('utf8').trim();
const tree = (await git('rev-parse', '--verify', `${commit}^{tree}`)).toString('utf8').trim();
const runtime = await canonicalPath(join(home, 'runtime', commit));
if (!/shadowgraph/iu.test(runtime)) throw new Error(`runtime_path_must_name_shadowgraph (${runtime})`);
runtimeHookCommand(runtime);
const within = (older, newer) => git('merge-base', '--is-ancestor', older, newer).then(() => true, () => false);
if (update) {
  const { capabilities = {} } = JSON.parse(await readFile(join(home, 'activation.json'), 'utf8').catch(() => '{}'));
  const current = Object.values(capabilities).find((capability) => capability?.state === 'active')?.runtime?.commit;
  if (!/^[0-9a-f]{40}$/u.test(current ?? '')) throw new Error(`update_requires_active_setup (${home})`);
  if (!await within(commit, 'refs/remotes/origin/main')) throw new Error(`update_not_published (${commit} is not on the published main branch)`);
  if (!await within(current, commit)) throw new Error(`update_not_newer (${commit} does not follow ${current}, the version in service, or this checkout does not hold that version)`);
}

let result;
if (existsSync(runtime)) {
  const installed = await pinnedRuntime(runtime);
  if (installed.commit !== commit || installed.tree !== tree) throw new Error(`runtime_directory_differs (${runtime})`);
  result = { ...installed, installed: false };
} else {
  if (!update && !(await isScratchFile(join(runtime, 'runtime.json'))) && !await confirmOwnerAction('Install the pinned runtime', { runtime, commit, tree })) throw new Error(`runtime_requires_owner_confirmation (${runtime})`);
  const staging = await mkdtemp(join(tmpdir(), 'shadowgraph-runtime-'));
  try {
    const source = join(staging, 'source');
    await extract(await git('archive', '--format=tar', commit), source);
    const packed = JSON.parse((await run(process.execPath, [npmCli(), 'pack', '--ignore-scripts', '--json', '--pack-destination', staging], { cwd: source, maxBuffer: 64 * 1024 ** 2 })).stdout);
    const tarball = await readFile(join(staging, packed[0].filename));
    const partial = `${runtime}.partial-${randomUUID()}`;
    try {
      await extract(gunzipSync(tarball), partial, 1);
      await writeFile(join(partial, 'package.tgz'), tarball);
      await writeFile(join(partial, 'runtime.json'), `${JSON.stringify({ commit, tree, tarball: packed[0].filename, tarballSha256: createHash('sha256').update(tarball).digest('hex'), node: process.version }, null, 2)}\n`);
      await rename(partial, runtime);
    } catch (error) {
      await rm(partial, { recursive: true, force: true });
      throw error;
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  result = { ...(await pinnedRuntime(runtime)), installed: true };
}
if (update) {
  const { updateActivation } = await import(pathToFileURL(join(result.path, 'src', 'activation.js')).href);
  result.update = await updateActivation({ env: { ...process.env, SHADOWGRAPH_HOME: home }, runtime: result.path });
  // The update is in service by now, so nothing here may fail it.
  result.removed = await removeOlderRuntimes(dirname(runtime), home, commit, within).catch(() => []);
}
console.log(JSON.stringify({ ...result, command: runtimeHookCommand(result.path) }, null, 2));
