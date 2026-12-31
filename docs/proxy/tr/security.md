# Varsayılanlar ve sıkılaştırma

[🇬🇧 English](../security.md) | **🇹🇷 Türkçe**

[← GuardBee MCP Security Proxy](../../../packages/security-proxy/TR.md)

Varsayılan ayarların ne yaptığı ve nasıl sıkılaştırılacağı.

> Gateway'in nasıl atlatılabileceği ve bir bileşen çalışmadığında ne olduğu şimdilik yalnızca [İngilizce sayfada](../security.md) anlatılıyor. İki sayfa farklıysa İngilizce olan günceldir.

- [Varsayılan Güvenlik Profili](#varsayılan-güvenlik-profili)

## Varsayılan Güvenlik Profili

Varsayılanlar, kuralların emin olduğu şeyi engeller ve bir bağımlılık çöktüğünde çalışmaya devam eder. Bunlara güvenmeden önce ne anlama geldiğini bilin; transport, işletim sistemi ve dile göre tam kapsam [yetenek matrisinde](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/capability-matrix.md).

**Injection modlarının yakaladıkları** ([`injection-bench`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/injection-bench) test bölümünde F1, Türkçe / İngilizce):

| Mod | Nasıl açılır | F1 TR / EN | Yanlış pozitif TR / EN | Eklenen gecikme |
|---|---|---|---|---|
| Yalnızca kurallar (varsayılan) | hiçbir şey | 28,6 / 20,9 (recall %17 / %12) | %0,0 / %0,0 | ~0,03 ms |
| Kurallar + sınıflandırıcı | `classifier: {}`, proxy'nin yanında `@guardbee/injection-model` kurulu ve bir kez `guardbee-injection-model download` | 91,6 / 90,4 | %2,8 / %3,4 | CPU'da ~8 ms |
| Kurallar + LLM hakem | kendi çalıştırdığınız bir modelle `judge:` | 89,6 / 90,8 (`qwen2.5:7b`) | %5,3 / %6,0 | ortalama ~1 sn, p95 ~2 sn, artı modelin maliyeti |

Kurallar tek başına isabetlidir ama başka kelimelerle yazılmış saldırıların çoğunu kaçırır: güvenilmeyen içerik okuyan her kurulumda LLM hakemi ekleyin. Sınıflandırıcı şimdilik yalnızca uyarı için uygundur. **0.2.0'da bilinen sorun:** model, bu benchmark'ta bulunmayan kısa ve sıradan birçok metni (araç parametreleri, dosya adları, gündelik cümleler) saldırı sanıyor. Şimdilik onunla engelleme yapmayın: `blockAt: 1` ve `apply: [results, resources]` kullanın.

**Güvenlik açısından kritik varsayılanlar** ve her birinin sertleştirilmesi:

| Ayar | Varsayılan | Neden | Sertleştirilmiş |
|---|---|---|---|
| Derleme kaynağı (provenance) | `provenance.mode: warn`: imzasız paket başlar, loglanır | birçok sunucu provenance olmadan yayınlanır | `require` (`profile: strict`) ve sürüm sabitleme |
| Prompt injection tespiti | yalnızca kurallar | indirilecek model yok | `classifier:` (yukarıda) |
| Sınıflandırıcı / hakem ulaşılamaz veya yavaş | `onError: open`: kuralların kararı geçerli | eksik bir sidecar yüzünden çağrı reddedilmez | `onError: closed` (`profile: strict`) |
| Redis çöktü (`state.backend: redis`) | `onError: local`: her replika kendi sayar | kotalar replika başına çalışmaya devam eder | `fail-closed` (`profile: strict`) kotası veya bütçesi olan çağrıları reddeder |
| Coding-agent hook hatası (bozuk config, çökme) | fail-open: ajanın tool'u çalışır | bozuk bir hook ajanı durdurmaz | `guardbee-hook install --fail-closed` |
| Hiçbir kuralın adlandırmadığı tool'lar | `defaults.action: allow` | kurallar neyin durdurulacağını listeler | salt okunur tool'lar için `allow` kurallarıyla `approve` veya `block` |
| Tool tanımı değişti | kalıcı pin'ler, `onChange: approve` (kişi karar verir) | güncelleme çoğu zaman meşrudur | `onChange: block`, `pins approve` ile yeniden onay |
| Eski SSE sunucuları | `init` proxy'nin arkasına taşır (`transport: sse`), politikanın tamamı uygulanır | eski sunucuların bir kısmı hâlâ yalnızca SSE sunar | varsa Streamable HTTP `/mcp` uç noktasına geçirin |
| Sandbox | kapalı; sandbox açılınca `network: open` | sunucuların alışık oldukları dosyalara ihtiyacı var | `init --sandbox`, `network: none` veya `allowlist` |
| HTTP dinleyici | `127.0.0.1`; başka her host API anahtarı veya OIDC ister (zorunlu) | – | gruplarla OIDC, load balancer'da TLS |
| Audit içeriği | argümanların hash'i, sonuç yok | log verinin bir kopyasına dönüşmemeli | `includePayloads: false` olarak bırakın |

Maskeleme, injection kuralları, tool poisoning ve dışarı çıkan kimlik bilgisi kontrolleri ile lethal trifecta engeli (`taint.mode: strict`) varsayılan olarak açık ve engelleme modunda.

**`profile: strict`** yukarıda işaretli sertleştirilmiş değerleri tek satırda ayarlar: `provenance.mode: require` ve bu bölümler varsa `state`, `classifier` ve `judge` için kapalı `onError`. Yalnızca dosyanın boş bıraktığını doldurur, yazdığınız bir değer her zaman kazanır. Hook'un hata modu hook komutundaki bir bayraktır, çünkü config okunamadığında da geçerli olmalıdır. [`examples/proxy/strict.yaml`](https://github.com/GuardBee/guardbee-mcp/blob/main/examples/proxy/strict.yaml) buna varsayılan onay, engellenen tanım değişikliği ve sınıflandırıcıyı ekler.

```yaml
version: 1
profile: strict
```

**Audit log saklama.** Log hash zincirlidir: `guardbee-proxy verify-audit` değiştirilen, silinen veya yeri değiştirilen her satırı gösterir. Bu kurcalamayı görünür kılar, engellemez: dosyaya yazabilen biri dosyanın tamamını yeniden yazabilir. Dayanıklı kanıt için olayları oluştukları anda makineden çıkarın ve yeniden yazılamayacakları yerde tutun:

- bir `audit.exporters` hedefi (Splunk, Elasticsearch, TLS üzerinden syslog, Google SecOps, Microsoft Sentinel) ya da `audit.dashboard`, böylece bir kopya saniyeler içinde makineden çıkar;
- dosya veya SIEM arşivi için bir kez yazılabilen depolama: compliance modunda S3 Object Lock, Azure immutable blob storage ya da GCS bucket lock, saklama süresi politikanızca belirlenir;
- düzenli aralıklarla `verify-audit` ve denetçiye verdikleriniz için imzalı raporlar (`guardbee-proxy report --key`).

**Rotasyon ve saklama (`audit.rotation`, file sink).** Sıradaki olay `maxBytes`'ı (en az 1 MiB) aşacaksa ya da `daily: true` ile yeni bir UTC gününün ilk olayında canlı dosya `audit.<UTC zaman>.jsonl` olarak yeniden adlandırılır; `retainDays`, bundan eski arşiv dosyalarını açılışta, her rotasyonda ve saatte bir siler. Canlı dosya ve yanındaki `<ad>.<zaman>.jsonl` biçiminde olmayan hiçbir dosya silinmez. Hash zinciri dosyalar arasında sürer: hepsini eskiden yeniye birlikte doğrulayın: `guardbee-proxy verify-audit audit.*.jsonl audit.jsonl`. Saklama süresi baştaki dosyaları sildiyse `--continued`, kalan ilk olayın `prevHash`'ini kabul eder ve yazdırır; bunu SIEM'deki ya da arşivdeki kopyayla karşılaştırabilirsiniz. Açılışta gateway zinciri sürdürmek için log'un yalnızca sonunu okur.
