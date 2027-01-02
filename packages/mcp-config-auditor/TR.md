# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-config-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-config-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE)

MCP sunucularının bilgisayarınızda veya projenizde nasıl ayarlandığını kontrol eder: hangi paketleri çalıştırdıklarını, ayar dosyasında parola yazılı olup olmadığını ve bir sunucunun size sormadan iş yapıp yapamadığını. Claude, Cursor, VS Code ve diğer uygulamalar için kurulu bütün MCP sunucularını listeleyebilir, biri değiştiğinde de uyarabilir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/config-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=config-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=config-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-mcp-config-auditor -- npx -y @guardbee/mcp-config-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-mcp-config-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-config-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-config-auditor scan ~/.cursor/mcp.json
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> MCP sunucularım güvenli ayarlanmış mı?

Şu dosya için:

```json
{ "mcpServers": { "notes": { "command": "npx", "args": ["-y", "notes-mcp"], "autoApprove": ["*"] } } }
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🟠 [HIGH] MCP server package is not pinned to a release version (MCP04:2025)
   Server         : notes
   Match          : npx notes-mcp

🔴 [CRITICAL] Every tool on this server is auto-approved (MCP02:2025)
   Server         : notes
   Match          : autoApprove=*
   Recommendation : […] Approve individual tool names after reading what they do. […]
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | `scan` ve `discover` için hiçbir yer. `--grades` ile herkese açık not listesini `guardbee.github.io` adresinden indirir. `lock`, paketleriniz için `registry.npmjs.org` ve `pypi.org`'a sorar ve kilitlediği sunucuları başlatır. `fix`, paketlerinizin güncel sürümünü aynı iki kayıt defterine sorar. |
| **Okudukları** | Gösterdiğiniz ayar ve `SKILL.md` dosyaları. `discover`, ana klasörünüzdeki yapay zekâ uygulamalarının bilinen ayar dosyalarını okur. |
| **Değiştirdikleri** | Hiçbir şey; yalnızca `fix --apply` çalıştırırsanız gösterdiğiniz ayar dosyasını (yanında yedeği kalır), `lock` çalıştırırsanız `guardbee-lock.json` dosyasını ve `~/.guardbee` içine indirilen not listesini yazar. |
| **GuardBee'ye gönderdikleri** | Varsayılan olarak hiçbir şey. Yalnızca API anahtarıyla `discover --upload` çalıştırırsanız sunucu listesini, bilgisayarın adı, sistemi ve kullanıcı adıyla birlikte GuardBee çalışma alanınıza gönderir. Parolalar dahil edilmez; `--no-user` kullanıcı adını da çıkarır. MCP araçları bunu yapamaz. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu, içindeki kısa kod alıntılarıyla birlikte asistanınız görür. Yani bu alıntılar, diğer araç sonuçları gibi kullandığınız modele gider.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_file` | Tek bir ayar veya beceri dosyasını kontrol etmek |
| `scan_config_text` | Yapıştırdığınız ayar metnini kontrol etmek |
| `scan_skill_text` | Yapıştırdığınız beceri metnini kontrol etmek |
| `scan_directory` | Bir klasördeki bütün ayarları ve becerileri kontrol etmek |
| `discover_shadow_mcp` | Bu bilgisayarda kurulu MCP sunucularını listeleyip kontrol etmek |
| `scan_inventory` | Birkaç sunucunun araçlarını karıştırılabilecek adlar için karşılaştırmak |
| `list_host_config_paths` | Ayarları nerede aradığını görmek |
| `list_patterns` | Bütün kontrolleri görmek |

## Neleri bulur

**Paketler**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `typosquat_package` | Kritik | Paket adı, bilinen bir sunucununkinden tek harf farklı |
| `unpinned_package`, `unpinned_container_image` | Yüksek | Sabit sürüm yok; kod siz fark etmeden değişebilir |

**Gizli bilgiler**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `secret_in_env`, `secret_in_args`, `secret_in_skill` | Kritik | Dosyada parola veya token yazılı |

