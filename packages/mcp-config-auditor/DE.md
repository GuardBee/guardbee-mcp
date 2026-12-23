# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | **🇩🇪 Deutsch**

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

Prüft, wie MCP-Server auf Ihrem Computer oder in Ihrem Projekt eingerichtet sind: welche Pakete sie ausführen, ob Passwörter in der Konfiguration stehen und ob ein Server handeln darf, ohne Sie zu fragen. Kann außerdem jeden für Claude, Cursor, VS Code und andere Apps installierten MCP-Server auflisten und Sie warnen, wenn sich einer ändert. Läuft auf Ihrem Rechner, braucht weder Konto noch API-Schlüssel.

## Installation

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop, Cursor und andere MCP-Clients**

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

**Ohne MCP-Client**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Benötigt Node.js 18 oder neuer.

## Ausprobieren

Fragen Sie Ihren Assistenten:

> Sind meine MCP-Server sicher eingerichtet?

Für diese Datei:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

Sie erhalten einen Bericht wie diesen:

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## Zugriff und Datenschutz

| | |
|---|---|
| **Verbindet sich mit** | Bei `scan` und `discover` mit nichts. Mit `--grades` lädt es die öffentliche Notenliste von `guardbee.github.io`. `lock` fragt `registry.npmjs.org` und `pypi.org` nach Ihren Paketen und startet die Server, die es festschreibt. `fix` fragt dieselben zwei Registries nach der aktuellen Version Ihrer Pakete. |
| **Liest** | Die Konfigurationen und `SKILL.md`-Dateien, die Sie angeben. `discover` liest die bekannten Konfigurationsdateien von KI-Apps in Ihrem Benutzerordner. |
| **Ändert** | Nichts, außer der angegebenen Konfiguration bei `fix --apply` (eine Sicherung bleibt daneben), `guardbee-lock.json` bei `lock` und der heruntergeladenen Notenliste in `~/.guardbee`. |
| **Sendet an GuardBee** | Standardmäßig nichts. Nur wenn Sie `discover --upload` mit einem API-Schlüssel ausführen, sendet es die Serverliste an Ihren GuardBee-Workspace, mit Name und System des Computers und dem Benutzernamen. Passwörter werden weggelassen, und `--no-user` lässt den Benutzernamen weg. Die MCP-Tools können das nicht. |
| **Bei der Installation** | Führt keine Installationsskripte aus. |

Ihr Assistent sieht den Bericht samt den kurzen Codeauszügen darin. Diese erreichen also das Modell, das Sie verwenden, wie jedes andere Tool-Ergebnis.

## Tools

| Tool | Wofür |
|---|---|
| `scan_file` | Eine Konfiguration oder einen Skill prüfen |
| `scan_config_text` | Eingefügten Konfigurationstext prüfen |
| `scan_skill_text` | Eingefügten Skill-Text prüfen |
| `scan_directory` | Alle Konfigurationen und Skills in einem Ordner prüfen |
| `discover_shadow_mcp` | Die auf diesem Computer installierten MCP-Server auflisten und prüfen |
| `scan_inventory` | Die Tools mehrerer Server auf verwechselbare Namen vergleichen |
| `list_host_config_paths` | Sehen, wo nach Konfigurationen gesucht wird |
| `list_patterns` | Alle Prüfungen ansehen |

## Was es findet

**Pakete**

| Fund | Schweregrad | Bedeutung |
|---|---|---|
| `typosquat_package` | Kritisch | Der Paketname weicht um einen Buchstaben von einem bekannten Server ab |
| `unpinned_package`, `unpinned_container_image` | Hoch | Keine feste Version, der Code kann sich also unbemerkt ändern |

**Geheimnisse**

| Fund | Schweregrad | Bedeutung |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | Kritisch | Ein Passwort oder Token steht in der Datei |

**Berechtigungen und Verbindungen**

