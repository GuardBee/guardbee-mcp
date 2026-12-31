# @guardbee/mcp-vector-store-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-vector-store-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-vector-store-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-vector-store-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-vector-store-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/LICENSE)

Yapay zekâ uygulamaları şirket belgelerini çoğu zaman bir vektör veritabanında tutar ve bu veritabanları kolayca açık unutulur. Bu araç sizinkine parolasız bağlanır ve yabancı birinin neleri okuyabileceğini bildirir. Weaviate, Qdrant, Chroma, Elasticsearch, OpenSearch, Redis ve PostgreSQL (pgvector) ile çalışır. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/vector-store-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=vector-store-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=vector-store-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-vector-store-scanner -- npx -y @guardbee/mcp-vector-store-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-vector-store-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-vector-store-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-vector-store-scanner scan qdrant.internal --type=qdrant
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> qdrant.internal adresindeki Qdrant veritabanımızı parolasız okuyabilen var mı?

Yanıtta bulduğu veritabanı türü, ona ulaşılıp ulaşılamadığı ve parolasız okuyabildiği her şey yazar.

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Yalnızca adını verdiğiniz sunucu. Bu veritabanları genelde orada bulunduğu için özel ağınızda da olabilir. |
| **Okudukları** | Veritabanından: durum, koleksiyon adları ve açıksa bunu göstermek için tek bir kayıt. Bilgisayarınızdan: CLI kullanırken `guardbee.yml`. |
| **Değiştirdikleri** | Hiçbir şey. Yalnızca okuma isteği gönderir; parola göndermez ve tahmin etmez. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

**Yalnızca size ait olan ya da test etme izniniz bulunan sistemleri kontrol edin.**

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_endpoint` | Tek bir veritabanını kontrol etmek |
| `list_patterns` | Desteklenen veritabanlarını ve kontrolleri görmek |

## Neleri bulur

| Bulgu | Önem | Anlamı |
|---|---|---|
| `weaviate_unauthenticated_data`, `qdrant_unauthenticated_data`, `es_unauthenticated_data` | Kritik | Kayıtlı belgeler parolasız okunabiliyor |
| `redis_unauthenticated`, `postgres_unauthenticated` | Kritik | Veritabanı parolasız bağlantı kabul ediyor |
| `weaviate_unauthenticated_schema`, `qdrant_unauthenticated_collections`, `chroma_unauthenticated_collections`, `es_unauthenticated_indices` | Yüksek | Koleksiyon veya indeks adları okunabiliyor |
| `weaviate_unauthenticated_meta`, `qdrant_unauthenticated_info`, `chroma_unauthenticated_heartbeat`, `es_unauthenticated_info` | Orta | Sunucu, yabancılara sürümünü veya durumunu bildiriyor |
| `postgres_no_tls` | Orta | Veritabanı şifreli bağlantı sunmuyor |
| `postgres_probe_inconclusive` | Düşük | Veritabanı beklenmedik bir yanıt verdi; elle kontrol edin |

## CI'da kullanım

```yaml
name: vector-store-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-vector-store-scanner scan staging-qdrant.example.com --type=qdrant --tls --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--type=<ad>` | `auto` | `weaviate`, `qdrant`, `chroma`, `elasticsearch` (OpenSearch için de), `redis` veya `postgres` |
| `--port=<n>` | alışılmış port | Bağlanılacak port |
| `--tls` | kapalı | HTTPS kullanır |
| `--timeout-ms=<n>` | `4000` | Her yanıt için bekleme süresi |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
vector-store-scanner:
  fail-on: high
  timeout-ms: 4000
```

## Sınırlar

- Chroma için koleksiyon adlarını kontrol eder, belgelerin kendisini etmez.
- Milvus desteklenmiyor.
- Parolasız erişimi kontrol eder. Geçerli bir anahtarın fazla yetkili olup olmadığını test etmez.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/vector-store-scanner/LICENSE) © GuardBee