**İzinler ve bağlantılar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `auto_approve_wildcard` | Kritik | Bütün araçlar onayınız olmadan çalışabilir |
| `cleartext_remote` | Yüksek | Uzak sunucuya şifresiz bağlanılıyor (`http://`) |
| `unauthenticated_remote` | Yüksek veya orta | Uzak sunucu giriş yapılmadan kullanılıyor |
| `proxy_bypass` | Yüksek | Sunucu GuardBee gateway'in arkasında değil yanında çalışıyor; kuralları ona uygulanmaz |

**Karıştırılabilecek adlar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `confusable_tool_name` | Kritik | İki sunucuda adları neredeyse aynı araçlar var |
| `cross_server_tool_shadow`, `duplicate_server_name` | Yüksek | Aynı araç veya sunucu adı iki kez kullanılmış |
| `cross_server_tool_redirect` | Yüksek | Araç açıklaması, modele başka bir sunucunun aracını kullanmasını söylüyor |

**Agent becerileri (`SKILL.md`)**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `skill_unrestricted_shell` | Kritik | Beceri istediği komutu çalıştırabilir |
| `skill_unrestricted_write` | Yüksek | Beceri istediği dosyaya yazabilir |
| `skill_instruction_override`, `skill_covert_instruction` | Kritik | Beceri, modele talimatlarını yok saymasını ya da sizden bir şey saklamasını söylüyor |
| `skill_secret_file_read`, `skill_at_secret_ref` | Kritik | Beceri, `.env` veya `.ssh` gibi gizli bilgi içeren dosyaları okuyor |
| `skill_confusable_name` | Kritik | İki beceri, birbirine benzeyen tek harfle ayrılıyor |
| `skill_name_shadow` | Yüksek | İki becerinin adı aynı |

**Bu bilgisayardaki sunucular**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `shadow_mcp_server` | Yüksek | Sunucu onaylı listenizde yok |
| `mcp_server_drift_across_clients` | Orta | Sunucu uygulamalar arasında farklı |
| `mcp_index_grade_below_minimum` | Yüksek veya kritik | Sunucunun notu, `--min-grade` ile belirlediğinizin altında (F için kritik) |

Okunamayan dosya `config_unreadable` veya `shadow_config_unreadable` olarak bildirilir. Parolalar raporda maskelenir.

## Düzeltilebilecekleri düzeltin

```bash
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json           # yalnızca değişiklikleri gösterir
npx @guardbee/mcp-config-auditor fix ~/.cursor/mcp.json --apply   # değişiklikleri yapar
```

```
🔧 notes: autoApprove: ["*"] → autoApprove: []
🔧 notes: notes-mcp → notes-mcp@1.4.2
```

`fix`, npm ve PyPI paketlerini güncel sürümlerine sabitler ve otomatik onaydaki joker karakteri kaldırır; böylece araçlar yeniden izin ister. Sabitlemek, kodun siz fark etmeden değişmesini önler; o sürümün güvenli olduğu anlamına gelmez. Parolalar, sürüm aralıkları, container'lar ve uzak sunucular size bırakılır; yorum içeren dosyalar da öyle. `fix` yalnızca bir komuttur; MCP araçları arasında yer almaz.

## Bu bilgisayardaki bütün MCP sunucularını listeleyin

```bash
npx @guardbee/mcp-config-auditor discover
npx @guardbee/mcp-config-auditor discover --allowlist=mcp-allowlist.json --min-grade=C
```

Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Cline, Roo Code, Zed, Kiro, Copilot CLI, Amazon Q, LM Studio ve opencode ayarlarına bakar. Her sunucuyu yukarıdaki sorunlar için kontrol eder, hiçbirini başlatmaz. Onaylı liste yoksa, onaylamadığınız sunucuları bildirmez.

Onaylı liste şöyle görünür:

```json
{
  "names": ["filesystem", "github"],
  "packages": ["@modelcontextprotocol/server-filesystem"],
  "hosts": ["mcp.example.com"]
}
```

`--grades`, her sunucunun [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) notunu gösterir. Listenin tamamı indirilip bilgisayarınızda arandığı için hangi sunucuları kullandığınızı kimse öğrenmez. Bunu çok sayıda bilgisayarda çalıştırmak için [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md) dosyasına bakın.

