# @guardbee/mcp-rug-pull-detector

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | **🇩🇪 Deutsch**

> Dies ist eine kurze Zusammenfassung. Die vollständige Dokumentation (Englisch) steht in [README.md](README.md).

Verbindet sich mit einem anderen MCP-Server (stdio oder Streamable HTTP), speichert dessen tools/list als Baseline und erkennt „Rug Pulls“ — ein Tool, das nach der Freigabe still Beschreibung, Schema oder Annotationen ändert.

## Installation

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

Damit Ihr Assistent lokale Server prüfen kann, geben Sie Ihre MCP-Konfigurationsdatei in `GUARDBEE_RUG_PULL_CONFIG` an:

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

Der Assistent kann dann die Server aus dieser Datei starten und keinen anderen Befehl. Ohne diese Einstellung prüfen die Tools nur entfernte Server. Auch die URL eines Servers auf Ihrem Rechner oder in einem privaten Netz muss in dieser Datei stehen. Die Befehlszeile unten braucht sie nicht.

## MCP-Tools

`baseline_server`, `check_server`, `list_baselines`

Details zu jedem Tool stehen in [README.md](README.md).

## CLI

```bash
npx @guardbee/mcp-rug-pull-detector --help
```

## Lizenz

MIT — [GuardBee](https://guardbee.ai)

## Feedback

Fragen, Ideen oder ein Fehlalarm? Starte eine Diskussion in [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) oder [öffne ein Issue](https://github.com/GuardBee/guardbee-mcp/issues). Wenn GuardBee dir hilft, hilft ein ⭐ für [das Repository](https://github.com/GuardBee/guardbee-mcp) anderen, es zu finden.
