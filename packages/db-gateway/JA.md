# @guardbee/mcp-db-gateway

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | **🇯🇵 日本語** | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Smithery](https://smithery.ai/badge/guardbee/mcp-db-gateway)](https://smithery.ai/servers/guardbee/mcp-db-gateway)

> これは短い概要です。完全なドキュメント（英語）は [README.md](README.md) をご覧ください。

LLM とデータベースの間に入る KVKK/GDPR 準拠の MCP ゲートウェイです。個人情報のマスキング、ロールベースのアクセス制御、レート制限、監査ログを提供します。

## インストール

```bash
npm install -g @guardbee/mcp-db-gateway
```

## MCP ツール

`list_tables`, `describe_table`, `query_table`, `query_audit_log`, `gateway_status`, `insert_row`, `update_row`, `delete_row`

`insert_row`、`update_row`、`delete_row` は書き込みを有効にした場合のみ使えます。

各ツールの詳細は [README.md](README.md) を参照してください。

## ライセンス

MIT — [GuardBee](https://guardbee.ai)

## フィードバック

質問、アイデア、誤検知の報告は [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) か [issue](https://github.com/GuardBee/guardbee-mcp/issues) へどうぞ。GuardBee が役に立ったら、[リポジトリ](https://github.com/GuardBee/guardbee-mcp)への ⭐ が他の人の発見につながります。
