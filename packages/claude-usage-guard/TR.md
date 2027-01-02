# @guardbee/mcp-claude-usage-guard

[🇬🇧 English](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-claude-usage-guard.svg)](https://www.npmjs.com/package/@guardbee/mcp-claude-usage-guard)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/LICENSE)

Claude planınızın limitinin nereye gittiğini gösterir ve onu bu bilgisayar dışında bir şey kullanıyorsa haber verir. 5 saatlik ve 7 günlük limitinizi, hesabınıza giriş yapmış bütün cihazlar ve uygulamalar paylaşır; unutulmuş bir script ya da paylaşılan bir hesap, siz fark etmeden limiti bitirebilir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/claude-usage-guard?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=claude-usage-guard)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=claude-usage-guard)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-claude-usage-guard -- npx -y @guardbee/mcp-claude-usage-guard
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-claude-usage-guard": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-claude-usage-guard"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-claude-usage-guard dashboard
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Claude kullanımımı göster. Hepsi bu bilgisayardan mı geliyor?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
PLAN (whole account, all devices) · read 0m ago
  5-hour  █████░░░░░░░░░░░░░░░░░░░  22%  resets in 2h 19m · 11.6 pt/hour · ~49% at reset
  7-day   ██░░░░░░░░░░░░░░░░░░░░░░  10%  resets in 12h 39m · 4.0 pt/day · ~12% at reset

SESSION 850f3194 · my-app · claude-opus-5-6
  context 296k · last call 96k (~0.8%) · 75 calls · length 1h 44m
  weighted 2.9M · 25.5% of a 5-hour limit · cache hit 96%
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Hiçbir yer. İnternet olmadan çalışır. |
| **Okudukları** | Claude Code'un kendi dosyaları: `~/.claude.json` içindeki plan göstergeleri ve hesap, `~/.claude/projects` içindeki oturum kayıtları. Ayrıca sisteme, bu bilgisayarda kimlerin oturum açtığını sorar (`who`). |
| **Değiştirdikleri** | Plan ölçümlerini `~/.guardbee/claude-usage-guard` içine kaydeder. `~/.claude/settings.json` dosyasına yalnızca siz isterseniz, yedeğini aldıktan sonra hook ekler. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu asistanınız görür; içinde proje adları, oturum kimlikleri ve token sayıları vardır, sohbetlerinizin metni yoktur.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `usage_dashboard` | Her şeyi bir arada görmek: limitler, geçerli oturum, token'lar, en çok kullanan modeller ve projeler |
| `detect_foreign_usage` | Planınızı başka bir şeyin kullanıp kullanmadığını öğrenmek |
| `usage_report` | Kullanımı oturuma, güne, projeye veya modele göre görmek |
| `plan_forecast` | Limite sıfırlanmadan önce ulaşıp ulaşmayacağınızı görmek |
| `account_status` | Hangi hesapla giriş yapıldığını ve limitlerini görmek |
| `install_hooks` | Ölçümleri otomatik kaydetmek ve uyarı almak. Önce değişikliği gösterir |
| `uninstall_hooks` | Hook'ları kaldırmak |

## Canlı izleyin

```bash
npx @guardbee/mcp-claude-usage-guard dashboard --watch --lang tr   # 10 saniyede bir yenilenir
npx @guardbee/mcp-claude-usage-guard dashboard --hours 168         # son 7 gün
npx @guardbee/mcp-claude-usage-guard report --by project
```

`--session <id>` panelde tek bir oturumu gösterir, `--lang tr` Türkçeye geçer, `--json` veriyi yazdırır.

## Otomatik uyarı alın

Tek bir ölçüm, bir durumu fark etmeye yetmez. Hook'lar, Claude Code oturumu başladığında ve her yanıttan sonra ölçüm kaydeder; bu bilgisayarın açıklayamadığı bir kullanım görülünce mesaj gösterir:

```bash
npx @guardbee/mcp-claude-usage-guard install-hooks --lang tr                    # yalnızca değişikliği gösterir
npx @guardbee/mcp-claude-usage-guard install-hooks --lang tr --notify --apply   # uygular, masaüstü bildirimi de açar
npx @guardbee/mcp-claude-usage-guard uninstall-hooks --apply
```

Kendi hook'larınıza dokunulmaz. [token-optimizer](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer) durum satırı her mesajda bir ölçüm sağlar.

## Nasıl karar verir

Hesabın limitinin ne kadar değiştiğini, aynı sürede Claude Code'un bu bilgisayarda ne kadar kullandığıyla karşılaştırır. Bu bilgisayar boştayken limit değişiyorsa ya da kendi kullanımının açıkladığından çok fazla değişiyorsa kullanım başka yerden gelmiştir.

**Bu her zaman başka biri demek değildir.** claude.ai, masaüstü uygulaması ve telefonunuzdaki kendi sohbetleriniz de aynı limiti paylaşır. Kullanımı tanımıyorsanız Claude hesap ayarlarınızdan bütün cihazlardaki oturumları kapatın ve parolanızı değiştirin.

Başka bir kullanım olasıysa `detect` komutu `2` çıkış kodunu döndürür.

## Sınırlar

- Yalnızca bu bilgisayardaki Claude Code'u görür. Planı başka bir şeyin kullandığını söyleyebilir, hangi cihaz veya kişi olduğunu söyleyemez.
- Token maliyetleri, herkese açık fiyatlara dayalı tahminlerdir. Limit yüzdeleri, ölçüm biriktikçe daha doğru olur.
- Plan göstergeleri Claude Code'un dahili bir dosyasından gelir. Claude Code onu değiştirirse bu bölüm çalışmaz ve rapor bunu yazar.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/LICENSE) © GuardBee
