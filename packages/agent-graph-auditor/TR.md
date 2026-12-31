# @guardbee/mcp-agent-graph-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-agent-graph-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-agent-graph-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-agent-graph-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-agent-graph-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/LICENSE)

Çok agent'lı bir sistemde yalnızca zararsız araçları olan bir agent, kabuk aracı olan başka bir agent'a iş devredebiliyorsa yine de komut çalıştırabilir. Bu araç LangGraph, CrewAI veya AutoGen (Python) kodunuzu okur, hangi agent'ın hangi araca ulaşabildiğini çıkarır ve tehlikeli yolları bildirir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/agent-graph-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=agent-graph-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=agent-graph-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-agent-graph-auditor -- npx -y @guardbee/mcp-agent-graph-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-agent-graph-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-agent-graph-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-agent-graph-auditor scan ./agents
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./agents içindeki hangi agent'lar doğrudan ya da başka bir agent üzerinden kabuğa ulaşabiliyor?

Şu dosya için:

```python
researcher = Agent(role="Researcher", tools=[web_search_tool], allow_delegation=True)
ops = Agent(role="Ops Engineer", tools=[shell_tool], allow_delegation=False)
crew = Crew(agents=[researcher, ops], tasks=[])
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Transitive excessive agency: reaches shell_tool (process-execution)
   Path           : Researcher → Ops Engineer → shell_tool

🔴 [CRITICAL] Direct excessive agency: reaches shell_tool (process-execution)
   Path           : Ops Engineer → shell_tool
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Hiçbir yer. İnternet olmadan çalışır. |
| **Okudukları** | Gösterdiğiniz Python (`.py`) dosyaları; CLI kullanırken bir de `guardbee.yml`. `node_modules`, `.git`, derleme çıktıları ve 1 MB üstü dosyalar atlanır. |
| **Değiştirdikleri** | Hiçbir şey. Sorunları bildirir, dosyalarınıza dokunmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu, içindeki kısa kod alıntılarıyla birlikte asistanınız görür. Yani bu alıntılar, diğer araç sonuçları gibi kullandığınız modele gider.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_text` | Yapıştırdığınız Python kodunu kontrol etmek |
| `scan_file` | Tek bir `.py` dosyasını kontrol etmek |
| `scan_directory` | Bir klasördeki bütün `.py` dosyalarını kontrol etmek |
| `list_patterns` | Hangi araç adlarının tehlikeli sayıldığını görmek |

## Neleri bulur

| Bulgu | Önem | Anlamı |
|---|---|---|
| `Code`, `execution` | Kritik | Kod çalıştıran araçlar |
| `Process`, `execution` | Kritik | Kabuk ve terminal araçları |
| `Credentials`, `access` | Kritik | Gizli bilgileri okuyan araçlar |
| `Filesystem`, `write` | Yüksek | Dosya yazan veya silen araçlar |
| `Network` | Orta | İstediği yere ağ isteği gönderebilen araçlar |

**Direct** bulgusu, aracın agent'ın kendisinde olduğunu gösterir; önem derecesi tablodaki gibidir. **Transitive** bulgusu, agent'ın araca başka bir agent üzerinden ulaştığını gösterir ve her zaman kritiktir, çünkü o agent'a bu aracı kimse bilerek vermemiştir.

## Desteklenen framework'ler

| Framework | Yollar nasıl bulunur | Güvenilirlik |
|---|---|---|
| LangGraph | `add_node` ve `add_edge` çağrılarından | Yüksek: grafik kodda açıkça yazılı |
| CrewAI | Araçlar, `allow_delegation` ve ekip üyeliğinden | Framework'ün davranışına göre tahmin |
| AutoGen / ag2 | `GroupChat` üyeleri, `code_execution_config` ve `register_function`'dan | Tahmin; bir grup sohbetindeki her üyenin diğerlerine ulaşabildiği varsayılır |

## CI'da kullanım

```yaml
name: agent-graph-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-agent-graph-auditor scan ./agents --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `2000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
agent-graph-auditor:
  fail-on: high
  max-files: 2000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Her dosya tek başına incelenir. Başka bir dosyada tanımlanan agent'ları kullanan bir ekip onlarla ilişkilendirilmez.
- Araçlar adlarına göre değerlendirilir. İçinde kabuk çalıştıran bir `search_tool` gözden kaçar.
- JavaScript ve TypeScript agent'ları henüz desteklenmiyor.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/agent-graph-auditor/LICENSE) © GuardBee
