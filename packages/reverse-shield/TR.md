# @guardbee/mcp-reverse-shield

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-reverse-shield.svg)](https://www.npmjs.com/package/@guardbee/mcp-reverse-shield)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-reverse-shield.svg)](https://www.npmjs.com/package/@guardbee/mcp-reverse-shield)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/LICENSE)

Yayımladığınız uygulamadan birinin ne kadar kaynak kod, anahtar ve iç bilgi çıkarabileceğini gösterir. Kendi derlemenize yönlendirin: web sitesi, Android veya iOS uygulaması, Electron ya da masaüstü programı, oyun. A'dan F'ye bir not ve her sorun için düzeltme alırsınız. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/reverse-shield?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=reverse-shield)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=reverse-shield)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-reverse-shield -- npx -y @guardbee/mcp-reverse-shield
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-reverse-shield": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-reverse-shield"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-reverse-shield scan ./dist
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./dist içindeki derlemeden biri neler öğrenebilir?

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🛡️  Grade F — 1 reverse-engineering exposure(s) in 2 file(s) (web, 12ms)

🔴 [CRITICAL] Source map ships the original source code (web/source-exposure)
   Where          : web/app.js.map
   Evidence       : 1 of 1 source file(s) embedded in sourcesContent e.g. ../src/pay.ts
   Fix            : Do not deploy .map files. […]
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Dosyalar için hiçbir yer. `scan_url` yalnızca adını verdiğiniz siteye bağlanır; sayfasını, script'lerini ve kaynak haritalarını okur. |
| **Okudukları** | Gösterdiğiniz derleme dosyaları. `suggest_fixes`, Vite, webpack veya Gradle gibi derleme ayarlarınızı okur. |
| **Değiştirdikleri** | Hiçbir şey; yalnızca `--update-baseline` kullanırsanız referans dosyasını yazar. `suggest_fixes` değişiklikleri gösterir, uygulamaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Dosyaları kendisi okur; jadx veya apktool gibi araçlara ihtiyaç duymaz. **Yalnızca size ait olan ya da test etme izniniz bulunan uygulama ve siteleri kontrol edin.**

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_artifact` | Bir dosyayı veya derleme klasörünü kontrol etmek |
| `scan_url` | Yayındaki bir siteyi kontrol etmek |
| `suggest_fixes` | Derleme ayarlarınız için değişiklikleri fark (diff) olarak almak |
| `list_checks` | Her kontrolü, neyi açığa çıkardığını ve nasıl düzeltileceğini görmek |

## Neleri bulur

**Web siteleri**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `sourcemap_embeds_source` | Kritik | Kaynak haritası (source map) özgün kaynak kodunuzu içeriyor |
| `sourcemap_shipped`, `sourcemap_inline`, `sourcemap_publicly_reachable`, `eval_devtool_bundle` | Yüksek | Dosya adlarınız ve yapınız okunabiliyor |
| `unminified_bundle`, `dev_build_framework` | Orta | Kod küçültülmemiş ya da geliştirme derlemesi |
| `wasm_debug_info`, `wasm_name_section` | Yüksek veya orta | WebAssembly hata ayıklama bilgisi veya fonksiyon adları içeriyor |
| `sourcemap_reference`, `internal_endpoint` | Düşük | Kodda kaynak haritasından ya da `localhost` ve test sunucuları gibi iç adreslerden söz ediliyor |

**Electron uygulamaları**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `electron_app_unpacked` | Yüksek | Uygulama kodu herkesin düzenleyebileceği sıradan bir klasör |
| `electron_fuse_run_as_node`, `electron_fuse_inspect_args` | Yüksek | Uygulama düz Node.js olarak ya da hata ayıklayıcıyla başlatılabiliyor |
| `electron_fuse_node_options`, `electron_fuse_asar_integrity_off`, `electron_fuse_load_outside_asar` | Orta | Biri uygulamaya kendi kodunu yükleyebilir veya arşivini değiştirebilir |

**Android ve iOS uygulamaları**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `apk_debuggable` | Kritik | Herkes hata ayıklayıcı bağlayıp uygulama verilerini okuyabilir |
| `apk_no_obfuscation`, `apk_js_bundle_plaintext` | Yüksek | Kod veya React Native paketi özgün adlarıyla okunabiliyor |
| `apk_unsigned`, `apk_v1_only_signature` | Yüksek veya orta | Uygulama imzasız ya da yalnızca eski imzayı kullanıyor; değiştirilmiş bir kopyayı fark etmek zor |
| `apk_allow_backup` | Orta | Uygulama verileri yedekleme yoluyla kopyalanabiliyor |
| `apk_test_only` | Düşük | Uygulama test derlemesi |
| `ios_debug_build`, `ios_dsym_shipped`, `ios_js_bundle_plaintext` | Yüksek | Bu bir hata ayıklama derlemesi ya da içinde hata ayıklama simgeleri veya okunabilir JavaScript var |
| `ios_development_profile` | Orta | Uygulama geliştirme için imzalanmış |

**Oyunlar, Flutter, React Native, Java, Python ve .NET**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `unity_il2cpp_metadata`, `unity_mono_assemblies`, `python_pyinstaller_bundle`, `java_not_obfuscated`, `flutter_not_obfuscated` | Yüksek | Sınıf ve fonksiyon adları, hatta kod ücretsiz araçlarla geri elde edilebiliyor |
| `dotnet_not_obfuscated`, `dotnet_embedded_pdb` | Yüksek | Özgün kod neredeyse tamamen geri elde edilebiliyor |
| `hermes_names_not_minified` | Orta | React Native paketindeki fonksiyon adları okunabiliyor |

**Programlar ve kütüphaneler**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `native_debug_info`, `native_debuggable_entitlement` | Yüksek | Program hata ayıklama bilgisi içeriyor ya da hata ayıklayıcıya izin veriyor |
| `native_symbols_not_stripped` | Orta | Fonksiyon adları hâlâ programın içinde |
| `native_unsigned`, `native_no_hardened_runtime`, `native_injection_entitlement` | Orta | Değiştirilmiş bir kopya çalışabilir ya da programa başka kod yüklenebilir |
| `native_no_pie`, `native_no_nx` | Orta | Bellek saldırılarına karşı temel bir koruma kapalı |
| `native_no_relro`, `native_no_stack_canary`, `native_adhoc_signed`, `native_build_path_leak` | Düşük | Daha küçük korumalar kapalı ya da derleme bilgisayarının yolları görünüyor |

**Yukarıdakilerin hepsinde anahtarlar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `bundle_secret` | Anahtara göre | Uygulamanın içinde çalışan bir anahtar veya parola var |

## Neleri kontrol edebilirsiniz

Derleme klasörleri, JavaScript, kaynak haritaları ve WebAssembly; `.apk`, `.aab`, `.ipa` ve `.app`; Electron klasörleri ve `app.asar`; `.jar`; Unity, Flutter ve PyInstaller derlemeleri; .NET, Windows, macOS ve Linux programları.

## Yalnızca yeni sorunları bildirin

```bash
npx @guardbee/mcp-reverse-shield scan ./dist --update-baseline
npx @guardbee/mcp-reverse-shield scan ./dist --baseline=.reverse-shield-baseline.json --fail-on=high
```

İlk komut bugünkü bulguları kaydeder, ikincisi yalnızca yenilerde hata verir. Her derlemede değişen dosya adları da eşleştirilir.

## Düzeltmeleri alın

```bash
npx @guardbee/mcp-reverse-shield suggest . --format=patch
```

Vite, webpack, Next.js, Angular, Create React App, Android, React Native, Electron ve .NET projeleri için değişiklikleri yazdırır. Uygulamadan önce inceleyin.

## CI'da kullanım

```yaml
name: reverse-shield
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-reverse-shield scan ./dist --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |
| `--baseline=<dosya>` | yok | Yalnızca bu dosyada olmayan bulgularda hata verir |
| `--update-baseline` | kapalı | Bugünkü bulguları dosyaya yazar |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

GitHub'da, sonuçları yükleyip özet yazan hazır action'ı da kullanabilirsiniz:

```yaml
- uses: GuardBee/guardbee-mcp/.github/actions/reverse-shield@main
  with:
    target: dist
    fail-on: high
```

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
reverse-shield:
  fail-on: high
  max-files: 5000
  baseline: .reverse-shield-baseline.json
  ignore: # findings you accept
    - bundle_secret:firebase-config.js
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Hiçbir koruma kararlı birini durdurmaz. Bu araç neleri bedavaya verdiğinizi gösterir.
- Bazı Firebase anahtarları gibi, bir anahtarın herkese açık olması gerekip gerekmediğini bilemez. Bunları `ignore` ile kabul edin.
- Karartmayı adlara bakarak değerlendirir, kodun izlenmesinin ne kadar zor olduğuna bakmaz.
- Şifrelenmiş ya da uygulama çalışırken birleştirilen anahtarları bulmaz.
- App Store'dan indirilen uygulamalar şifrelidir. Kendi dışa aktardığınız IPA'yı kontrol edin.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/reverse-shield/LICENSE) © GuardBee
