# @guardbee/mcp-security-engineer

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-engineer.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-engineer)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-engineer.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-engineer)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/LICENSE)

Kodlama agent'ınızı GuardBee AI Security Engineer bulgularına bağlar. Agent bulguyu okur, deponuzdaki doğru ayar dosyasını bulur, düzeltmeyi onayınıza hazırlar ve siz yayına aldıktan sonra GuardBee'den canlı siteyi yeniden kontrol etmesini ister. GuardBee hesabı gerekir.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/security-engineer?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-engineer)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-engineer)

## Kurulum

GuardBee'de **Developers → API keys** sayfasını açın ve `remediations.read` ile `remediations.write` yetkilerine sahip bir anahtar oluşturun.

**Claude Code**

```bash
claude mcp add guardbee-security-engineer --env GUARDBEE_API_KEY=gb_... -- npx -y @guardbee/mcp-security-engineer
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-security-engineer": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-security-engineer"],
      "env": { "GUARDBEE_API_KEY": "gb_..." }
    }
  }
}
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Son değerlendirmemdeki en önemli GuardBee bulgularını bu depoda düzelt.

Sonra şunlar olur:

1. Agent son değerlendirmenizi okur ve Next.js ile Nginx gibi hangi platformu kullandığınızı bulur.
2. Her bulgu için bir düzeltme alır ve değişikliği gösterir. **Onay sizdedir.**
3. Commit'ledikten sonra commit'i veya pull request'i GuardBee'ye kaydeder.
4. Yayına aldıktan sonra GuardBee canlı siteyi yeniden kontrol eder ve düzelmişse bulguyu kapatır.

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | API anahtarınızla `app.guardbee.ai`. Başka bir adres kullanmak için `GUARDBEE_BASE_URL` ayarlayın. |
| **Okudukları** | Platformu anlamak için deponuzdaki `package.json`, `Dockerfile` ve `vercel.json` gibi birkaç bilinen dosya ile adını verdiğiniz ayar dosyası. Proje klasörünün dışındaki yolları reddeder. |
| **Değiştirdikleri** | Kendi başına hiçbir şey. Dosyaları, onayınızla kodlama agent'ınız düzenler. Uygulanan ve doğrulanan düzeltmeler GuardBee'ye kaydedilir. |
| **GuardBee'ye gönderdikleri** | Hangi bulgunun hangi platform için düzeltileceği, eklemeyi seçtiğiniz Nginx veya Apache ayarının içeriği, commit ya da pull request bağlantısı ve yeniden kontrol istekleri. Kullanım telemetrisi yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Bir ayar dosyasını eklemeden önce içindeki gizli bilgileri çıkarın. Her işlem GuardBee etkinlik kaydınızda görünür.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `list_assessments` | Son değerlendirmelerinizi listelemek |
| `get_assessment` | Bulguları en önemliden başlayarak okumak |
| `detect_stack` | Bu deponun hangi platformu kullandığını bulmak: Next.js, Express, Nginx, Apache veya Cloudflare |
| `get_fix` | Bir bulgu için düzeltme almak; Nginx veya Apache ayarınızı verirseniz tam fark (diff) gelir |
| `report_applied` | Düzeltmeyi uyguladığınızı kaydetmek |
| `verify_fix` | Yayına aldıktan sonra canlı siteyi yeniden kontrol etmek |

## Sınırlar

- GuardBee'nin zaten bildirdiği bulguları düzeltir, yenilerini aramaz.
- Düzeltmeler Next.js, Express, Nginx, Apache ve Cloudflare için vardır.
- `verify_fix` canlı siteyi kontrol eder; bu yüzden ancak yayına aldıktan sonra başarılı olabilir.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-engineer/LICENSE) © GuardBee
