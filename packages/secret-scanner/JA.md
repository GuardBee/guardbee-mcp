# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | **🇯🇵 日本語** | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

ファイル、Git の履歴、コーディングエージェントがコンピューターに残すチャットログの中から、置き忘れた API キー、パスワード、秘密鍵を見つけます。値はどのレポートでもマスクされます。手元のマシンで動作し、アカウントも API キーも不要です。

## インストール

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop、Cursor、その他の MCP クライアント**

```json
{
  "mcpServers": {
    "guardbee-secret-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-secret-scanner"]
    }
  }
}
```

**MCP クライアントなし**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Node.js 18 以降が必要です。

## 試してみる

アシスタントに聞いてください。

> このプロジェクトに、Git の履歴も含めてシークレットはありますか？

次のようなレポートが得られます。

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## アクセスとプライバシー

| | |
|---|---|
| **接続先** | どこにも接続しません。例外は CLI を `--verify` 付きで実行した場合です。このオプションは、見つけた各キーをその提供元に 1 回だけ送り、まだ有効かを問い合わせます。アシスタントからは使えません。 |
| **読み取るもの** | 指定したファイル、フォルダー、Git リポジトリ。`scan_agent_history` は、ホームフォルダーにある Claude Code、Codex、Gemini CLI、Continue のチャットログも読み取りますが、頼んだときだけです。 |
| **変更するもの** | 何も変更しません。例外は、`--write-baseline` を使ったときのベースラインファイル（中身はハッシュで、シークレットではありません）と、`install-hook` を実行したときの Git フックです。 |
| **GuardBee への送信** | 何も送りません。テレメトリもアカウントもありません。 |
| **インストール時** | インストールスクリプトは実行しません。 |

アシスタントが見るのはマスクされたレポートです。値の最初の 4 文字と最後の 4 文字だけで、全体は決して見えません。

## ツール

| ツール | 用途 |
|---|---|
| `scan_text` | 貼り付けたテキストを確認する |
| `scan_file` | ファイルを 1 つ確認する |
| `scan_directory` | フォルダーとその中身をすべて確認する |
| `scan_git` | ステージした変更、またはこれまでにコミットしたすべての行を確認する |
| `scan_agent_history` | このコンピューターにあるコーディングエージェントのチャットログを確認する |
| `list_patterns` | 対応しているシークレットの種類をすべて見る |

## 見つけられるもの

78 種類のシークレットに対応しています。例:

| 種類 | 例 |
|---|---|
| クラウドとホスティング | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| AI | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| コードとパッケージ | GitHub, GitLab, npm, PyPI, Docker Hub |
| 決済 | Stripe, Square, Shopify, iyzico, PayTR |
| メッセージ | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| データベース | パスワードを含む PostgreSQL、MySQL、MongoDB、Redis のアドレス |
| 鍵とトークン | 秘密鍵（RSA、EC、OpenSSH、PGP）、JWT、Vault、1Password |

提供元がわからなくても、`client_secret` のような名前で保存されたランダムに見える値を報告します（`high_entropy_secret`）。プレースホルダーや `${VAR}` のような参照は無視します。

## よくある作業

```bash
# 今後のすべてのコミットを確認する: このリポジトリに Git の pre-commit フックを追加
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# これからコミットする内容だけを確認する
npx @guardbee/mcp-secret-scanner scan --staged

# すべてのコミットを確認する: 削除したキーも履歴には残っている
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# 今ある検出を受け入れ、以後は新しいものだけを報告する
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# コーディングエージェントのチャットログを確認する
npx @guardbee/mcp-secret-scanner scan --agent-history

# キーがまだ有効かを提供元に問い合わせ、有効なキーがある場合だけ失敗する
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` は GitHub、GitLab、OpenAI、Anthropic、Slack、Stripe、Hugging Face、npm、SendGrid、Groq、OpenRouter、DigitalOcean に対応しています。

Husky などの pre-commit フックがリポジトリにすでにある場合、`install-hook` はそれに触れず、追加すべき行を表示します。

**本物のキーが見つかったら、** まず提供元で無効にしてください。一度でもコミット、プッシュ、またはチャットに貼り付けたキーは、ファイルから消すだけでは不十分です。

## 独自のパターンを追加する

自社だけで使う形式を JSON ファイルに書き、`--rules=secret-rules.json` で渡すか、`guardbee.yml` で指定します。

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` と `pattern`（JavaScript の正規表現）は必須です。`severity` は指定しなければ `high`、`allowlist` は無視するパターン、`flags` には `i`、`m`、`s`、`u` を指定できます。ファイルに誤りがあるとスキャンはエラーで止まるため、壊れたルールが「問題なし」に見えることはありません。独自のパターンはコマンドラインで使え、MCP ツールでは使えません。

## CI で使う

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # --history に必要
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| オプション | 既定 | 効果 |
|---|---|---|
| `--fail-on=<level>` | `any` | この深刻度以上の検出があれば失敗します: `critical`、`high`、`medium`、`low`。`any` はどの検出でも失敗し、`none` は失敗しません |
| `--format=json`, `--format=sarif` | `text` | `json` はスクリプト向け、`sarif` は GitHub code scanning など SARIF を読むツール向け |
| `--max-files=<n>` | `5000` | この数のファイルで停止する |
| `--no-entropy` | オフ | ランダムに見える値のチェックを省く |
| `--rules=<file.json>` | なし | 独自のパターンも探す |
| `--max-commits=<n>` | すべて | `--history` でさかのぼる範囲を制限する |

終了コード: `0` しきい値以上の検出なし、`1` 検出あり、`2` 引数の誤りまたはエラー。

設定は `guardbee.yml` に保存できます。コマンドラインのオプションが優先されます。

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # 独自のパターン
  allowlist: # 無視する値
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## 制限事項

- 未知の形式で、ありふれた名前で保存されたシークレットは見逃すことがあります。
- 1 MB を超えるファイルは飛ばします。ただし `.jsonl`、`.ndjson`、`.ipynb`、`.log` は 1 行ずつ読み取ります。
- 探すのは認証情報で、個人データではありません。文書や個人データには [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner) を使ってください。

## ヘルプとライセンス

誤った結果や足りないチェックを見つけた場合は、[issue を作成](https://github.com/GuardBee/guardbee-mcp/issues)するか、[Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) で質問してください。脆弱性の報告は [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)、開発への参加は [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) をご覧ください。

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
