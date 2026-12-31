# @guardbee/mcp-unbounded-consumption-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-unbounded-consumption-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-unbounded-consumption-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-unbounded-consumption-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-unbounded-consumption-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/LICENSE)

Döngüye giren bir agent, kimse fark etmeden ciddi para harcayabilir. Bu araç; döngü, yeniden deneme, çıktı uzunluğu, bekleme süresi veya çağrı sayısı için sınır konmamış LLM kodunu bulur. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/unbounded-consumption-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=unbounded-consumption-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=unbounded-consumption-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-unbounded-consumption-auditor -- npx -y @guardbee/mcp-unbounded-consumption-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-unbounded-consumption-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-unbounded-consumption-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-unbounded-consumption-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içinde yüksek bir LLM faturasına yol açabilecek bir şey var mı?

Şu dosya için:

```python
executor = AgentExecutor(agent=agent, tools=tools, max_iterations=None)
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🟠 [HIGH] LangChain AgentExecutor max_iterations explicitly disabled (disabled-safety-limit)
   File           : agent.py:1:52
   Match          : max_iterations=None
   Recommendation : […] Set an explicit, small integer instead (and consider max_execution_time as a second, time-based bound).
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

**Döngüler**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `langchain_max_iterations_disabled` | Yüksek | LangChain'in döngü sınırı `max_iterations=None` ile kapatılmış |
| `openai_agents_max_turns_disabled` | Yüksek | OpenAI Agents SDK'nın tur sınırı `max_turns=None` ile kapatılmış |
| `unbounded_tool_calling_loop` | Orta | `while true` döngüsü, görünür bir sınır olmadan araç çağırıyor |
| `unbounded_retry_loop` | Orta | Başarısız LLM çağrısı sonsuza kadar yeniden deneniyor |

**Tek tek çağrılar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `openai_chat_completion_missing_max_tokens` | Orta | OpenAI sohbet çağrısında çıktı sınırı yok (`max_tokens` veya `max_completion_tokens`) |
| `raw_http_call_to_llm_endpoint_missing_timeout` | Orta | LLM API'sine doğrudan yapılan HTTP çağrısında zaman aşımı yok |
| `mcp_tool_billable_call_no_rate_limit` | Orta | MCP aracı ücretli LLM çağrısı yapıyor ve görünür bir hız sınırı yok |

Bu kontroller **OWASP LLM10:2025, Unbounded Consumption** maddesini kapsar. SDK zaten `max_tokens` istediği için Anthropic çağrılarında çıktı sınırına, varsayılanları olduğu için de resmî SDK istemcilerinde zaman aşımına bakılmaz.

## CI'da kullanım

```yaml
name: unbounded-consumption-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-unbounded-consumption-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
unbounded-consumption-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Her döngünün veya çağrının yakınındaki koda bakar. Ortak bir istemcide, başka bir dosyada veya API gateway'de konan sınırları görmez.
- LangGraph'ın `recursion_limit` ayarı kontrol edilmez.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/unbounded-consumption-auditor/LICENSE) © GuardBee
