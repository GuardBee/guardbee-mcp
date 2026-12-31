# @guardbee/mcp-prompt-leak-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-prompt-leak-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-prompt-leak-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-prompt-leak-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-prompt-leak-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/LICENSE)

Parolaların, API anahtarlarının ve kişisel verilerin yanlışlıkla bir yapay zekâ sağlayıcısına gitmesini önler. Kayıtlı prompt'ları kontrol etmek için kullanın ya da uygulamanızla yapay zekâ servisi arasında küçük bir proxy olarak çalıştırın; bu tür verileri gönderilirken kaydeder, maskeler veya engeller. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/prompt-leak-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=prompt-leak-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=prompt-leak-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-prompt-leak-scanner -- npx -y @guardbee/mcp-prompt-leak-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-prompt-leak-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-prompt-leak-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-prompt-leak-scanner scan ./prompts
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./prompts içindeki örnek isteklerde kişisel veri veya anahtar var mı?

Şu dosya için:

```json
{"messages":[{"role":"user","content":"Customer jane@example.com paid with card 4111 1111 1111 1111"}]}
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🟠 [HIGH] Credit card number (financial-pii)
   Location       : request.json:messages[0].content:1:42
   Value          : 411…11 (masked)

🟡 [MEDIUM] Email address (contact-pii)
   Location       : request.json:messages[0].content:1:10
   Value          : jan…om (masked)
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Tarama sırasında hiçbir yer. Proxy yalnızca `--upstream` ile verdiğiniz adrese bağlanır. |
| **Okudukları** | Gösterdiğiniz metin, dosya ve klasörler; CLI kullanırken bir de `guardbee.yml`. `node_modules`, `.git`, derleme çıktıları, ikili dosyalar ve 1 MB üstü dosyalar atlanır. |
| **Değiştirdikleri** | Hiçbir şey. Sorunları bildirir, dosyalarınıza dokunmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Bulgularda değerin ilk üç ve son iki karakteri görünür. Proxy'nin kaydında hangi kuralın nerede eşleştiği yazar, değer hiçbir zaman yazmaz.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_text` | Yapıştırdığınız metni kontrol etmek |
| `scan_messages` | OpenAI veya Anthropic biçimindeki bir sohbet isteğini kontrol etmek |
| `scan_file` | Metin ya da JSON, tek bir dosyayı kontrol etmek |
| `scan_directory` | Prompt veya kayıt dosyalarından oluşan bir klasörü kontrol etmek |
| `list_patterns` | Tanıdığı bütün veri türlerini görmek |

## Neleri bulur

**Kimlik bilgileri**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `openai_api_key`, `anthropic_api_key`, `google_api_key` | Kritik | Yapay zekâ sağlayıcısının API anahtarı |
| `aws_access_key_id`, `github_pat`, `slack_token`, `stripe_secret_key` | Kritik | AWS, GitHub, Slack veya Stripe anahtarı ya da token'ı |
| `private_key_block` | Kritik | Özel anahtar |
| `jwt_token` | Yüksek | Oturum token'ı (JWT) |

**Kişisel ve finansal veriler**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `tc_kimlik_no` | Yüksek | T.C. kimlik numarası |
| `credit_card_number` | Yüksek | Kart numarası |
| `iban` | Yüksek | Banka hesap numarası (IBAN) |
| `email_address` | Orta | E-posta adresi |
| `turkish_phone_number` | Orta | Türkiye telefon numarası |

Kimlik, kart ve IBAN numaraları yalnızca kontrol haneleri geçerliyse bildirilir; bu yüzden sipariş numarası gibi değerler nadiren bulgu olur.

## Çalışan bir uygulamayı koruyun

Proxy'yi başlatın, sonra uygulamanızın temel adresini yapay zekâ sağlayıcısı yerine ona yönlendirin:

```bash
npx @guardbee/mcp-prompt-leak-scanner proxy --upstream=https://api.openai.com --mode=redact
# Uygulamanızda: baseURL = http://localhost:8788
```

| Mod | Bulgu içeren prompt'a ne olur |
|---|---|
| `monitor` (varsayılan) | Değiştirilmeden gönderilir, bulgu kaydedilir |
| `redact` | Değer `[REDACTED:<id>]` ile değiştirilip gönderilir |
| `block` | Gönderilmez. Engellenecek en düşük seviyeyi `--fail-on-severity` belirler (varsayılan `high`) |

`--port` portu değiştirir (varsayılan 8788). Sağlayıcının yanıtı, akış (streaming) dahil, değiştirilmeden iletilir.

## CI'da kullanım

```yaml
name: prompt-leak-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-prompt-leak-scanner scan ./prompts --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
prompt-leak-scanner:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Proxy `messages[].content` ve `system` alanlarını okur. Araç tanımları gibi diğer alanlardaki veriler kontrol edilmez.
- Ad, açık adres ve serbest metindeki diğer kişisel veriler tanınmaz.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/prompt-leak-scanner/LICENSE) © GuardBee
