# @guardbee/mcp-memory-poisoning-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-memory-poisoning-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-memory-poisoning-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-memory-poisoning-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-memory-poisoning-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/LICENSE)

Bir agent, yabancı birinin yazdığını uzun süreli hafızasına kaydederse o metin sonraki bir konuşmada agent'ın doğru bildiği bir şey olarak geri dönebilir. Bu araç buna yol açan kodu bulur: hafızaya giren kontrolsüz girdi ve hafızadan modele güvenilir talimat gibi verilen içerik. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/memory-poisoning-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=memory-poisoning-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=memory-poisoning-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-memory-poisoning-scanner -- npx -y @guardbee/mcp-memory-poisoning-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-memory-poisoning-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-memory-poisoning-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-memory-poisoning-scanner scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Biri agent'ımın uzun süreli hafızasını zehirleyebilir mi? Kod ./src içinde.

Şu dosya için:

```ts
app.post("/chat", async (req, res) => {
  await archival_memory_insert(req.body.message);
});
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Raw input written to MemGPT-style archival memory (memory-write)
   File           : memory.ts:2:9
   Match          : archival_memory_insert(req.body
   Recommendation : […] lets one session plant an instruction that surfaces as "fact" in someone else's conversation later.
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

**Hafızaya yazma**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `archival_memory_insert_raw_input` | Kritik | Ham girdi, sonraki oturumların aradığı arşiv hafızasına kaydediliyor |
| `core_memory_write_raw_input` | Kritik | Ham girdi, her prompt'un parçası olan çekirdek hafızaya kaydediliyor |
| `vector_store_add_raw_input` | Yüksek | Ham girdi bir vektör deposuna ekleniyor |
| `generic_named_memory_write_raw_input` | Orta | Ham girdi, adı uzun süreli hafızaya veya bilgi tabanına benzeyen bir yere kaydediliyor |

**Hafızadan okuma**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `archival_memory_feeds_trusted_role` | Kritik | Arşiv hafızası sonucu, sistem veya asistan mesajında kullanılıyor |
| `vector_retrieval_feeds_trusted_role` | Yüksek | Vektör arama sonucu, sistem veya asistan mesajında kullanılıyor |
| `memory_retrieval_feeds_prompt_template` | Yüksek | Hafıza sonucu doğrudan prompt şablonuna ekleniyor |

Kullanıcı mesajını o anki konuşmaya eklemek gibi normal sohbet geçmişi bildirilmez.

## CI'da kullanım

```yaml
name: memory-poisoning-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-memory-poisoning-scanner scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
memory-poisoning-scanner:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Riskli her yazma ve okumayı ayrı bildirir, birinin diğerine yol açtığını kanıtlamaz.
- MemGPT adlarını, yaygın vektör deposu çağrılarını ve adında "memory" ya da "knowledge base" geçenleri tanır. Diğerlerini kaçırır.
- Kodu kontrol eder, var olan bir hafızanın içeriğini değil. Kayıtlı metni taramak için [prompt-injection-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-injection-scanner) kullanın.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/memory-poisoning-scanner/LICENSE) © GuardBee
