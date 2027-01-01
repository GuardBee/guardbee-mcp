# GuardBee MCP

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm](https://img.shields.io/npm/v/@guardbee/mcp-security-proxy.svg?label=mcp-security-proxy)](https://www.npmjs.com/package/@guardbee/mcp-security-proxy)
[![CI](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/GuardBee/guardbee-mcp/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/GuardBee/guardbee-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/GuardBee/guardbee-mcp)
[![Socket](https://socket.dev/api/badge/npm/package/@guardbee/mcp-security-proxy)](https://socket.dev/npm/package/@guardbee/mcp-security-proxy)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![GuardBee/guardbee-mcp MCP server](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GuardBee/guardbee-mcp)

**Bilgisayarınızdaki MCP sunucuları güvenli mi? Tek komutla öğrenin:**

```bash
npx -y @guardbee/mcp-config-auditor discover
```

MCP (Model Context Protocol), Claude ve Cursor gibi uygulamaların dosyalara, veritabanlarına ve başka araçlara bağlanma yoludur. Eklediğiniz her sunucu verilerinizi okuyabilir veya sizin adınıza işlem yapabilir; hangilerini kurduğunuzu unutmak da kolaydır.

![Komut üç MCP sunucusunu listeliyor; adı bilinen bir pakete çok benzeyen bir paketi, bütün araçları sormadan çalışan bir sunucuyu ve şifresiz, girişsiz bir uzak sunucuyu bildiriyor](docs/check.gif)

<sub>[Uydurma bir kurulumla](examples/check) kaydedildi. Sizin sonucunuz farklı olur.</sub>

Komut, aralarında Claude, Cursor, VS Code ve Codex'in de bulunduğu 15 yapay zekâ uygulamasının ayarlarına bakar. Şunları bildirir:

- adı, bilinen bir paketten tek harf farklı olan paketler
- bütün araçları size sormadan çalışan sunucular
- ayarların içine yazılmış parola ve token'lar
- şifreleme veya giriş kullanmayan uzak sunucular
- sürümü sabitlenmemiş, yani siz fark etmeden değişebilecek paketler

Hiçbir sunucuyu başlatmaz, hiçbir şeyi değiştirmez ve GuardBee'ye hiçbir şey göndermez. Önce kritik (critical) ve yüksek (high) bulgulara bakın. "Allowlist" ile ilgili orta ve düşük notlar, onaylı sunucu listesi tutan şirketler içindir. Rapor İngilizcedir.

## Bir şey mi çıktı? Koruyun

[security-proxy](packages/security-proxy/TR.md), yapay zekâ uygulamanız ile MCP sunucularının arasında durur. Kişisel verileri ve parolaları yapay zekâ görmeden gizler, gizli talimatları engeller ve kayıt tutar.

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # veya cursor, vscode, windsurf, …
```

Bu komut MCP sunucularınızı GuardBee'nin arkasına alır, önce ayarlarınızı yedekler. Ardından uygulamayı yeniden başlatın. Değişiklikleri yapmadan görmek için `--dry-run` ekleyin; `--undo` onları geri alır.

![Bir agent, CRM'e GuardBee üzerinden erişiyor: kişisel veriler maskeleniyor, gizli talimat engelleniyor, güvenilmeyen ve hassas içerik okunduktan sonra dışarı veri gönderimi reddediliyor](docs/demo.gif)

## Diğer hızlı kontroller

```bash
npx -y @guardbee/mcp-secret-scanner scan . --history      # sızmış anahtar ve parolalar, Git geçmişi dahil
npx -y @guardbee/mcp-owasp-scan scan . --fail-on=high     # yazdığınız bir MCP sunucusu, OWASP MCP Top 10'a göre
npx -y @guardbee/mcp-claude-usage-guard dashboard         # Claude limitinizin nereye gittiği
```

Kontrolleri asistanınıza da verebilir, sonra sadece isteyebilirsiniz:

```bash
claude mcp add guardbee-security-suite -- npx -y @guardbee/security-suite serve
```

Container, Helm, IDE'ler, kodlama agent'ı hook'ları ve CI için: [INSTALL.md](INSTALL.md) (İngilizce).

## Gizlilik

- **Telemetri yok.** Paketler GuardBee'ye hiçbir kullanım verisi göndermez.
- **Hesap gerekmez**; yalnızca GuardBee hesabınızla çalışan üç paket ister.
- GuardBee paketlerinde **kurulum script'i yok**. İsteğe bağlı yerel modellerin kullandığı `onnxruntime-node` paketinde bir tane var.
- Her paketin sayfasında nereye bağlandığı, neyi okuduğu ve neyi değiştirdiği yazar.

## Tüm paketler

Ücretsiz ve açık kaynaklı. Her biri tek başına çalışır.

<details>
<summary><b>Listenin tamamını göster</b></summary>

### Çalışan yapay zekâyı koruyun

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [security-proxy](packages/security-proxy/TR.md) | Yapay zekâ uygulamanız ile MCP sunucularının arasında durur: kişisel verileri gizler, saldırıları engeller, kayıt tutar |
| [db-gateway](packages/db-gateway/TR.md) | Yapay zekânın, içindeki her şeyi görmeden veritabanınızla çalışmasını sağlar |
| [injection-model](packages/injection-model/TR.md) | Yapay zekâya yönelik saldırıları tanıyan küçük bir yerel model ([tarayıcınızda deneyin](https://huggingface.co/spaces/Guardbee/prompt-injection-demo)) |
| [ner](packages/ner/TR.md) | Türkçe metinlerdeki adları bulur; böylece maskelenebilirler |

### Birçok şeyi birden kontrol edin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [security-suite](packages/security-suite/TR.md) | 31 kontrol tek kurulumda |
| [owasp-scan](packages/owasp-scan/TR.md) | Bir MCP sunucusunu OWASP MCP Top 10'a göre |

### Kodunuzu kontrol edin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [secret-scanner](packages/secret-scanner/TR.md) | Dosyalarda ve Git geçmişinde anahtar ve parolalar |
| [ai-code-scanner](packages/ai-code-scanner/TR.md) | Kodda yapay zekânın güvensiz kullanımı |
| [agent-graph-auditor](packages/agent-graph-auditor/TR.md) | Hangi agent'ın hangi tehlikeli araca ulaşabildiği |
| [a2a-auditor](packages/a2a-auditor/TR.md) | Agent2Agent (A2A) agent'ları |
| [memory-poisoning-scanner](packages/memory-poisoning-scanner/TR.md) | Yabancıların zehirleyebileceği agent hafızası |
| [unbounded-consumption-auditor](packages/unbounded-consumption-auditor/TR.md) | Yüksek yapay zekâ faturasına yol açabilecek kod |
| [reverse-shield](packages/reverse-shield/TR.md) | Yayımladığınız uygulamanın neleri ele verdiği |

### Yazdığınız MCP sunucularını kontrol edin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [mcp-server-auditor](packages/mcp-server-auditor/TR.md) | MCP sunucusundaki güvensiz kod |
| [tool-poisoning-scanner](packages/tool-poisoning-scanner/TR.md) | Dürüst olmayan araç açıklamaları |
| [oauth-auditor](packages/oauth-auditor/TR.md) | MCP sunucusunda giriş ve token hataları |
| [audit-gap-auditor](packages/audit-gap-auditor/TR.md) | MCP sunucusunda eksik veya güvensiz kayıtlar |
| [context-oversharing-auditor](packages/context-oversharing-auditor/TR.md) | Fazla bilgi veren araçlar |
| [elicitation-auditor](packages/elicitation-auditor/TR.md) | Kullanıcıdan güvensiz biçimde bilgi isteme |

### Kurduklarınızı kontrol edin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [mcp-config-auditor](packages/mcp-config-auditor/TR.md) | MCP sunucularınızın nasıl ayarlandığı |
| [rug-pull-detector](packages/rug-pull-detector/TR.md) | Onaydan sonra değişen MCP sunucuları |
| [toxic-flow-auditor](packages/toxic-flow-auditor/TR.md) | Birleştirilip veri çalabilecek araçlar |
| [dependency-auditor](packages/dependency-auditor/TR.md) | Bilinen güvenlik açığı olan paketler |
| [slopsquat-scanner](packages/slopsquat-scanner/TR.md) | Var olmayan paket adları |
| [model-scanner](packages/model-scanner/TR.md) | Kod çalıştırabilen yapay zekâ model dosyaları |

### Belgeleri ve prompt'ları kontrol edin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [prompt-injection-scanner](packages/prompt-injection-scanner/TR.md) | Belgelerde ve web sayfalarında gizli talimatlar |
| [prompt-leak-scanner](packages/prompt-leak-scanner/TR.md) | Prompt'lardaki anahtarlar ve kişisel veriler |
| [document-scanner](packages/document-scanner/TR.md) | PDF ve görsellerdeki kişisel veriler |
| [threat-rules](packages/threat-rules/TR.md) | Metni, yapay zekâ agent'larına yönelik bilinen saldırılarla |

### Web sitelerini, alan adlarını ve sunucuları kontrol edin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [ssl-inspector](packages/ssl-inspector/TR.md) | TLS sertifikaları ve ayarları |
| [dns-intelligence](packages/dns-intelligence/TR.md) | DNS ve e-posta ayarları |
| [vector-store-scanner](packages/vector-store-scanner/TR.md) | Parolasız açık vektör veritabanları |
| [llm-redteam](packages/llm-redteam/TR.md) | Bir sohbet botunun kandırılıp kandırılamayacağı |

### GuardBee hesabınızı kullanın

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [vulnerability-scanner](packages/vulnerability-scanner/TR.md) | Web siteniz, GuardBee taramasıyla |
| [compliance-checker](packages/compliance-checker/TR.md) | KVKK, GDPR ve CCPA |
| [security-engineer](packages/security-engineer/TR.md) | GuardBee bulgularının düzeltmeleri |

### Claude kullanımınızı izleyin

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [claude-usage-guard](packages/claude-usage-guard/TR.md) | Claude limitinizin nereye gittiği ve onu başka bir şeyin kullanıp kullanmadığı |
| [token-optimizer](packages/token-optimizer/TR.md) | Claude Code'un neden çok token kullandığı ve nasıl azaltılacağı |

### Geliştiriciler için

| Paket | Ne yapar veya neyi kontrol eder |
|---|---|
| [guard-core](packages/guard-core/TR.md) | Algılama kuralları, kütüphane olarak |
| [telemetry](packages/telemetry/TR.md) | Artık hiçbir paket kullanmıyor |

</details>

Neyin hangi sistem, dil ve bağlantı türüyle çalıştığı [kapsam tablosunda](docs/capability-matrix.md) (İngilizce).

## Ne kadar iyi çalışıyor

Test verilerimizi ve sonuçlarımızı, başka araçların daha iyi olduğu yerler dahil yayımlıyoruz.

| Test | Ne ölçüldü | Sonuç |
|---|---|---|
| [Türkçe kişisel veriler](packages/pii-bench) | Kimlik, kart ve telefon numaraları, IBAN, e-posta ve diğerleri | Hepsini bulur; temiz belgelerin %8,1'inde yanlış alarm verir |
| [Adlar](packages/pii-bench) | İsteğe bağlı modelle, zor Türkçe adlar | F1 puanı 100 üzerinden 97,1 |
| [Gizli talimatlar](packages/injection-bench) | Yerleşik kuralların yakaladığı saldırılar | Türkçede %17, İngilizcede %12; yanlış alarm yok |
| [Gizli talimatlar](packages/injection-bench) | İsteğe bağlı [yerel modelle](packages/injection-model/TR.md) | Türkçede %88, İngilizcede %86; en çok %1 yanlış alarm ([neyi kaçırıyor?](https://guardbee.ai/tr/blog/turkce-prompt-injection-testi?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=main)) |
| [MCP'ye yönelik saldırılar](packages/mcp-bench) | Kuralların yakaladığı dürüst olmayan araç açıklamaları | %33. `mcp-guardian` %47'sini yakalar ama daha çok yanlış alarm verir |
| [Hız](packages/gateway-bench) | Gateway'in küçük bir çağrıya eklediği süre | Apple M1 Max'te yaklaşık 0,4 ms |

Bu testleri kendimiz hazırladık ve bazıları küçük; bir söz değil, karşılaştırma olarak değerlendirin. Her sayfada sınırları açıklanır (İngilizce).

Resmi MCP Registry'deki sunucular için bir [güvenlik notu listesi](https://guardbee.github.io/guardbee-mcp/) de var.

## Daha fazlası

- guardbee.ai'de [her paketin rehberi](https://guardbee.ai/tr/mcp-servers?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=repo)
- [30.282 MCP sunucu paketinde ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=repo) ve tarayıcımız ne sıklıkla yanıldı
- [Örnekler](examples): hazır ayarlar, istemci ayarları ve CI dosyaları. Yukarıdaki proxy demosunu [examples/demo](examples/demo), ilk kontrolü [examples/check](examples/check) çalıştırır.
- [Proxy belgeleri](docs/proxy/tr) ve bir MCP sunucusu değişince haber veren [kilit dosyası](docs/lockfile.md) (İngilizce)
- Proje için [CHANGELOG.md](CHANGELOG.md), ayrıca her paketin kendi `CHANGELOG.md` dosyası

## Yardım

[Discussions](https://github.com/GuardBee/guardbee-mcp/discussions) üzerinden sorun veya [issue açın](https://github.com/GuardBee/guardbee-mcp/issues). Güvenlik sorunlarını [SECURITY.md](SECURITY.md) dosyasındaki gibi özel olarak bildirin.

## Geliştirme

```bash
pnpm install
pnpm build
pnpm test
```

Paketler `packages/` klasöründedir; pnpm workspaces ve Turborepo kullanılır. Paket değiştiren pull request'e bir changeset ekleyin (`pnpm changeset`); sürüm pull request'i birleştirilince yayın otomatik yapılır. Ayrıntılar: [CONTRIBUTING.md](CONTRIBUTING.md).

1.0 ve üstü paketler [anlamsal sürümlemeye](https://semver.org) uyar: komutlar, araç adları, ayarlar ve dışa açılan fonksiyonlar yalnızca yeni ana sürümde bozulur. Yeni kontroller ara sürümlerde gelebilir; bir tarama öncekinden fazla bulgu verebilir. 0.x paketler ara sürümlerde değişebilir.

Sunucular MCP'nin 2026-07-28 ve 2025-11-25 sürümlerini destekler.

## Lisans

[MIT](LICENSE)
