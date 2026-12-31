# @guardbee/mcp-dns-intelligence

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-dns-intelligence.svg)](https://www.npmjs.com/package/@guardbee/mcp-dns-intelligence)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-dns-intelligence.svg)](https://www.npmjs.com/package/@guardbee/mcp-dns-intelligence)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/LICENSE)

Bir alan adının DNS ayarlarını dışarıdan kontrol eder: Biri sizin adınıza e-posta gönderebilir mi, unutulmuş bir alt alan adı ele geçirilebilir mi, ad sunucuları doğru yanıt veriyor mu? A'dan F'ye bir not ve her sorun için düzeltme önerisi alırsınız. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/dns-intelligence?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dns-intelligence)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dns-intelligence)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-dns-intelligence -- npx -y @guardbee/mcp-dns-intelligence
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-dns-intelligence": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-dns-intelligence"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-dns-intelligence check example.com
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> guardbee.ai'nin DNS ve e-posta ayarlarında bir sorun var mı?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
DNS Intelligence Report: guardbee.ai
Grade B (88/100; 1 medium, 2 low)

SPF: v=spf1 include:_spf.google.com ~all
  all-mechanism: ~all | DNS lookups: 1/10 including nested includes

DMARC: v=DMARC1; p=quarantine; […]
  policy: quarantine | pct: 100%

DKIM keys found: google (rsa 2048-bit), resend (rsa 1024-bit)
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | DNS çözümleyiciniz, alan adının kendi ad sunucuları, `dns.google` (DNSSEC için) ve alan adının HTTPS adresi. Alt alan adı araması herkese açık `crt.sh` ve `api.certspotter.com` sertifika kayıtlarına da sorar ve kontrol ettiği her alt alan adına bir istek gönderir. Bunları `--no-http`, `--no-ct` ve `--no-ns-probe` kapatır. |
| **Okudukları** | CLI kullanırken `guardbee.yml`. |
| **Değiştirdikleri** | Hiçbir şey. Kayıt önerir, onları DNS sağlayıcınızda siz eklersiniz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Yukarıdaki servisler, kontrol ettiğiniz alan adını görür. **Alt alan adlarını yalnızca size ait olan ya da test etme izniniz bulunan alan adlarında arayın.**

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `enumerate_dns` | Tek bir alan adını eksiksiz kontrol edip not almak |
| `audit_domains` | 20 alan adına kadar karşılaştırmak |
| `check_email_security` | Yalnızca SPF, DMARC ve DKIM kontrolü ve düzeltmeleri |
| `enumerate_subdomains` | Alt alan adlarını ve ele geçirilebilecek olanları bulmak |
| `check_takeover` | Adını verdiğiniz alt alan adlarını kontrol etmek |
| `lookup_dns` | Tek bir kayıt türüne bakmak |

## Neleri bulur

**SPF: sizin adınıza kim e-posta gönderebilir**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `SPF_MISSING` | Orta veya yüksek | SPF kaydı yok. Alan adı e-posta alıyorsa yüksek |
| `SPF_PERMISSIVE_ALL` | Kritik | `+all`, dünyadaki her sunucunun sizin adınıza göndermesine izin verir |
| `SPF_NEUTRAL_ALL` | Yüksek | `?all` kimseyi reddetmez |
| `SPF_NO_ALL` | Orta | Kayıt, diğer gönderenlere ne yapılacağını söylemiyor |
| `SPF_DUPLICATE`, `SPF_INCLUDE_DUPLICATE` | Yüksek | Birden fazla kayıt var; alıcılar bunları yok sayar |
| `SPF_TOO_MANY_LOOKUPS`, `SPF_TOO_MANY_VOID_LOOKUPS`, `SPF_INCLUDE_LOOP`, `SPF_INCLUDE_MISSING` | Yüksek | Kayıt fazla uzun, döngüye giriyor veya olmayan bir yeri gösteriyor; alıcılar onu bozuk sayar |
| `SPF_AT_LOOKUP_LIMIT`, `SPF_INCLUDE_UNRESOLVED`, `SPF_PTR` | Düşük | Kayıt çalışıyor ama sınırda, tam kontrol edilemedi ya da eski bir seçenek kullanıyor |

**DMARC: sahte e-postaya ne olur**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `DMARC_MISSING`, `DMARC_NO_POLICY`, `DMARC_INVALID_POLICY`, `DMARC_MULTIPLE` | Yüksek | Geçerli bir DMARC kaydı yok |
| `DMARC_POLICY_NONE`, `DMARC_SUBDOMAINS_NONE` | Orta | Alan adı veya alt alan adları için sahte e-posta bildiriliyor ama yine de teslim ediliyor |
| `DMARC_PCT_LOW`, `DMARC_NO_RUA` | Düşük | Politika e-postaların yalnızca bir kısmını kapsıyor ya da raporları kimse almıyor |

**DKIM: e-postalarınızdaki imza**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `DKIM_KEY_WEAK` | Yüksek | Anahtar 1024 bitten kısa |
| `DKIM_KEY_1024`, `DKIM_KEY_INVALID`, `DKIM_NOT_FOUND` | Orta | Anahtar kısa (1024 bit), okunamıyor ya da bilinen adlarda bulunamadı |
| `DKIM_TESTING` | Düşük | Anahtar test modunda |

