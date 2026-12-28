# @guardbee/mcp-rug-pull-detector

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | **🇯🇵 日本語** | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

> これは短い概要です。完全なドキュメント（英語）は [README.md](README.md) をご覧ください。

別の MCP サーバー（stdio または Streamable HTTP）に接続して tools/list の応答を基準として記録し、承認後にツールの説明・スキーマ・注釈がひそかに変わる「ラグプル」を検出します。

## インストール

```bash
npx -y @guardbee/mcp-rug-pull-detector
```

Claude Desktop:

```json
{
  "mcpServers": {
    "rug-pull-detector": {
      "command": "npx",
      "args": [
        "-y",
        "@guardbee/mcp-rug-pull-detector"
      ]
    }
  }
}
```

アシスタントがローカルサーバーを確認できるようにするには、MCP 設定ファイルを `GUARDBEE_RUG_PULL_CONFIG` に指定します。

```json
{
  "mcpServers": {
    "guardbee-rug-pull-detector": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-rug-pull-detector"],
      "env": { "GUARDBEE_RUG_PULL_CONFIG": "/path/to/claude_desktop_config.json" }
    }
  }
}
```

アシスタントが起動できるのはそのファイルにあるサーバーだけで、ほかのコマンドは起動できません。この設定がない場合、ツールが確認するのはリモートサーバーだけです。自分のマシンやプライベートネットワーク上のサーバーも、その URL がこのファイルに必要です。下のコマンドラインでは不要です。

## MCP ツール

`baseline_server`, `check_server`, `list_baselines`

各ツールの詳細は [README.md](README.md) を参照してください。

## CLI

```bash
npx @guardbee/mcp-rug-pull-detector --help
```

## ライセンス

MIT — [GuardBee](https://guardbee.ai)

## フィードバック

質問、アイデア、誤検知の報告は [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) か [issue](https://github.com/GuardBee/guardbee-mcp/issues) へどうぞ。GuardBee が役に立ったら、[リポジトリ](https://github.com/GuardBee/guardbee-mcp)への ⭐ が他の人の発見につながります。
