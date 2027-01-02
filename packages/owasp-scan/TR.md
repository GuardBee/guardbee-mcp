# @guardbee/mcp-owasp-scan

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-owasp-scan.svg)](https://www.npmjs.com/package/@guardbee/mcp-owasp-scan)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-owasp-scan.svg)](https://www.npmjs.com/package/@guardbee/mcp-owasp-scan)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/LICENSE)

Bir MCP sunucusunu, en yaygın MCP güvenlik risklerinin listesi olan [OWASP MCP Top 10](https://owasp.org/www-project-mcp-top-10/)'a göre kontrol eder ve A'dan F'ye not verir. Birkaç GuardBee tarayıcısını tek seferde çalıştırır. Kaynak kodu, çalışan bir sunucuyu veya bilgisayarınızda kurulu bütün MCP sunucularını kontrol edebilirsiniz. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/owasp-scan?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=owasp-scan)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=owasp-scan)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-owasp-scan -- npx -y @guardbee/mcp-owasp-scan
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-owasp-scan": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-owasp-scan"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-owasp-scan scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içindeki MCP sunucusunu OWASP MCP Top 10'a göre kontrol et.

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
Grade D (25/100) — 3 finding(s), 23ms
  languages: typescript 2 file(s), 1 tool(s)
  notRun: MCP04:2025, MCP06:2025

MCP05:2025 Command / code injection via tools: 1
  [critical] Tool handler passes raw tool input to a shell/process exec call — srv/server.ts:2

MCP07:2025 Auth / OAuth misconfiguration: 2
  [critical] Incoming Authorization header forwarded unchanged to a downstream request — srv/oauth.ts:2
  [high] redirect_uri validated with startsWith/includes instead of exact match — srv/oauth.ts:3
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | `scan` ve `catalog` için hiçbir yer. `live` ve `installed`, kontrol ettikleri MCP sunucularına bağlanır. `--with-supply-chain`, paket adlarını `api.osv.dev`, `registry.npmjs.org` ve `pypi.org` gibi adreslere gönderir. |
| **Okudukları** | Gösterdiğiniz kod. `installed` ve `--discover-shadow`, bu bilgisayardaki yapay zekâ uygulamalarının MCP ayarlarını da okur. |
| **Değiştirdikleri** | Hiçbir şey; yalnızca `installed`, değişiklikleri fark edebilmek için araç tanımlarını `~/.guardbee/tool-pins` içine kaydeder. `--no-pin` bunu kapatır. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

`installed`, uzak sunuculara bağlanmak için ayarlarınızdaki adresleri ve başlıkları kullanır. Bir sunucuyu başlatmak kodunu çalıştırmak demek olduğu için yerel sunucuları yalnızca `--run-stdio` ile başlatır. `live --stdio`, verdiğiniz komutu çalıştırır. Değişken ve başlık değerleri hiçbir zaman kaydedilmez.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `owasp_scan_path` | Kaynak kodu kontrol etmek |
| `owasp_scan_live` | Çalışan bir sunucunun araçlarını kontrol etmek |
| `owasp_scan_catalog` | Kaydedilmiş bir araç listesini kontrol etmek |
| `list_owasp_coverage` | Hangi risklerin neyle kontrol edildiğini görmek |

## Neleri kontrol eder

| ID | Risk | Kontrol eden |
|---|---|---|
| MCP01 | Açığa çıkan gizli bilgiler | secret-scanner, mcp-server-auditor |
| MCP02 | Fazla yetkili araçlar | mcp-server-auditor |
| MCP03 | Zehirli araç açıklamaları | tool-poisoning-scanner |
| MCP04 | Açık içeren veya sahte paketler (`--with-supply-chain`) | dependency-auditor, slopsquat-scanner |
| MCP05 | Komut ve kod enjeksiyonu | mcp-server-auditor |
| MCP06 | Belgelerde prompt injection (`--with-content`) | prompt-injection-scanner |
| MCP07 | Giriş ve token hataları | oauth-auditor |
| MCP08 | Eksik denetim kayıtları | audit-gap-auditor |
| MCP09 | Onaysız sunucular (`--discover-shadow`) | mcp-config-auditor |
| MCP10 | Tehlikeli araç birleşimleri ve fazla paylaşım | toxic-flow-auditor, context-oversharing-auditor |

Yanında seçenek yazan üç kontrol varsayılan olarak kapalıdır ve raporda `notRun` altında görünür.

| Not | Ne zaman |
|---|---|
| A | Hiçbir şey bulunmadı |
| B | Yalnızca orta veya düşük bulgular var |
| C | Yüksek bulgu var |
| D | Kritik bulgu var |
| F | Tek bir agent güvenilmeyen içeriği okuyabiliyor, özel verilere ulaşabiliyor ve bunları dışarı gönderebiliyor |

## Diğer çalıştırma yolları

```bash
# Adresiyle veya komutuyla çalışan bir sunucu
npx @guardbee/mcp-owasp-scan live --url=https://mcp.example.com/mcp
npx @guardbee/mcp-owasp-scan live --stdio=node --arg=dist/server.js

# Kaydedilmiş bir tools/list yanıtı
npx @guardbee/mcp-owasp-scan catalog tools.json

# Claude, Cursor, VS Code, Codex, Gemini CLI ve diğerlerinde kurulu bütün MCP sunucuları
npx @guardbee/mcp-owasp-scan installed
```

`installed` sunucularınıza birlikte de bakar: zararsız sunucular yan yana tehlikeli olabilir (`cross_server_lethal_trifecta`) ya da aynı veya benzer adlı araçlar sunabilir (`cross_server_tool_shadow`, `confusable_tool_name`). Son çalıştırmadan beri değişen araç `tool_definition_drift` olarak bildirilir. Değişikliği kabul etmek için o sunucunun `~/.guardbee/tool-pins` içindeki dosyasını silin.

## CI'da kullanım

```yaml
name: owasp-scan
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |
| `--with-supply-chain` | kapalı | Paketleri de kontrol eder. İnternet kullanır |
| `--with-content` | kapalı | Belgelerde prompt injection da arar |
| `--discover-shadow` | kapalı | Bu bilgisayardaki MCP sunucularını da listeler |
| `--allowlist=<dosya>` | yok | Onaylı sunucular; diğerleri bildirilir |
| `--run-stdio` | kapalı | `installed` ile: yerel sunucuları da başlatır |
| `--timeout=<ms>` | `15000` | Her sunucu için bekleme süresi |
| `--pin-dir=<dir>` | `~/.guardbee/tool-pins` | `installed` ile: araç tanımlarının kaydedildiği klasör |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

## Sınırlar

- TypeScript, JavaScript, Python, Go ve Rust sunucuları tam okunur. Diğer dillerde yalnızca genel kontroller çalışır. Rapor hangisinin geçerli olduğunu yazar.
- `live`, `catalog` ve `installed` yalnızca araç adlarını, açıklamalarını ve şemalarını görür, arkalarındaki kodu görmez.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/owasp-scan/LICENSE) © GuardBee
