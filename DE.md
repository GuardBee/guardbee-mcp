# GuardBee MCP

[🇬🇧 English](README.md) | [🇹🇷 Türkçe](TR.md) | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | **🇩🇪 Deutsch**

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

Kostenlose Open-Source-Sicherheitswerkzeuge für KI-Assistenten und Agenten. Sie verbergen personenbezogene Daten und Passwörter, bevor eine KI sie sieht, blockieren versteckte Anweisungen und prüfen Ihren Code, Ihre Pakete und MCP-Server auf Sicherheitsprobleme. Sie laufen auf Ihrem eigenen Computer.

Über MCP (Model Context Protocol) verbinden sich Apps wie Claude und Cursor mit Dateien, Datenbanken und anderen Werkzeugen.

![Ein Agent ruft ein CRM über GuardBee auf: Personenbezogene Daten werden maskiert, eine Prompt Injection wird blockiert, und das Senden von Daten nach dem Lesen nicht vertrauenswürdiger und sensibler Inhalte wird verweigert](docs/demo.gif)

## Erste Schritte

**Schützen Sie die KI-App, die Sie nutzen.** Dieser Befehl stellt Ihre MCP-Server hinter GuardBee und sichert vorher Ihre Einstellungen:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # oder cursor, vscode, windsurf, …
```

Starten Sie die App danach neu. Mit `--dry-run` sehen Sie die Änderungen, ohne sie auszuführen, und `--undo` macht sie rückgängig.

**Prüfen Sie Ihr Projekt.** Dafür ist keine Einrichtung nötig:

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # offengelegte Schlüssel und Passwörter, auch in der Git-Historie
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # ein MCP-Server gegen die OWASP MCP Top 10
npx -y @guardbee/mcp-config-auditor discover              # die auf diesem Computer installierten MCP-Server
```

**Geben Sie Ihrem Assistenten die Prüfungen**, dann können Sie einfach danach fragen:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

Container, Helm, IDEs, Hooks für Coding-Agenten und CI stehen in [INSTALL.md](INSTALL.md).

## Datenschutz

- **Keine Telemetrie.** Die Pakete senden keine Nutzungsdaten an GuardBee.
- **Kein Konto nötig**, außer für die drei Pakete, die mit Ihrem GuardBee-Konto arbeiten.
- **Keine Installationsskripte** in GuardBee-Paketen. Die optionalen lokalen Modelle verwenden `onnxruntime-node`, das eines hat.
- Die Seite jedes Pakets nennt, womit es sich verbindet, was es liest und was es ändert.

## Pakete

### Eine laufende KI schützen

| Paket | Was es tut oder prüft |
|---|---|
| [security-proxy](packages/security-proxy/DE.md) | Steht zwischen Ihrer KI-App und deren MCP-Servern: verbirgt personenbezogene Daten, blockiert Angriffe, führt ein Protokoll |
| [db-gateway](packages/db-gateway/DE.md) | Lässt eine KI mit Ihrer Datenbank arbeiten, ohne dass sie alles darin sieht |
| [injection-model](packages/injection-model/DE.md) | Ein kleines lokales Modell, das Angriffe auf KI erkennt |
| [ner](packages/ner/DE.md) | Findet Namen in türkischen Texten, damit sie maskiert werden können |

### Vieles auf einmal prüfen

| Paket | Was es tut oder prüft |
|---|---|
| [security-suite](packages/security-suite/DE.md) | 31 Prüfungen in einer Installation |
| [owasp-scan](packages/owasp-scan/DE.md) | Einen MCP-Server gegen die OWASP MCP Top 10 |

### Ihren Code prüfen

