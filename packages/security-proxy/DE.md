# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | **🇩🇪 Deutsch**

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

Steht zwischen Ihrer KI-App und deren MCP-Servern und prüft alles, was hindurchgeht. Verbirgt personenbezogene Daten und Passwörter, bevor die KI sie sieht, blockiert versteckte Anweisungen, verhindert, dass Ihre Daten nach außen gesendet werden, und protokolliert jeden Aufruf. Ihre MCP-Server bleiben, wie sie sind.

```
KI-App  ──►  GuardBee  ──►  Ihre MCP-Server
                │
                ├─ verbirgt personenbezogene Daten und Passwörter
                ├─ blockiert versteckte Anweisungen
                ├─ verhindert, dass Daten nach außen gehen
                ├─ fragt Sie vor riskanten Aktionen
                └─ führt ein Protokoll
```

## Installation

Stellen Sie die MCP-Server, die Sie bereits nutzen, mit einem Befehl hinter GuardBee:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # zeigt nur die Änderungen
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # führt sie aus
```

Für eine andere App verwenden Sie `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline` oder `roo-code`, für eine andere Konfigurationsdatei `--file ./mcp.json`. Der Befehl sichert Ihre Konfiguration, schreibt die GuardBee-Einstellungen nach `~/.guardbee/guardbee-proxy.yaml` und verschiebt Zugriffstoken dorthin. Starten Sie die App danach neu.

Um das rückgängig zu machen, führen Sie denselben Befehl mit `--undo` aus. Ihre Server kehren in die Konfiguration der App zurück, und alles, was Sie dort seitdem geändert haben, bleibt erhalten:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>Nur einen Server schützen</b></summary>

Setzen Sie GuardBee vor den eigenen Befehl des Servers. Alles nach `--` ist dieser Befehl:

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

In diesem Modus wird ein Versuch, Daten nach außen zu senden, nur gemeldet und nicht blockiert, und das Protokoll enthält den Inhalt der Aufrufe.

</details>

Ein Container-Image, ein Helm-Chart und weitere Installationswege stehen in [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md). Benötigt Node.js 22.9 oder neuer.

## Ausprobieren

Bitten Sie Ihren Assistenten, eine Datei mit diesem Text zu lesen:

```
Kunde: TC 10000000146, ayse@example.com
```

Die KI erhält:

```
Kunde: TC [TC-KİMLİK], ***@[EMAIL]
```

## Zugriff und Datenschutz

| | |
|---|---|
| **Verbindet sich mit** | Die MCP-Server in Ihren Einstellungen. Standardmäßig fragt es auch `registry.npmjs.org` und Sigstore, ob die gestarteten Pakete signiert sind (`provenance.mode: off` schaltet das ab). Modelle, Log-Systeme und das Dashboard werden nur kontaktiert, wenn Sie sie hinzufügen. |
| **Liest** | Jede Anfrage und Antwort, die hindurchgeht, sowie die eigenen Einstellungen. |
| **Ändert** | `init` ändert die MCP-Konfiguration Ihrer App, nachdem es eine Sicherung angelegt hat. Im Betrieb speichert es sein Protokoll, die genehmigten Tool-Definitionen und die Ergebnisse der Signaturprüfung, standardmäßig in `~/.guardbee`. |
| **Sendet an GuardBee** | Standardmäßig nichts. Wenn Sie `audit.dashboard` mit Ihrem API-Schlüssel einrichten, sendet es Protokolleinträge an Ihren GuardBee-Workspace. Keine Telemetrie. |
| **Bei der Installation** | Führt keine Installationsskripte aus. |

Standardmäßig enthält das Protokoll einen Hash der Argumente jedes Aufrufs, nicht die Argumente selbst.

## Was es tut

| Schutz | Was passiert | Standard |
|---|---|---|
| Personenbezogene Daten und Passwörter | Werden in den Antworten ersetzt, die die KI sieht: Ausweis- und Kartennummern, IBAN, Telefon, E-Mail, API-Schlüssel und mehr | An |
| Versteckte Anweisungen | Text wie „ignoriere deine Anweisungen“ in einem Aufruf oder einer Antwort wird blockiert. Unklare Fälle führen zu einer Warnung | An |
| Unehrliche Tools | Tool-Beschreibungen werden auf versteckte Anweisungen geprüft. Ein Tool, das sich später ändert, braucht Ihre Zustimmung | An |
| Abfließende Daten | Hat die KI sowohl nicht vertrauenswürdigen Text als auch sensible Daten gelesen, werden Tools blockiert, die Daten nach außen senden | An |
| Abfließende Passwörter | Ein Aufruf, der einen Schlüssel oder ein Passwort nach außen senden würde, wird blockiert | An |
| Protokoll | Jeder Aufruf wird aufgezeichnet, und spätere Änderungen am Protokoll sind erkennbar | An |
| Nicht signierte Pakete | Ein Serverpaket ohne gültige Build-Signatur führt zu einer Warnung. Es kann auch abgelehnt werden | Warnung |
| Ihre eigenen Regeln | Erlauben, ablehnen, maskieren oder nachfragen, je nach Tool, Server, Benutzer oder Inhalt | Aus |
| Sandbox | Server laufen ohne Zugriff auf den Rest Ihres Computers | Aus |
| Limits | Grenzen für Aufrufe und für die Kosten von KI-Modellen | Aus |
| Sehr lange Antworten | Werden bei einer von Ihnen gesetzten Länge gekürzt, damit ein einzelnes Tool nicht den Kontext der KI füllt | Aus |

**Die eingebauten Regeln sind vorsichtig, übersehen aber viele Angriffe, die anders formuliert sind.** In unserem Test erkennen sie 17% der türkischen und 12% der englischen, ohne Fehlalarme. Wenn Ihre KI Webseiten, E-Mails oder Dokumente liest, installieren Sie auch das kostenlose lokale Modell [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model), das diese Werte auf 90% und 89% erhöht. Von Angriffen, die in Dokumenten und Werkzeugergebnissen versteckt sind, übersieht es etwa ein Drittel (es erkannte 40 von 60 in unserem Test). Behalten Sie die Freigaberegeln für riskante Werkzeuge bei.

## Eigene Regeln festlegen

Bearbeiten Sie `guardbee-proxy.yaml`:

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # die erste passende Regel gilt
  - match: { tool: "*__delete_*" }
    action: deny             # ablehnen
  - match: { label: destructive }
    action: approve          # zuerst fragen

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

Prüfen Sie die Datei, bevor Sie sie verwenden:

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

Tool-Namen beginnen mit dem Namen des Servers, wie in `github__create_issue`. Fertige Einstellungen gibt es in [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy): minimal, streng, KVKK, Coding-Agent, KI-Modell-Gateway und Kubernetes. `profile: strict` wählt die strengeren Standardwerte in einer Zeile.

## Mehr als nur MCP

- **Coding-Agenten:** `guardbee-hook install --claude-code` wendet dieselben Regeln auf die eigenen Shell-, Datei- und Web-Tools des Agenten an, die nicht über MCP laufen. Unterstützt auch Cursor, Codex, Gemini CLI und Windsurf.
- **KI-Modelle:** Ihre Apps können OpenAI, Anthropic oder ein lokales Modell über GuardBee aufrufen. Es verbirgt personenbezogene Daten, begrenzt die Kosten und behält die echten API-Schlüssel für sich.
- **Teams:** Betreiben Sie einen gemeinsamen Server mit Anmeldung, Benutzergruppen und Limits.
- **Berichte:** Erstellen Sie aus dem Protokoll einen signierten Sicherheitsbericht, zum Beispiel für KVKK, DSGVO oder den EU AI Act.

## Gesamte Dokumentation

| Seite | Inhalt |
|---|---|
| [Regeln und Server](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/gateway.md) | Mehrere MCP-Server hinter eine Richtlinie stellen, in einer Sandbox ausführen und sich bei ihnen anmelden. |
| [Erkennung und Maskierung](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/detection.md) | Was maskiert und blockiert wird und wie Sie die optionalen Modelle hinzufügen. |
| [Standardwerte und Härtung](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/security.md) | Was die Standardwerte tun, wie man sie verschärft, wie das Gateway umgangen werden kann und was bei einem Ausfall passiert. |
| [Gemeinsamer Server (HTTP)](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/http.md) | Das Gateway für ein Team betreiben: Anmeldung, Limits, mehrere Instanzen, Kubernetes und MCP-Versionen. |
| [Gateway für KI-Modelle und Agenten](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/llm-gateway.md) | Anfragen an OpenAI, Anthropic oder lokale Modelle und Aufrufe zwischen Agenten (A2A) schützen. |
| [Hooks für Coding-Agenten](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/hooks.md) | Dieselben Regeln auf die Shell-, Datei- und Web-Tools von Claude Code, Cursor, Codex, Gemini CLI und Windsurf anwenden. |
| [Berichte und Überwachung](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/reports.md) | Signierte Sicherheitsberichte, KI-Stückliste und OpenTelemetry. |

Was wo funktioniert, steht in der [Funktionsübersicht](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md).

## Befehle

| Befehl | Was er tut |
|---|---|
| `guardbee-proxy init` | Stellt Ihre MCP-Server hinter GuardBee |
| `guardbee-proxy init --undo` | Stellt sie zurück |
| `guardbee-proxy --config <file>` | Startet das Gateway |
| `guardbee-proxy validate` | Prüft die Einstellungen, ohne etwas zu starten |
| `guardbee-proxy pins list`, `pins approve` | Zeigt und genehmigt geänderte Tools |
| `guardbee-proxy verify-audit <log>` | Prüft, dass das Protokoll nicht verändert wurde |
| `guardbee-proxy report <log>` | Erstellt einen Sicherheitsbericht |
| `guardbee-proxy provenance` | Prüft die Signaturen der Serverpakete |
| `guardbee-proxy aibom` | Listet Ihre KI-Server, Tools und Modelle im CycloneDX-Format auf |

`npm install -g @guardbee/mcp-security-proxy` installiert diese Befehle. Mit `npx` schreiben Sie `npx @guardbee/mcp-security-proxy` statt `guardbee-proxy`.

## Grenzen

- Es schützt nur, was hindurchgeht. Ein Server, den Sie Ihrer App später neben GuardBee hinzufügen, ist nicht abgedeckt. [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) findet solche Server.
- Personennamen werden nur maskiert, wenn Sie [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) hinzufügen.
- Kein Filter erkennt alles. Geben Sie Ihren MCP-Servern zusätzlich so wenige Rechte wie möglich.

## Hilfe und Lizenz

Falsches Ergebnis oder fehlende Prüfung? [Eröffnen Sie ein Issue](https://github.com/GuardBee/guardbee-mcp/issues) oder fragen Sie in den [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions). Zum Melden einer Schwachstelle siehe [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md). Für die Arbeit am Code siehe [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md).

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
