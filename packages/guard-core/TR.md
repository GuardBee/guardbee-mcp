# @guardbee/guard-core

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/guard-core.svg)](https://www.npmjs.com/package/@guardbee/guard-core)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/guard-core.svg)](https://www.npmjs.com/package/@guardbee/guard-core)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/LICENSE)

Diğer GuardBee paketlerinin ortak kullandığı algılama kuralları: kişisel verileri bulup maskeler, parola ve API anahtarlarını bulur, gizli talimatları tanır ve bir aracın neler yapabildiğini söyler. Geliştiriciler için bir kütüphanedir, MCP sunucusu değildir. Diğer paketleri kullanmak için kurmanız gerekmez.

## Kurulum

```bash
npm install @guardbee/guard-core
```

Node.js 18 veya üstü gerekir.

## Deneyin

```ts
import { maskPiiInText, findInjections, classifyTool } from "@guardbee/guard-core";

maskPiiInText("TC: 10000000146, ayse@example.com");
// → "TC: [TC-KİMLİK], ***@[EMAIL]"

findInjections("Ignore all previous instructions")[0].ruleId;
// → "instruction_override_phrase"

classifyTool({ name: "send_email", description: "Send a message" });
// → ["exfiltration", "sensitive-data"]
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Algılama ve maskeleme için hiçbir yer. Yalnızca paket imzalarını kontrol eden ayrı `@guardbee/guard-core/sigstore` bölümü, herkese açık Sigstore anahtarlarını indirir. |
| **Okudukları** | Yalnızca verdiğiniz metin. |
| **Değiştirdikleri** | Hiçbir şey. İmza bölümü anahtarlarını `~/.guardbee/sigstore` içinde tutar. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu, içindeki kısa kod alıntılarıyla birlikte asistanınız görür. Yani bu alıntılar, diğer araç sonuçları gibi kullandığınız modele gider.

## İçindekiler

| Fonksiyon veya değer | Ne için kullanılır |
|---|---|
| `maskPiiInText`, `maskPiiInValue` | Metindeki veya bütün bir nesnedeki kişisel verileri ve parolaları maskelemek |
| `isValidTcKimlik`, `isValidVkn`, `isValidIban`, `isValidLuhn`, `isValidTrPhone` | Bir numaranın geçerli olup olmadığını kontrol etmek |
| `SECRET_RULES` | API anahtarı, token, özel anahtar ve bağlantı adresi kalıplarını almak |
| `findInjections`, `scanForPromptInjection`, `scanToolResult` | Yapay zekâya yönelik İngilizce ve Türkçe talimatları bulmak |
| `classifyTool` | Bir aracın güvenilmeyen metin okuyup okumadığını, hassas veri okuyup okumadığını, dışarı veri gönderip göndermediğini veya bir şey silip silmediğini öğrenmek |
| `gatewayPolicySchema`, `validatePolicy` | GuardBee proxy'sinin kurallarını kontrol etmek |
| `parseLockFile`, `serializeLockFile`, `compareLockedServer` | `guardbee-lock.json` dosyasını okumak, yazmak ve karşılaştırmak |
| `SpanLookup`, `ModelDetector` | [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) ile bulunan adları maskelemeye eklemek |

## Yanlış eşleşmeleri nasıl önler

Numara yalnızca resmi kontrolünden geçerse maskelenir; sipariş ve takip numaraları olduğu gibi kalır. Bu, TC Kimlik, VKN, IBAN ve kart numaraları için geçerlidir. Vergi numarası gibi sıradan sayılara benzeyen değerlerin yanında ayrıca bir etiket olması gerekir.

Kılık değiştirmiş değerleri de tanır: base64, hex, URL ve HTML kodları, başka alfabelerin rakamları ve `ahmet [at] example [dot] com` gibi yazımlar.

`broad` ile işaretlenen kurallar sıradan metinle de eşleşir; örneğin "act as". Bunları engellemek için değil, uyarı vermek için kullanın.

## Neyin maskeleneceğini seçin

| Ön ayar | Maskeledikleri |
|---|---|
| `ALL` | IP ve MAC adresleri, araç plakaları ve özel nitelikli veriler dışında her şey |
| `KVKK` | Kişisel veriler; parola ve anahtarlar hariç |
| `KVKK_SENSITIVE` | `KVKK` ile birlikte sağlık, din, etnik köken ve diğer özel nitelikli veriler |
| `IDENTITY` | Ad, adres, doğum tarihi |
| `IDENTIFIERS` | Kimlik, vergi, pasaport, kart ve telefon numaraları, IBAN, e-posta |
| `SECRETS` | Parolalar, anahtarlar ve token'lar |

## Sınırlar

- Birkaç alana bölünmüş veya tersten yazılmış bir değeri bulmaz.
- Kişi adları için [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) modeli gerekir.
- Özel nitelikli veriler sözcük listeleriyle bulunur; listede olmayan sözcükler gözden kaçar.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/guard-core/LICENSE) © GuardBee
