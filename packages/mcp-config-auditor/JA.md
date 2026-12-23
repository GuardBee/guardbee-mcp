# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | **🇯🇵 日本語** | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

コンピューターやプロジェクトの MCP サーバーの設定を確認します。どのパッケージを実行するか、設定にパスワードが書かれていないか、サーバーが確認なしに動作できるかを調べます。Claude、Cursor、VS Code などのアプリに入っているすべての MCP サーバーを一覧にし、変化があれば知らせることもできます。手元のマシンで動作し、アカウントも API キーも不要です。

## インストール

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop、Cursor、その他の MCP クライアント**

```json
{
  "mcpServers": {
    "guardbee-mcp-config-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-config-auditor"]
    }
  }
}
```

**MCP クライアントなし**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Node.js 18 以降が必要です。

## 試してみる

アシスタントに聞いてください。

> 私の MCP サーバーは安全に設定されていますか？

このファイルの場合:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

次のようなレポートが得られます。

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## アクセスとプライバシー

| | |
|---|---|
| **接続先** | `scan` と `discover` はどこにも接続しません。`--grades` を付けると、公開の評価リストを `guardbee.github.io` からダウンロードします。`lock` はパッケージについて `registry.npmjs.org` と `pypi.org` に問い合わせ、ロックするサーバーを起動します。`fix` は同じ 2 つのレジストリにパッケージの現在のバージョンを問い合わせます。 |
| **読み取るもの** | 指定した設定と `SKILL.md` ファイル。`discover` は、ホームフォルダーにある AI アプリの既知の設定ファイルを読み取ります。 |
| **変更するもの** | 何も変更しません。例外は、`fix --apply` を実行したときに指定した設定（隣にバックアップが残ります）、`lock` を実行したときの `guardbee-lock.json`、`~/.guardbee` にダウンロードされる評価リストです。 |
| **GuardBee への送信** | 既定では何も送りません。API キーを使って `discover --upload` を実行した場合にのみ、サーバーの一覧を、コンピューター名、システム、ユーザー名とともに GuardBee のワークスペースに送ります。パスワードは含まれず、`--no-user` でユーザー名も除けます。MCP ツールからはできません。 |
| **インストール時** | インストールスクリプトは実行しません。 |

アシスタントはレポートを、その中の短いコードの抜粋も含めて見ます。そのため、ほかのツールの結果と同じように、使用中のモデルに届きます。

## ツール

| ツール | 用途 |
|---|---|
| `scan_file` | 設定またはスキルを 1 つ確認する |
| `scan_config_text` | 貼り付けた設定テキストを確認する |
| `scan_skill_text` | 貼り付けたスキルのテキストを確認する |
| `scan_directory` | フォルダー内のすべての設定とスキルを確認する |
| `discover_shadow_mcp` | このコンピューターに入っている MCP サーバーを一覧にして確認する |
| `scan_inventory` | 複数のサーバーのツールを比べ、紛らわしい名前を探す |
| `list_host_config_paths` | 設定を探す場所を確認する |
| `list_patterns` | すべてのチェックを見る |

## 見つけられるもの

**パッケージ**

| 検出項目 | 深刻度 | 意味 |
|---|---|---|
| `typosquat_package` | 重大 | パッケージ名が有名なサーバーと 1 文字だけ違う |
| `unpinned_package`, `unpinned_container_image` | 高 | バージョンが固定されておらず、気づかないうちにコードが変わる可能性がある |

**シークレット**

| 検出項目 | 深刻度 | 意味 |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | 重大 | パスワードやトークンがファイルに書かれている |

**権限と接続**

| 検出項目 | 深刻度 | 意味 |
|---|---|---|
| `auto_approve_wildcard` | 重大 | すべてのツールが承認なしで実行できる |
| `cleartext_remote` | 高 | リモートサーバーに暗号化なしで接続している（`http://`） |
| `unauthenticated_remote` | 高または中 | リモートサーバーをログインなしで使っている |
| `proxy_bypass` | 高 | サーバーが GuardBee ゲートウェイの外で動いており、そのルールが適用されない |

**紛らわしい名前**

| 検出項目 | 深刻度 | 意味 |
|---|---|---|
| `confusable_tool_name` | 重大 | 2 つのサーバーに、ほぼ同じ名前のツールがある |
| `cross_server_tool_shadow`, `duplicate_server_name` | 高 | 同じツール名またはサーバー名が 2 回使われている |
| `cross_server_tool_redirect` | 高 | ツールの説明が、別のサーバーのツールを使うようモデルに指示している |

**エージェントのスキル（`SKILL.md`）**

| 検出項目 | 深刻度 | 意味 |
|---|---|---|
| `skill_unrestricted_shell` | 重大 | スキルが任意のコマンドを実行できる |
| `skill_unrestricted_write` | 高 | スキルが任意のファイルに書き込める |
| `skill_instruction_override`, `skill_covert_instruction` | 重大 | スキルが、指示を無視するか、あなたに何かを隠すようモデルに指示している |
| `skill_secret_file_read`, `skill_at_secret_ref` | 重大 | スキルが `.env` や `.ssh` など、シークレットを含むファイルを読む |
| `skill_confusable_name` | 重大 | 2 つのスキルが、見た目の似た 1 文字だけ違う |
| `skill_name_shadow` | 高 | 2 つのスキルの名前が同じ |

**このコンピューターのサーバー**

