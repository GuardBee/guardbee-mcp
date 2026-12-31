# @guardbee/mcp-server-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-server-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-server-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-server-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-server-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/LICENSE)

Bir MCP sunucusu kurmayı mı düşünüyorsunuz, yoksa kendiniz mi yazıyorsunuz? Bu araç sunucunun kaynak kodunu okur ve modelden gelen girdinin tehlikeli bir yere ulaştığı noktaları bildirir: kabuk, veritabanı sorgusu, dosya yolu veya web isteği. TypeScript, JavaScript, Python ve Go sunucularında çalışır. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/server-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=server-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=server-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-mcp-server-auditor -- npx -y @guardbee/mcp-server-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-mcp-server-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-server-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-server-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./some-mcp-server içindeki MCP sunucusunu kurmak istiyorum. Kodu güvenli mi?

Şu dosya için:

```ts
server.registerTool("run", { inputSchema: { command: z.string() } }, async (input) => {
  return execSync(input.command).toString();
});
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Tool handler passes raw tool input to a shell/process exec call (excessive-agency)
   File           : server.ts:2:10
   Match          : execSync(input.command
   Recommendation : […] Validate against a strict allowlist of commands/args instead of executing the parameter directly.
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

**Komut ve kod çalıştırma**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `shell_exec_from_tool_input`, `python_shell_from_tool_input` | Kritik | Araç girdisi kabuğa veya bir sürece veriliyor |
| `go_shell_from_tool_input` | Yüksek veya kritik | Aynı sorunun Go'daki hali: `sh -c` üzerinden kritik, argüman listesinde yüksek |
| `eval_of_tool_input`, `python_eval_of_tool_input` | Kritik | Araç girdisi kod olarak çalıştırılıyor |
| `unrestricted_shell_tool_name`, `python_unrestricted_shell_tool_name` | Yüksek | `run_shell` veya `execute_sql` gibi bir araç adı sınırsız erişim vadediyor |

**Kontrol edilmeyen girdi**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `sql_injection_via_tool_input`, `python_sql_injection_via_tool_input`, `go_sql_injection_via_tool_input` | Kritik | Araç girdisi doğrudan SQL sorgusuna ekleniyor |
| `fs_write_from_raw_tool_input`, `python_fs_write_from_tool_input`, `go_fs_write_from_tool_input` | Yüksek | Araç girdisinden gelen yoldaki dosya yazılıyor veya siliniyor |
| `ssrf_fetch_from_tool_input`, `python_ssrf_from_tool_input`, `go_ssrf_from_tool_input` | Yüksek | Araç girdisinden gelen adrese istek gönderiliyor; iç ağınıza ulaşılabilir |
| `overly_permissive_tool_schema` | Orta | Parametre her şeyi kabul ediyor (`z.any()`, `z.unknown()`) |

**Gizli bilgiler ve ağ**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `hardcoded_secret_in_tool_schema` | Kritik | Araç tanımında varsayılan değer olarak bir parola veya anahtar yazılı |
| `full_env_exposed_to_tool_caller` | Kritik | Tek bir değişken yerine bütün ortam değişkenleri aracın sonucuna konuyor |
| `permissive_cors_on_server` | Orta | Sunucuyu her web sitesi çağırabilir (joker CORS) |

Python ve Go dosyalarında girdi, `command = f"du {directory}"` gibi basit atamalar üzerinden izlenir. Kod, yolu bir ana klasöre göre kontrol ediyorsa dosya bulgusu; izinli sunucu listesine bakıyorsa istek bulgusu verilmez.

## CI'da kullanım

```yaml
name: mcp-server-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-server-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
mcp-server-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Yardımcı fonksiyonlardan veya başka dosyalardan geçen girdiyi izlemez.
- Rust, Java, Kotlin, C# ve diğer dillerdeki sunucularda yalnızca birkaç genel kontrol çalışır.
- Güvensiz kod arar, araç açıklamalarına gizlenmiş talimatları aramaz. Onlar için [tool-poisoning-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/tool-poisoning-scanner) kullanın.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-server-auditor/LICENSE) © GuardBee
