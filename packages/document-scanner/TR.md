# @guardbee/mcp-document-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-document-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-document-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-document-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-document-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/LICENSE)

PDF'lerdeki, taranmış sayfalardaki, ekran görüntülerindeki ve fotoğraflardaki kişisel verileri ve parolaları, bunları bir yapay zekâya vermeden önce bulur. PDF'teki metni doğrudan okur; görseller ve taranmış sayfalar için metin tanıma (OCR, Türkçe ve İngilizce) kullanır. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/document-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=document-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=document-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-document-scanner -- npx -y @guardbee/mcp-document-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-document-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-document-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-document-scanner scan ./contracts
```

Node.js 22 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./contracts içindeki dosyalarda kişisel veri var mı?

Şu dosya için:

```text
Contact: jane@example.com
Card: 4111 1111 1111 1111
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
⚠️  Found 2 item(s) in 1 document(s) (7ms)

docs/note.txt (text, 1 page(s) read)
  [HIGH] credit_card (personal) — page 1, text: 41************11
  [MEDIUM] email (personal) — page 1, text: ja************om
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | İsteğe bağlı OCR paketini kurmadıkça hiçbir yer. O paket, dil dosyalarını (yaklaşık 10 MB) ilk kullanımda indirir. |
| **Okudukları** | Gösterdiğiniz belgeler ve klasörler. |
| **Değiştirdikleri** | Belgelerinizde hiçbir şey. OCR dil dosyaları `~/.cache/guardbee/tessdata` içinde tutulur. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Asistanınız raporu maskelenmiş değerlerle görür: ilk iki ve son iki karakter.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_document` | Tek bir dosyayı ya da bir klasördeki bütün PDF ve görselleri kontrol etmek |
| `scan_base64` | Base64 olarak verilen bir eki veya görseli kontrol etmek |
| `list_detectors` | Tanıdığı bütün veri türlerini görmek |

## Neleri bulur

- **Kişisel veriler:** T.C. kimlik, vergi, pasaport, SGK ve MERSİS numaraları, IBAN, kart numarası, doğum tarihi, adres, e-posta, KEP adresi ve telefon numarası. Kontrol hanesi olan numaralar önce doğrulanır.
- **Kimlik bilgileri:** Yaygın servislerin API anahtarları, token'ları ve özel anahtarlar.
- **Yalnızca `--include` ile istediğinizde:** `ip_address`, `mac_address`, `plate_tr` (Türkiye plakası).

## Görselleri ve taranmış sayfaları okuyun

Metin tanıma isteğe bağlıdır. Tarayıcıyla birlikte kurun:

```bash
npm i -g @guardbee/mcp-document-scanner tesseract.js @napi-rs/canvas
guardbee-document-scanner scan ./contracts
```

`tesseract.js` görselleri okur, `@napi-rs/canvas` taranmış PDF sayfalarını ona hazırlar. Bunlar olmadan da metin içeren PDF'ler çalışır ve rapor hangi sayfaları okuyamadığını yazar. İnternetsiz çalışmak için dil dosyalarını (`tur.traineddata`, `eng.traineddata`) bir klasöre koyup `--lang-path` ile verin.

## CI'da kullanım

```yaml
name: document-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-document-scanner scan ./docs --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--no-ocr` | kapalı | Yalnızca PDF'lerdeki metni okur |
| `--lang=<liste>` | `tur,eng` | Metin tanıma dilleri |
| `--include=<liste>` | yok | Yukarıdaki ek veri türlerini açar |
| `--text` | kapalı | Klasördeki `.txt`, `.md` ve `.csv` dosyalarını da kontrol eder |
| `--max-pages=<n>` | `50` | Her PDF'te okunacak sayfa |
| `--max-files=<n>` | `500` | Klasörde kontrol edilecek dosya |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

## Sınırlar

- Adlar, imzalar ve el yazısı tanınmaz.
- Bulanık bir taramada bir rakam okunmayabilir. O zaman numara doğrulamadan geçmez ve bildirilmez.
- 25 MB üstü dosyalar okunmaz.
- Word ve Excel dosyaları desteklenmez.
- Agent çalışırken belgeleri otomatik kontrol etmek için [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy) kullanın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner/LICENSE) © GuardBee
