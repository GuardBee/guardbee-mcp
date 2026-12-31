# @guardbee/mcp-dependency-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-dependency-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-dependency-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-dependency-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-dependency-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/LICENSE)

Projenizin kullandığı paketlerde bilinen güvenlik açıklarını ve zararlı sürümleri arar, saldırganların gerçekten kullandıklarını öne alır ve her paketi hangi tek güncellemenin düzelttiğini söyler. npm, Python, Rust, Go, Ruby ve PHP projelerini kapsar. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/dependency-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dependency-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=dependency-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-dependency-auditor -- npx -y @guardbee/mcp-dependency-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-dependency-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-dependency-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-dependency-auditor audit .
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Bu projede bilinen güvenlik açığı olan paket var mı? Önce hangisini güncellemeliyim?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🛠  Fix plan — one upgrade per package:
   lodash 4.17.20 → 4.18.0  (fixes 4/4)

[HIGH] lodash@4.17.20
  ID      : GHSA-35jh-r3h4-6jhm (CVE-2021-23337)
  Summary : Command Injection in lodash
  EPSS    : 20.6% chance of exploitation in the next 30 days (top 2% of CVEs)
  Fix     : upgrade to lodash@4.17.21
  Details : https://nvd.nist.gov/vuln/detail/CVE-2021-23337
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Paket adları ve sürümleriyle `api.osv.dev`; CVE numaralarıyla `api.first.org`; bir de `cisa.gov` üzerindeki herkese açık liste. Özel paket adları da OSV'ye gönderilir. Son ikisini `--no-exploit-data` kapatır. |
| **Okudukları** | Belirttiğiniz klasördeki kilit ve bağımlılık dosyaları; ayrıca `guardbee.yml`. |
| **Değiştirdikleri** | Hiçbir şey. Güncelleme önerir, kurmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `audit_npm` | npm, pnpm, Yarn veya Bun projesini kontrol etmek |
| `audit_pip` | Python projesini kontrol etmek |
| `audit_package` | Kullanmadan önce tek bir paketi ve sürümü kontrol etmek |
| `audit_directory` | Bir klasörde tanıdığı her şeyi kontrol etmek |

`audit_package`; npm, PyPI, crates.io, Maven, Go ve RubyGems için çalışır.

## Neleri okur

| Dil | Dosyalar |
|---|---|
| JavaScript | `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`; yoksa `package.json` |
| Python | `uv.lock`, `poetry.lock`, `Pipfile.lock`; yoksa `requirements.txt` veya `pyproject.toml` |
| Rust, Go, Ruby, PHP | `Cargo.lock`, `go.mod`, `Gemfile.lock`, `composer.lock` |

Kilit dosyası varsa paketlerinizin bağımlılıkları da kontrol edilir ve rapor her birinin projenize nasıl girdiğini gösterir.

## Hangi sırayla bildirir

1. **Zararlı sürümler**, her zaman kritik. Paketi kaldırın, erişmiş olabileceği parola ve anahtarları değiştirin.
2. ABD kurumu CISA'ya göre (KEV listesi) **saldırganların şu anda kullandığı açıklar**.
3. **Diğerleri**, önce önem derecesine, sonra önümüzdeki 30 gün için saldırı olasılığı tahmini olan EPSS'e göre.

Düzeltme planı, paketteki bilinen bütün açıkları kapatan en küçük sürümü verir ve kodunuzu bozabilecek ana sürüm geçişlerini işaretler.

## CI'da kullanım

```yaml
name: dependency-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-dependency-auditor audit . --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `high` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `none` bunu kapatır |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--fail-on-kev` | kapalı | Saldırganların kullandığı bilinen bir açık varsa hata verir |
| `--fail-on-epss=<0-1>` | kapalı | EPSS tahmini en az bu kadarsa hata verir |
| `--include-dev` | kapalı | Geliştirme paketlerini de dahil eder |
| `--no-exploit-data` | kapalı | CISA ve EPSS verilerini indirmez |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Zararlı paketler her eşikte hata verdirir. Yalnızca aktif kullanılan açıklarda hata almak için `--fail-on=none --fail-on-kev` kullanın.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
dependency-auditor:
  fail-on: high
  fail-on-kev: true
  include-dev: false
  ignore:
    - "CVE-2023-12345"
```

## Sınırlar

- Yalnızca yayımlanmış sorunları bilir. Yeni veya gizli bir açık veritabanında yoktur.
- Kodunuzun, paketin açık içeren bölümünü kullanıp kullanmadığına bakmaz.
- Var olmayan paket adlarını bildirmez. Onlar için [slopsquat-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner) kullanın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor/LICENSE) © GuardBee