| Paket | Was es tut oder prüft |
|---|---|
| [secret-scanner](packages/secret-scanner/DE.md) | Schlüssel und Passwörter in Dateien und der Git-Historie |
| [ai-code-scanner](packages/ai-code-scanner/DE.md) | Unsichere Verwendung von KI-Modellen im Code |
| [agent-graph-auditor](packages/agent-graph-auditor/DE.md) | Welcher Agent welches gefährliche Tool erreichen kann |
| [a2a-auditor](packages/a2a-auditor/DE.md) | Agent2Agent-Agenten (A2A) |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/DE.md) | Agentengedächtnis, das Fremde vergiften können |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/DE.md) | Code, der eine riesige KI-Rechnung verursachen kann |
| [reverse-shield](packages/reverse-shield/DE.md) | Was Ihre ausgelieferte App preisgibt |

### MCP-Server prüfen, die Sie schreiben

| Paket | Was es tut oder prüft |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/DE.md) | Unsicherer Code in einem MCP-Server |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/DE.md) | Unehrliche Tool-Beschreibungen |
| [oauth-auditor](packages/oauth-auditor/DE.md) | Fehler bei Anmeldung und Token in einem MCP-Server |
| [audit-gap-auditor](packages/audit-gap-auditor/DE.md) | Fehlende oder unsichere Protokolle in einem MCP-Server |
| [context-oversharing-auditor](packages/context-oversharing-auditor/DE.md) | Tools, die zu viel preisgeben |
| [elicitation-auditor](packages/elicitation-auditor/DE.md) | Unsichere Wege, Benutzer nach Informationen zu fragen |

### Prüfen, was Sie installieren

| Paket | Was es tut oder prüft |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/DE.md) | Wie Ihre MCP-Server eingerichtet sind |
| [rug-pull-detector](packages/rug-pull-detector/DE.md) | MCP-Server, die sich nach der Genehmigung ändern |
| [toxic-flow-auditor](packages/toxic-flow-auditor/DE.md) | Tools, die sich zum Datendiebstahl kombinieren lassen |
| [dependency-auditor](packages/dependency-auditor/DE.md) | Pakete mit bekannten Sicherheitslücken |
| [slopsquat-scanner](packages/slopsquat-scanner/DE.md) | Paketnamen, die es nicht gibt |
| [model-scanner](packages/model-scanner/DE.md) | KI-Modelldateien, die Code ausführen können |

### Dokumente und Prompts prüfen

| Paket | Was es tut oder prüft |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/DE.md) | Versteckte Anweisungen in Dokumenten und Webseiten |
| [prompt-leak-scanner](packages/prompt-leak-scanner/DE.md) | Schlüssel und personenbezogene Daten in Prompts |
| [document-scanner](packages/document-scanner/DE.md) | Personenbezogene Daten in PDFs und Bildern |
| [threat-rules](packages/threat-rules/DE.md) | Text gegen bekannte Angriffe auf KI-Agenten |

### Websites, Domains und Server prüfen

| Paket | Was es tut oder prüft |
|---|---|
| [ssl-inspector](packages/ssl-inspector/DE.md) | TLS-Zertifikate und -Einstellungen |
| [dns-intelligence](packages/dns-intelligence/DE.md) | DNS- und E-Mail-Einstellungen |
| [vector-store-scanner](packages/vector-store-scanner/DE.md) | Vektordatenbanken, die ohne Passwort offen sind |
| [llm-redteam](packages/llm-redteam/DE.md) | Ob sich ein Chatbot austricksen lässt |

### Ihr GuardBee-Konto nutzen

| Paket | Was es tut oder prüft |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/DE.md) | Ihre Website, mit einem GuardBee-Scan |
| [compliance-checker](packages/compliance-checker/DE.md) | KVKK, DSGVO und CCPA |
| [security-engineer](packages/security-engineer/DE.md) | Korrekturen für GuardBee-Funde |

### Ihre Claude-Nutzung im Blick behalten

| Paket | Was es tut oder prüft |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/DE.md) | Wohin Ihr Claude-Limit geht und ob etwas anderes es nutzt |
| [token-optimizer](packages/token-optimizer/DE.md) | Warum Claude Code so viele Tokens verbraucht und wie Sie das senken |

### Für Entwickler

