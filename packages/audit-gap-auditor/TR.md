# @guardbee/mcp-audit-gap-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-audit-gap-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-audit-gap-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-audit-gap-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-audit-gap-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/LICENSE)

Bir MCP sunucusu kötüye kullanılırsa hangi aracın kim için çalıştığını ve ne olduğunu sonradan bulabilir misiniz? Bu araç, MCP sunucusunun kaynak kodunda eksik araç kayıtlarını ve gereğinden fazlasını yazan kayıtları arar; örneğin içinde gizli bilgi bulunan argümanların tamamını. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/audit-gap-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=audit-gap-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=audit-gap-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-audit-gap-auditor -- npx -y @guardbee/mcp-audit-gap-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-audit-gap-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-audit-gap-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-audit-gap-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içindeki MCP sunucusu araç çağrılarını güvenli biçimde kaydediyor mu?

Şu dosya için:

```ts
const server = new McpServer({ name: "demo", version: "1.0.0" });
server.registerTool("lookup", {}, async (args) => {
  return find(args.id);
});
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🟠 [HIGH] MCP server registers tools but never logs tool invocations (missing-telemetry, MCP08:2025)
   File           : audit.ts:1:20
   Match          : McpServer(
   Recommendation : […] Log at least tool name, session/request id, and outcome (success/deny/error) for every CallTool — never the raw secret-bearing args. […]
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

**Eksik kayıt**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `mcp_server_without_tool_audit` | Yüksek | Sunucu araç tanımlıyor ama kullanımlarını hiç kaydetmiyor |
| `audit_log_without_correlation_id` | Orta | Kayıtta oturum veya istek kimliği yok; olaylar birbirine bağlanamaz |
| `audit_disabled_in_code` | Yüksek | Denetim kaydı kaynak kodda kapatılmış |
| `tool_error_swallowed_silently` | Orta | Araç hatası yakalanıyor ama kaydedilmeden yutuluyor |

**Fazla kayıt**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `raw_tool_args_logged` | Kritik | Araç argümanlarının tamamı kaydediliyor; parola ve kişisel veriler dahil |
| `raw_tool_result_logged` | Yüksek | Araç sonucunun tamamı kaydediliyor |

Bu kontroller **OWASP MCP08:2025, Lack of Audit and Telemetry** maddesini kapsar. Oradaki "telemetry", kendi sunucunuzun tuttuğu kayıtlardır; bu paket hiçbir veri toplamaz.

## CI'da kullanım

```yaml
name: audit-gap-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-audit-gap-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
audit-gap-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Kayıt kontrolleri yalnızca MCP sunucusuna benzeyen dosyalarda çalışır; diğer `console.log` kullanımlarına karışmaz.
- Ortak bir middleware gibi başka bir dosyada tutulan kayıtları görmez.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/audit-gap-auditor/LICENSE) © GuardBee