GuardBee çalışma alanınızla kullanmak için `GUARDBEE_API_KEY` değişkenini ya da anahtarın bulunduğu dosyanın yoluyla `GUARDBEE_API_KEY_FILE` değişkenini ayarlayın:

| `discover` seçeneği | Ne yapar |
|---|---|
| `--upload` | Sunucu listesini çalışma alanınıza gönderir |
| `--upload-url=<url>` | Listeyi başka bir adrese gönderir |
| `--allowlist-from-dashboard` | Çalışma alanınızdaki onaylı listeyi kullanır; `--allowlist` de verirseniz ikisini birleştirir |

## Sunucu değiştiğinde haberdar olun

`lock`, projenizdeki sunucuların tam sürümünü, ayarlarını ve araçlarını `guardbee-lock.json` dosyasına kaydeder. Bu dosyayı commit'leyin; bir şey farklıysa `lock verify` CI'da hata verir.

```bash
npm install @sigstore/bundle @sigstore/protobuf-specs @sigstore/verify @guardbee/mcp-rug-pull-detector
npx @guardbee/mcp-config-auditor lock
npx @guardbee/mcp-config-auditor lock verify
```

`lock`, araçlarını okumak için sunucularınızı başlatır; `--live=off` bunu önler. Bu özellik **deneyseldir** ve paket imzalarını kontrol etmek için Node.js 20.17 ya da 22.9 ve üstü gerekir. Bütün seçenekler ve kurallar [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md) dosyasındadır.

Bir pull request'te ayarı değiştiren kişi kilit dosyasını da değiştirebilir. Bu yüzden orada `--live=off` kullanın ve `--base-ref=origin/main` ile incelenmiş kilitle karşılaştırın.

<details>
<summary><b><code>lock</code> ve <code>lock verify</code> seçenekleri</b></summary>

| Seçenek | Ne yapar |
|---|---|
| `--root=<dir>` | Proje klasörü |
| `--config=<file>`, `--lock=<file>` | Alışılmış olanlar dışındaki ayar ve kilit dosyaları |
| `--server=<id>` | Yalnızca `lock`: sadece bu sunucuyu kilitler |
| `--live=auto`, `on`, `require`, `off` | Araçlarını okumak için sunucuların başlatılıp başlatılmayacağı. `on` `lock` için, `require` `lock verify` içindir |
| `--strict-live`, `--resources` | Yalnızca `lock`: listelenemeyen sunucuda hata verir; kaynaklarını da kaydeder |
| `--require-provenance` | Yalnızca `lock`: derleme imzası olmayan paketleri reddeder |
| `--registry=<url>`, `--pypi-index=<url>` | Kendi paket deponuzu kullanır |
| `--timeout=<ms>` | Bir sunucu veya depo için bekleme süresi |
| `--dry-run` | Yalnızca `lock`: dosyayı yazmadan sonucu gösterir |
| `--offline` | Yalnızca `lock verify`: paket deposuna istek yapmaz |
| `--base-ref=<ref>`, `--base-lock=<file>` | Yalnızca `lock verify`: `origin/main` üzerindeki gibi güvenilen bir kilitle karşılaştırır |
| `--format=<text, json or sarif>`, `--sarif-out=<file>` | Yalnızca `lock verify`: çıktı biçimi ve yazılacak SARIF dosyası |
| `--fail-on=<level>` | Yalnızca `lock verify`: hata verdirecek önem seviyesi. Varsayılan `high` |

</details>

## CI'da kullanım

```yaml
name: mcp-config-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-config-auditor scan . --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
mcp-config-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Ayarları kontrol eder, sunucunun kodunu etmez. Kod için [mcp-server-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor) kullanın.
- Klasör taraması yalnızca `mcp.json`, `.mcp.json`, `mcp_config.json`, `claude_desktop_config.json` ve `SKILL.md` dosyalarını açar. Başka adlar için dosyanın kendisini verin.
- Ayar dosyaları araçları listelemez; bu yüzden adlar yalnızca sizin verdiğiniz araç listesinde karşılaştırılır.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/LICENSE) © GuardBee
