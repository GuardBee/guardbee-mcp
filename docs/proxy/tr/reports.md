# Raporlar ve izleme

[🇬🇧 English](../reports.md) | **🇹🇷 Türkçe**

[← GuardBee MCP Security Proxy](../../../packages/security-proxy/TR.md)

İmzalı güvenlik raporları ve OpenTelemetry.

> Yapay zekâ malzeme listesi (AIBOM) şimdilik yalnızca [İngilizce sayfada](../reports.md) anlatılıyor. İki sayfa farklıysa İngilizce olan günceldir.

- [Güvenlik Raporları](#güvenlik-raporları)
- [Gözlemlenebilirlik (OpenTelemetry)](#gözlemlenebilirlik-opentelemetry)

## Güvenlik Raporları

`guardbee-proxy report`, audit log'dan güvenlik ekibi veya denetçi için dönemsel bir rapor üretir: özet sayılar, **OWASP LLM Top 10 (2025)** ve **MITRE ATLAS** ile eşlenmiş bulgular, kişisel veri sayıları, en çok engelleyen kurallar ve hash zincirinin durumu. Payload asla rapora girmez.

```bash
openssl genpkey -algorithm ed25519 -out guardbee-report.key
openssl pkey -in guardbee-report.key -pubout -out guardbee-report.pub
guardbee-proxy report ./guardbee-audit.jsonl --days 30 --lang tr --key guardbee-report.key --out ekim.html
guardbee-proxy verify-report ekim.html --pubkey guardbee-report.pub
```

Rapor, kanonik JSON'unun SHA-256'sını ve dönemdeki son audit olayının hash'ini taşır; `--key` ile Ed25519 imzalanır. `verify-report` `.json`, `.html` veya `.md` raporu doğrular; imzalayanı sabitlemek için `--pubkey` verin. Biçimler: Markdown, HTML, JSON; `--lang en|tr`. Eşleme tablosu için [README](../reports.md#security-reports).

- **Uyumluluk çerçeveleri (`--framework eu-ai-act | iso42001 | soc2 | nist-ai-rmf | gdpr | kvkk`):** raporun içine, gateway'in desteklediği gereksinimleri atıflarıyla (EU AI Act maddesi, ISO/IEC 42001 Ek A kontrolü, SOC 2 Trust Services kriteri, NIST AI RMF alt kategorisi, GDPR maddesi, KVKK maddesi veya Kurul'un Kişisel Veri Güvenliği Rehberi) ve dönemdeki kanıtlarıyla (eşlenen kategorilerdeki bulgular; kayıt tutma için hash zincirli log, insan gözetimi için onaylar, tedarikçi kontrolleri için pin ve provenance kontrolleri…) listeleyen bir bölüm ekler. Bölüm imzalı raporun parçasıdır. Tablolar GuardBee'nin metinleri yorumlamasıdır, `@guardbee/guard-core`'da (`COMPLIANCE_FRAMEWORKS`) sürümlenir (`mappingVersion`): bir değerlendirme için kanıttır, sertifika değildir.
- **AIBOM:** `guardbee-proxy aibom --config guardbee-proxy.yaml --out aibom.cdx.json`, gateway'in arkasındaki MCP sunucularını (package URL, sabitlenmişse sürüm, provenance durumu ve kaynak repo, sandbox ayarları), her sunucunun tool'larını (ad, açıklama, sabitlenmiş SHA-256, hint'ler) ve LLM rotalarını (`machine-learning-model`) **CycloneDX 1.6** olarak yazar. Config'i, pin dosyasını ve provenance önbelleğini okur, istek yapmaz; ortam değerleri, header'lar ve anahtarlar asla içinde olmaz. Çıktı resmi CycloneDX 1.6 şemasına göre geçerlidir (test edilir).

## Gözlemlenebilirlik (OpenTelemetry)

Her tool çağrısı `tools/call <tool>` adlı bir span'dır (kind SERVER) ve MCP semantik kurallarının özniteliklerini taşır — `mcp.method.name`, `gen_ai.tool.name`, `gen_ai.operation.name: execute_tool`, `mcp.session.id`, `enduser.id` (OIDC) — ayrıca `guardbee.upstream`, `guardbee.labels` ve `guardbee.pii_hits`. Upstream'e yapılan çağrı bir alt span'dır (kind CLIENT, `server.address` = upstream). Çağrının her audit olayı — engellemeler, toxic flow'lar, onaylar, uyarılar, sunucunun sampling istekleri — bir span event'idir (`guardbee.blocked`, … `guardbee.rule_id` ve `guardbee.reason` ile); engellenen çağrı `guardbee.blocked: true` taşır. Argümanlar ve sonuçlar span'lara asla yazılmaz.

Proxy yalnızca `@opentelemetry/api`'ye bağımlıdır; SDK yoksa span'ların maliyeti yoktur. OTLP/HTTP ile göndermek için SDK'yı proxy'nin yanına kurun ve standart ortam değişkenlerini ayarlayın:

```bash
npm i -g @opentelemetry/sdk-trace-base @opentelemetry/exporter-trace-otlp-http @opentelemetry/resources
export OTEL_EXPORTER_OTLP_ENDPOINT=https://otel-collector.example.com:4318
export OTEL_EXPORTER_OTLP_HEADERS="authorization=Bearer …"   # collector'ınız istiyorsa
export OTEL_SERVICE_NAME=guardbee-gateway                      # varsayılan: guardbee-security-proxy
```

Docker imajında SDK hazırdır. `OTEL_SDK_DISABLED=true` ya da `OTEL_TRACES_EXPORTER=none` kapalı tutar; kendi SDK'sını önce kaydeden bir process (`NODE_OPTIONS` ile zero-code enstrümantasyon) onu kullanmaya devam eder.
