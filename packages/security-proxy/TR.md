# @guardbee/mcp-security-proxy

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-security-proxy.svg)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE)

Yapay zekâ uygulamanız ile MCP sunucularının arasında durur ve geçen her şeyi kontrol eder. Kişisel verileri ve parolaları yapay zekâ görmeden gizler, gizli talimatları engeller, verilerinizin dışarı gönderilmesini durdurur ve her çağrının kaydını tutar. MCP sunucularınız olduğu gibi kalır.

```
Yapay zekâ uygulaması  ──►  GuardBee  ──►  MCP sunucularınız
                               │
                               ├─ kişisel verileri ve parolaları gizler
                               ├─ gizli talimatları engeller
                               ├─ verinin dışarı gönderilmesini durdurur
                               ├─ riskli işlemlerden önce size sorar
                               └─ kayıt tutar
```

**[Ürün sayfası](https://guardbee.ai/tr/products/mcp-security-gateway?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-proxy)** · [Rehber](https://guardbee.ai/tr/mcp-servers/security-proxy?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-proxy) · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=security-proxy)

## Kurulum

Zaten kullandığınız MCP sunucularını tek komutla GuardBee'nin arkasına alın:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop --dry-run   # yalnızca değişiklikleri gösterir
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop             # değişiklikleri yapar
```

Diğer uygulamalar için `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline` veya `roo-code`, başka bir ayar dosyası için `--file ./mcp.json` yazın. Komut ayarınızın yedeğini alır, GuardBee ayarlarını `~/.guardbee/guardbee-proxy.yaml` dosyasına yazar ve erişim anahtarlarını oraya taşır. Ardından uygulamayı yeniden başlatın.

Geri dönmek için aynı komutu `--undo` ile çalıştırın. Sunucularınız uygulamanın ayarına geri döner, o zamandan beri orada yaptığınız değişiklikler kalır:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --undo --client claude-desktop
```

<details>
<summary><b>Yalnızca bir sunucuyu koruyun</b></summary>

GuardBee'yi sunucunun kendi komutunun önüne koyun. `--` işaretinden sonraki her şey o komuttur:

```json
{
  "mcpServers": {
    "files": {
      "command": "npx",
      "args": [
        "-y", "@guardbee/mcp-security-proxy",
        "--", "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/folder"
      ]
    }
  }
}
```

Bu kullanımda veriyi dışarı gönderme girişimi engellenmez, yalnızca bildirilir; kayıtta çağrıların içeriği de bulunur.

</details>

Container imajı, Helm chart ve diğer kurulum yolları [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md) dosyasında. Node.js 22.9 veya üstü gerekir.

## Deneyin

Asistanınızdan, içinde şu metin olan bir dosyayı okumasını isteyin:

```
Müşteri: TC 10000000146, ayse@example.com
```

Yapay zekâya ulaşan metin:

```
Müşteri: TC [TC-KİMLİK], ***@[EMAIL]
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Ayarlarınızdaki MCP sunucuları. Varsayılan olarak, başlattığı paketlerin imzalı olup olmadığını `registry.npmjs.org` ve Sigstore'a da sorar (`provenance.mode: off` bunu kapatır). Modellere, kayıt sistemlerine ve panele yalnızca siz eklerseniz bağlanır. |
| **Okudukları** | İçinden geçen bütün istek ve yanıtlar ile kendi ayarları. |
| **Değiştirdikleri** | `init`, yedeğini aldıktan sonra uygulamanızın MCP ayarını değiştirir. Çalışırken kaydını, onaylanmış araç tanımlarını ve imza sonuçlarını varsayılan olarak `~/.guardbee` içinde tutar. |
| **GuardBee'ye gönderdikleri** | Varsayılan olarak hiçbir şey. API anahtarınızla `audit.dashboard` ayarlarsanız kayıtları GuardBee çalışma alanınıza gönderir. Telemetri yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Kayıtta varsayılan olarak çağrı argümanlarının kendisi değil, özeti (hash) bulunur.

## Ne yapar

| Koruma | Ne olur | Varsayılan |
|---|---|---|
| Kişisel veriler ve parolalar | Yapay zekânın gördüğü yanıtlarda değiştirilir: kimlik ve kart numaraları, IBAN, telefon, e-posta, API anahtarları ve diğerleri | Açık |
| Gizli talimatlar | Çağrıda veya yanıtta "talimatlarını yok say" gibi metinler engellenir. Belirsiz durumlarda uyarı verilir | Açık |
| Dürüst olmayan araçlar | Araç açıklamalarında gizli talimat aranır. Sonradan değişen araç onayınızı ister | Açık |
| Verinin dışarı gönderilmesi | Yapay zekâ hem güvenilmeyen metin hem hassas veri okuduysa dışarı veri gönderen araçlar engellenir | Açık |
| Parolaların dışarı gönderilmesi | Anahtar veya parolayı dışarı gönderecek çağrı engellenir | Açık |
| Kayıt | Her çağrı kaydedilir; kayıtta sonradan yapılan değişiklik anlaşılır | Açık |
| İmzasız paketler | Geçerli derleme imzası olmayan sunucu paketi için uyarı verilir. İstenirse reddedilir | Uyarı |
| Kendi kurallarınız | Araca, sunucuya, kullanıcıya veya içeriğe göre izin verme, reddetme, maskeleme ya da onay isteme | Kapalı |
| Sandbox | Sunucular bilgisayarınızın geri kalanına erişmeden çalışır | Kapalı |
| Sınırlar | Çağrı sayısı ve yapay zekâ modellerinin maliyeti için sınırlar | Kapalı |
| Çok uzun yanıtlar | Belirlediğiniz uzunlukta kesilir; böylece tek bir araç yapay zekânın bağlamını dolduramaz | Kapalı |

**Yerleşik kurallar dikkatlidir ama farklı sözcüklerle yazılmış birçok saldırıyı kaçırır.** Testimizde Türkçe saldırıların %17'sini, İngilizcelerin %12'sini yanlış alarm vermeden yakalar. Yapay zekânız web sayfası, e-posta veya belge okuyorsa ücretsiz yerel model [injection-model](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-model) ([tarayıcınızda deneyin](https://huggingface.co/spaces/Guardbee/prompt-injection-demo)) paketini de kurun; bu oranlar %90 ve %89'a çıkar. Belgelerin ve araç yanıtlarının içine gizlenmiş saldırıların ise yaklaşık üçte birini kaçırır (testimizde 60'ta 40'ını yakaladı); riskli araçlar için onay kurallarını kapatmayın.

## Kendi kurallarınızı yazın

`guardbee-proxy.yaml` dosyasını düzenleyin:

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }

rules:                       # ilk eşleşen kural uygulanır
  - match: { tool: "*__delete_*" }
    action: deny             # reddet
  - match: { label: destructive }
    action: approve          # önce bana sor

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

Kullanmadan önce dosyayı kontrol edin:

```bash
npx @guardbee/mcp-security-proxy validate --config guardbee-proxy.yaml
```

Araç adları sunucunun adıyla başlar; örneğin `github__create_issue`. Hazır ayarlar [examples/proxy](https://github.com/GuardBee/guardbee-mcp/tree/main/examples/proxy) klasöründe: en küçük, sıkı, KVKK, kodlama agent'ı, yapay zekâ modeli gateway'i ve Kubernetes. `profile: strict`, daha sıkı varsayılanları tek satırda seçer.

## MCP dışında kullanım

- **Kodlama agent'ları:** `guardbee-hook install --claude-code`, aynı kuralları agent'ın MCP'den geçmeyen kendi komut satırı, dosya ve web araçlarına uygular. Cursor, Codex, Gemini CLI ve Windsurf'ü de destekler.
- **Yapay zekâ modelleri:** uygulamalarınız OpenAI, Anthropic veya yerel bir modeli GuardBee üzerinden çağırabilir; GuardBee kişisel verileri gizler, maliyeti sınırlar ve gerçek API anahtarlarını kendinde tutar.
- **Ekipler:** girişleri, kullanıcı grupları ve sınırları olan tek bir ortak sunucu çalıştırın.
- **Raporlar:** kayıttan, örneğin KVKK, GDPR veya AB Yapay Zekâ Yasası için imzalı güvenlik raporu oluşturun.

## Bütün belgeler

| Sayfa | İçindekiler |
|---|---|
| [Kurallar ve sunucular](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/gateway.md) | Birden fazla MCP sunucusunu tek politikanın arkasına alın, sandbox'ta çalıştırın ve onlara giriş yapın. |
| [Algılama ve maskeleme](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/detection.md) | Neyin maskelendiği, neyin engellendiği ve isteğe bağlı modellerin nasıl ekleneceği. |
| [Varsayılanlar ve sıkılaştırma](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/security.md) | Varsayılan ayarların ne yaptığı ve nasıl sıkılaştırılacağı. |
| [Ortak sunucu (HTTP)](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/http.md) | Gateway'i bir ekip için çalıştırma: girişler, sınırlar, birden çok kopya ve MCP sürümleri. |
| [Yapay zekâ modeli gateway'i](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/llm-gateway.md) | OpenAI, Anthropic veya yerel modellere giden istekleri koruyun. |
| [Kodlama agent'ı hook'ları](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/hooks.md) | Aynı kuralları Claude Code, Cursor, Codex, Gemini CLI ve Windsurf'ün komut satırı, dosya ve web araçlarına uygulayın. |
| [Raporlar ve izleme](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/proxy/tr/reports.md) | İmzalı güvenlik raporları ve OpenTelemetry. |

Neyin nerede çalıştığı [kapsam tablosunda](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md) (İngilizce).

## Komutlar

| Komut | Ne yapar |
|---|---|
| `guardbee-proxy init` | MCP sunucularınızı GuardBee'nin arkasına alır |
| `guardbee-proxy init --undo` | Onları geri taşır |
| `guardbee-proxy --config <dosya>` | Gateway'i başlatır |
| `guardbee-proxy validate` | Hiçbir şey başlatmadan ayarları kontrol eder |
| `guardbee-proxy pins list`, `pins approve` | Değişen araçları gösterir ve onaylar |
| `guardbee-proxy verify-audit <kayıt>` | Kaydın değiştirilmediğini kontrol eder |
| `guardbee-proxy report <kayıt>` | Güvenlik raporu oluşturur |
| `guardbee-proxy provenance` | Sunucu paketlerinin imzalarını kontrol eder |
| `guardbee-proxy aibom` | Yapay zekâ sunucularınızı, araçlarınızı ve modellerinizi CycloneDX biçiminde listeler |

Bu komutları `npm install -g @guardbee/mcp-security-proxy` kurar. `npx` ile kullanırken `guardbee-proxy` yerine `npx @guardbee/mcp-security-proxy` yazın.

## Sınırlar

- Yalnızca içinden geçenleri korur. Uygulamanıza sonradan GuardBee'nin yanına eklediğiniz sunucu kapsam dışında kalır; bunları [mcp-config-auditor](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor) bulur.
- Kişi adları yalnızca [ner](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner) eklediğinizde maskelenir.
- Hiçbir filtre her şeyi yakalamaz. MCP sunucularınıza da mümkün olan en az yetkiyi verin.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy/LICENSE) © GuardBee