| Paket | Was es tut oder prüft |
|---|---|
| [guard-core](packages/guard-core/DE.md) | Die Erkennungsregeln als Bibliothek |
| [telemetry](packages/telemetry/DE.md) | Wird von keinem Paket mehr verwendet |

Was mit welchen Systemen, Sprachen und Verbindungsarten funktioniert, steht in der [Funktionsübersicht](docs/capability-matrix.md).

## Wie gut es funktioniert

Wir veröffentlichen unsere Testdaten und Ergebnisse, auch dort, wo andere Werkzeuge besser sind.

| Test | Was gemessen wurde | Ergebnis |
|---|---|---|
| [Türkische personenbezogene Daten](packages/pii-bench) | Ausweis-, Karten- und Telefonnummern, IBAN, E-Mail und mehr | Findet alle; 8.1% der sauberen Dokumente lösen einen Fehlalarm aus |
| [Namen](packages/pii-bench) | Schwierige türkische Namen, mit dem optionalen Modell | F1-Wert 97.1 von 100 |
| [Versteckte Anweisungen](packages/injection-bench) | Von den eingebauten Regeln erkannte Angriffe | 17% auf Türkisch, 12% auf Englisch, keine Fehlalarme |
| [Versteckte Anweisungen](packages/injection-bench) | Mit dem optionalen [lokalen Modell](packages/injection-model/README.md) | 88% auf Türkisch, 86% auf Englisch, höchstens 1% Fehlalarme |
| [Angriffe auf MCP](packages/mcp-bench) | Von den Regeln erkannte unehrliche Tool-Beschreibungen | 33%. `mcp-guardian` erkennt 47%, mit mehr Fehlalarmen |
| [Geschwindigkeit](packages/gateway-bench) | Zeit, die das Gateway einem kleinen Aufruf hinzufügt | Etwa 0.4 ms auf einem Apple M1 Max |

Wir haben diese Tests selbst erstellt, und einige sind klein. Verstehen Sie sie als Vergleich, nicht als Versprechen. Jede Seite erklärt ihre Grenzen.

Außerdem gibt es eine [Liste mit Sicherheitsnoten](https://guardbee.github.io/guardbee-mcp/) für die Server in der offiziellen MCP Registry.

## Mehr

- [Beispiele](examples): fertige Einstellungen, Client-Konfigurationen und CI-Dateien. [examples/demo](examples/demo) führt die oben gezeigte Demo aus.
- [Proxy-Dokumentation](docs/proxy) und die [Lock-Datei](docs/lockfile.md), die bemerkt, wenn sich ein MCP-Server ändert
- [CHANGELOG.md](CHANGELOG.md) für das Projekt und ein `CHANGELOG.md` in jedem Paket

## Hilfe

Fragen Sie in den [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) oder [eröffnen Sie ein Issue](https://github.com/GuardBee/guardbee-mcp/issues). Melden Sie Sicherheitsprobleme vertraulich, wie in [SECURITY.md](SECURITY.md) beschrieben.

## Entwicklung

```bash
pnpm install
pnpm build
pnpm test
```

Die Pakete liegen in `packages/` und nutzen pnpm-Workspaces und Turborepo. Fügen Sie einem Pull Request, der ein Paket ändert, ein Changeset hinzu (`pnpm changeset`); nach dem Mergen des Versions-Pull-Requests wird automatisch veröffentlicht. Siehe [CONTRIBUTING.md](CONTRIBUTING.md).

Pakete ab Version 1.0 folgen [Semantic Versioning](https://semver.org): Befehle, Tool-Namen, Einstellungen und exportierte Funktionen brechen nur in einer neuen Hauptversion. Neue Prüfungen können in Nebenversionen kommen, ein Scan kann also mehr melden als zuvor. Pakete mit 0.x können sich zwischen Nebenversionen ändern.

Die Server unterstützen die MCP-Versionen 2026-07-28 und 2025-11-25.

## Lizenz

[MIT](LICENSE)