**E-posta alma**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `MX_UNRESOLVABLE` | Yüksek | Bir e-posta sunucusunun adresi yok |
| `MTA_STS_MX_MISMATCH` | Yüksek | Şifreleme politikasında bir e-posta sunucusu eksik; bazı gönderenler teslim edemez |
| `MTA_STS_POLICY_UNREACHABLE`, `MTA_STS_POLICY_INVALID`, `MTA_STS_MULTIPLE`, `MTA_STS_NO_ID` | Orta | Şifreleme politikası eksik veya hatalı; bu yüzden yok sayılıyor |
| `MTA_STS_MISSING`, `MTA_STS_TESTING`, `MTA_STS_MODE_NONE`, `MTA_STS_MAX_AGE_SHORT` | Düşük | Gelen e-postada şifreleme zorunlu tutulmuyor |
| `TLSRPT_MISSING`, `TLSRPT_INVALID`, `TLSRPT_MULTIPLE` | Düşük | Şifreleme sorunları size bildirilmez |

**Ad sunucuları**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `DOMAIN_NOT_FOUND` | Yüksek | Alan adı yok |
| `NS_AXFR_ALLOWED` | Yüksek | Herkes DNS kayıtlarınızın tam listesini indirebilir |
| `NS_LAME`, `NS_UNRESOLVABLE`, `NS_MISSING` | Yüksek | Bir ad sunucusu eksik, adresi yok ya da alan adı için yanıt vermiyor |
| `NS_OPEN_RESOLVER`, `NS_SINGLE` | Orta | Bir ad sunucusu herkesin sorularını yanıtlıyor ya da yalnızca bir ad sunucusu var |
| `NS_SOA_SERIAL_MISMATCH` | Düşük | Ad sunucularında kayıtlarınızın farklı sürümleri var |

**DNSSEC ve sertifikalar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `DNSSEC_BROKEN` | Kritik | İmza hatalı; birçok kişi alan adına ulaşamaz |
| `DNSSEC_NO_DS`, `DNSSEC_WEAK_ALGORITHM` | Orta | DNSSEC yarım kurulmuş veya eski bir yöntem kullanıyor |
| `DNSSEC_DISABLED`, `DNSSEC_DS_SHA1` | Düşük | DNSSEC kapalı ya da yalnızca eski SHA-1 özetini kullanıyor |
| `CAA_UNKNOWN_CRITICAL` | Yüksek | Bir kural bütün sertifika kurumlarını engelliyor |
| `CAA_BLOCKS_CURRENT_CA` | Orta | Bir sonraki sertifika yenilemeniz başarısız olacak |
| `CAA_MISSING` | Düşük | Her sertifika kurumu bu alan adı için sertifika verebilir |

Raporda önem derecesini etkilemeyen notlar da olabilir: `DKIM_KEY_REVOKED`, `SPF_MACROS`.

Tek bir kritik bulgu notu F yapar; yüksek bulgu varsa en iyi not C, orta bulgu varsa B olur.

## Unutulmuş alt alan adları

Silinmiş bir bulut servisini göstermeye devam eden alt alan adını bazen yabancı biri sahiplenip sizin adınız altında site çalıştırabilir.

```bash
npx @guardbee/mcp-dns-intelligence subdomains example.com
npx @guardbee/mcp-dns-intelligence takeover old.example.com shop.example.com
```

| Sonuç | Anlamı |
|---|---|
| Takeover possible (`SUBDOMAIN_TAKEOVER`) | Adı herkes sahiplenebilir; örneğin AWS S3, Azure, Elastic Beanstalk veya Surge.sh üzerinde ya da hedef alan adı kayıtlı olmadığı için |
| Verify manually | Servis silinmiş ama sağlayıcı sahiplik kanıtı isteyebilir; örneğin GitHub Pages, Heroku, Netlify veya Vercel |
| Stale (`SUBDOMAIN_STALE_CNAME`) | Hedef silinmiş, yalnızca sahibi geri getirebilir. Kaydı silin |

## CI'da kullanım

```yaml
name: dns-intelligence
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-dns-intelligence check example.com --fail-on=high
      - run: npx -y @guardbee/mcp-dns-intelligence subdomains example.com
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `high` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`, `info` |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--no-http` | kapalı | Web sitelerine bağlanmaz |
| `--no-ct` | kapalı | Sertifika kayıtlarını kullanmaz |
| `--no-ns-probe` | kapalı | Ad sunucularına doğrudan soru sormaz |
| `--concurrency=<n>` | `20` | Aynı anda kontrol edilecek alt alan adı |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

`subdomains`, ele geçirme mümkünse `1` döndürür.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
dns-intelligence:
  fail-on: high
  concurrency: 20
  domains:
    - example.com
    - example.org
```

## Sınırlar

- DKIM anahtarlarının adı herhangi bir şey olabilir. Yaygın olanları dener; sizinkini MCP aracına `dkimSelectors` ile verin.
- Alt alan adı araması, herkese açık kayıtlardaki ve kısa bir kelime listesindeki adları bulur, hepsini değil.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dns-intelligence/LICENSE) © GuardBee
