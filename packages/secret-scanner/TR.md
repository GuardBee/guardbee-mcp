# @guardbee/mcp-secret-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-secret-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-secret-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE)

Dosyalarınızda, Git geçmişinizde veya kodlama agent'larının bilgisayarınızda tuttuğu sohbet kayıtlarında kalmış API anahtarlarını, parolaları ve özel anahtarları bulur. Değerler her raporda maskelenir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/secret-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=secret-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=secret-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-secret-scanner -- npx -y @guardbee/mcp-secret-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-secret-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-secret-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-secret-scanner scan .
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Bu projede, Git geçmişi dahil, gizli bilgi var mı?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] GitHub Personal Access Token
   File    : config.ts:1:23
   Match   : ghp_********************PZqZ
   Context : export const token = "ghp_********************PZqZ";
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | CLI'ı `--verify` ile çalıştırmadıkça hiçbir yer. Bu seçenek, bulunan her anahtarı hâlâ çalışıp çalışmadığını sormak için yalnızca kendi sağlayıcısına, bir kez gönderir. Bir asistan bunu kullanamaz. |
| **Okudukları** | Gösterdiğiniz dosyalar, klasörler ve Git depoları. `scan_agent_history`, yalnızca siz istediğinizde, ana klasörünüzdeki Claude Code, Codex, Gemini CLI ve Continue sohbet kayıtlarını da okur. |
| **Değiştirdikleri** | Hiçbir şey; yalnızca `--write-baseline` kullanırsanız referans dosyasını (içinde gizli bilgiler değil, özetleri bulunur), `install-hook` çalıştırırsanız Git hook'unu yazar. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Asistanınız maskelenmiş raporu görür: değerin ilk dört ve son dört karakteri, hiçbir zaman tamamı değil.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_text` | Yapıştırdığınız metni kontrol etmek |
| `scan_file` | Tek bir dosyayı kontrol etmek |
| `scan_directory` | Bir klasörü içindekilerle birlikte kontrol etmek |
| `scan_git` | Commit'lenmek üzere olan değişiklikleri ya da şimdiye kadar commit'lenmiş her satırı kontrol etmek |
| `scan_agent_history` | Bu bilgisayardaki kodlama agent'larının sohbet kayıtlarını kontrol etmek |
| `list_patterns` | Tanıdığı bütün gizli bilgi türlerini görmek |

## Neleri bulur

78 tür gizli bilgi tanır. Bazıları:

| Tür | Örnekler |
|---|---|
| Bulut ve barındırma | AWS, Google, Azure, DigitalOcean, Cloudflare, Vercel, Heroku, Fly.io |
| Yapay zekâ | OpenAI, Anthropic, Hugging Face, Groq, OpenRouter, Perplexity, Replicate |
| Kod ve paketler | GitHub, GitLab, npm, PyPI, Docker Hub |
| Ödeme | Stripe, Square, Shopify, iyzico, PayTR |
| Mesajlaşma | Slack, Discord, Telegram, Twilio, SendGrid, Netgsm, İleti Merkezi |
| Veritabanı | İçinde parola bulunan PostgreSQL, MySQL, MongoDB ve Redis adresleri |
| Anahtar ve token | Özel anahtarlar (RSA, EC, OpenSSH, PGP), JWT, Vault, 1Password |

Sağlayıcısını tanımasa bile, `client_secret` gibi bir ad altında duran rastgele görünümlü değerleri de bildirir (`high_entropy_secret`). Örnek değerler ve `${VAR}` gibi başvurular dikkate alınmaz. `postgres://user:pass@host` gibi örnek adresler ve ardından anahtar gelmeyen özel anahtar başlıkları da bildirilmez. Süresi dolmuş JWT'ler, Supabase `anon` anahtarları ve Firebase web anahtarları herkese açık ya da geçersiz olduğu için düşük önemde bildirilir.

## Sık yapılan işler

