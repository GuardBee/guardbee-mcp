# @guardbee/mcp-a2a-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![Listed on AgentHub](https://myagenthub.cn/badge/io.github.4hmetuyar/a2a-auditor)](https://myagenthub.cn/p/io.github.4hmetuyar/a2a-auditor)
[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-a2a-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-a2a-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-a2a-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-a2a-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/LICENSE)

Agent2Agent (A2A), AI agent'ların ağ üzerinden birbirini çağırmasını sağlar. Bu araç, TypeScript veya Python ile yazılmış bir A2A agent'ının kaynak kodunda onu savunmasız bırakan üç hatayı arar: kimlik doğrulamanın olmaması, kontrol edilmeden çağrılan webhook adresleri ve herkese açık Agent Card içindeki gizli bilgiler. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/a2a-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=a2a-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=a2a-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-a2a-auditor -- npx -y @guardbee/mcp-a2a-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-a2a-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-a2a-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-a2a-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içindeki A2A agent'ını güvenlik açısından kontrol et.

Şu dosya için:

```ts
async function notify(pushConfig, task) {
  await fetch(pushConfig.url, { method: "POST", body: JSON.stringify(task) });
}
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Push-notification webhook URL fetched directly from client-supplied config (webhook-ssrf)
   File           : a2a.ts:2:9
   Match          : fetch(pushConfig.url
   Recommendation : […] Validate the host against an allowlist before fetching it.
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

**Webhook**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `webhook_url_direct_fetch_no_allowlist` | Kritik | Agent, istemcinin verdiği webhook adresini sunucuyu kontrol etmeden çağırıyor. Biri onu iç ağınıza yönlendirebilir (SSRF) |
| `webhook_url_indirect_fetch_no_allowlist` | Kritik | Aynı sorun, adres önce bir değişkene atandığında |

**Kimlik doğrulama**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `no_authentication_user_builder` | Kritik | İstek işleyici `UserBuilder.noAuthentication` kullanıyor; agent'ı herkes çağırabilir |
| `empty_agent_card_security` | Yüksek | Agent Card boş bir güvenlik şeması listesi bildiriyor |
| `python_agent_card_no_auth` | Yüksek | Python `AgentCard(...)` çağrısında güvenlik argümanları yok. SDK bunu sessizce kabul eder ve agent giriş istemez |

**Gizli bilgiler**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `agent_card_credential_in_metadata` | Yüksek | Agent Card içinde açık yazılmış bir anahtar ya da token var. Kart herkese açık olduğu için bu bilgi de herkese açık |

Bu kontroller, aynı kalıpların bulunduğu resmî A2A SDK'larına ve onların örnek kodlarına dayanır. Sorunun kaynağı genelde örneklerden kopyalanan koddur.

## CI'da kullanım

```yaml
name: a2a-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-a2a-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
a2a-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- SDK'ların kullandığı `pushConfig.url` ve `AgentCard` gibi adları tanır. Başka adlar verilmişse sorunu kaçırır.
- Webhook adresini yakındaki bir değişken üzerinden izler, yardımcı fonksiyonların içinden izlemez.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/a2a-auditor/LICENSE) © GuardBee
