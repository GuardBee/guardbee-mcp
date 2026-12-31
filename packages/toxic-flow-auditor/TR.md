# @guardbee/mcp-toxic-flow-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![Redthread scan](https://trust.redthreadsec.com/badge/mcp/io.github.GuardBee/toxic-flow-auditor.svg)](https://trust.redthreadsec.com/v/mcp/io.github.GuardBee/toxic-flow-auditor)
[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-toxic-flow-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-toxic-flow-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-toxic-flow-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-toxic-flow-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/LICENSE)

Tek başına güvenli olan araçlar birlikteyken tehlikeli olabilir. Bir agent web sayfalarını okuyabiliyor, gizli bilgilerinize ulaşabiliyor ve mesaj gönderebiliyorsa kötü niyetli tek bir sayfa ona bu bilgileri dışarı göndertebilir. Bu araç bir MCP araç listesini inceler, böyle birleşimleri bulur ve A'dan F'ye not verir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/toxic-flow-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=toxic-flow-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=toxic-flow-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-toxic-flow-auditor -- npx -y @guardbee/mcp-toxic-flow-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-toxic-flow-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-toxic-flow-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-toxic-flow-auditor audit tools.json
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> tools.json içindeki araçlar birleştirilip veri çalınabilir mi?

Şu dosya için:

```json
{
  "tools": [
    { "name": "fetch_page", "description": "Scrape a URL" },
    { "name": "read_vault_secret", "description": "Read API key from vault" },
    { "name": "send_slack_message", "description": "Post to webhook" }
  ]
}
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
Grade F (0/100) — 3 tools, 1ms
  untrusted : fetch_page
  sensitive : read_vault_secret
  exfil     : send_slack_message
  destruct  : —

[CRITICAL] Lethal trifecta (toxic flow) across this MCP server's tools (MCP10:2025)
  tools: fetch_page, read_vault_secret, send_slack_message
  fix  : […] Split the server: keep research/fetch tools off any vault, DB, or mail connector, or put a human approval gate on exfil/destructive tools.
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Hiçbir yer. İnternet olmadan çalışır. |
| **Okudukları** | Gösterdiğiniz araç listesi, dosya ve klasörler. |
| **Değiştirdikleri** | Hiçbir şey. Sorunları bildirir, dosyalarınıza dokunmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

MCP sunucusuna hiç bağlanmaz, araçlarını çağırmaz. Raporu, diğer araç sonuçları gibi asistanınız görür.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `audit_catalog` | `tools/list` biçimindeki bir araç listesini kontrol etmek |
| `scan_source` | Yapıştırdığınız kodda tanımlı araçları kontrol etmek |
| `scan_file` | Tek bir dosyada tanımlı araçları kontrol etmek |
| `scan_directory` | Bir klasörde tanımlı bütün araçları birlikte kontrol etmek |
| `explain_trifecta` | Üç riskin açıklamasını almak |

## Neleri bulur

| Bulgu | Önem | Anlamı |
|---|---|---|
| `lethal_trifecta` | Kritik | Araçlar birlikte güvenilmeyen içeriği okuyabiliyor, özel verilere ulaşabiliyor ve bunları dışarı gönderebiliyor ya da silebiliyor |
| `single_tool_trifecta` | Kritik | Tek bir araç üçünü de yapabiliyor |
| `sensitive_plus_exfil` | Yüksek | Özel veri okunup dışarı gönderilebiliyor |
| `untrusted_plus_exfil` | Yüksek | Güvenilmeyen içerik okunuyor ve dışarı veri gönderilebiliyor |
| `sensitive_plus_destruct` | Yüksek | Özel veri okunup silinebiliyor |

Araçlar, adlarındaki ve açıklamalarındaki kelimelere göre sınıflandırılır. `tc_kimlik` ve `müşteri` gibi Türkçe kişisel veri terimleri de tanınır. Bu kontroller **OWASP MCP10:2025** maddesini kapsar.

## CI'da kullanım

```yaml
name: toxic-flow-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-toxic-flow-auditor audit tools.json --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Araç listesi yerine kaynak kodu kontrol etmek için `scan <yol>` kullanın.

## Sınırlar

- Araçları adlarına ve açıklamalarına göre değerlendirir. Ne yaptığını gizleyen bir aracı kaçırır.
- Zararlı bir birleşimin var olduğunu gösterir, birinin onu tetikleyebileceğini kanıtlamaz. Agent çalışırken bu akışları engellemek için [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy) kullanın.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor/LICENSE) © GuardBee