```bash
# Bundan sonraki her commit'i kontrol edin: bu depoya bir Git pre-commit hook'u ekler
npx @guardbee/mcp-secret-scanner install-hook
npx @guardbee/mcp-secret-scanner uninstall-hook

# Yalnızca commit etmek üzere olduklarınızı kontrol edin
npx @guardbee/mcp-secret-scanner scan --staged

# Bütün commit'leri kontrol edin: silinen anahtar geçmişte kalır
npx @guardbee/mcp-secret-scanner scan . --history
npx @guardbee/mcp-secret-scanner scan . --history=main..HEAD

# Bugünkü bulguları kabul edin, sonra yalnızca yenileri görün
npx @guardbee/mcp-secret-scanner scan . --write-baseline=.guardbee-secrets-baseline.json
npx @guardbee/mcp-secret-scanner scan . --baseline=.guardbee-secrets-baseline.json

# Kodlama agent'larının sohbet kayıtlarını kontrol edin
npx @guardbee/mcp-secret-scanner scan --agent-history

# Anahtarın hâlâ çalışıp çalışmadığını sağlayıcısına sorun, yalnızca çalışanlarda hata verin
npx @guardbee/mcp-secret-scanner scan . --verify --fail-on=live
```

`--verify` şu sağlayıcılarda çalışır: GitHub, GitLab, OpenAI, Anthropic, Slack, Stripe, Hugging Face, npm, SendGrid, Groq, OpenRouter ve DigitalOcean.

Depoda zaten bir pre-commit hook'u varsa, örneğin Husky'den, `install-hook` ona dokunmaz ve içine eklemeniz gereken satırı gösterir.

**Gerçek bir anahtar mı buldunuz?** Önce sağlayıcıdan iptal edin. Daha önce commit'lendiyse, push edildiyse veya bir sohbete yapıştırıldıysa dosyadan silmek yetmez.

## Kendi kalıplarınızı ekleyin

Yalnızca şirketinizin kullandığı biçimleri bir JSON dosyasına yazın ve `--rules=secret-rules.json` ile verin ya da `guardbee.yml` içinde belirtin:

```json
[
  { "id": "acme_token", "name": "Acme token", "pattern": "ACME-[0-9]{8}", "severity": "critical", "allowlist": ["ACME-0{8}"] }
]
```

`id` ve `pattern` (JavaScript düzenli ifadesi) zorunludur. `severity` belirtilmezse `high` olur, `allowlist` yok sayılacak kalıpları tutar, `flags` ise `i`, `m`, `s` veya `u` alır. Dosyadaki bir hata taramayı hatayla durdurur; böylece bozuk bir kural temiz sonuç gibi görünmez. Kendi kalıplarınız komut satırında çalışır, MCP araçlarında çalışmaz.

## CI'da kullanım

```yaml
name: secret-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # needed for --history
      - run: npx -y @guardbee/mcp-secret-scanner scan . --history --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |
| `--no-entropy` | kapalı | Rastgele görünümlü değer kontrolünü atlar |
| `--entropy` | kapalı | `--agent-history` ile: rastgele görünümlü değerleri de kontrol eder |
| `--home=<dir>` | ana klasörünüz | `--agent-history` ile: bu klasörün altına bakar |
| `--rules=<file.json>` | yok | Kendi kalıplarınızı da arar |
| `--max-commits=<n>` | hepsi | `--history`'nin ne kadar geriye gideceğini sınırlar |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
secret-scanner:
  fail-on: high
  max-files: 5000
  rules: ./secret-rules.json # your own patterns
  allowlist: # values to ignore
    - "EXAMPLE_KEY"
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Bilinmeyen biçimde olan ve sıradan bir ad altında duran gizli bilgiler gözden kaçabilir.
- 1 MB üstü dosyalar atlanır; satır satır okunan `.jsonl`, `.ndjson`, `.ipynb` ve `.log` hariç.
- Kimlik bilgilerini arar, kişisel verileri değil. Belgeler ve kişisel veriler için [document-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner) kullanın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner/LICENSE) © GuardBee
