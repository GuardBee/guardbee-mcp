# @guardbee/mcp-model-scanner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-model-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-model-scanner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-model-scanner.svg)](https://www.npmjs.com/package/@guardbee/mcp-model-scanner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/LICENSE)

Bazı yapay zekâ model dosyaları, yüklendikleri anda bilgisayarınızda kod çalıştırabilir. Bu araç model dosyalarını bunun ve başka tuzakların bulunup bulunmadığını görmek için **yüklemeden** kontrol eder: diskinizdeki dosyaları ya da kullanmadan önce bütün bir Hugging Face deposunu. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/model-scanner?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=model-scanner)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=model-scanner)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-model-scanner -- npx -y @guardbee/mcp-model-scanner
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-model-scanner": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-model-scanner"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-model-scanner scan ./models
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./models içindeki model dosyalarını yüklemek güvenli mi?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Dangerous global reference: posix.system (process-execution)
   File           : evil.pkl
   Match          : STACK_GLOBAL posix.system
   Context        : byte offset 28 in pickle stream
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Yerel dosyalar için hiçbir yer. Hugging Face deposu için yalnızca `huggingface.co` ya da `HF_ENDPOINT` içindeki adres. |
| **Okudukları** | Gösterdiğiniz model dosyaları ve depo gerektiriyorsa `HF_TOKEN`. Dosyaları açıp çalıştırmaz. |
| **Değiştirdikleri** | Dosyalarınızda hiçbir şey. Hugging Face dosyaları kontrol için indirilir: 256 MB'a kadar tamamı, daha büyüklerde gerekli bölümleri. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Asistanınız raporu görür, model dosyalarını görmez.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_file` | Tek bir model dosyasını kontrol etmek |
| `scan_directory` | Bir klasördeki bütün model dosyalarını kontrol etmek |
| `scan_hf_repo` | Bir Hugging Face deposunu sabit bir commit üzerinden kontrol etmek |
| `list_patterns` | Tanıdığı tehlikeli fonksiyonları görmek |

## Neleri bulur

| Biçim | Ne arar |
|---|---|
| PyTorch, pickle, dill, joblib (`.pt`, `.pth`, `.ckpt`, `.pkl`, `.pickle`, `.bin`, `.dill`, `.joblib`, `.jbl`) | Komut veya kod çalıştıran, ağa ulaşan, dosya okuyup yazan fonksiyon çağrıları. Tanımadığı fonksiyonları incelemeniz için orta seviyede bildirir (`pickle_unknown_global`) |
| NumPy (`.npy`, `.npz`) | İçine gömülü pickle verisi; adı `.npy` yapılmış pickle dosyası dahil |
| safetensors | Kılık değiştirmiş pickle veya zip, bozuk ya da oynanmış başlık |
| Keras (`.h5`, `.hdf5`, `.keras`) | Yüklenirken çalışan kod taşıyan Lambda katmanları |
| GGUF | Kod çalıştırabilen sohbet şablonları (`gguf_chat_template_ssti`), modele verilen gizli talimatlar ve dosyayla uyuşmayan boyutlar |
| TensorFlow (`.pb`, `.pbtxt`, `.tflite`) | Dosya okuyan veya yazan, Python çalıştıran ya da dışarı veri gönderen işlemler |
| ONNX | Model klasörünün dışındaki dosyalara başvurular |

## Bir Hugging Face deposunu kontrol edin

```bash
npx @guardbee/mcp-model-scanner scan hf://openai-community/gpt2@607a30d783dfa663caf39e06633721c8d4cfcd7e
```

Dal, etiket veya commit verebilirsiniz. Dal önce bir commit'e çözülür ve rapor bu commit'i yazar; böylece tam olarak hangi sürümün kontrol edildiğini bilirsiniz.

## CI'da kullanım

```yaml
name: model-scanner
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-model-scanner scan ./models --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `2000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
model-scanner:
  fail-on: high
  max-files: 2000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Temiz bir rapor, modelin güvenli olduğunun kanıtı değildir. Seçme şansınız varsa kod içeremeyen `safetensors` dosyalarını tercih edin.
- Dosyayı kontrol eder; zararlı veya yönlendirilmiş yanıtlar gibi modelin davranışını kontrol etmez.
- Düz pickle dosyalarının ilk 10 MB'ı kontrol edilir; bir dosyanın yalnızca bir bölümü okunduysa rapor bunu yazar.
- ONNX ve HDF5 için bilinen kalıpları arar, yapının tamamını okumaz.
- bz2, xz, lzma veya lz4 ile sıkıştırılmış joblib dosyaları ile GGUF sürüm 1 kontrol edilmedi olarak bildirilir.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/model-scanner/LICENSE) © GuardBee
