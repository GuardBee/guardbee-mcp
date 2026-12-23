# GuardBee MCP

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | **🇯🇵 日本語** | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

AI アシスタントとエージェントのための、無料でオープンソースのセキュリティツールです。個人データやパスワードを AI が見る前に隠し、隠された指示をブロックし、コード、パッケージ、MCP サーバーにセキュリティ上の問題がないか確認します。手元のコンピューターで動作します。

MCP（Model Context Protocol）は、Claude や Cursor などのアプリがファイル、データベース、その他のツールに接続するための仕組みです。

![エージェントが GuardBee を通して CRM を呼び出す様子: 個人データはマスクされ、プロンプトインジェクションはブロックされ、信頼できない内容と機密の内容を読んだ後のデータ送信は拒否される](docs/demo.gif)

## はじめに

**使っている AI アプリを保護する。** 設定をバックアップしてから、MCP サーバーを GuardBee の後ろに移します。

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # または cursor、vscode、windsurf など
```

その後、アプリを再起動してください。`--dry-run` を付けると変更せずに内容を確認でき、`--undo` で元に戻せます。

**プロジェクトを確認する。** 準備は不要です。

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # 漏れたキーとパスワード（Git の履歴も）
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # MCP サーバーを OWASP MCP Top 10 に照らして確認
npx -y @guardbee/mcp-config-auditor discover              # このコンピューターに入っている MCP サーバー
```

**アシスタントにチェック機能を渡す**と、頼むだけで確認できます。

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

コンテナ、Helm、IDE、コーディングエージェントのフック、CI については [INSTALL.md](INSTALL.md) をご覧ください。

## プライバシー

- **テレメトリはありません。** パッケージは GuardBee に利用データを送りません。
- **アカウントは不要です。** GuardBee アカウントと連携する 3 つのパッケージだけは例外です。
- GuardBee のパッケージに**インストールスクリプトはありません。** 任意のローカルモデルが使う `onnxruntime-node` には 1 つあります。
- 接続先、読み取るもの、変更するものは、各パッケージのページに記載しています。

## パッケージ

### 動作中の AI を保護する

| パッケージ | 動作または確認内容 |
|---|---|
| [security-proxy](packages/security-proxy/JA.md) | AI アプリと MCP サーバーの間に入り、個人データを隠し、攻撃をブロックし、ログを残す |
| [db-gateway](packages/db-gateway/JA.md) | データベースの中身をすべて見せずに、AI に使わせる |
| [injection-model](packages/injection-model/JA.md) | AI への攻撃を見分ける小さなローカルモデル |
| [ner](packages/ner/JA.md) | トルコ語の文章から人名を見つけ、マスクできるようにする |

### まとめて確認する

| パッケージ | 動作または確認内容 |
|---|---|
| [security-suite](packages/security-suite/JA.md) | 1 回のインストールで 31 種類のチェック |
| [owasp-scan](packages/owasp-scan/JA.md) | MCP サーバーを OWASP MCP Top 10 に照らして確認 |

### コードを確認する

| パッケージ | 動作または確認内容 |
|---|---|
| [secret-scanner](packages/secret-scanner/JA.md) | ファイルと Git の履歴にあるキーとパスワード |
| [ai-code-scanner](packages/ai-code-scanner/JA.md) | コード内の AI モデルの安全でない使い方 |
| [agent-graph-auditor](packages/agent-graph-auditor/JA.md) | どのエージェントがどの危険なツールに到達できるか |
| [a2a-auditor](packages/a2a-auditor/JA.md) | Agent2Agent（A2A）エージェント |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/JA.md) | 他人に汚染されうるエージェントのメモリ |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/JA.md) | AI の請求額が膨らむおそれのあるコード |
| [reverse-shield](packages/reverse-shield/JA.md) | 公開したアプリから漏れる情報 |

### 自作の MCP サーバーを確認する

| パッケージ | 動作または確認内容 |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/JA.md) | MCP サーバーの安全でないコード |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/JA.md) | 不正直なツールの説明 |
| [oauth-auditor](packages/oauth-auditor/JA.md) | MCP サーバーのログインとトークンの誤り |
| [audit-gap-auditor](packages/audit-gap-auditor/JA.md) | MCP サーバーのログの欠落や安全でないログ |
| [context-oversharing-auditor](packages/context-oversharing-auditor/JA.md) | 情報を見せすぎるツール |
| [elicitation-auditor](packages/elicitation-auditor/JA.md) | ユーザーに情報を求める安全でない方法 |

### インストールするものを確認する

| パッケージ | 動作または確認内容 |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/JA.md) | MCP サーバーの設定状況 |
| [rug-pull-detector](packages/rug-pull-detector/JA.md) | 承認後に変わる MCP サーバー |
| [toxic-flow-auditor](packages/toxic-flow-auditor/JA.md) | 組み合わせるとデータを盗めるツール |
| [dependency-auditor](packages/dependency-auditor/JA.md) | 既知の脆弱性があるパッケージ |
| [slopsquat-scanner](packages/slopsquat-scanner/JA.md) | 存在しないパッケージ名 |
| [model-scanner](packages/model-scanner/JA.md) | コードを実行できる AI モデルファイル |

