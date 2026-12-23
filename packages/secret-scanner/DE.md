# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | **🇩🇪 Deutsch**

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

Findet API-Schlüssel, Passwörter und private Schlüssel, die in Ihren Dateien, in Ihrer Git-Historie oder in den Chatprotokollen liegen, die Coding-Agenten auf Ihrem Computer speichern. Werte werden in jedem Bericht maskiert. Läuft auf Ihrem Rechner, braucht weder Konto noch API-Schlüssel.

## Installation

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop, Cursor und andere MCP-Clients**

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

**Ohne MCP-Client**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Benötigt Node.js 18 oder neuer.

## Ausprobieren

Fragen Sie Ihren Assistenten:

> Gibt es in diesem Projekt Geheimnisse, auch in der Git-Historie?

Sie erhalten einen Bericht wie diesen:

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## Zugriff und Datenschutz

| | |
|---|---|
| **Verbindet sich mit** | Mit nichts, außer Sie starten die CLI mit `--verify`. Diese Option sendet jeden gefundenen Schlüssel einmal an seinen eigenen Anbieter, um zu fragen, ob er noch funktioniert. Ein Assistent kann sie nicht verwenden. |
| **Liest** | Die Dateien, Ordner und Git-Repositorys, die Sie angeben. `scan_agent_history` liest auch die Chatprotokolle von Claude Code, Codex, Gemini CLI und Continue in Ihrem Benutzerordner, aber nur, wenn Sie es verlangen. |
| **Ändert** | Nichts, außer der Baseline-Datei bei `--write-baseline` (sie enthält Hashes, keine Geheimnisse) und dem Git-Hook bei `install-hook`. |
| **Sendet an GuardBee** | Nichts. Keine Telemetrie, kein Konto. |
| **Bei der Installation** | Führt keine Installationsskripte aus. |

Ihr Assistent sieht den maskierten Bericht: die ersten vier und letzten vier Zeichen eines Werts, nie den ganzen Wert.

## Tools

| Tool | Wofür |
|---|---|
| `scan_text` | Eingefügten Text prüfen |
| `scan_file` | Eine Datei prüfen |
| `scan_directory` | Einen Ordner mit seinem gesamten Inhalt prüfen |
| `scan_git` | Vorgemerkte Änderungen oder jede jemals committete Zeile prüfen |
| `scan_agent_history` | Die Chatprotokolle von Coding-Agenten auf diesem Computer prüfen |
| `list_patterns` | Alle bekannten Arten von Geheimnissen ansehen |

## Was es findet

78 Arten von Geheimnissen, darunter:

| Art | Beispiele |
|---|---|
| Cloud und Hosting | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| KI | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| Code und Pakete | GitHub, GitLab, npm, PyPI, Docker Hub |
| Zahlungen | Stripe, Square, Shopify, iyzico, PayTR |
| Nachrichten | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| Datenbanken | PostgreSQL-, MySQL-, MongoDB- und Redis-Adressen, die ein Passwort enthalten |
| Schlüssel und Token | Private Schlüssel (RSA, EC, OpenSSH, PGP), JWTs, Vault, 1Password |

Es meldet auch zufällig aussehende Werte unter einem Namen wie `client_secret`, selbst wenn es den Anbieter nicht kennt (`high_entropy_secret`). Platzhalter und Verweise wie `${VAR}` werden ignoriert.

## Häufige Aufgaben

```bash
# Ab jetzt jeden Commit prüfen: fügt diesem Repository einen Git-pre-commit-Hook hinzu
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# Nur prüfen, was Sie gerade committen wollen
npx @guardbee/mcp-secret-scanner scan --staged

# Jeden Commit prüfen: Ein gelöschter Schlüssel steht noch in der Historie
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# Die heutigen Funde akzeptieren, danach nur neue melden
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# Die Chatprotokolle von Coding-Agenten prüfen
npx @guardbee/mcp-secret-scanner scan --agent-history

# Jeden Anbieter fragen, ob der Schlüssel noch funktioniert, und nur bei aktiven Schlüsseln fehlschlagen
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` funktioniert für GitHub, GitLab, OpenAI, Anthropic, Slack, Stripe, Hugging Face, npm, SendGrid, Groq, OpenRouter und DigitalOcean.

Hat das Repository bereits einen pre-commit-Hook, zum Beispiel von Husky, lässt `install-hook` ihn unverändert und zeigt die Zeile an, die Sie dort ergänzen müssen.

**Einen echten Schlüssel gefunden?** Widerrufen Sie ihn zuerst beim Anbieter. Ihn aus der Datei zu löschen reicht nicht, wenn er jemals committet, gepusht oder in einen Chat eingefügt wurde.

## Eigene Muster hinzufügen

Schreiben Sie Formate, die nur Ihr Unternehmen nutzt, in eine JSON-Datei und übergeben Sie sie mit `--rules=secret-rules.json`, oder nennen Sie sie in `guardbee.yml`:

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` und `pattern` (ein regulärer JavaScript-Ausdruck) sind Pflicht. `severity` ist `high`, wenn Sie nichts anderes angeben, `allowlist` enthält zu ignorierende Muster, und `flags` akzeptiert `i`, `m`, `s` oder `u`. Ein Fehler in der Datei bricht den Scan mit einer Fehlermeldung ab, damit eine kaputte Regel nie wie ein sauberes Ergebnis aussieht. Eigene Muster funktionieren auf der Kommandozeile, nicht in den MCP-Tools.

## In der CI verwenden

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # nötig für --history
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| Option | Standard | Wirkung |
|---|---|---|
| `--fail-on=<level>` | `any` | Schlägt bei Funden ab diesem Schweregrad fehl: `critical`, `high`, `medium`, `low`. `any` schlägt bei jedem Fund fehl, `none` nie |
| `--format=json`, `--format=sarif` | `text` | `json` für Skripte, `sarif` für GitHub Code Scanning und andere Tools, die SARIF lesen |
| `--max-files=<n>` | `5000` | Nach so vielen Dateien aufhören |
| `--no-entropy` | aus | Die Prüfung auf zufällig aussehende Werte überspringen |
| `--rules=<file.json>` | keine | Auch nach Ihren eigenen Mustern suchen |
| `--max-commits=<n>` | alle | Begrenzen, wie weit `--history` zurückgeht |

Exit-Codes: `0` nichts ab dem Schwellenwert, `1` etwas gefunden, `2` falsche Argumente oder ein Fehler.

Sie können die Einstellungen in `guardbee.yml` ablegen; Optionen auf der Kommandozeile haben Vorrang:

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # Ihre eigenen Muster
  allowlist: # zu ignorierende Werte
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Grenzen

- Ein Geheimnis in unbekanntem Format unter einem gewöhnlichen Namen kann übersehen werden.
- Dateien über 1 MB werden übersprungen, außer `.jsonl`, `.ndjson`, `.ipynb` und `.log`, die Zeile für Zeile gelesen werden.
- Es sucht nach Zugangsdaten, nicht nach personenbezogenen Daten. Für Dokumente und personenbezogene Daten verwenden Sie [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner).

## Hilfe und Lizenz

Falsches Ergebnis oder fehlende Prüfung? [Eröffnen Sie ein Issue](https://github.com/GuardBee/guardbee-mcp/issues) oder fragen Sie in den [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Zum Melden einer Schwachstelle siehe [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Für die Arbeit am Code siehe [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
