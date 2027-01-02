# @guardbee/mcp-token-optimizer

[🇬🇧 English](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-token-optimizer.svg)](https://www.npmjs.com/package/@guardbee/mcp-token-optimizer)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/LICENSE)

Claude Code limitinizin neden bu kadar çabuk bittiğini bulur ve düzeltmenize yardım eder. Neden genelde uzun bir konuşmadır: Claude her mesajda konuşmanın tamamını yeniden okur. Bu araç fazla büyümüş oturumları, kullanılmayan MCP sunucularını ve unutulmuş oturumları gösterir; kullanımınızı durum satırına da koyabilir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/token-optimizer?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=token-optimizer)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=token-optimizer)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-token-optimizer -- npx -y @guardbee/mcp-token-optimizer
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-token-optimizer": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-token-optimizer"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-token-optimizer report
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Claude Code neden bu kadar çok token kullanıyor?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [HIGH] This session's context is 334k tokens
   Each further message here re-reads it.
   → Run /compact here once this task is done

🟠 [MEDIUM] 1 MCP server(s) unused in the last 7 days
   old-gateway (local, ~/code/legacy-app)
   → disable_mcp_servers (dry run first); restore_mcp_servers brings them back
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Raporlar için hiçbir yer. `measure_mcp_definitions`, araçlarını ölçmek için Claude Code ayarlarınızdaki MCP sunucularını başlatır veya onlara bağlanır. |
| **Okudukları** | `~/.claude` ve `~/.claude.json` içindeki Claude Code ayarları ve oturum kayıtları, projenizdeki `.mcp.json` ve çalışan programların listesi (`ps`). |
| **Değiştirdikleri** | Yalnızca istedikleriniz: Claude Code ayarları ve oturumları durdurmak. **Her değişiklik önce gösterilir, yalnızca onaylarsanız yapılır** (`--apply`). Ayar dosyalarının yedeği önce `~/.guardbee/token-optimizer/backups` içine alınır. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu asistanınız görür; içinde proje adları ve token sayıları vardır, sohbetlerinizin metni yoktur.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `optimize_report` | En çok token harcayan şeyleri ve ne yapılacağını görmek |
| `list_sessions` | Çalışan Claude Code oturumlarını görmek |
| `stop_sessions` | Unutulmuş oturumları durdurmak |
| `audit_mcp_servers` | Her MCP sunucusunun ne kadar kullanıldığını görmek |
| `disable_mcp_servers` | Kullanmadığınız sunucuları kapatmak |
| `restore_mcp_servers` | Onları yeniden açmak |
| `measure_mcp_definitions` | Her sunucunun araç listesinin kaç token tuttuğunu ölçmek |
| `install_statusline` | Kullanımı durum satırında göstermek |
| `uninstall_statusline` | Durum satırını kaldırmak |
| `install_hooks` | Oturum fazla büyüyünce uyarı almak |
| `uninstall_hooks` | Uyarıları kaldırmak |

Durdurulan oturum kaybolmaz: `claude --resume` onu yeniden açar. İçinde çalıştığınız oturum hiçbir zaman durdurulmaz.

## Kullanımı durum satırında gösterin

```
Opus 5.5 · ctx 314k/1M (~1.6%/msg) · 5h 42% ↻2h30m → 100% at 13:55 · 7d 18%
session 42 calls · in 310k · out 67k · cache 96% · subagents 12% · ~4.7% of a 5h limit
```

İlk satırda konuşmanın boyutu ve bir sonraki mesajın maliyeti, ardından 5 saatlik ve 7 günlük limitleriniz, 5 saatlik limitin ne zaman sıfırlanacağı ve bu hızla ona ne zaman ulaşacağınız yazar. `--detail`, oturumla ilgili ikinci satırı ekler.

```bash
npm i -g @guardbee/mcp-token-optimizer
guardbee-token-optimizer install-statusline --detail --lang tr           # yalnızca değişikliği gösterir
guardbee-token-optimizer install-statusline --detail --lang tr --apply
```

Token harcamaz. Var olan durum satırınız, `--force` eklemediğiniz sürece korunur. Paketi global kurmak `npx`'ten daha hızlı çalışmasını sağlar.

## Zamanında uyarı alın

```bash
guardbee-token-optimizer install-hooks --lang tr --apply
```

Konuşma 200.000 token'ı geçince (`--threshold`) ya da tek bir araç sonucu 10.000'den fazla eklediğinde (`--tool-threshold`) mesaj görürsünüz. Mesajı yalnızca siz görürsünüz, token harcamaz.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `report` | Yukarıdaki rapor |
| `sessions` | Çalışan oturumlar |
| `stop <pid>` veya `stop --idle-hours 6` | Oturumları durdurur |
| `mcp` | MCP sunucuları ve ne kadar kullanıldıkları |
| `disable <scope> <ad>`, `restore <scope> <ad>` | Sunucuyu kapatır veya açar. `<scope>` şunlardan biridir: `user`, `local`, `project`, `plugin` |
| `measure-mcp` | Araç listelerini ölçer |

`report` ve `mcp`, ne kadar geriye bakılacağını seçmek için `--hours N` alır.

`stop`, `disable`, `restore` ve bütün `install`/`uninstall` komutları değişikliği yapmak için `--apply` ister. `--lang tr`, durum satırını ve uyarıları Türkçeye çevirir.

## Sınırlar

- Yalnızca Claude Code ile çalışır.
- Değişiklikler yeni oturumlarda geçerli olur. Çalışanları kapatıp yeniden açın.
- claude.ai üzerinden eklenen bağlayıcılar listelenir ama onları orada kapatmanız gerekir.
- Windows'ta oturumlar listelenemez ve durdurulamaz.
- Planınızı başka bir cihazın kullanıp kullanmadığını öğrenmek için [claude-usage-guard](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard) kullanın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/token-optimizer/LICENSE) © GuardBee