| 検出項目 | 深刻度 | 意味 |
|---|---|---|
| `shadow_mcp_server` | 高 | サーバーが承認リストにない |
| `mcp_server_drift_across_clients`, `allowlist_not_configured` | 中 | アプリによってサーバーの内容が違う、または承認リストがない |
| `unreviewed_mcp_server` | 低 | サーバーが見つかったが、承認リストがまだない |
| `mcp_index_grade_below_minimum` | 高または重大 | サーバーの評価が `--min-grade` で設定した値を下回っている（F は重大） |

読み取れないファイルは `config_unreadable` または `shadow_config_unreadable` として報告されます。レポート内のパスワードはマスクされます。

## 直せるものを直す

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # 変更内容を表示するだけ
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # 変更を実行する
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix` は npm と PyPI のパッケージを現在のバージョンに固定し、自動承認からワイルドカードを取り除きます。ツールは再び確認を求めるようになります。固定すると、気づかないうちにコードが変わることを防げますが、そのバージョンが安全だという意味ではありません。パスワード、バージョン範囲、コンテナ、リモートサーバー、コメントを含むファイルは、ご自身で対応してください。`fix` はコマンド専用で、MCP ツールには含まれません。

## このコンピューターのすべての MCP サーバーを一覧にする

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

Claude Desktop、Claude Code、Cursor、VS Code、Windsurf、Gemini CLI、Codex、Cline、Roo Code、Zed、Kiro、Copilot CLI、Amazon Q、LM Studio、opencode の設定を調べます。サーバーは起動しません。

承認リストは次のような形式です。

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades` は、[GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) にある各サーバーの評価を表示します。リスト全体をダウンロードして手元で検索するため、どのサーバーを使っているかは誰にも知られません。多数のコンピューターで実行する方法は [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md) をご覧ください。

## サーバーの変化に気づく

`lock` は、プロジェクトのサーバーの正確なバージョン、設定、ツールを `guardbee-lock.json` に記録します。このファイルをコミットしておくと、何かが違うときに CI で `lock verify` が失敗します。

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock` はツールを読み取るためにサーバーを起動します。`--live=off` で防げます。この機能は**実験的**で、パッケージ署名の確認には Node.js 20.17、または 22.9 以降が必要です。すべてのオプションとルールは [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md) にあります。

プルリクエストでは、設定を変える人がロックファイルも変えられます。そこでは `--live=off` を使い、`--base-ref=origin/main` でレビュー済みのロックと比較してください。

<details>
<summary><b><code>lock</code> と <code>lock verify</code> のオプション</b></summary>

| オプション | 動作 |
|---|---|
| `--root=<dir>` | プロジェクトのフォルダー |
| `--config=<file>`, `--lock=<file>` | 通常とは別の設定ファイルとロックファイル |
| `--server=<id>` | `lock` のみ: このサーバーだけをロックする |
| `--live=auto`, `on`, `require`, `off` | ツールを読み取るためにサーバーを起動するかどうか。`on` は `lock` 用、`require` は `lock verify` 用 |
| `--strict-live`, `--resources` | `lock` のみ: サーバーの一覧が取れないときに失敗させる。リソースも記録する |
| `--require-provenance` | `lock` のみ: ビルド署名のないパッケージを拒否する |
| `--registry=<url>`, `--pypi-index=<url>` | 独自のパッケージレジストリを使う |
| `--timeout=<ms>` | サーバーやレジストリを待つ時間 |
| `--dry-run` | `lock` のみ: ファイルに書き込まずに結果を表示する |
| `--offline` | `lock verify` のみ: レジストリに問い合わせない |
| `--base-ref=<ref>`, `--base-lock=<file>` | `lock verify` のみ: `origin/main` にあるものなど、信頼できるロックと比較する |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | `lock verify` のみ: 出力形式と、書き出す SARIF ファイル |
| `--fail-on=<level>` | `lock verify` のみ: 失敗とみなす深刻度。既定は `high` |

</details>

## CI で使う

```yaml
name: mcp-config-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-config-auditor scan . --fail-on=high
```

| オプション | 既定 | 効果 |
|---|---|---|
| `--fail-on=<level>` | `any` | この深刻度以上の検出があれば失敗します: `critical`、`high`、`medium`、`low`。`any` はどの検出でも失敗し、`none` は失敗しません |
| `--format=json`, `--format=sarif` | `text` | `json` はスクリプト向け、`sarif` は GitHub code scanning など SARIF を読むツール向け |
| `--max-files=<n>` | `5000` | この数のファイルで停止する |

終了コード: `0` しきい値以上の検出なし、`1` 検出あり、`2` 引数の誤りまたはエラー。

設定は `guardbee.yml` に保存できます。コマンドラインのオプションが優先されます。

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## 制限事項

- 確認するのは設定で、サーバーのコードではありません。コードには [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor) を使ってください。
- フォルダーのスキャンで開くのは `mcp.json`、`mcp_config.json`、`claude_desktop_config.json`、`SKILL.md` だけです。別の名前の場合は、ファイル自体を指定してください。
- 設定にはツールの一覧がないため、名前を比較できるのは、ツールの一覧を渡した場合だけです。

## ヘルプとライセンス

誤った結果や足りないチェックを見つけた場合は、[issue を作成](https://github.com/GuardBee/guardbee-mcp/issues)するか、[Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) で質問してください。脆弱性の報告は [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)、開発への参加は [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) をご覧ください。

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