| Fund | Schweregrad | Bedeutung |
|---|---|---|
| `auto_approve_wildcard` | Kritisch | Jedes Tool darf ohne Ihre Zustimmung laufen |
| `cleartext_remote` | Hoch | Ein entfernter Server wird unverschlüsselt angesprochen (`http://`) |
| `unauthenticated_remote` | Hoch oder mittel | Ein entfernter Server wird ohne Anmeldung verwendet |
| `proxy_bypass` | Hoch | Ein Server läuft neben dem GuardBee-Gateway, dessen Regeln gelten also nicht |

**Verwechselbare Namen**

| Fund | Schweregrad | Bedeutung |
|---|---|---|
| `confusable_tool_name` | Kritisch | Zwei Server haben Tools mit fast identischen Namen |
| `cross_server_tool_shadow`, `duplicate_server_name` | Hoch | Derselbe Tool- oder Servername wird zweimal verwendet |
| `cross_server_tool_redirect` | Hoch | Eine Tool-Beschreibung fordert das Modell auf, das Tool eines anderen Servers zu verwenden |

**Agent-Skills (`SKILL.md`)**

| Fund | Schweregrad | Bedeutung |
|---|---|---|
| `skill_unrestricted_shell` | Kritisch | Der Skill darf jeden Befehl ausführen |
| `skill_unrestricted_write` | Hoch | Der Skill darf in jede Datei schreiben |
| `skill_instruction_override`, `skill_covert_instruction` | Kritisch | Der Skill fordert das Modell auf, seine Anweisungen zu ignorieren oder etwas vor Ihnen zu verbergen |
| `skill_secret_file_read`, `skill_at_secret_ref` | Kritisch | Der Skill liest Dateien mit Geheimnissen, etwa `.env` oder `.ssh` |
| `skill_confusable_name` | Kritisch | Zwei Skills unterscheiden sich nur durch einen ähnlich aussehenden Buchstaben |
| `skill_name_shadow` | Hoch | Zwei Skills haben denselben Namen |

**Server auf diesem Computer**

| Fund | Schweregrad | Bedeutung |
|---|---|---|
| `shadow_mcp_server` | Hoch | Der Server steht nicht auf Ihrer Liste genehmigter Server |
| `mcp_server_drift_across_clients`, `allowlist_not_configured` | Mittel | Ein Server unterscheidet sich zwischen Apps, oder es gibt keine Genehmigungsliste |
| `unreviewed_mcp_server` | Niedrig | Ein Server wurde gefunden, und es gibt noch keine Genehmigungsliste |
| `mcp_index_grade_below_minimum` | Hoch oder kritisch | Die Note des Servers liegt unter der mit `--min-grade` gesetzten (kritisch bei F) |

Eine nicht lesbare Datei wird als `config_unreadable` oder `shadow_config_unreadable` gemeldet. Passwörter werden im Bericht maskiert.

## Beheben, was sich beheben lässt

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # zeigt nur die Änderungen
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # führt sie aus
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix` legt npm- und PyPI-Pakete auf ihre aktuelle Version fest und entfernt den Platzhalter aus der automatischen Genehmigung, sodass Tools wieder nachfragen. Das Festlegen verhindert, dass sich der Code unbemerkt ändert; es bedeutet nicht, dass diese Version sicher ist. Passwörter, Versionsbereiche, Container und entfernte Server bleiben Ihnen überlassen, ebenso Dateien mit Kommentaren. `fix` ist nur ein Befehl und gehört nicht zu den MCP-Tools.

## Alle MCP-Server auf diesem Computer auflisten

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

Es sucht in den Konfigurationen von Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Cline, Roo Code, Zed, Kiro, Copilot CLI, Amazon Q, LM Studio und opencode. Es startet keinen Server.

Die Genehmigungsliste sieht so aus:

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades` zeigt die Note jedes Servers aus dem [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/). Die gesamte Liste wird heruntergeladen und auf Ihrem Computer durchsucht, sodass niemand erfährt, welche Server Sie nutzen. Für den Einsatz auf vielen Computern siehe [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md).

## Bemerken, wenn sich ein Server ändert

