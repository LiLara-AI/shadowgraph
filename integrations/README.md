# ShadowGraph integrations

For the demonstrated automatic Windows workflow, start with the [Codex wrapper](../README.md#quick-start-windows-codex).
The client configurations below provide explicit MCP access and existing optional hooks.

ShadowGraph is a local decision ledger and unified memory kernel for AI agents. The MCP server is stdio-based and ships inside the package; the package is not published to npm.

## Install and diagnose

The package remains `private: true` and is not published to the npm registry. Install the published `v0.44.4` Technical Preview as the [main README](../README.md#1-install) describes, or use its pinned GitHub source tag.

Choose setup options:

```bash
npm install --global github:LiLara-AI/shadowgraph#v0.44.4
cd ~
shadowgraph setup
shadowgraph doctor
```

The MCP server uses unified user-home storage (`~/.shadowgraph/data.json`) unless it is launched in a directory that already holds `.shadowgraph/data.json`. CLI commands, including `setup` and `doctor`, use `.shadowgraph/data.json` in the current directory, so run them from your home directory (`cd ~`) to set up and check the same store the MCP server uses.
`SHADOWGRAPH_FILE` is an optional override. If shared multi-agent storage or a custom path is desired across multiple agents or tools, set `SHADOWGRAPH_FILE` to a real absolute path (e.g. `C:\shadowgraph\data.json` on Windows or `/shared/shadowgraph/data.json` on POSIX). If `SHADOWGRAPH_FILE` is omitted or contains an unreplaced placeholder, ShadowGraph safely falls back to default user-home storage (`~/.shadowgraph/data.json`).

Use `github:LiLara-AI/shadowgraph#v0.44.4` for the published 0.44.4 Technical Preview, including the memory-search and onboarding fixes through this release. Without the tag you get `main`. Read the [upgrade and rollback guide](../docs/migration.md) before switching versions.

The global install makes the `shadowgraph` binary available to GUI clients that may not launch from a project containing `node_modules/.bin`. If `shadowgraph doctor` is not found, add npm's global bin directory to the environment used by the client and restart it.

All templates recommend `SHADOWGRAPH_MCP_COMPACT=1`: 16 workflow tools with the same full-fidelity stored graph. To use all 35 tools, remove that environment variable or set it to `0`; compact mode is a tool-advertisement choice, not lossy storage.

The standard client registrations below omit `SHADOWGRAPH_FILE` by default, using safe unified user-home storage (`~/.shadowgraph/data.json`). If you want to use a shared custom store across clients, set `SHADOWGRAPH_FILE` explicitly to an absolute path on your filesystem (such as `C:\shadowgraph\data.json` on Windows or `/shared/shadowgraph/data.json` on POSIX). The other explicit choice is project-local `.shadowgraph/data.json`: launch the client in that project directory without setting `SHADOWGRAPH_FILE`. Later clients must use the same path and project; ShadowGraph never moves or merges stores.

## Claude Code

Copy-ready CLI registration at user scope:

```bash
claude mcp add --scope user --env SHADOWGRAPH_MCP_COMPACT=1 --transport stdio shadowgraph -- shadowgraph mcp
claude mcp list
```

To configure a shared custom store across tools, add `--env SHADOWGRAPH_FILE=<absolute-path-to-data.json>`.

Or copy `claude-code.mcp.json` to a project `.mcp.json`:

```json
{
  "mcpServers": {
    "shadowgraph": {
      "type": "stdio",
      "command": "shadowgraph",
      "args": ["mcp"],
      "env": {
        "SHADOWGRAPH_MCP_COMPACT": "1"
      }
    }
  }
}
```

Restart Claude Code after changing the configuration.

### Claude Code hooks: memory at session start and at each prompt

`claude-code.hooks.json` is the hook block that lets Claude Code receive relevant memory without a memory command: at `SessionStart` and `UserPromptSubmit` it runs `shadowgraph deliver --hook`, a read that never blocks or steers the host. It delivers at those two moments only, never within a turn, and its relevance is lexical. Add or remove it with:

```bash
shadowgraph install-hooks
shadowgraph uninstall-hooks
```

Both change `~/.claude/settings.json` (or the file `--settings` names, followed through any link to the file itself) only after you type `confirm` at a terminal; only a scratch file under the system's temporary directory is changed without asking. They keep every other setting and hook, and leave exactly one ShadowGraph generation. Run them with no Claude Code session open, since a session may rewrite its settings meanwhile (if the file changes while you decide, nothing is written). **Installing is not activating**: the installed hooks read nothing and print nothing until delivery is activated. A running Claude Code session keeps the hooks it started with until it is restarted.

Activation is a separate, logged step after its gate, naming the one store the hook will read:

```bash
shadowgraph activate delivery --evidence <gate-receipt> --store <path-to-data.json>
```

Only a project whose worktree binding that store has also recorded (`shadowgraph bind`, worktree type) is delivered, so a repository's own `.shadowgraph` files never choose what reaches the model. The hook reads that one store only: memory recorded in any other store, such as the project-local `.shadowgraph/data.json` the MCP server uses when `SHADOWGRAPH_FILE` is not set, is not delivered. So point the MCP server and `shadowgraph bind` at the same store (the same absolute `SHADOWGRAPH_FILE` if configured, or default user-home storage) before activating. While delivery or capture is active, `bind` refuses any other store before opening one (`binding_store_not_active`, naming the active store), and `doctor` reports the store the hooks read (`hooks.activeStore`) and whether it is the one it checked (`hooks.sameStore`). To turn delivery off, **deactivate first, then uninstall**: `shadowgraph deactivate delivery` silences every hook at once, including those running sessions still hold, and `shadowgraph uninstall-hooks` then removes the block. Run `deactivate` with the `SHADOWGRAPH_HOME` Claude Code's hooks see (by default none, so `~/.shadowgraph`), and check the record path it prints. Remove the hooks before uninstalling ShadowGraph, since each hook otherwise runs a command that no longer exists.

For a fixed build rather than whatever `shadowgraph` is on the path, `node scripts/install-runtime.mjs` installs a commit's packed build under `~/.shadowgraph/runtime/<commit>/`, and `install-hooks --runtime <directory>` and `activate delivery --runtime <directory>` name it.

`claude-code.capture-hooks.json` is the capture hook block (`shadowgraph install-hooks --capture`, removed with `uninstall-hooks --capture`): at `UserPromptSubmit`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `PreCompact` and `SessionEnd` it runs `shadowgraph capture --hook`, synchronously, which records each event's material, and the assistant's text read from the session's transcript at `Stop`, `PreCompact` and `SessionEnd`, into the private store only after the owner runs `shadowgraph activate capture` for that same store, and stays silent. Capture, too, covers only projects whose worktree binding that store recorded -- at the work tree's root or a folder holding it, so a git worktree or a repository checked out inside a bound folder counts as that folder's project -- and writes a JSON store only. To turn it off, `shadowgraph deactivate capture` first, then `uninstall-hooks --capture`.

`claude-code.coverage.json` states, for the Claude Code version it names as verified for delivery coverage (`verifiedVersion`, 2.1.288 at this commit; extraction has its own host profiles, see [extraction](../docs/extraction.md)), where each of the seven stages of experience lands at each trigger: delivery is covered at a new session's start and at each prompt, unverified at a start after resume, clear or compaction, and not available within a turn, which is a declared gap. Its `capture` block says what capture records at each event and reads from the transcript, how each item is identified, what it never captures, and what it declares -- among them that the transcript's format is a hypothesis the capture gate confirms.

Capture lifecycle controls are documented in [the API reference](../docs/api-reference.md#capture-lifecycle-controls): scoped inspection, terminal-confirmed retention/cancel/delete, and bounded expiry. Deactivation disables capture before cleanup and reports deferred cleanup honestly. Expiry can permanently prevent later re-extraction and transcript reconciliation for affected sessions; it never releases quarantine. Pinned capture activation requires the completed lifecycle build, and delivery over capture data requires the retention reader floor. Prepare and approve any real-host runtime change before installing or activating it.

## Cursor

Copy `cursor.mcp.json` to project `.cursor/mcp.json` or user `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "shadowgraph": {
      "type": "stdio",
      "command": "shadowgraph",
      "args": ["mcp"],
      "env": {
        "SHADOWGRAPH_MCP_COMPACT": "1"
      }
    }
  }
}
```

To configure a custom shared store, add `"SHADOWGRAPH_FILE": "<absolute-path-to-data.json>"` to `env`.

Enable the server in **Cursor Settings → MCP**, then restart/reload the client if it was already open.

## Codex

Copy-ready CLI registration:

```bash
codex mcp add shadowgraph --env SHADOWGRAPH_MCP_COMPACT=1 -- shadowgraph mcp
codex mcp list
```

To configure a shared custom store, add `--env SHADOWGRAPH_FILE=<absolute-path-to-data.json>`.

Or append `codex.mcp.toml` to `~/.codex/config.toml` (or a trusted project's `.codex/config.toml`):

```toml
[mcp_servers.shadowgraph]
command = "shadowgraph"
args = ["mcp"]
startup_timeout_sec = 30

[mcp_servers.shadowgraph.env]
SHADOWGRAPH_MCP_COMPACT = "1"
```

Restart Codex CLI/IDE after changing `config.toml`.

## Hermes Agent

Prefer the CLI so Hermes writes valid configuration itself:

```bash
hermes mcp add shadowgraph --command shadowgraph --connect-timeout 30 --env SHADOWGRAPH_MCP_COMPACT=1 --args mcp
```

To configure a shared custom store, add `--env SHADOWGRAPH_FILE=<absolute-path-to-data.json>`.

The resulting `mcp_servers` entry (also in `hermes.mcp.yaml`) is:

```yaml
mcp_servers:
  shadowgraph:
    command: "shadowgraph"
    args: ["mcp"]
    env:
      SHADOWGRAPH_MCP_COMPACT: "1"
    connect_timeout: 30
```

Restart Hermes after registration. Hermes exposes discovered tools with its `mcp_shadowgraph_` prefix.

## What was verified

- `scripts/check-integrations.mjs` validates every JSON template and the required Codex TOML/Hermes YAML launch fields, the Claude Code hook block (events, handler type, command, timeout, keys, and a delivery deadline below the timeout), and the coverage manifest (host and exact version, the same-turn gap, all seven stages per trigger, an uncovered trigger).
- The hook lifecycle -- install, activate, deliver, deactivate, uninstall -- runs in the test suite against scratch settings with the home directory redirected, and the clean-install smoke adds and removes the hooks with the installed binary. The host itself is exercised only at the activation gate.
- `scripts/smoke-package.mjs` builds a real tarball, installs it into a new directory whose path contains spaces, launches `shadowgraph mcp` only from that installed package, verifies 35 full and 16 compact tools, and performs MCP remember/restart/recall.
- `npm run check:mcp` runs pinned official Inspector strict checks in both modes, then the pinned Glama `mcp-proxy@6.4.3` gate.
- Product config shapes and commands follow the current official Claude Code, Cursor, Codex, and Hermes MCP documentation. A host application still needs to be installed locally to measure its own discovery UI and lifecycle.

## HTTP, dashboard, and optional Python wrapper

Run the local API with `shadowgraph serve`. The dashboard is served only from `http://127.0.0.1:8787/dashboard`; if `SHADOWGRAPH_API_TOKEN` is enabled, enter it in the password field. The page sends it only as an `Authorization` header and never writes it to cookies or local storage.

`hermes-agent.py` remains an optional Python callable wrapper around the same local HTTP API. Each helper takes `project` (default `"default"`, the project its record helpers write to) and sends it; `project=None` names no project, so reads return nothing and changes are refused. Other HTTP/OpenClaw/Antigravity examples are included for clients that do not consume stdio MCP.

## Agent loop

```text
Before work: context + recall/retrieve.
During work: record decisions, evidence, alternatives, scoped memory, facts, attempts, and links.
             (In compact profile, supersede an earlier choice via shadowgraph_record_decision with `supersedes`).
After work: record outcome and status.
            (In compact profile, update decision status via shadowgraph_record_outcome with `decisionStatus`;
             dedicated shadowgraph_update_status and shadowgraph_supersede are available in workflow/full profiles).
When conditions change: persist the changed fact, restart if needed, then review stored state.
```

See `agent-policy.md` for the copy-ready operating policy and the root README for deletion semantics.
