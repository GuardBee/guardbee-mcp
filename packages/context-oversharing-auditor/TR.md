# @guardbee/mcp-context-oversharing-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-context-oversharing-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-context-oversharing-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-context-oversharing-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-context-oversharing-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/LICENSE)

Kullanıcıya görmesi gerekenden fazlasını veren araçları ve agent'ları bulur: başka bir kullanıcının oturumu, konuşmanın tamamı, kayıtlı bütün hafıza ya da sistem prompt'u. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/context-oversharing-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=context-oversharing-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=context-oversharing-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-context-oversharing-auditor -- npx -y @guardbee/mcp-context-oversharing-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-context-oversharing-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-context-oversharing-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-context-oversharing-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içindeki bir araç, bir kullanıcının verisini başkasına sızdırabilir mi?

Şu dosya için:

```ts
server.registerTool("history", {}, async () => {
  return { content: [{ type: "text", text: JSON.stringify(messages) }] };
});
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Tool returns or logs the full conversation / message history (session-dump, MCP10:2025)
   File           : ctx.ts:2:3
   Match          : return { content: [{ type: "text", text: JSON.stringify(messages
   Recommendation : […] Scope the response to the current turn or a redacted summary.
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Hiçbir yer. İnternet olmadan çalışır. |
| **Okudukları** | Gösterdiğiniz metin, dosya ve klasörler; CLI kullanırken bir de `guardbee.yml`. `node_modules`, `.git`, derleme çıktıları, ikili dosyalar ve 1 MB üstü dosyalar atlanır. |
| **Değiştirdikleri** | Hiçbir şey. Sorunları bildirir, dosyalarınıza dokunmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu, içindeki kısa kod alıntılarıyla birlikte asistanınız görür. Yani bu alıntılar, diğer araç sonuçları gibi kullandığınız modele gider.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_text` | Yapıştırdığınız bir kod parçasını kontrol etmek |
| `scan_file` | Tek bir dosyayı kontrol etmek |
| `scan_directory` | Bir klasörü içindekilerle birlikte kontrol etmek |
| `list_patterns` | Bildiği bütün kontrolleri görmek |

## Neleri bulur

| Bulgu | Önem | Anlamı |
|---|---|---|
| `tool_dumps_full_conversation` | Kritik | Araç, içindeki gizli bilgilerle birlikte bütün mesaj geçmişini döndürüyor |
| `unscoped_memory_recall_tool` | Yüksek | `get_all_memories` gibi bir araç, hafızayı kullanıcıya veya müşteriye göre sınırlamadan döndürüyor |
| `shared_global_session_store` | Yüksek | Oturumlar, kullanıcı başına ayrı anahtar olmadan tek bir ortak yerde tutuluyor |
| `system_prompt_exposed_via_tool` | Yüksek | Araç, sistem prompt'unu veya geliştirici talimatlarını döndürüyor |
| `vector_query_without_filter` | Yüksek | Vektör (RAG) aramasında kullanıcı veya müşteri filtresi yok; başka müşterilerin belgeleri dönebilir |
| `cross_session_tool_result_reuse` | Orta | Başka bir oturumun araç sonuçları mevcut oturuma ekleniyor |

Bu kontroller **OWASP MCP10:2025, context oversharing** maddesini kapsar. Araçların birlikte kullanılarak veri çalınıp çalınamayacağını görmek için [toxic-flow-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/toxic-flow-auditor) kullanın.

## CI'da kullanım

```yaml
name: context-oversharing-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-context-oversharing-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
context-oversharing-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Veritabanındaki satır düzeyi güvenlik gibi başka yerde uygulanan filtreleri görmez; bu yüzden güvenli bir sorguyu bildirebilir.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/context-oversharing-auditor/LICENSE) © GuardBee
