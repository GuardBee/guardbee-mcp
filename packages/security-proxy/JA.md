# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | **🇯🇵 日本語** | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

AI アプリと MCP サーバーの間に入り、通過するものをすべて確認します。個人データやパスワードを AI が見る前に隠し、隠された指示をブロックし、データの外部送信を防ぎ、すべての呼び出しを記録します。MCP サーバーはそのまま使えます。

```
AI アプリ  ──►  GuardBee  ──►  MCP サーバー
                   │
                   ├─ 個人データとパスワードを隠す
                   ├─ 隠された指示をブロックする
                   ├─ データの外部送信を防ぐ
                   ├─ 危険な操作の前に確認する
                   └─ ログを残す
```

## インストール

すでに使っている MCP サーバーを、1 つのコマンドで GuardBee の後ろに移します。

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # 変更内容を表示するだけ
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # 変更を実行する
```

ほかのアプリには `cursor`、`claude-code`、`vscode`、`windsurf`、`gemini-cli`、`copilot-cli`、`kiro`、`amazon-q`、`lm-studio`、`cline`、`roo-code` を、ほかの設定ファイルには `--file ./mcp.json` を使います。このコマンドは設定をバックアップし、GuardBee の設定を `~/.guardbee/guardbee-proxy.yaml` に書き込み、アクセストークンをそこへ移します。その後、アプリを再起動してください。

元に戻すには、同じコマンドを `--undo` 付きで実行します。サーバーはアプリの設定に戻り、その後に加えた変更はそのまま残ります。

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>1 つのサーバーだけを保護する</b></summary>

サーバー自身のコマンドの前に GuardBee を置きます。`--` より後ろがそのコマンドです。

```json
{
  "mcpServers": {
    "files": {
      "command": "npx",
      "args": [
        "-y", "@guardbee/mcp-security-proxy",
        "--", "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/folder"
      ]
    }
  }
}
```

このモードでは、データを外部に送ろうとする動きは報告されるだけでブロックされず、ログには呼び出しの内容が含まれます。

</details>

コンテナイメージ、Helm チャート、そのほかのインストール方法は [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md) にあります。Node.js 22.9 以降が必要です。

## 試してみる

次のテキストを含むファイルを読むよう、アシスタントに頼んでください。

```
顧客: TC 10000000146, ayse@example.com
```

AI が受け取る内容:

```
顧客: TC [TC-KİMLİK], ***@[EMAIL]
```

## アクセスとプライバシー

| | |
|---|---|
| **接続先** | 設定にある MCP サーバー。既定では、起動するパッケージが署名されているかを `registry.npmjs.org` と Sigstore にも問い合わせます（`provenance.mode: off` で無効にできます）。モデル、ログシステム、ダッシュボードには、追加した場合にのみ接続します。 |
| **読み取るもの** | 通過するすべてのリクエストと応答、および自身の設定。 |
| **変更するもの** | `init` は、バックアップを取ってからアプリの MCP 設定を変更します。動作中は、ログ、承認済みのツール定義、署名の確認結果を保存します。既定の場所は `~/.guardbee` です。 |
| **GuardBee への送信** | 既定では何も送りません。API キーを使って `audit.dashboard` を設定すると、ログの項目を GuardBee のワークスペースに送ります。テレメトリはありません。 |
| **インストール時** | インストールスクリプトは実行しません。 |

既定では、ログに残るのは各呼び出しの引数のハッシュで、引数そのものではありません。

## できること

| 保護 | 動作 | 既定 |
|---|---|---|
| 個人データとパスワード | AI が見る応答の中で置き換えます: 身分証番号、カード番号、IBAN、電話番号、メール、API キーなど | オン |
| 隠された指示 | 呼び出しや応答に含まれる「指示を無視して」のような文をブロックします。判断が難しい場合は警告します | オン |
| 不正直なツール | ツールの説明に隠された指示がないか確認します。後から変わったツールには承認が必要です | オン |
| データの外部送信 | AI が信頼できないテキストと機密データの両方を読んだ後は、データを外部に送るツールをブロックします | オン |
| パスワードの外部送信 | キーやパスワードを外部に送る呼び出しをブロックします | オン |
| ログ | すべての呼び出しを記録し、後からログが書き換えられた場合に検出できます | オン |
| 署名のないパッケージ | 有効なビルド署名がないサーバーパッケージには警告を出します。拒否することもできます | 警告 |
| 独自のルール | ツール、サーバー、ユーザー、内容ごとに、許可、拒否、マスク、承認要求を設定します | オフ |
| サンドボックス | サーバーはコンピューターのほかの部分にアクセスできない状態で動作します | オフ |
| 上限 | 呼び出し回数と AI モデルの費用を制限します | オフ |
| 非常に長い応答 | 設定した長さで切り詰め、1 つのツールが AI のコンテキストを埋めてしまうのを防ぎます | オフ |

**組み込みのルールは慎重ですが、言い回しを変えた攻撃の多くを見逃します。** 当社のテストでは、トルコ語の攻撃の 17%、英語の攻撃の 12% を検出し、誤検知はありませんでした。AI が Web ページ、メール、文書を読む場合は、無料のローカルモデル [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model) もインストールしてください。検出率が 90% と 89% に上がります。ただし、文書やツールの結果に隠された攻撃は約 3 分の 1 を見逃します（当社のテストで 60 件中 40 件を検出）。危険なツールの承認ルールは残してください。

## 独自のルールを設定する

`guardbee-proxy.yaml` を編集します。

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # 最初に一致したものが適用される
  - match: { tool: "*__delete_*" }
    action: deny             # 拒否
  - match: { label: destructive }
    action: approve          # 先に確認する

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

使う前にファイルを確認します。

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

ツール名は `github__create_issue` のようにサーバー名で始まります。すぐに使える設定が [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy) にあります: 最小構成、厳格、KVKK、コーディングエージェント、AI モデルゲートウェイ、Kubernetes。`profile: strict` の 1 行で、より厳しい既定値を選べます。

## MCP 以外にも使う

- **コーディングエージェント:** `guardbee-hook install --claude-code` は、MCP を通らないエージェント自身のシェル、ファイル、Web ツールに同じルールを適用します。Cursor、Codex、Gemini CLI、Windsurf にも対応しています。
- **AI モデル:** アプリは GuardBee を通して OpenAI、Anthropic、ローカルモデルを呼び出せます。GuardBee は個人データを隠し、費用を制限し、本物の API キーを外に出しません。
- **チーム:** ログイン、ユーザーグループ、上限を備えた共有サーバーを運用できます。
- **レポート:** ログから署名付きのセキュリティレポートを作成できます。たとえば KVKK、GDPR、EU AI 法向けです。

## すべてのドキュメント

| ページ | 内容 |
|---|---|
| [ルールとサーバー](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | 複数の MCP サーバーを 1 つのポリシーで管理し、サンドボックスで動かし、サインインする方法。 |
| [検出とマスク](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | 何がマスクされ、ブロックされるか。任意のモデルを追加する方法。 |
| [既定値と強化](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | 既定値の動作、より厳しくする方法、ゲートウェイが迂回される可能性、何かが停止したときの動作。 |
| [共有サーバー（HTTP）](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | チーム向けのゲートウェイ運用: ログイン、上限、複数インスタンス、Kubernetes、MCP のバージョン。 |
| [AI モデルとエージェントのゲートウェイ](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | OpenAI、Anthropic、ローカルモデルへのリクエストと、エージェント間の呼び出し（A2A）を保護します。 |
| [コーディングエージェントのフック](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | Claude Code、Cursor、Codex、Gemini CLI、Windsurf のシェル、ファイル、Web ツールに同じルールを適用します。 |
| [レポートと監視](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | 署名付きセキュリティレポート、AI 部品表、OpenTelemetry。 |

どこで何が使えるかは[機能一覧](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md)にあります。

## コマンド

| コマンド | 動作 |
|---|---|
| `guardbee-proxy init` | MCP サーバーを GuardBee の後ろに移す |
| `guardbee-proxy init --undo` | 元に戻す |
| `guardbee-proxy --config <file>` | ゲートウェイを起動する |
| `guardbee-proxy validate` | 何も起動せずに設定を確認する |
| `guardbee-proxy pins list`, `pins approve` | 変更されたツールを表示し、承認する |
| `guardbee-proxy verify-audit <log>` | ログが改変されていないか確認する |
| `guardbee-proxy report <log>` | セキュリティレポートを作成する |
| `guardbee-proxy provenance` | サーバーパッケージの署名を確認する |
| `guardbee-proxy aibom` | AI のサーバー、ツール、モデルを CycloneDX 形式で一覧にする |

`npm install -g @guardbee/mcp-security-proxy` でこれらのコマンドがインストールされます。`npx` を使う場合は、`guardbee-proxy` の代わりに `npx @guardbee/mcp-security-proxy` と書きます。

## 制限事項

- 保護するのは通過するものだけです。後から GuardBee と並べてアプリに追加したサーバーは対象になりません。それらは [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) で見つけられます。
- 人名がマスクされるのは [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) を追加した場合だけです。
- すべてを捕らえるフィルターはありません。MCP サーバーに与える権限も、できるだけ少なくしてください。

## ヘルプとライセンス

誤った結果や足りないチェックを見つけた場合は、[issue を作成](https://github.com/GuardBee/guardbee-mcp/issues)するか、[Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) で質問してください。脆弱性の報告は [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md)、開発への参加は [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) をご覧ください。

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
