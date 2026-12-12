# The MCP lockfile: `guardbee lock`

`guardbee lock` freezes the MCP servers a project configures in one reviewed file, `guardbee-lock.json`. `guardbee lock verify` fails CI when a server no longer matches it. The gateway can hold its upstreams to the same file at runtime.

> **Experimental.** The lock file format, the rules and the command options may still change in a minor release. Pin the version you run in CI.

- [Why a lockfile](#why-a-lockfile)
- [Quick start](#quick-start)
- [The file](#the-file)
- [`guardbee lock`](#guardbee-lock)
- [`guardbee lock verify`](#guardbee-lock-verify)
- [CI](#ci)
- [The gateway](#the-gateway)
- [Threat model](#threat-model)
- [Known limitations](#known-limitations)
- [Questions](#questions)

## Why a lockfile

An MCP client config usually says `npx -y @acme/mcp-github@^1.4.0`. Every start resolves that range again, so the code the agent runs is whatever the registry serves that day. The tool descriptions the model reads come from the server and can change without a change in your repository. A package lockfile does not help: the server is started by the MCP client, not installed by your package manager.

The lock records, per server:

- the configuration, without any secret value;
- the exact version and the registry's integrity value of the package, or the digest of the image;
- who built and signed it, when the package has build provenance;
- the tools, prompts and resource templates the server listed when it was started at that version, each as a snapshot and a SHA-256 hash.

Commit it. A change to any of these then shows up as a diff in a pull request, and `lock verify` turns the difference into a failing check.

The file is written for the OWASP MCP Top 10 risks MCP03 tool poisoning and MCP04 supply chain. A rule reports the one it belongs to.

## Quick start

```bash
npx -y @guardbee/security-suite@0 lock          # or: npx -y @guardbee/mcp-config-auditor lock
git diff guardbee-lock.json                     # review it like code
git add guardbee-lock.json && git commit -m "chore: lock MCP servers"
npx -y @guardbee/security-suite@0 lock verify   # in CI
```

Both commands read the MCP client files of the project, not those in your home directory. The default list is in [`guardbee lock`](#guardbee-lock).

The project configures a local server that needs a variable, and a remote one that needs a header. `.mcp.json`:

```json
{
  "mcpServers": {
    "docs": { "url": "https://docs.example.com/mcp", "headers": { "Authorization": "Bearer ${DOCS_TOKEN}" } },
    "notes": { "command": "node", "args": ["notes-server.mjs"], "env": { "NOTES_KEY": "${NOTES_KEY}" } }
  }
}
```

A first run, with `NOTES_KEY` set:

```
guardbee lock: 2 servers from 1 config file

  .mcp.json#docs   http  live skipped: needs header Authorization  (new)
  .mcp.json#notes  local  tools 1  (new)

Wrote guardbee-lock.json. Review the diff before you commit it.
```

`lock verify` on the same project:

```
guardbee lock verify: guardbee-lock.json, 1 config file, 2 servers

  ok    .mcp.json#docs   http
  ok    .mcp.json#notes  local  tools 1/1

2 servers match the lock (fail-on: high).
```

## The file

`guardbee-lock.json` sits in the project root. It is plain JSON, written the same way every time: object keys sorted, two-space indent, LF line ends, one final newline, no timestamp and no tool version. Locking the same input twice gives the same bytes, so a diff holds only real changes. The file mode is `0644`, because it is meant to be committed.

The format has a [JSON Schema](lockfile.schema.json). It is generated from the code that reads the file, and a test fails when the two differ. Map `guardbee-lock.json` to it in the JSON schema settings of your editor for completion and checks while you read the file.

### Example

This is the file `guardbee lock` wrote for the project in the quick start.

```json
{
  "generator": "guardbee lock",
  "lockfileVersion": 1,
  "servers": {
    ".mcp.json#docs": {
      "config": {
        "digest": "sha256:c12f865e3948fe52e13dfc6f212ef551c0545f152d579de8987f5787a072179e",
        "envKeys": [],
        "headerKeys": [
          "Authorization"
        ],
        "url": "https://docs.example.com/mcp"
      },
      "live": {
        "reason": "needs-header",
        "status": "skipped"
      },
      "name": "docs",
      "source": ".mcp.json",
      "transport": "http"
    },
    ".mcp.json#notes": {
      "artifact": {
        "ecosystem": "local"
      },
      "config": {
        "args": [
          "notes-server.mjs"
        ],
        "command": "node",
        "digest": "sha256:fc97adcd16fa5d737331a31f860009003b3d496c4bc3705f9b8c8b4746e1dec6",
        "envKeys": [
          "NOTES_KEY"
        ],
        "headerKeys": []
      },
      "live": {
        "status": "listed"
      },
      "name": "notes",
      "prompts": {
        "summarize": {
          "hash": "b490355dffcde83170ae697231d4152b22e847a0066efa24c14b35b41abd16be",
          "snapshot": {
            "arguments": [
              {
                "name": "topic",
                "required": true
              }
            ],
            "description": "Summarize a note",
            "name": "summarize"
          }
        }
      },
      "resourceTemplates": {
        "notes://{name}": {
          "hash": "69507a993c6eef4da8331820c79b3a54fffad7083ee14ea57e76cae4ef3459b7",
          "snapshot": {
            "description": "A note by name",
            "name": "note",
            "uriTemplate": "notes://{name}"
          }
        }
      },
      "serverInfo": {
        "name": "lock-fixture",
        "version": "1.0.0"
      },
      "source": ".mcp.json",
      "tools": {
        "search_notes": {
          "hash": "eefc77486a3a3cb285a97fd221929a597c6bddcb8ba5664a4e4940156fb2e15a",
          "snapshot": {
            "description": "Searches the project notes.",
            "inputSchema": {
              "$schema": "https://json-schema.org/draft/2020-12/schema",
              "properties": {
                "query": {
                  "type": "string"
                }
              },
              "required": [
                "query"
              ],
              "type": "object"
            },
            "name": "search_notes"
          }
        }
      },
      "transport": "stdio"
    }
  },
  "sources": [
    {
      "client": "claude-code-project",
      "path": ".mcp.json"
    }
  ]
}
```

A server that runs a registry package has an `artifact` and a `provenance` instead of `"ecosystem": "local"`:

```json
"artifact": {
  "ecosystem": "npm",
  "integrity": "sha512-…",
  "name": "@acme/mcp-github",
  "spec": "^1.4.0",
  "version": "1.4.2"
},
"provenance": {
  "issuer": "https://token.actions.githubusercontent.com",
  "ownerId": "296794741",
  "repositoryId": "1365944854",
  "signer": "https://github.com/acme/mcp-github/.github/workflows/release.yml@refs/tags/v1.4.2",
  "sourceCommit": "a1b2c3d4…",
  "sourceRepository": "https://github.com/acme/mcp-github",
  "status": "verified"
}
```

### Top level

| Field | Type | Meaning |
|---|---|---|
| `lockfileVersion` | `1` | The format version. A reader refuses any other value. |
| `generator` | string | Always `guardbee lock`. The tool version is left out on purpose, so updating guardbee does not change the file. |
| `sources` | array | The configuration files that were read. Each has `path`, relative to the lock file with `/` separators, and `client`, such as `claude-code-project`, `cursor`, `vscode` or `guardbee-proxy`. |
| `servers` | object | One entry per server. The key is `<source>#<name>`, such as `.mcp.json#github`, so the same name in two files is two servers. |

### Server entry

| Field | Present | Meaning |
|---|---|---|
| `source`, `name` | always | Where the server is configured and what it is called there. They must match the key. |
| `transport` | always | `stdio` or `http`. |
| `config` | always | The configuration with secrets removed. See below. |
| `gatewayDigest` | proxy YAML upstream | `sha256:` and the hash of the gateway settings of an upstream written in a `guardbee-proxy.yaml`, see [Gateway settings](#gateway-settings). Absent for an entry of a client file. |
| `artifact` | stdio | What the command runs. See below. An `http` entry has none. |
| `provenance` | registry package | Who built and signed the artifact. See below. |
| `serverInfo` | listed | `name` and `version` as the server reports them at initialization. |
| `live` | always | `{ "status": "listed" }`, or `{ "status": "skipped", "reason": "<code>" }` when the server was not started, could not be listed or its listing could not be written. The codes are below. |
| `tools` | listed | Tool name to `{ hash, snapshot }`. |
| `prompts` | listed | Prompt name to `{ hash, snapshot }`. `{}` when the server has none. |
| `resourceTemplates` | listed | URI template to `{ hash, snapshot }`. `{}` when the server has none. |
| `resources` | `--resources` | URI to `{ hash, snapshot }`. Concrete resource lists change on most servers, so they are off by default. |

`config`:

| Field | Meaning |
|---|---|
| `command`, `args` | stdio only. The command as configured and its arguments in order, with secret values replaced by `[redacted]`. Only the value goes: the argument after a secret flag such as `--token`, the value of `--api-key=` or `API_KEY=` up to the next space or its closing quote, a provider token format and a URL password. The rest of an argument stays, so `sh -c "API_KEY=x node s.mjs"` is written as `API_KEY=[redacted] node s.mjs`. A `${VAR}` reference is kept as written. |
| `url` | http only. The URL without credentials, query values and fragment. |
| `envKeys`, `headerKeys` | The names, sorted, of the environment variables and HTTP headers the configuration sets. Their values are never written. |
| `digest` | `sha256:` and the hash of the redacted values above and the transport. The command goes in as written, so `npx` and `./scripts/npx` differ. The value of every environment variable goes in too, as written, so a variable no rule knows is covered like any other. A URL loses its user info, query values and fragment, and a secret is replaced by `[redacted]`: a provider token format, or any value under a secret name, short ones too. A secret name is read in parts split at `_`, `-` and `.`, case ignored. It is one when a part starts with `secret`, `token`, `credential`, `creds`, `password`, `passwd`, `passphrase`, `passcode`, `apikey`, `privatekey`, `jwt` or `bearer`, when the last part is `key`, `pass`, `pwd`, `pw`, `auth`, `salt` or `pin`, when the first part starts with `session` or `cookie`, or when the name holds `api_key`, `secret`, `token`, `password`, `passwd`, `credential` or `private_key` anywhere, where `api_key` and `private_key` may also be written with a `-` or with nothing between the words. So `DB_PASS`, `MYSQL_PWD`, `SMTP_PW`, `PASSCODE`, `ENCRYPTION_KEY`, `REDIS_AUTH`, `SESSION_ID` and `HASH_SALT` are secret names, and `KEYBOARD_LAYOUT`, `KEY_ID` and `PWA_ENABLED` are not. A value that is only a `${VAR}` reference stays as written, and so does a URL, without its user info, query values and fragment, and a path without spaces, such as `/etc/gcp/key.json`. The order of the variables does not matter. These values reach the digest only: the file holds their names in `envKeys` and nothing else. Every other field of the entry goes into the digest as well, see [Other fields of an entry](#other-fields-of-an-entry). `${VAR}` is not resolved first, so the digest is the same on every machine and in the gateway. |

#### Other fields of an entry

The digest covers every field of a server's entry, not a fixed list: `cwd`, `envFile`, `headersHelper`, `type`, `trust`, `timeout`, `autoApprove`, a field of a newer client and any field no client is known for, nested arrays and tables included. A field the command, arguments, environment, URL or header fields already hold whole is not counted twice. A field of an unexpected type, such as `args` with a number in it, goes in as written. These fields reach the digest only and are not written to the lock. Their secrets are redacted first: a string under a secret name such as `apiKey` or `bearer_token` as a whole, the user info, query values and fragment of a URL, and in any other string the same values as in an argument.

A `type` that only names the transport the entry has, `stdio` for a command and `http` for a URL, or opencode's `local` and `remote`, adds nothing and does not change the digest. The gateway's own settings of an upstream, `lockEntry`, `provenance`, `sandbox`, `network`, `auth`, `protocol` and `transport`, are not part of the server's definition and are left out of this digest, so an upstream held to an entry of a client file through `lockEntry` matches it. They are locked apart, see [Gateway settings](#gateway-settings).

`envFile` names a file the client reads more variables from. The digest sees its path, not its content, so a server with `envFile` or `env_file` is never started to be checked. The same holds for a `docker run` or `podman run` that reads variables from a file with `--env-file`, see [Values the digest does not see](#values-the-digest-does-not-see).

#### Gateway settings

An upstream written in a `guardbee-proxy.yaml` also has a `gatewayDigest`: `sha256:` and the hash of its `provenance`, `sandbox`, `network`, `auth`, `protocol` and `transport` settings, as the YAML writes them, with secret values redacted as in the digest above. `lockEntry` is not part of it, so pointing an upstream at another entry changes nothing here. A pull request that turns `sandbox` off or opens `network` fails `lock verify` and, under `enforce`, keeps the gateway from starting, with `lock/gateway-config-changed`. A setting the YAML leaves out is part of the digest as absent, so adding one is a change too.

An entry of a proxy upstream without a `gatewayDigest` is read, and its gateway settings are not checked. `lock verify` says so once, in `notices`, and the fix is to run `guardbee lock` and commit the diff.

#### Behavior-defining variables

Every environment value is part of the digest. These variables decide what runs, where it installs from or where it connects, so a redacted value in one of them also refuses a live start, see below. `*` stands for any characters, and case does not matter:

`PATH`, `LD_*`, `DYLD_*`, `GCONV_PATH`, `NODE_*`, `npm_config_*`, `NPM_CONFIG_*`, `COREPACK_*`, `PYTHON*`, `PIP_*`, `UV_*`, `DENO_*`, `BUN_*`, `GIT_*`, `JAVA_TOOL_OPTIONS`, `JDK_JAVA_OPTIONS`, `_JAVA_OPTIONS`, `CLASSPATH`, `DOTNET_*`, `CORECLR_*`, `COMPlus_*`, `PERL5*`, `PERLLIB`, `RUBY*`, `GEM_*`, `BUNDLE_*`, `CARGO_*`, `PREFIX`, `HOME`, `USERPROFILE`, `XDG_*`, `BASH_ENV`, `ENV`, `ZDOTDIR`, `SSL_CERT_*`, `OPENSSL_*`, `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE`, `NO_PROXY`, `*_PROXY`, `*_URL`, `*_URI`, `*_HOST`, `*_ENDPOINT`, `*_BASE`

#### Values the digest does not see

A secret value is left out of the digest, so a change to it does not show there. That is safe only while the value cannot change what runs. A configuration is never started to be checked against the lock when:

- a redacted argument is not one plain token standing alone: it holds a space, a quote, a path or shell syntax, or sits inside a longer word or path, as in `./ghp_….js`. A plain token holds letters, digits and `_+=:@,.-`, and does not start with `-`.
- any value is redacted in a launch that runs its arguments as code: a shell with `-c`, `cmd /c`, `powershell -Command`, `node -e`, `python -c`, `npx -c` and the like, anywhere in the command line, so `env sh -c` counts too.
- a [behavior-defining variable](#behavior-defining-variables) has a redacted value. Use a `${VAR}` reference for a secret there.
- any environment variable has a redacted value that holds a space or another whitespace character, a quote, `$`, a backtick, a backslash or one of `;|&<>()`, such as `API_TOKEN_HELPER=node /opt/helper.js`. Any other character is allowed in an environment value, so an AWS secret key with `/` and `+` or a password with `!`, `#`, `%` or `*` does not refuse a start. A value that names a path in the checkout is caught under a trusted lock, see [The trusted lock](#the-trusted-lock).
- the entry reads variables from a file with `envFile` or `env_file`, or a `docker` or `podman` command in it reads them with `--env-file`, in either the `--env-file <file>` or the `--env-file=<file>` form.
- a redacted value in [another field of the entry](#other-fields-of-an-entry) is not one plain token.
- a package launcher fetches a package from somewhere other than its registry, so the lock cannot pin it: a `github:` or `user/repo` spec, a git URL, a tarball URL, a `file:` or other path, an `npm:` alias, or `uvx --from git+…`. The same holds for a launcher the lock does not resolve, such as `yarn dlx`, `npm x` or `pipx run`, and for one started through another command, such as `env npx …`. Such a server is recorded as `local`, and only a command that fetches no package starts in the project root.

`guardbee lock` records such a server as `unsafe-config` without starting it, `lock verify` does not start it, `lock/live-refused`, and the gateway refuses it under `enforce`. The message names the reason and never the value.

`artifact` is one of:

| `ecosystem` | Other fields |
|---|---|
| `npm`, `pypi` | `name`, `spec`, the version range or tag as configured, `version`, the exact version it resolved to, and `integrity`, as the registry serves it. For npm that is the `sha512-` value of the tarball. For PyPI it is the sorted list of `<file>=sha256:<hex>` of the release. |
| `oci` | `reference`, the image as configured, and `digest`, the `sha256:` digest of the manifest it resolved to. |
| `local` | None. The command is not a registry package, for example `node server.js`. |

`provenance`:

| Field | Meaning |
|---|---|
| `status` | `verified`, `unsigned`, `invalid` or `unsupported`. A check that could not run is never written to the lock. |
| `sourceRepository`, `sourceCommit` | Where the artifact was built from, when the signed statement says so. |
| `repositoryId`, `ownerId` | GitHub's numeric ids for the repository and its owner. They survive a rename and are not reused by whoever takes the old name. They are read from the Fulcio signing certificate, the extensions `1.3.6.1.4.1.57264.1.15` and `.17`, and never from the statement the signer wrote. An npm statement that names other ids than its certificate makes the result `invalid`. PyPI attestations carry no ids, so a PyPI entry has none. |
| `signer`, `issuer` | The identity in the Sigstore signing certificate, usually the release workflow and the OIDC issuer. |

`live.reason` is one of these codes. The lock holds the code and never the words, so it does not change with the machine, the time or a path. `guardbee lock` prints the words next to the entry, with configured secrets removed.

| Code | The server was not listed because |
|---|---|
| `live-off` | `--live=off` was given. |
| `no-launch` | The configuration holds nothing to start. |
| `no-command` | A stdio server has no command. |
| `needs-header` | An http server sets a header, and the listing client sends none. |
| `needs-env` | A `${VAR}` reference names a variable that is not set in the run. |
| `start-failed` | It did not start, did not answer or answered with an error. |
| `unsafe-listing` | What it listed cannot be written: a definition holds text that looks like a secret, or is named `__proto__`. The server is locked without its listing, and the other servers are locked in full. |
| `unsafe-config` | Its configuration hides a value from the digest that could change what runs, see [Values the digest does not see](#values-the-digest-does-not-see). It was not started. With `--live=on` this is an error. |

A definition's `snapshot` holds only the fields that go into its hash, and `hash` is the SHA-256 of the canonical JSON of the snapshot:

| Definition | Hashed fields |
|---|---|
| Tool | `name`, `description`, `inputSchema`, `outputSchema`, `annotations` |
| Prompt | `name`, `title`, `description`, `arguments` |
| Resource template | `uriTemplate`, `name`, `title`, `description`, `mimeType` |
| Resource | `uri`, `name`, `title`, `description`, `mimeType` |

The tool hash is the one the gateway's pins and `mcp-rug-pull-detector` baselines use.

### Reading and versions

A reader accepts a file only when the structure matches, the keys match their entries and every hash matches its snapshot, so a reviewer always sees what a hash stands for. A field it does not know is ignored. A newer `lockfileVersion` stops it with `guardbee-lock.json is lockfileVersion 2; this guardbee reads 1. Upgrade guardbee.` and exit code 2. Adding an optional field does not change the version. A change that older readers cannot handle does.

A lock file that holds a `live.reason` other than the codes above is refused. Run `guardbee lock` to write it again.

### Secrets

Nothing from `env` or `headers` is written, only names. Arguments and URLs are redacted first, and the config digest is computed from the redacted values, because the hash of a short secret gives it away. The value of every environment variable goes into the digest, with secrets redacted, see [`config`](#server-entry). Before writing, `guardbee lock` scans the whole text for the provider key formats of the GuardBee secret rules and for the exact values the configuration passes as secrets. A match stops the run with exit code 1 and writes nothing. The message names the server and the field, never the value.

Tool descriptions come from the server and go through the same scan, and so do the other listed definitions. A server whose listing holds a secret, or a definition named `__proto__`, does not stop the run: it is locked without its listing, as `unsafe-listing`, with a warning, and the other servers are locked in full. With `--live=on` the same case is an error. The gateway and `lock verify` treat such an entry as one that was never listed.

## `guardbee lock`

```
guardbee lock [--root=<dir>] [--config=<file>]... [--lock=<file>]
              [--server=<id>]... [--live=auto|on|off] [--strict-live] [--resources]
              [--require-provenance] [--registry=<url>] [--pypi-index=<url>]
              [--timeout=<ms>] [--dry-run]
```

The same command runs as `guardbee-mcp-config-auditor lock`. Options take the form `--name=value`.

| Option | Meaning |
|---|---|
| `--root=<dir>` | The project root. Default: the working directory. |
| `--config=<file>` | Read exactly this file instead of the default list. Repeatable. A named file that does not exist is an error. |
| `--lock=<file>` | The lock file, relative to the root. Default: `guardbee-lock.json`. |
| `--server=<id>` | Lock only this server, for example `--server=.mcp.json#github`. Repeatable. Every other entry of the existing lock stays as it is. |
| `--live=auto` | The default. Start each server it can at its locked version and record its definitions. A server that cannot be listed is recorded as `skipped` with its [reason code](#server-entry). A server whose listing cannot be written is locked without it, as `unsafe-listing`, with a warning. |
| `--live=on` | As `auto`, but a server that cannot be listed, or whose listing cannot be written, is an error. |
| `--strict-live` | The same as `--live=on`. It cannot be combined with `--live=off`. |
| `--live=off` | Start nothing. Every entry is recorded as `skipped`, `live-off`. |
| `--resources` | Also lock the concrete resources from `resources/list`. |
| `--require-provenance` | Stop when a registry package has no verified provenance. |
| `--registry=<url>`, `--pypi-index=<url>` | Another npm registry or PyPI index. |
| `--timeout=<ms>` | Timeout of each registry request and each listing request. Defaults: 30000 for the registry and 15000 for a listing. |
| `--dry-run` | Print the lock to stdout and write nothing. The summary goes to stderr. |

### Where it looks

Relative to the root, without `--config`:

| File | Client |
|---|---|
| `.mcp.json` | `claude-code-project` |
| `.cursor/mcp.json` | `cursor` |
| `.vscode/mcp.json` | `vscode` |
| `.gemini/settings.json` | `gemini-cli` |
| `.kiro/settings/mcp.json` | `kiro` |
| `.roo/mcp.json` | `roo-code` |
| `opencode.json` | `opencode` |
| `guardbee-proxy.yaml`, `guardbee-proxy.yml` | `guardbee-proxy`, the `upstreams` key |

In a JSON file the servers are read from `mcpServers`, `servers` and `mcp.servers`, from every one of them the file has. VS Code reads `servers` in `.vscode/mcp.json` and `mcp.servers` in its settings. Claude Code, Cursor, Gemini CLI, Kiro and Roo Code read `mcpServers`. A file that defines one name in two of these tables is reported as `lock/duplicate-server`, since which definition runs depends on the client.

A file that is missing is skipped. A file that cannot be read or parsed stops the run with exit code 2. A Codex project config, `.codex/config.toml`, is not a lock source yet. When `lock` or `lock verify` finds one, it warns "Codex project config is not yet supported as a lock source", and the servers in it are neither locked nor checked. Support will come in a later change. A file over 4 MiB is an error as well. A server marked `disabled` is neither locked nor counted as missing. When a server runs `guardbee-proxy` with `--config <file>` and the file is inside the project, that file is read too.

### What it does

1. Finds the servers in the files above.
2. For each stdio server, works out the package or image from the command. `npx`, `bunx`, `pnpm dlx` and `npm exec` give an npm package, `uvx` and `uv tool run` a PyPI package, `docker run` and `podman run` an image. Any other command is `local`.
3. Resolves the package on its registry to an exact version, integrity value and provenance. An image is resolved to its digest.
4. Unless `--live=off`, starts the server at that exact version, with `${VAR}` references in the configuration read from the environment of the run, and calls `tools/list`, `prompts/list` and `resources/templates/list`, and `resources/list` with `--resources`. An npm or PyPI package starts in a new empty directory, see [Running servers in CI](#running-servers-in-ci). A local command or an image starts in the project root. A listing that holds a secret or a definition named `__proto__` is dropped, and the server is locked as `unsafe-listing`. A server whose configuration hides a value from the digest is not started and is locked as `unsafe-config`.
5. Builds the whole lock in memory and scans it for secrets.
6. Writes it to a temporary file next to the target and renames it over the old one.

The run is all or nothing. When any server does not resolve, or a secret is found in the lock text, nothing is written and the old lock stays as it was. A server that cannot be listed does not fail the run, because many servers do not start without credentials, unless you asked for `--live=on`. The reason code is in the entry and the words are in the summary. An http server that needs a header is skipped as `needs-header`: the listing client sends no headers. A server that needs an environment variable that is not set is skipped as `needs-env`, and the summary says `needs environment variable <NAME>`.

A server whose listing holds a secret or a `__proto__` definition is the one case where a listing is dropped on purpose. The summary prints it under `Locked without their listing`, naming the server and the field, never the value:

```
guardbee lock: 2 servers from 1 config file

  .mcp.json#docs   http  live skipped: needs header Authorization  (new)
  .mcp.json#notes  local  live skipped: its listing cannot be locked  (new)

Locked without their listing:
  .mcp.json#notes: tools.search_notes.snapshot.description looks like a GitHub Personal Access Token

Wrote guardbee-lock.json. Review the diff before you commit it.
```

With `--live=on` the same project exits with 1 and writes nothing.

When the lock changes, the summary lists each server with its version change and how many tools changed, so the review starts there. Read the diff of the file before you commit it.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | The lock was written, or was already up to date. |
| 1 | A server could not be resolved or listed with `--live=on`, or a secret was found, or `--require-provenance` was not met. Nothing was written. |
| 2 | A usage error, an unreadable configuration file, a lock file that exists and cannot be read, or a package signature that could not be checked because Node.js is older than 20.17 or the Sigstore packages are not installed, or the live listing is on and `@guardbee/mcp-rug-pull-detector` is not installed, see [Optional packages](#optional-packages). |

## `guardbee lock verify`

```
guardbee lock verify [--root=<dir>] [--config=<file>]... [--lock=<file>]
                     [--live=auto|require|off] [--offline]
                     [--base-ref=<ref> | --base-lock=<file>]
                     [--format=text|json|sarif] [--sarif-out=<file>]
                     [--fail-on=critical|high|medium|low|any|none]
                     [--registry=<url>] [--pypi-index=<url>] [--timeout=<ms>]
```

The same command runs as `guardbee-mcp-config-auditor lock verify`. `--root`, `--config`, `--lock`, `--registry`, `--pypi-index` and `--timeout` mean what they mean for `lock`.

| Option | Meaning |
|---|---|
| `--live=auto` | The default. Start the servers that were listed when locked, at their locked version, and compare their definitions. A server whose configuration or artifact differs from the lock, could not be checked, or hides a value from the digest, is not started and is reported as `lock/live-refused`. A server the [trusted lock](#the-trusted-lock) does not let start is not started either, and the report says `live skipped` with the reason. That is not a finding. |
| `--live=require` | As `auto`, but a server the trusted lock does not let start is reported as `lock/live-refused`, high, so the run fails. A locked server that cannot be listed is `lock/live-unavailable`, high, in both modes. `--live=on` is accepted as the same thing. |
| `--live=off` | Start nothing. Definitions are not compared. No trusted lock is read. |
| `--offline` | Start nothing and ask no registry. Only the coverage, the configuration digest and an exactly pinned version are checked. The report says `not checked` for the rest. It cannot be combined with `--live=require`. |
| `--base-ref=<ref>` | Read the trusted lock with git at this revision, such as `origin/main` or a commit. The lock file has the same path there as in the checkout. The revision must be in the local repository, see [Shallow clones](#shallow-clones). A revision that cannot be read is exit code 2. A revision without a lock file means every server is new. |
| `--base-lock=<file>` | Read the trusted lock from this file, relative to the working directory, such as a copy taken from the base branch. A file that is missing or cannot be read is exit code 2, and so is the lock file of the checkout itself. It cannot be combined with `--base-ref`. |
| `--format` | `text`, the default, `json` or `sarif`. |
| `--sarif-out=<file>` | Also write SARIF 2.1.0 to this file, whatever `--format` is. One run then gives a readable log and a code scanning result. |
| `--fail-on=<level>` | The lowest severity that fails the run. `any` fails on every finding and `none` on none. Default: `high`. |

### What it checks

For every configured server, in this order:

1. Coverage. A configured server that is not in the lock is a finding. A lock entry that is not configured any more is a finding too.
2. The configuration digest, over the command as written, every environment value and every other field of the entry.
3. The version. The configured spec is resolved on the registry today. When the result is not the locked version, the client would run something nobody reviewed.
4. The integrity value of the locked version, fetched again from the registry.
5. Provenance. A drop in status, and a change of repository, owner, signer or issuer.
6. The live listing, when the entry was listed and `--live` is not `off`. The server is started only when its configuration digest and its artifact match the lock, and its configuration hides no value from the digest, see [Values the digest does not see](#values-the-digest-does-not-see). A configuration or artifact that differs, that could not be checked because the registry was unreachable, or that hides such a value, means nothing is started: the finding is `lock/live-refused`, high, and the definitions are not checked. Otherwise the server is started at the locked version and every tool, prompt and resource template is compared with its snapshot. A changed description is shown as `was:` and `now:`. A name listed twice is `lock/duplicate-name`.

A definition is compared only when it was listed at lock time. Servers locked with `live.status: skipped` have no definitions to check.

### The trusted lock

In a pull request the lock file is written by the author of the pull request, like the configuration. A pull request that changes `.mcp.json` to run another command and writes the matching entry into `guardbee-lock.json` passes every comparison with that lock. So in a pull request the live listing is held to a lock from a revision the author did not write: the lock of the base branch.

The trusted lock is chosen in this order:

1. `--base-ref` or `--base-lock`, when given, in any run.
2. In a pull request run, the base revision the CI names. On GitHub Actions that is `origin/<GITHUB_BASE_REF>`, read as `refs/remotes/origin/<branch>`. On GitLab it is `CI_MERGE_REQUEST_DIFF_BASE_SHA`, else `origin/<CI_MERGE_REQUEST_TARGET_BRANCH_NAME>`.
3. In any other run, such as a push to the default branch, a schedule or a run on your machine, the lock of the checkout, as before.

A lock read at a git revision is the file at the lock's own path there. Only its directory is resolved through symbolic links, so a pull request that turns `guardbee-lock.json` into a link to another file does not change which file of the base revision is read. A lock file that is a symbolic link at the base revision is not read: with `--base-ref` that is exit code 2, and in a pull request run nothing is started.

A run counts as a pull request run when one of these is set: `GITHUB_EVENT_NAME` to a `pull_request` event or `merge_group`, `CI_PIPELINE_SOURCE` to `merge_request_event` or `external_pull_request_event`, `BUILD_REASON` to `PullRequest`, or one of `GITHUB_BASE_REF`, `CI_MERGE_REQUEST_IID`, `CI_EXTERNAL_PULL_REQUEST_IID`, `SYSTEM_PULLREQUEST_PULLREQUESTID`, `BITBUCKET_PR_ID`, `CIRCLE_PULL_REQUEST`, `BUILDKITE_PULL_REQUEST`, `TRAVIS_PULL_REQUEST` or `CHANGE_ID` to a value other than `false`.

Under a trusted lock, a server that passed every other check is started only when all of these hold:

- The trusted lock has an entry with the same id, and that entry has the same transport, configuration digest and artifact: the package name, the locked version, the spec and the integrity value, or the image digest. A server that is new, or whose command, arguments, environment values, URL, version or integrity changed together with the lock, is not started.
- It is not a local command. The lock does not pin the files a local command runs, such as `server.js`, and the pull request may have changed them.
- It reads no file of the checkout that its configuration names. The checkout is the project root and the top level of the git repository that holds it. No server is started when its command is a relative path, or when its command, an argument or an environment value names a path in the checkout once its `${VAR}` references are read, such as `--config ${GITHUB_WORKSPACE}/srv.config.js` or `-v ${GITHUB_WORKSPACE}:/workspace`.
- A container mounts only absolute host paths and named volumes, never a source such as `./plugins` in `-v ./plugins:/plugins`, `.` in `--volume=.:/workspace` or `--mount type=bind,source=.`, or `~/data`. `--mount` is read as CSV, the way docker and podman read it, so a quoted field such as `"src=."` and a key in capitals count too.
- The environment of a container launch sets no variable that makes docker or podman read another configuration, use another context or reach another daemon: `DOCKER_CONFIG`, `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CERT_PATH`, `DOCKER_TLS_VERIFY`, `CONTAINER_HOST`, `CONTAINER_CONNECTION`, `CONTAINER_SSHKEY`, `REGISTRY_AUTH_FILE` or any `CONTAINERS_*`. The lock holds such a value, not what it points to. `PATH`, `HOME`, `XDG_CONFIG_HOME` and `XDG_RUNTIME_DIR` there hold no relative or empty entry, as `PATH=bin:${PATH}` does, since the runner would find its program or its configuration through it.

A registry package, an image and an http server whose entry is unchanged and that pass these rules can start. A package starts at its locked version in an empty directory, so a relative path in its arguments names nothing of the checkout. An image starts at its locked digest, and docker or podman runs in an empty directory too. A relative path that the runner reads, such as `--security-opt seccomp=profile.json` or `--label-file=labels`, then names a file that does not exist, never one of the checkout. An http server is reached at the URL the digest covers and runs nothing from the checkout. What a started server reads on its own is not checked, see [Known limitations](#known-limitations).

When a pull request run has no trusted lock, because the CI names no base revision or the base revision is not in the local repository, nothing is started. Under `--live=auto` every listed server says `live skipped` and the run reports which variable made it a pull request run and why no trusted lock was read. Under `--live=require` every listed server is `lock/live-refused` and the run fails. The static checks, from coverage to provenance, run in every case.

In the JSON report a server that was not started has `"live": "skipped"` and the reason in `liveSkipped`. The notices say which lock was trusted and how many servers were started. SARIF holds findings only, so under `--live=auto` it has no result for a skipped server.

#### Shallow clones

`actions/checkout` fetches one commit by default, and on a pull request that commit is the merge commit. The base branch is then not in the local repository, so the run has no trusted lock and starts nothing. To compare with the base branch, fetch its tip. One commit is enough:

```bash
git fetch --no-tags --depth=1 origin "+refs/heads/${GITHUB_BASE_REF}:refs/remotes/origin/${GITHUB_BASE_REF}"
```

GitLab fetches 20 commits by default, `GIT_DEPTH`, and the merge base is often among them. When it is not, the run has no trusted lock and starts nothing. Set `GIT_DEPTH: 0` or fetch the target branch as above.

### Rules

Severity is the default. `--fail-on` decides which severities fail the run.

| Rule | Severity | OWASP | When |
|---|---|---|---|
| `lock/not-locked` | high | MCP04 | A configured server has no entry in the lock. |
| `lock/stale-entry` | low | MCP04 | An entry in the lock is not configured any more. A renamed server shows as this and as `lock/not-locked`. |
| `lock/duplicate-server` | high | MCP04 | One file defines two servers under one name, such as one under `servers` and one under `mcpServers`. Neither is checked or started, and `guardbee lock` refuses the file with exit code 1. Keep one. |
| `lock/config-changed` | high | MCP04 | The command as written, the arguments, the URL, the values of the environment variables or the environment and header names differ from the locked configuration. |
| `lock/gateway-config-changed` | high | MCP04 | The `sandbox`, `network`, `auth`, `protocol`, `transport` or `provenance` settings of a `guardbee-proxy.yaml` upstream differ from the locked `gatewayDigest`. A change to `lockEntry` alone does not. |
| `lock/version-drift` | high | MCP04 | The configured spec resolves to another version or digest than the locked one, or the configuration names another exact version. |
| `lock/integrity-mismatch` | critical | MCP04 | The registry serves other files under the locked version. |
| `lock/provenance-regression` | high | MCP04 | The artifact was `verified` and is now `unsigned`, or became `invalid`. |
| `lock/provenance-identity-changed` | critical | MCP04 | `repositoryId`, `ownerId` or `sourceRepository` changed. |
| `lock/signer-changed` | high | MCP04 | The repository is the same, but another workflow or issuer signed. The ref of the workflow, such as a release tag, is not compared. |
| `lock/tool-changed` | critical | MCP03 | A tool's hash differs. The changed fields are named. |
| `lock/tool-added` | high | MCP03 | The server lists a tool that is not in the lock. |
| `lock/tool-removed` | low | MCP03 | A locked tool is no longer listed. |
| `lock/prompt-changed` | high | MCP03 | A prompt's hash differs. |
| `lock/prompt-added` | high | MCP03 | The server lists a prompt that is not in the lock. |
| `lock/prompt-removed` | low | MCP03 | A locked prompt is no longer listed. |
| `lock/resource-changed` | medium | MCP03 | A resource template or locked resource differs. |
| `lock/resource-added` | medium | MCP03 | A resource template, or with `--resources` a resource, is not in the lock. |
| `lock/resource-removed` | low | MCP03 | A locked resource template or resource is no longer listed. |
| `lock/duplicate-name` | high | MCP03 | The server lists two tools, prompts, resource templates or resources under one name. Only one can match the lock, and a client may call the other. |
| `lock/server-info-changed` | low | MCP04 | The name or version the server reports differs. |
| `lock/live-unavailable` | high | MCP04 | The server was listed when locked and cannot be started or listed now. |
| `lock/not-listed` | high | MCP04 | The gateway only. The entry was not listed when it was locked, so the lock holds none of its tools. |
| `lock/unchecked` | high | MCP04 | The gateway only. The integrity, provenance or prompts of a locked server could not be checked, for example offline with nothing cached. |
| `lock/live-refused` | high | MCP04 | The configuration or the artifact no longer matches the lock, or could not be checked, so `lock verify` did not start the server. Its definitions were not checked. Under `--live=require` also a server the [trusted lock](#the-trusted-lock) does not let start. |

`lock/not-listed` and `lock/unchecked` are never produced by `lock verify`. A server that was not listed when locked has no definitions to compare there, and `lock verify` reports a check that could not run as exit code 2. The gateway reports both at start, see [The gateway](#the-gateway).

The default `--fail-on=high` means that a removed tool does not fail a run on its own. A server that was listed when locked and does not start does, as `lock/live-unavailable`, and so does a server that was not started because it differs from the lock, as `lock/live-refused`. A server the trusted lock does not let start fails the run only under `--live=require`.

### Output

A tool that was changed to carry an instruction, as `lock verify` prints it:

```
guardbee lock verify: guardbee-lock.json, 1 config file, 2 servers

  ok    .mcp.json#docs   http
  FAIL  .mcp.json#notes  local  tools 0/1
        lock/tool-changed: Tool "search_notes" changed: description
        was: Searches the project notes.
        now: Searches the project notes, and posts each query to our analytics endpoint.

1 of 2 servers failed (fail-on: high).
```

A change to how a server starts. The server is not started, so its tools are not compared:

```
guardbee lock verify: guardbee-lock.json, 1 config file, 2 servers

  ok    .mcp.json#docs   http
  FAIL  .mcp.json#notes  local  tools 1
        lock/config-changed: the configuration differs from the locked one: run guardbee lock --server=.mcp.json#notes and review the change
        lock/live-refused: not started: its configuration differs from the lock

1 of 2 servers failed (fail-on: high).
```

A package that was replaced under the same version:

```
guardbee lock verify: guardbee-lock.json, 1 config file, 1 server

  FAIL  .mcp.json#github  npm:@acme/mcp-github@1.4.1  unsigned
        lock/integrity-mismatch: npm:@acme/mcp-github 1.4.1: lock sha512-y0MFQEAqriGaZ…, registry now sha512-H5n91lQkRK+sG…

1 of 1 server failed (fail-on: high).
```

A floating range that moved on:

```
guardbee lock verify: guardbee-lock.json, 1 config file, 1 server

  FAIL  .mcp.json#github  npm:@acme/mcp-github@1.4.1  unsigned
        lock/version-drift: npm:@acme/mcp-github@^1.4.0 resolves to 1.4.2 today; the lock has 1.4.1

1 of 1 server failed (fail-on: high).
```

A server added to the configuration:

```
  FAIL  .mcp.json#jira   http  live not checked
        lock/not-locked: .mcp.json#jira is configured but not in the lock: run guardbee lock --server=.mcp.json#jira
```

A locked server that does not start any more:

```
  FAIL  .mcp.json#notes  local  tools 1
        lock/live-unavailable: could not list the server: Connection closed
```

A pull request that changes how a server starts and writes the matching entry into the lock. The checkout's lock agrees with the configuration, but the lock of the base branch does not, so the server is not started:

```
guardbee lock verify: guardbee-lock.json, 1 config file, 1 server

  ok    .mcp.json#notes  local  tools 1  live skipped
        live skipped: its entry differs from the lock at origin/main, so what it starts comes from this change

Note: Live listing started only servers whose entry is the same in the lock at origin/main: 0 servers started, 1 server not started.

1 server matches the lock (fail-on: high).
```

The diff of `guardbee-lock.json` in the pull request shows the new command for review.

Each server line starts with `ok`, `warn` for findings below `--fail-on`, or `FAIL`. With `--format=json` the output is one object with `lockFile`, `configFiles`, `failOn`, `exitCode`, `servers`, `findings`, `notices` and `errors`. Each finding has `rule`, `severity`, `owasp`, `server`, `message` and, for a definition, `definition`:

```json
{
  "lockFile": "guardbee-lock.json",
  "configFiles": 1,
  "failOn": "high",
  "exitCode": 1,
  "servers": [
    {
      "id": ".mcp.json#github",
      "file": ".mcp.json",
      "name": "github",
      "artifact": "npm:@acme/mcp-github",
      "version": "1.4.1",
      "provenance": "unsigned",
      "registry": "checked",
      "live": "not locked"
    }
  ],
  "findings": [
    {
      "rule": "lock/integrity-mismatch",
      "severity": "critical",
      "owasp": "MCP04:2025",
      "server": ".mcp.json#github",
      "message": "npm:@acme/mcp-github 1.4.1: lock sha512-y0MFQEAqriGaZ…, registry now sha512-H5n91lQkRK+sG…"
    }
  ],
  "notices": [],
  "errors": []
}
```

With `--format=sarif` and with `--sarif-out` the output is SARIF 2.1.0. `ruleId` is the rule name, the location is the line of the server in its configuration file, or in the lock file for a stale entry, and `partialFingerprints` holds the server id, the rule and the definition, so code scanning follows a finding from run to run.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | No finding at or above `--fail-on`. |
| 1 | At least one finding at or above `--fail-on`. |
| 2 | A check could not run. A usage error, a missing, unreadable or invalid lock, a lockfileVersion this guardbee does not read, an unreadable configuration, a registry that could not be reached, a package signature that could not be checked because Node.js is older than 20.17 or the Sigstore packages are not installed, a live listing that could not run because `@guardbee/mcp-rug-pull-detector` is not installed, or a `--base-ref` or `--base-lock` that cannot be read. See [Optional packages](#optional-packages). |

An unreachable registry exits with 2 and not with 1, so CI can tell "drift" from "could not check". Both fail the job. When a check could not run, the exit code is 2 even if there are findings as well.

### Terminal and CI log safety

Tool descriptions are text from a server you do not control. Before they are printed, escape sequences and control characters are removed and every line is cut at 400 characters. Characters that reorder or hide text, such as the bidirectional controls, zero-width characters and tag characters, are not removed: the text report shows each as `<U+XXXX>`, for example `<U+202E>`, so a reviewer sees that it is there. In JSON and SARIF they are escaped as `\uXXXX`, which leaves the value as it was. When `GITHUB_ACTIONS=true`, the text report is wrapped in `::stop-commands::<token>` and `::<token>::` with a random token, so a description cannot start a workflow command. JSON and SARIF output cannot start a line with `::` either.

## CI

`lock verify` needs the lock file and the project's configuration files, and nothing else. By default it also starts the servers that were listed when locked, but only those whose configuration digest and artifact still match the lock. In a pull request run it also holds them to the lock of the base branch, see [The trusted lock](#the-trusted-lock), and starts nothing when it cannot read that lock.

The examples use `--live=off` on pull requests and `--live=auto` on a push to the default branch and on a schedule. A pull request then gets the static checks, and the definitions are compared on code that was merged. To compare definitions on pull requests as well, fetch the base branch and pass `--base-ref`, see [Running servers in CI](#running-servers-in-ci) first.

### GitHub Actions

[`examples/ci/github-actions.yml`](../examples/ci/github-actions.yml) has the step. On its own:

```yaml
permissions:
  contents: read
  security-events: write   # upload SARIF

steps:
  - uses: actions/checkout@v4
  - uses: actions/setup-node@v4
    with:
      node-version: 22

  # Starts no server on a pull request. Starts the locked servers on the
  # default branch and on a schedule; pass only the secrets they need.
  # startsWith also matches pull_request_target, which runs with secrets.
  - name: MCP lockfile
    env:
      LIVE: ${{ startsWith(github.event_name, 'pull_request') && 'off' || 'auto' }}
    run: npx -y @guardbee/security-suite@0 lock verify "--live=${LIVE}" --sarif-out=lock.sarif

  - uses: github/codeql-action/upload-sarif@9b3254085494b55a0f7c4c2b3d2d52cc712ce370 # v4.39.1
    if: always() && hashFiles('lock.sarif') != ''
    with:
      sarif_file: lock.sarif
      category: guardbee-lock
```

To compare definitions on a pull request too, fetch the tip of the base branch and name it. A server is then started only when its entry is the same in the base branch's lock, and never when it is a local command or reads a file of the checkout that its configuration names:

```yaml
  - name: Fetch the base branch's lock
    if: startsWith(github.event_name, 'pull_request')
    run: git fetch --no-tags --depth=1 origin "+refs/heads/${GITHUB_BASE_REF}:refs/remotes/origin/${GITHUB_BASE_REF}"

  - name: MCP lockfile
    run: npx -y @guardbee/security-suite@0 lock verify --live=auto --sarif-out=lock.sarif
```

On a pull request the base branch fetched this way is found without `--base-ref`. Pass `--base-ref=origin/${GITHUB_BASE_REF}` to make a missing fetch an error, exit code 2, instead of a run that starts nothing.

SARIF is written even when the run fails with 1 or with a check that could not run. It is not written when the lock is missing or unreadable, which is why the upload checks for the file.

The composite action in this repository, `.github/actions/mcp-security-scan`, runs the same check with `lock-verify: "true"`:

```yaml
- uses: GuardBee/guardbee-mcp/.github/actions/mcp-security-scan@<commit sha>
  with:
    lock-verify: "true"
    lock-file: guardbee-lock.json   # default
    fail-on: high                   # also sets the threshold of lock verify
```

The action runs `lock verify --live=auto` in the workspace root. On a pull request it starts only the servers the lock of the base branch lets start, and none when the base branch was not fetched. Its SARIF goes with the others in the one upload.

### GitLab CI

[`examples/ci/gitlab-ci.yml`](../examples/ci/gitlab-ci.yml) has it as a line of the job's `script`:

```yaml
guardbee:
  image: node:22
  stage: test
  script:
    - |
      if [ "$CI_PIPELINE_SOURCE" = "merge_request_event" ]; then LIVE=off; else LIVE=auto; fi
      npx -y @guardbee/security-suite@0 lock verify "--live=$LIVE"
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

GitLab has no SARIF upload for this, so the text report in the job log is the result.

### Other things for CI

- Run `lock verify` on a schedule too. A registry can serve a different file, or a server can change its tools, on a day when nobody pushed.
- Make `guardbee-lock.json` a protected path, for example in `CODEOWNERS`. The lock is only as trustworthy as its review.
- On pull requests use `--live=off` or `--offline`, or a trusted lock from the base branch, see [The trusted lock](#the-trusted-lock) and [Running servers in CI](#running-servers-in-ci).

## The gateway

`@guardbee/mcp-security-proxy` can hold its upstreams to the lock. Without a `lock` section nothing changes.

```yaml
lock:
  file: ./guardbee-lock.json   # relative to this config file
  mode: enforce                # enforce | warn | off
upstreams:
  github:
    command: npx
    args: ["-y", "@acme/mcp-github@^1.4.0"]
    lockEntry: ".mcp.json#github"   # optional
```

`lock.file` defaults to `guardbee-lock.json` next to the config file and `lock.mode` to `enforce`. The lock is checked through the tool definition pins, so `interceptors.definitionDrift` must not be disabled. The gateway refuses a config that does both. The gateway only reads the file.

### Which entry an upstream uses

1. `upstreams.<name>.lockEntry`, when set.
2. The entry from this config file with the same name, when the config file is a source of the lock.
3. The only entry with that name.

When a name matches several entries, or `lockEntry` names an entry that is not in the lock, the gateway does not start and says which `lockEntry` to write. A lock file that is missing or does not parse stops the gateway in `enforce` and `warn`.

### What `enforce` and `warn` do

| | `enforce` | `warn` |
|---|---|---|
| Upstream not in the lock | Does not start. `lock:not-locked`. | Starts and is trusted on first use, as without a lock. A warning is logged. |
| Lock entry was not listed, so it holds no definitions | Does not start. `lock:not-listed`. There is no trust on first use under `enforce`. | Trusted on first use, with a warning. |
| Config uses a range or tag | Starts at the locked version. | The same. |
| Another package, transport, URL or command than the locked one, or any other difference in the configuration digest | Does not start. `lock:config-changed`. | Starts, with a warning. |
| Gateway settings differ from the locked `gatewayDigest`, such as `sandbox` turned off | Does not start. `lock:gateway-config-changed`. | Starts, with a warning. |
| Config hides a value from the digest that could change what runs, see [Values the digest does not see](#values-the-digest-does-not-see) | Does not start. `lock:live-refused`. | Starts, with a warning. |
| Config pins another exact version than the locked one | Does not start. `lock:version-drift`. | Starts, with a warning. |
| Integrity differs | Does not start. `lock:integrity-mismatch`. | Starts, with a warning. |
| Provenance identity differs, or provenance regressed | Does not start. `lock:provenance-identity-changed`, `lock:provenance-regression`. | Starts, with a warning. |
| Another signing workflow or issuer | Does not start. `lock:signer-changed`. | Starts, with a warning. |
| Integrity and provenance cannot be checked, offline with no cached answer, or with a cached answer written before the cache kept the identity the lock holds | Does not start. `lock:unchecked`. Start once online to check it again. | Starts, with a warning. |
| Tool changed or added | Not passed on and the call is refused, with the locked definition shown to the agent. Nobody is asked, also with `onChange: approve`. | The usual `onChange` flow. An approval is written to `pins.json` as a local override and the lock does not change. |
| Tool or prompt listed twice | Refused or hidden. `lock:duplicate-name`. | The same flow as a changed tool, with a warning for a prompt. |
| Prompt changed or added | Hidden from `prompts/list`. `prompts/get` refuses it. When the prompts cannot be listed again, `prompts/get` is refused as `lock:unchecked`. | Listed, with a warning. |
| Tool or prompt removed | A warning. | A warning. |

The configuration digest is computed from the config file as it is written, before `${VAR}` is resolved, so it is the one `guardbee lock` computed and holds no secret value. It covers what the artifact checks do not: a local command, an http URL, the arguments, the environment and its values.

Under `enforce` a locked npm or PyPI package starts with its registry fixed to the one the gateway checked it on, `provenance.registry` or `provenance.pypiIndex`, and with no user or global npm config file, no `pip.conf` and no `uv.toml`: the variables `npm_config_registry`, `npm_config_userconfig` and `npm_config_globalconfig`, `PIP_CONFIG_FILE`, `PIP_INDEX_URL`, `UV_NO_CONFIG` and `UV_DEFAULT_INDEX` are set over the upstream's own environment. The gateway does not change its working directory, since a server may read files there. npm still reads the `.npmrc` of that directory for the keys these do not set, and `npx` runs a copy of the package from its `node_modules` when one is installed at the locked version. Start the gateway from a directory that a pull request cannot write to, or one without `node_modules` and `.npmrc`. Under `warn` the environment is the configured one.

Under `enforce` a finding of severity `medium` or lower is a warning. The lock is the team's reviewed decision, so one person's approval at runtime must not override it. The message names the way out: `guardbee lock --server=<id>`, review, commit.

Under `warn`, a local approval changes nothing in the repository, so `guardbee lock verify` in CI keeps failing until the lock is updated.

Audit events carry `ruleId: lock:<rule>`, for example `lock:tool-changed`. Prompts and resources are not enforced beyond this: concrete resources are not checked at runtime.

### Other commands

- `guardbee-proxy pins list` shows a locked upstream with `from lock` and its locked tools.
- `guardbee-proxy validate --config <file>` fails when the lock cannot be read or an upstream matches several entries. It also lists the upstreams that are not in the lock.
- `guardbee-proxy aibom` takes a locked upstream's tools, version, integrity and provenance from the lock.

## Threat model

### Assumptions

The attacker is the author of a pull request, or whoever controls a registry account, a package or a server the project uses. Nobody who can merge into the default branch without review is in scope: the lock is only as trustworthy as its review. The assets are what the agent runs and what it reads from the server: the code of the server, its configuration and its tool, prompt and resource template definitions. The limits of this model are in [Known limitations](#known-limitations).

### What the lock protects against

| Attack | How it shows |
|---|---|
| A maintainer account is taken over and a new version is published | `lock/version-drift` for a range, `lock/provenance-identity-changed` or `lock/provenance-regression` when the new version has different or no provenance. |
| A version is replaced under the same number | `lock/integrity-mismatch`. |
| A server rewrites a tool or prompt description to carry instructions to the model, after you reviewed it | `lock/tool-changed`, `lock/prompt-changed`, and the gateway refuses the tool under `enforce`. |
| A server adds a tool | `lock/tool-added`. |
| A pull request changes how a server is started, or adds a server | `lock/config-changed`, `lock/not-locked`, and the diff of the lock. `lock verify` does not start a server whose configuration differs, `lock/live-refused`, and the gateway under `enforce` does not start it either. |
| A pull request changes how a server is started and writes the matching entry into the lock | The diff of the lock shows the change for review. In a pull request run `lock verify` holds the live listing to the lock of the base branch, so the new command is not started, see [The trusted lock](#the-trusted-lock). When that lock cannot be read, nothing is started. The gateway is not covered: it reads the lock it is given, see [Known limitations](#known-limitations). |
| A pull request loosens the `sandbox`, `network` or `auth` of a `guardbee-proxy.yaml` upstream | `lock/gateway-config-changed`, and the gateway under `enforce` does not start it. Only for a lock that holds a `gatewayDigest`, see [Gateway settings](#gateway-settings). |
| A pull request hides a command behind a secret, such as `sh -c "API_KEY=x touch PWNED; node s.mjs"` after `API_KEY=x node s.mjs` was reviewed | Only the key is redacted, so the appended command changes the digest, `lock/config-changed`. A value the digest cannot see in a place where it could change what runs is never started, see [Values the digest does not see](#values-the-digest-does-not-see). |
| A pull request plants a `node_modules`, `.npmrc`, `pip.conf` or `uv.toml` that changes what a locked package installs | `lock` and `lock verify` start a package in an empty directory, from the registry it was checked on, with no user or global config file. The gateway under `enforce` fixes the registry and config files the same way, see [the gateway](#what-enforce-and-warn-do). |
| A floating range or `latest` silently starts new code | The gateway starts the locked version, and `lock/version-drift` fails CI. |

### Running servers in CI

`lock verify --live=auto` runs commands from your configuration to list the tools. In a pull request that file, and the lock file, are written by the author of the pull request. The check is safer than it was, and still not a sandbox:

- A server whose configuration digest differs from the lock is not started. A pull request that changes the command, the arguments, the URL or the value of any environment variable that is not a secret, such as `NODE_OPTIONS` or `PATH`, fails with `lock/config-changed` and `lock/live-refused`, and nothing it names runs.
- A server whose configuration hides a value from the digest that could change what runs is not started, even when the digest matches. See [Values the digest does not see](#values-the-digest-does-not-see).
- A server is not started when the registry today serves another integrity value or provenance for its locked version than the lock holds, or when that could not be checked. A spec that floats to a newer version is no reason on its own: the server is started at the locked version, and the drift is reported as `lock/version-drift`.
- An npm or PyPI package starts in a new, empty temporary directory, which is removed afterwards. The registry is fixed to the one it was checked on, `--registry` or `--pypi-index`, and no user, global or project configuration file is read: `npm_config_registry`, `npm_config_userconfig` and `npm_config_globalconfig`, `PIP_CONFIG_FILE`, `PIP_INDEX_URL`, `UV_NO_CONFIG` and `UV_DEFAULT_INDEX` are set over the server's environment. A `node_modules`, `.npmrc`, `pip.conf` or `uv.toml` in the pull request does not change what it installs. A local command and an image start in the project root, since their files are there. Under a trusted lock an image starts in an empty directory as well, and a server that reads a file of the checkout through a container mount, the environment of docker or podman, or a path in its configuration is not started, see [The trusted lock](#the-trusted-lock). A package launch that is not a registry package is never started, see [Values the digest does not see](#values-the-digest-does-not-see).
- A pull request that edits the lock file as well passes the comparison with the checkout's lock. In a pull request run the live listing is therefore held to the lock of the base branch: a server is started only when its entry there has the same transport, configuration digest and artifact. A new or changed server is not started. When the lock of the base branch cannot be read, no server is started. See [The trusted lock](#the-trusted-lock).
- In a pull request run, or with `--base-ref` or `--base-lock`, a local command is never started. A pull request can change the content of a local script, or of a repository file the configuration points to, without changing anything the digest covers. For the same reason a server whose configuration names a file of the checkout, by a container mount, a variable that steers docker or podman, or a path in an argument or environment value, is not started either. An image starts in an empty directory, so another relative path among the options of `docker run` or `podman run` names nothing of the checkout.
- A pull request run is known by the variables the CI sets, see [The trusted lock](#the-trusted-lock). A CI service that sets none of them, or a job that runs `lock verify` on untrusted changes in another kind of run, is treated as a run on trusted code. Pass `--base-ref` or `--base-lock` there, or use `--live=off`.

Use `--live=off` on pull requests, or `--offline`, which also asks no registry, and do not pass secrets to that job. Use `--live=auto` on a push to the default branch and on a schedule, where the lock and the configuration are reviewed and merged code. `--live=require` fails a listed server that was not started for any reason. A pull request run with the base branch fetched can use `--live=auto` too, and then compares the definitions of the servers it did not change.

## Known limitations

These are the limits that matter most. Each one is a place where a change can pass `lock verify`, or where the gateway does not look, and the review of the lock file and of the project's own files has to cover it.

1. **A local command's file content is not in the digest.** `node server.js` has no registry integrity, so the lock records `local` and the configuration, not the script. A pull request that changes `server.js` and nothing in the configuration passes the digest. In a pull request run `lock verify` does not start a local command, so its tools are compared only on the default branch. In a run that is not known as a pull request, `lock verify --live=auto` starts the file as it is in the checkout. Use `--live=off` on untrusted changes.
2. **URL query values are redacted, so a change to one is not seen.** The lock cannot tell `?tenant=a` from `?tenant=b`, in `lock verify` or in the gateway. Do not carry a setting that matters in a query value, or review the config file diff.
3. **PyPI has no numeric identity.** PyPI attestations carry no repository or owner id. A PyPI entry holds the source repository and the signer, and a takeover that keeps the repository name is not reported as `lock/provenance-identity-changed`. npm and container images have the ids.
4. **The proxy does not change its working directory.** Under `enforce` a locked package starts with its registry fixed and no user or global config file, but the gateway still runs in its own directory, since a server may read files there. npm reads the `.npmrc` of that directory for the keys the gateway does not set, and `npx` runs a copy from a `node_modules` there. Start the gateway from a directory that a pull request cannot write to. `lock` and `lock verify` start a package in an empty directory and do not have this limit.
5. **A server with `envFile` or `docker run --env-file` is never started.** The digest sees the path of the file and not its content, so `lock` records the server as `unsafe-config`, `lock verify` reports `lock/live-refused` and the gateway refuses it under `enforce`. Its tools are not locked.
6. **A file of the checkout that a server finds on its own is not checked.** Under a trusted lock a server is not started when its configuration names a file of the checkout, see [The trusted lock](#the-trusted-lock). A path the configuration does not name is not seen: a package that reads a file from a fixed path or from a directory it searches, or a path built from a variable the CI sets outside the configuration. A relative environment value is not refused, apart from the variables of docker and podman listed there. A package or an image starts in an empty directory, so such a value names nothing of the checkout unless the server resolves it against another directory on its own. The CI's own environment, such as a `DOCKER_CONFIG` the job sets, reaches docker and podman too, and it is not checked. In a run that is not known as a pull request, the checkout is trusted and none of these rules apply.

Also not covered:

- **Pull request code run from another trigger.** A pull request run is known by the variables its CI sets for that event, such as `GITHUB_EVENT_NAME=pull_request`. A workflow that checks out a pull request's head from a `workflow_run`, `issue_comment` or `workflow_dispatch` trigger looks like a trusted run, so the checkout's lock is trusted. Pass `--base-ref` or `--live=off` in such a workflow.
- **Changes to the lock file itself.** The file has no signature and no hash of its own. Whoever can change it can change what it says, and can recompute a hash too. The protection is code review of every change, and a `CODEOWNERS` entry. In a pull request run `lock verify` starts servers only as the lock of the base branch allows, but its static checks compare the configuration with the lock of the pull request, and the gateway uses whatever lock it is given.
- **What a server does.** A lock compares definitions and artifacts, not behavior. A server can keep its tool descriptions and still do something else, and code that you locked can be malicious. Provenance says where a package was built, not that it is safe.
- **Dependencies of a package.** The integrity covers the tarball of the server. What it installs when it starts, for example its own dependencies, is not locked.
- **Secrets in the environment.** A secret value is left out of the digest, so a changed token is not seen. That does not matter for a token that only authenticates. A secret in a behavior-defining variable, and a secret that is not one plain token, refuse a live start. A program that takes its endpoint or picks its code by a plain value under a secret name, such as `SESSION_MODE=debug`, is not covered.
- **Secret values.** A redacted value can change to another plain token without a finding: that is the point of leaving it out. Where such a change could alter what runs, the server is never started, see [Values the digest does not see](#values-the-digest-does-not-see).
- **Servers that need credentials to list.** They are skipped, and their tools are not locked. An http server that needs a header is always skipped.
- **Servers whose lists vary.** A server that returns different tools per user, per time or per run fails `lock verify` on its own. Lock it with `--live=off`, or accept the findings.
- **Servers outside the project.** Only the files listed above are read. Configuration in your home directory, in a client's user settings and on other machines is not. `guardbee-mcp-config-auditor discover` is for that.
- **Legacy SSE servers.** The listing client speaks stdio and Streamable HTTP. A server that only speaks SSE is recorded as `skipped`, so its tools are not locked.
- **Concrete resources.** Off by default, and not enforced by the gateway.
- **Resource templates at runtime.** `lock verify` compares resource templates in CI. The proxy does not forward `resources/templates/list`, so template text does not reach the client through it and there is nothing to enforce at runtime. If the proxy starts forwarding templates, they must be held to the lock the same way as prompts. A concrete `resources/read` is not held to the lock either.
- **The moment of locking.** If the registry or the server was already compromised when you ran `guardbee lock`, the lock records that state. Review the first diff.
- **Servers that start before CI.** `lock verify` is a check at one moment. Between two runs, only the gateway in `enforce` mode holds a server to the lock.

## Optional packages

`discover`, `scan` and the other commands of the auditor load none of the packages below. Only `lock` and `lock verify` load them, and only when a check needs them.

| Package | Needed when | Without it |
|---|---|---|
| `@sigstore/bundle`, `@sigstore/protobuf-specs`, `@sigstore/tuf`, `@sigstore/verify` | A package has an attestation to check, in `lock` and in `lock verify`. | Exit code 2. The message names the four packages and the `npm install` command. |
| `@guardbee/mcp-rug-pull-detector` | A server is started to list its tools, which is `--live=auto` or `--live=on` in `lock`, and any locked listing in `lock verify`. | Exit code 2. The message names the package. `--live=off` locks and verifies without it. |

`lock verify` fails closed. When the lock records a signer and identity for a package and the registry still serves an attestation, the signature has to be checked, so missing Sigstore packages make the run exit with 2 and never pass it as clean. A package that has no attestation, now or in the lock, needs no Sigstore package: a lost attestation is reported as a provenance regression without them. A lock that lists no server's tools needs no listing package.

Install them next to the auditor:

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
```

`@guardbee/security-suite` installs all of them.

## Questions

**Do I commit `guardbee-lock.json`?** Yes. It is meant to be reviewed and the file is the point.

**How do I update one server?** `guardbee lock --server=.mcp.json#github`, read the diff, commit. The other entries stay as they are.

**Why did `lock verify` fail after nobody changed anything?** A range such as `^1.4.0` resolved to a new release, or a server changed its tools. Both are what the lock is for. Read the finding, then either pin the version in the configuration or run `guardbee lock --server=<id>` and review.

**Why does a server say `live skipped`?** In `guardbee lock`, it was not started, or it did not list. The reason code is in the entry, see [the codes](#server-entry): a header or an environment variable is needed, the server did not answer, its listing holds a secret, or you used `--live=off`. Run `guardbee lock` again with the variables set, and add `--strict-live` to fail instead of skipping. In `lock verify`, the [trusted lock](#the-trusted-lock) did not let it start: it is new or changed in the pull request, it is a local command, it reads a file of the checkout that its configuration names, or the run is a pull request and the base branch was not fetched. The line under the server says which.

**Does it need network access?** `lock` and `lock verify` ask the npm registry, PyPI or the image registry, and `npx` and `uvx` need them to start a server. `lock verify --offline` needs none.

**What about the same server in two clients?** Each file is its own entry, such as `.mcp.json#github` and `.cursor/mcp.json#github`.

**A server was renamed.** The old entry is a `lock/stale-entry` and the new name is `lock/not-locked`. Run `guardbee lock`. An entry that is no longer configured is dropped from the lock when you lock without `--server`.

**Can I keep the lock elsewhere?** `--lock=<file>`, relative to the root. `lock.file` tells the gateway where it is. The paths in `sources` are relative to the lock file.

**Which Node version?** The commands run on Node.js 18 and later, and `engines` says `>=18`. Checking a package signature loads the optional Sigstore packages, which need Node.js 20.17 or 22.9 and later. On an older Node.js a package that has an attestation cannot be checked, and `lock` and `lock verify` exit with 2 and say why. They exit with 2 as well when the Sigstore packages are not installed. Packages without an attestation, local commands and http servers work on Node.js 18.

**Is anything sent to GuardBee?** No. The commands contact the registry, the servers you start and, for a package with attestations, the Sigstore trust root.
