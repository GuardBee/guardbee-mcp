# @guardbee/security-suite

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/security-suite.svg)](https://www.npmjs.com/package/@guardbee/security-suite)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/security-suite.svg)](https://www.npmjs.com/package/@guardbee/security-suite)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/LICENSE)

Bütün GuardBee güvenlik kontrolleri tek kurulumda: kodunuzu, paketlerinizi, MCP sunucularınızı, yapay zekâ agent'larınızı, belgelerinizi, web sitelerinizi ve alan adlarınızı kontrol eden 31 araç. Yapay zekâ asistanınızdan veya komut satırından kullanın. Üç `platform` paketi dışında hepsi hesap olmadan çalışır.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/security-suite?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-suite)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-suite)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-security-suite": {
      "command": "npx",
      "args": ["-y", "@guardbee/security-suite", "serve"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/security-suite owasp-scan scan ./src
```

Node.js 22 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Bu projede sızmış anahtar, açığı olan paket ve güvensiz MCP sunucusu var mı, kontrol et.

Ya da tek bir kontrolü kendiniz çalıştırın:

```bash
npx @guardbee/security-suite secret-scan .
npx @guardbee/security-suite dep-audit .
npx @guardbee/security-suite dns-check example.com
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Kontrole göre değişir. `code` grubundakiler varsayılan olarak internetsiz çalışır. `dependency-auditor`, paketlerinizi `api.osv.dev` adresine sorar; `network` grubu, adını verdiğiniz sunuculara bağlanır. |
| **Okudukları** | Gösterdiğiniz dosya ve klasörler. |
| **Değiştirdikleri** | Dosyalarınızda hiçbir şey. Bazı kontroller, ilgili özelliği kullandığınızda referans dosyası veya onaylı araç listesi gibi kendi notlarını kaydeder. |
| **GuardBee'ye gönderdikleri** | API anahtarınızla bir `platform` paketi kullanmadıkça hiçbir şey. Telemetri yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Her paketin aşağıda bağlantısı verilen sayfası, tam olarak nereye bağlandığını, neyi okuduğunu ve neyi değiştirdiğini listeler.

## Araçları seçin

`serve`, altı `recommended` paketiyle başlar. Fazla araç, her konuşmada fazla token demektir; yalnızca gerekenleri ekleyin:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve --tools=recommended,network
```

Grup ve paket adlarını yazabilir ya da aynı listeyi `GUARDBEE_SUITE_TOOLS` ile verebilirsiniz.

| Grup | Ne için |
|---|---|
| `recommended` | Çoğu proje için en yararlı kontroller. Varsayılan |
| `code` | Kaynak kod, belgeler ve ayarlar |
| `supply-chain` | Sizin yazmadığınız paketler, model dosyaları ve MCP sunucuları |
| `network` | Web siteleri, alan adları, veritabanları ve sohbet botları |
| `platform` | GuardBee hesabınız; `GUARDBEE_API_KEY` gerekir |
| `all` | Hepsi |

## Paketler

| Paket | Neyi kontrol eder | Araç adlarının başı | Gruplar |
|---|---|---|---|
| [owasp-scan](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan) | Bir MCP sunucusunu OWASP MCP Top 10'a göre | `owasp_` | recommended, code |
| [secret-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner) | Dosyalarda ve Git geçmişinde anahtar ve parolalar | `secrets_` | recommended, code |
| [prompt-injection-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-injection-scanner) | Belgelerde ve web sayfalarında gizli talimatlar | `injection_` | recommended, code |
| [toxic-flow-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor) | Birleştirilip veri çalabilecek araçlar | `toxic_flow_` | recommended, code |
| [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) | MCP sunucularınızın nasıl ayarlandığı | `mcp_config_` | recommended, supply-chain |
| [dependency-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor) | Bilinen güvenlik açığı olan paketler | `deps_` | recommended, supply-chain |
| [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor) | MCP sunucusundaki güvensiz kod | `server_audit_` | code |
| [tool-poisoning-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/tool-poisoning-scanner) | Dürüst olmayan araç açıklamaları | `poisoning_` | code |
| [oauth-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor) | MCP sunucusunda giriş ve token hataları | `oauth_` | code |
| [audit-gap-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor) | MCP sunucusunda eksik veya güvensiz kayıtlar | `audit_gap_` | code |
| [context-oversharing-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor) | Fazla bilgi veren araçlar | `oversharing_` | code |
| [elicitation-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor) | Kullanıcıdan güvensiz biçimde bilgi isteme | `elicitation_` | code |
| [ai-code-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner) | Kodda yapay zekânın güvensiz kullanımı | `ai_code_` | code |
| [agent-graph-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor) | Hangi agent'ın hangi tehlikeli araca ulaşabildiği | `agent_graph_` | code |
| [a2a-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor) | Agent2Agent (A2A) agent'ları | `a2a_` | code |
| [memory-poisoning-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner) | Yabancıların zehirleyebileceği agent hafızası | `memory_` | code |
| [unbounded-consumption-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor) | Yüksek yapay zekâ faturasına yol açabilecek kod | `consumption_` | code |
| [threat-rules](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/threat-rules) | Metni, yapay zekâ agent'larına yönelik bilinen saldırılarla | `threat_rules_` | code |
| [prompt-leak-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner) | Prompt'lardaki anahtarlar ve kişisel veriler | `leak_` | code |
| [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner) | PDF ve görsellerdeki kişisel veriler | `document_` | code |
| [reverse-shield](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield) | Yayımladığınız uygulamanın neleri ele verdiği | `reverse_` | code |
| [slopsquat-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner) | Var olmayan paket adları | `slopsquat_` | supply-chain |
| [model-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner) | Kod çalıştırabilen yapay zekâ model dosyaları | `model_` | supply-chain |
| [rug-pull-detector](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/rug-pull-detector) | Onaydan sonra değişen MCP sunucuları | `rug_pull_` | supply-chain |
| [ssl-inspector](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector) | TLS sertifikaları ve ayarları | `ssl_` | network |
| [dns-intelligence](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence) | DNS ve e-posta ayarları | `dns_` | network |
| [vector-store-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner) | Parolasız açık vektör veritabanları | `vector_store_` | network |
| [llm-redteam](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/llm-redteam) | Bir sohbet botunun kandırılıp kandırılamayacağı | `redteam_` | network |
| [vulnerability-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vulnerability-scanner) | Web siteniz, GuardBee taramasıyla | `vuln_` | platform |
| [compliance-checker](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker) | KVKK, GDPR ve CCPA | `compliance_` | platform |
| [security-engineer](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer) | GuardBee bulgularının düzeltmeleri | `engineer_` | platform |

Yapay zekânızla diğer sistemlerin arasında çalıştıkları için şunlar dahil değildir: [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy) ve [db-gateway](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway).

## Komut satırını kullanın

`guardbee <paket> …`, her paketi kendi seçenekleriyle çalıştırır. `guardbee list` hepsini gösterir.

```bash
npm install -g @guardbee/security-suite
guardbee secret-scanner scan . --history
guardbee mcp-config-auditor discover
```

| Kısayol | Karşılığı |
|---|---|
| `guardbee secret-scan <yol>` | `secret-scanner scan` |
| `guardbee dep-audit <klasör>` | `dependency-auditor audit` |
| `guardbee ssl-inspect <alan adı>` | `ssl-inspector inspect` |
| `guardbee dns-check <alan adı>` | `dns-intelligence check` |
| `guardbee lock`, `guardbee lock verify` | Değişen MCP sunucularını fark etmek için `mcp-config-auditor lock` |

## CI'da kullanım

```yaml
name: security
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/security-suite owasp-scan scan . --fail-on=high
      - run: npx -y @guardbee/security-suite dep-audit . --fail-on=high
```

## Sınırlar

- Tek bir kontrole ihtiyacınız varsa kendi paketi daha hızlı kurulur ve daha küçüktür.
- Bunlar otomatik kontrollerdir. Yaygın sorunları bulur, bir insanın incelemesinin yerini tutmaz.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/LICENSE) © GuardBee
