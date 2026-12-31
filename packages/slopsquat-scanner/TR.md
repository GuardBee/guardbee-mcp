# @guardbee/mcp-slopsquat-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-slopsquat-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-slopsquat-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-slopsquat-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-slopsquat-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/LICENSE)

Yapay zekâ kodlama asistanları bazen var olmayan paketler önerir. Saldırganlar bu uydurma adları kaydedip birinin kurmasını bekler; buna slopsquatting denir. Bu araç projenizdeki her paketi npm veya PyPI üzerinde arar, var olmayan ya da çok yeni olan adları bildirir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/slopsquat-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=slopsquat-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=slopsquat-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-slopsquat-scanner -- npx -y @guardbee/mcp-slopsquat-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-slopsquat-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-slopsquat-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-slopsquat-scanner scan .
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> Bu projedeki paketlerin hepsi gerçekten var mı?

Şu dosya için:

```json
{
  "dependencies": {
    "lodash": "^4.17.21",
    "react-secure-form-validator-ai": "^1.0.0"
  }
}
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
⚠️  1 finding(s) across 2 dependencies
   Critical (does not exist): 1  Low (recently published): 0

🔴 [CRITICAL] react-secure-form-validator-ai (npm)
   Declared npm dependency does not exist on the real registry
   Recommendation : […] Verify the correct package name before installing […]
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Paket adlarını aramak için `registry.npmjs.org` ve `pypi.org`. Projede listelenmişse özel paketlerinizin adları da oraya gönderilir. |
| **Okudukları** | Belirttiğiniz klasördeki `package.json`, `requirements.txt` ve `pyproject.toml`; ayrıca `guardbee.yml`. |
| **Değiştirdikleri** | Hiçbir şey. Paket kurmaz, dosyalarınızı düzenlemez. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_npm` | `package.json` içindeki paketleri kontrol etmek |
| `scan_pip` | `requirements.txt` veya `pyproject.toml` içindeki paketleri kontrol etmek |
| `check_package` | Kurmadan önce tek bir adı kontrol etmek |
| `scan_directory` | İki tür projeyi aynı anda kontrol etmek |

## Neleri bulur

| Bulgu | Önem | Anlamı |
|---|---|---|
| `dependency_not_found` | Kritik | Bu adda bir paket yok. Kimse kurmadan önce adı kontrol edin |
| `dependency_recently_published` | Düşük | Paket 30 günden yeni. Çoğu zaman sorun değildir, ama bakmaya değer |

## CI'da kullanım

```yaml
name: slopsquat-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-slopsquat-scanner scan .
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `critical` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `low`. `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
slopsquat-scanner:
  fail-on: critical
  include-dev: false
```

## Sınırlar

- Projenizin listelediği paketleri kontrol eder, onların bağımlılıklarını etmez.
- Herkese açık kayıtta bulunmayan özel bir paket eksik olarak bildirilir.
- Var olan bir paket yine de zararlı olabilir. Var olan paketlerdeki bilinen sorunlar için [dependency-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/dependency-auditor) kullanın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/slopsquat-scanner/LICENSE) © GuardBee