### 文書とプロンプトを確認する

| パッケージ | 動作または確認内容 |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/JA.md) | 文書や Web ページに隠された指示 |
| [prompt-leak-scanner](packages/prompt-leak-scanner/JA.md) | プロンプト内のキーと個人データ |
| [document-scanner](packages/document-scanner/JA.md) | PDF や画像の中の個人データ |
| [threat-rules](packages/threat-rules/JA.md) | AI エージェントへの既知の攻撃に照らしたテキストの確認 |

### Web サイト、ドメイン、サーバーを確認する

| パッケージ | 動作または確認内容 |
|---|---|
| [ssl-inspector](packages/ssl-inspector/JA.md) | TLS 証明書と設定 |
| [dns-intelligence](packages/dns-intelligence/JA.md) | DNS とメールの設定 |
| [vector-store-scanner](packages/vector-store-scanner/JA.md) | パスワードなしで開いているベクトルデータベース |
| [llm-redteam](packages/llm-redteam/JA.md) | チャットボットがだまされるかどうか |

### GuardBee アカウントを使う

| パッケージ | 動作または確認内容 |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/JA.md) | GuardBee のスキャンによる Web サイトの確認 |
| [compliance-checker](packages/compliance-checker/JA.md) | KVKK、GDPR、CCPA |
| [security-engineer](packages/security-engineer/JA.md) | GuardBee の検出に対する修正 |

### Claude の使用量を見守る

| パッケージ | 動作または確認内容 |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/JA.md) | Claude の上限が何に使われているか、ほかに使っているものがないか |
| [token-optimizer](packages/token-optimizer/JA.md) | Claude Code が多くのトークンを使う理由と、減らす方法 |

### 開発者向け

| パッケージ | 動作または確認内容 |
|---|---|
| [guard-core](packages/guard-core/JA.md) | ライブラリとして使える検出ルール |
| [telemetry](packages/telemetry/JA.md) | 現在はどのパッケージも使用していない |

どのシステム、言語、接続方式で何が使えるかは[機能一覧](docs/capability-matrix.md)にあります。

## どのくらい効果があるか

ほかのツールのほうが優れている点も含めて、テストデータと結果を公開しています。

| テスト | 測定内容 | 結果 |
|---|---|---|
| [トルコの個人データ](packages/pii-bench) | 身分証番号、カード番号、電話番号、IBAN、メールなど | すべて検出。問題のない文書の 8.1% で誤検知 |
| [人名](packages/pii-bench) | 難しいトルコ人名、任意のモデルを使用 | F1 スコア 97.1（100 点満点） |
| [隠された指示](packages/injection-bench) | 組み込みのルールが検出した攻撃 | トルコ語 17%、英語 11%、誤検知なし |
| [隠された指示](packages/injection-bench) | 任意の[ローカルモデル](packages/injection-model/README.md)を使用 | トルコ語 91%、英語 86%、誤検知 1 から 3% |
| [MCP への攻撃](packages/mcp-bench) | ルールが検出した不正直なツールの説明 | 33%。`mcp-guardian` は 47% を検出するが、誤検知も多い |
| [速度](packages/gateway-bench) | 小さな呼び出しにゲートウェイが加える時間 | Apple M1 Max で約 0.4 ms |

これらのテストは当社が作成したもので、小規模なものもあります。約束ではなく比較の目安としてご覧ください。限界は各ページで説明しています。

公式 MCP Registry にあるサーバーの[セキュリティ評価一覧](https://guardbee.github.io/guardbee-mcp/)もあります。

## その他

- [サンプル](examples): すぐに使える設定、クライアントの設定、CI ファイル。[examples/demo](examples/demo) で上のデモを実行できます。
- [プロキシのドキュメント](docs/proxy)と、MCP サーバーの変化に気づくための[ロックファイル](docs/lockfile.md)
- プロジェクトの [CHANGELOG.md](CHANGELOG.md) と、各パッケージの `CHANGELOG.md`

## ヘルプ

[Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) で質問するか、[issue を作成](https://github.com/GuardBee/guardbee-mcp/issues)してください。セキュリティの問題は、[SECURITY.md](SECURITY.md) の手順に従って非公開で報告してください。

## 開発

```bash
pnpm install
pnpm build
pnpm test
```

パッケージは `packages/` にあり、pnpm workspaces と Turborepo を使っています。パッケージを変更するプルリクエストには changeset（`pnpm changeset`）を追加してください。バージョンのプルリクエストがマージされると自動で公開されます。[CONTRIBUTING.md](CONTRIBUTING.md) をご覧ください。

バージョン 1.0 以降のパッケージは[セマンティックバージョニング](https://semver.org)に従います。コマンド、ツール名、設定、公開関数の互換性が失われるのは、新しいメジャーバージョンだけです。マイナーバージョンで新しいチェックが加わることがあるため、スキャンの報告が以前より増える場合があります。0.x のパッケージは、マイナーバージョン間で変わることがあります。

サーバーは MCP のバージョン 2026-07-28 と 2025-11-25 に対応しています。

## ライセンス

[MIT](LICENSE)
