# @guardbee/mcp-ai-code-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-ai-code-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-ai-code-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-ai-code-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-ai-code-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/LICENSE)

LLM çağıran koddaki yaygın güvenlik hatalarını bulur: modelin yanıtını kod olarak çalıştırmak, AI anahtarını tarayıcıya göndermek, prompt'a kişisel veri koymak ya da bir agent'a kabuk erişimi vermek. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/ai-code-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ai-code-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ai-code-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-ai-code-scanner -- npx -y @guardbee/mcp-ai-code-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-ai-code-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-ai-code-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-ai-code-scanner scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içinde AI modellerinin güvensiz kullanıldığı yerleri tara.

Şu dosya için:

```ts
const completion = await openai.chat.completions.create({ model, messages });
eval(completion.choices[0].message.content);
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] LLM output passed to eval()/Function() (output-handling)
   File           : chat.ts:2:1
   Match          : eval(completion.choices[0].message.content
   Recommendation : Executing model output as code lets a prompt injection become arbitrary code execution. Never eval() a completion; parse it as data with strict validation.
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Hiçbir yer. İnternet olmadan çalışır. |
| **Okudukları** | Gösterdiğiniz metin, dosya ve klasörler, `.guardbee/rules/` içindeki kendi kurallarınız ve CLI kullanırken `guardbee.yml`. `node_modules`, `.git`, derleme çıktıları, ikili dosyalar ve 1 MB üstü dosyalar atlanır. |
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

**Tarayıcıya sızan API anahtarları**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `openai_dangerously_allow_browser` | Kritik | `dangerouslyAllowBrowser` açık; OpenAI anahtarınız her ziyaretçiye ulaşıyor |
| `client_bundled_ai_api_key` | Kritik | AI anahtarı `NEXT_PUBLIC_`, `VITE_` veya `REACT_APP_` değişkeninde; bunlar tarayıcı paketine girer |

**Model çıktısına güvenmek**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `eval_llm_output` | Kritik | Modelin yanıtı kod olarak çalıştırılıyor |
| `exec_llm_output` | Kritik | Modelin yanıtı bir kabuk komutuna veriliyor |
| `llm_output_dangerously_set_inner_html` | Yüksek | Modelin yanıtı ham HTML olarak gösteriliyor; script enjeksiyonuna (XSS) açık |
| `llm_json_no_validation` | Orta | Modelin JSON'u ayrıştırılıyor ama bir şemayla doğrulanmıyor |

**Fazla yetkili agent'lar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `excessive_agency_tool_name` | Yüksek | Bir agent aracı kabuk komutu ya da istenen kodu çalıştırabiliyor |
| `unbounded_agent_loop` | Orta | Agent döngüsünde görünür bir sınır yok, maliyet kontrolsüz artabilir |

**Prompt'lar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `pii_field_in_llm_prompt` | Yüksek | E-posta, kimlik numarası, kart numarası gibi bir alan doğrudan prompt'a giriyor |
| `unsanitized_input_in_system_prompt` | Orta | Kullanıcı girdisi sistem prompt'una karışıyor |

## Kendi kurallarınızı ekleyin

Hassas veri taşıyan alan adları her projede farklıdır. `.guardbee/rules/` klasörüne JSON dosyaları koyun; hem CLI'da hem MCP sunucusunda yerleşik kontrollerle birlikte çalışırlar:

```json
{
  "id": "kvkk_musteri_tc_no",
  "name": "musteriTcNo interpolated into a prompt",
  "category": "data-privacy",
  "pattern": "musteriTcNo",
  "flags": "gi",
  "severity": "high",
  "recommendation": "Mask the national ID before it enters the prompt."
}
```

Bir dosyada tek kural ya da kural listesi olabilir. `category` şunlardan biridir: `client-exposure`, `output-handling`, `excessive-agency`, `data-privacy`, `prompt-injection`, `cost-control`. `pattern` bir JavaScript düzenli ifadesidir. Geçersiz olan ya da var olan bir kimliği yeniden kullanan kural atlanır ve stderr'e bir mesaj yazılır. Kuralları başka yerde tutmak için `guardbee.yml` içinde `rules-dir` ayarını kullanın.

## CI'da kullanım

```yaml
name: ai-code-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-ai-code-scanner scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
ai-code-scanner:
  fail-on: high
  max-files: 5000
  rules-dir: .guardbee/rules
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Genel olarak sızmış gizli bilgi aramaz. Bunun için [secret-scanner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/secret-scanner) kullanın.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ai-code-scanner/LICENSE) © GuardBee
