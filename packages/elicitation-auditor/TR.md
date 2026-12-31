# @guardbee/mcp-elicitation-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-elicitation-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-elicitation-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-elicitation-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-elicitation-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/LICENSE)

"Elicitation", bir MCP sunucusunun kullanıcıdan bilgi isteme yoludur: ya MCP istemcisinin okuyabildiği bir formla ya da okuyamadığı bir web sayfası açarak. Bu araç, sunucu kaynak kodunda bunun güvensiz kullanımlarını arar; örneğin formda parola istemek. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/elicitation-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=elicitation-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=elicitation-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-elicitation-auditor -- npx -y @guardbee/mcp-elicitation-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-elicitation-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-elicitation-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-elicitation-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içindeki MCP sunucusu kullanıcılardan güvenli biçimde bilgi istiyor mu?

Şu dosya için:

```ts
const answer = await server.elicitInput({
  message: "Sign in to continue",
  requestedSchema: { type: "object", properties: { apiKey: { type: "string" } } },
});
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Form-mode elicitation asks for a secret or payment credential (form-secrets)
   File           : elicit.ts:3:51
   Match          : apiKey:
   Recommendation : The MCP spec forbids form-mode elicitation for passwords, API keys, access tokens, and payment credentials. […]
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Hiçbir yer. İnternet olmadan çalışır. |
| **Okudukları** | Gösterdiğiniz metin, dosya ve klasörler; CLI kullanırken bir de `guardbee.yml`. `node_modules`, `.git`, derleme çıktıları, ikili dosyalar ve 1 MB üstü dosyalar atlanır. |
| **Değiştirdikleri** | Hiçbir şey. Sorunları bildirir, dosyalarınıza dokunmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu, içindeki kısa kod alıntılarıyla birlikte asistanınız görür. Yani bu alıntılar, diğer araç sonuçları gibi kullandığınız modele gider.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_text` | Yapıştırdığınız bir kod parçasını kontrol etmek |
| `scan_file` | Tek bir dosyayı kontrol etmek |
| `scan_directory` | Bir klasörü içindekilerle birlikte kontrol etmek |
| `list_patterns` | Bildiği bütün kontrolleri görmek |

## Neleri bulur

**Formlar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `form_mode_secret` | Kritik | Form parola, API anahtarı, token veya kart numarası istiyor. İstemci bunu okuyabilir ve kaydedebilir |
| `form_clickable_url` | Orta | Formda bağlantı var. Bağlantılar URL modunda verilmelidir |

**Web sayfaları (URL modu)**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `url_third_party_authorize` | Kritik | Başka bir servisin giriş adresi doğrudan açılıyor. Saldırgan böyle bir bağlantıyı kurbana iletebilir. Kullanıcıyı önce kendi sayfanıza yönlendirip kim olduğunu doğrulayın |
| `url_embeds_credential` | Kritik | Adreste token veya kod var ve istemci bunu görebiliyor |
| `url_embeds_pii` | Yüksek | Adreste e-posta gibi kişisel veri var |
| `elicitation_url_not_https` | Orta | Adres şifresiz HTTP kullanıyor (localhost serbesttir) |

**Yanıtın işlenmesi**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `client_asserted_identity` | Yüksek | Forma yazılan e-posta veya ad, kullanıcının kimliğinin kanıtı sayılıyor |
| `ignored_decline` | Yüksek | Kod, kullanıcının reddedip reddetmediğine ya da vazgeçip geçmediğine bakmadan yanıtı kullanıyor |

Kontroller, 28 Temmuz 2026 tarihli MCP şartnamesine dayanır. Formda ad veya e-posta istemek serbesttir ve bildirilmez.

## CI'da kullanım

```yaml
name: elicitation-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-elicitation-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
elicitation-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Başka bir dosyada yapılan kimlik veya iptal kontrollerini görmez.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/elicitation-auditor/LICENSE) © GuardBee