`lock` hält die genaue Version, die Einstellungen und die Tools der Server Ihres Projekts in `guardbee-lock.json` fest. Committen Sie diese Datei, dann schlägt `lock verify` in der CI fehl, sobald etwas abweicht.

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/tuf @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock` startet Ihre Server, um ihre Tools zu lesen; `--live=off` verhindert das. Diese Funktion ist **experimentell**, und die Prüfung von Paketsignaturen benötigt Node.js 20.17 oder 22.9 und neuer. Alle Optionen und Regeln stehen in [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md).

In einem Pull Request kann, wer die Konfiguration ändert, auch die Lock-Datei ändern. Verwenden Sie dort `--live=off` und `--base-ref=origin/main`, um mit dem geprüften Lock zu vergleichen.

<details>
<summary><b>Optionen von <code>lock</code> und <code>lock verify</code></b></summary>

| Option | Was sie tut |
|---|---|
| `--root=<dir>` | Der Projektordner |
| `--config=<file>`, `--lock=<file>` | Andere Konfigurations- und Lock-Dateien als die üblichen |
| `--server=<id>` | Nur `lock`: nur diesen Server festschreiben |
| `--live=auto`, `on`, `require`, `off` | Ob Server gestartet werden, um ihre Tools zu lesen. `on` gilt für `lock`, `require` für `lock verify` |
| `--strict-live`, `--resources` | Nur `lock`: fehlschlagen, wenn ein Server nicht aufgelistet werden kann; auch seine Ressourcen festhalten |
| `--require-provenance` | Nur `lock`: Pakete ohne Build-Signatur ablehnen |
| `--registry=<url>`, `--pypi-index=<url>` | Eine eigene Paket-Registry verwenden |
| `--timeout=<ms>` | Wie lange auf einen Server oder eine Registry gewartet wird |
| `--dry-run` | Nur `lock`: das Ergebnis zeigen, ohne die Datei zu schreiben |
| `--offline` | Nur `lock verify`: keine Registry-Anfragen |
| `--base-ref=<ref>`, `--base-lock=<file>` | Nur `lock verify`: mit einem vertrauenswürdigen Lock vergleichen, etwa dem auf `origin/main` |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | Nur `lock verify`: Ausgabeformat und zu schreibende SARIF-Datei |
| `--fail-on=<level>` | Nur `lock verify`: der Schweregrad, ab dem der Lauf fehlschlägt. Standard ist `high` |

</details>

## In der CI verwenden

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

| Option | Standard | Wirkung |
|---|---|---|
| `--fail-on=<level>` | `any` | Schlägt bei Funden ab diesem Schweregrad fehl: `critical`, `high`, `medium`, `low`. `any` schlägt bei jedem Fund fehl, `none` nie |
| `--format=json`, `--format=sarif` | `text` | `json` für Skripte, `sarif` für GitHub Code Scanning und andere Tools, die SARIF lesen |
| `--max-files=<n>` | `5000` | Nach so vielen Dateien aufhören |

Exit-Codes: `0` nichts ab dem Schwellenwert, `1` etwas gefunden, `2` falsche Argumente oder ein Fehler.

Sie können die Einstellungen in `guardbee.yml` ablegen; Optionen auf der Kommandozeile haben Vorrang:

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Grenzen

- Es prüft die Einrichtung, nicht den Code des Servers. Für den Code verwenden Sie [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor).
- Ein Ordner-Scan öffnet nur `mcp.json`, `mcp_config.json`, `claude_desktop_config.json` und `SKILL.md`. Bei anderen Namen geben Sie die Datei selbst an.
- Konfigurationen führen keine Tools auf, daher werden Namen nur für eine von Ihnen gelieferte Tool-Liste verglichen.

## Hilfe und Lizenz

Falsches Ergebnis oder fehlende Prüfung? [Eröffnen Sie ein Issue](https://github.com/GuardBee/guardbee-mcp/issues) oder fragen Sie in den [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Zum Melden einer Schwachstelle siehe [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Für die Arbeit am Code siehe [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
