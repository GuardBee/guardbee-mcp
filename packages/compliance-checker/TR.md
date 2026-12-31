# @guardbee/mcp-compliance-checker

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-compliance-checker.svg)](https://www.npmjs.com/package/@guardbee/mcp-compliance-checker)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-compliance-checker.svg)](https://www.npmjs.com/package/@guardbee/mcp-compliance-checker)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/LICENSE)

Bir web sitesini KVKK, GDPR (AB) ve CCPA (Kaliforniya) açısından kontrol etmenize yardım eder. Beş aracından üçü hesap olmadan ücretsizdir: gizlilik politikasını inceler, her yasanın ne istediğini listeler ve yasaları karşılaştırır. Diğer ikisi web sitesini tarar ve GuardBee API anahtarı ister.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/compliance-checker?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=compliance-checker)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=compliance-checker)

## Kurulum

Yalnızca ücretsiz araçları kullanacaksanız anahtarı yazmayın. Tarama araçları için [app.guardbee.ai/developers](https://app.guardbee.ai/developers) adresinde bir anahtar oluşturun.

**Claude Code**

```bash
claude mcp add guardbee-compliance-checker --env GUARDBEE_API_KEY=gb_... -- npx -y @guardbee/mcp-compliance-checker
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-compliance-checker": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-compliance-checker"],
      "env": { "GUARDBEE_API_KEY": "gb_..." }
    }
  }
}
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> https://example.com/privacy adresindeki gizlilik politikasında ne eksik?
>
> KVKK web sitemden ne istiyor?
>
> KVKK ile GDPR arasındaki farklar neler?

Gizlilik politikası incelemesi şöyle görünür (kısaltılmış; araç çıktısı İngilizcedir):

```
Score : 72/100  Grade: C
✅ Data controller identity disclosed
✅ Retention periods mentioned
❌ Legal basis for processing not stated
❌ Data subject rights not listed (access, erasure, portability)
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Gizlilik politikasını okumak için adını verdiğiniz site. Yalnızca iki tarama aracı için `app.guardbee.ai`; başka bir adres kullanmak için `GUARDBEE_BASE_URL` ayarlayın. |
| **Okudukları** | `GUARDBEE_API_KEY`, `GUARDBEE_BASE_URL` ve `GUARDBEE_COMPLIANCE_ALLOW_PRIVATE` değişkenleri. Dosya okumaz. |
| **Değiştirdikleri** | Bilgisayarınızda hiçbir şey. `check_compliance`, GuardBee çalışma alanınızda bir tarama oluşturur. |
| **GuardBee'ye gönderdikleri** | Yalnızca tarama araçlarını kullandığınızda: taranacak adres ve filtreleriniz. Kullanım telemetrisi yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Gizlilik politikaları doğrudan bilgisayarınızdan okunur, GuardBee'ye gönderilmez.

`analyze_privacy_policy`; `localhost`, `10.0.0.0/8` ve `192.168.0.0/16` gibi özel adresleri reddeder. Herkese açık bir alan adı, bir yönlendirme ya da sayfadaki bir bağlantı böyle bir adrese götürse bile sonuç aynıdır. Böylece kimse onu ağınızın içine ulaşmak için kullanamaz. İç sitenizi kontrol etmek için `GUARDBEE_COMPLIANCE_ALLOW_PRIVATE=1` ayarlayın. Bulut metadata adresleri her zaman reddedilir.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `analyze_privacy_policy` | Gizlilik politikasını puanlamak ve eksiklerini görmek. Anahtar gerekmez |
| `list_requirements` | Bir yasanın ne istediğini madde numaralarıyla görmek. Anahtar gerekmez |
| `compare_frameworks` | Üç yasayı karşılaştırmak. Anahtar gerekmez |
| `check_compliance` | Bir siteyi yasalardan birine göre taramak. Anahtar gerekir |
| `get_compliance_findings` | O taramanın sonuçlarını okumak. Anahtar gerekir |

## Gizlilik politikası nasıl puanlanır

Metinde on konu aranır: veriden kimin sorumlu olduğu, neden toplandığı, hukuki dayanağı, ne kadar saklandığı, kişilerin hakları, iletişim bilgisi veya veri koruma görevlisi, çerezler, başkalarıyla paylaşım, güvenlik önlemleri ve yurt dışına aktarım.

| Not | Puan |
|---|---|
| A | 90-100 |
| B | 75-89 |
| C | 60-74 |
| D | 45-59 |
| F | 45'in altı |

## Sınırlar

- **Bu, hukuki tavsiye değildir.** Puan, konulardan söz edilip edilmediğini gösterir; metnin doğru veya yeterli olduğunu göstermez. Güvenmeden önce bir avukata danışın.
- JavaScript ile yüklenen ya da PDF olan bir politika okunamayabilir.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/compliance-checker/LICENSE) © GuardBee
