# Ortak sunucu (HTTP)

[🇬🇧 English](../http.md) | **🇹🇷 Türkçe**

[← GuardBee MCP Security Proxy](../../../packages/security-proxy/TR.md)

Gateway'i bir ekip için çalıştırma: girişler, sınırlar, birden çok kopya ve MCP sürümleri.

- [Remote Mod (HTTP)](#remote-mod-http)
- [MCP Protokol Sürümleri](#mcp-protokol-sürümleri)

## Remote Mod (HTTP)

Proxy, tek bir istemcinin alt süreci olmak yerine paylaşılan bir ağ servisi olarak da çalışabilir. Ajanlar Streamable HTTP ile bağlanır; upstream'ler de uzak Streamable HTTP server'lar olabilir.

```yaml
version: 1
listen:
  transport: http              # stdio (default) | http
  host: 0.0.0.0                # konteynerde 0.0.0.0; dizüstünde 127.0.0.1
  port: 8787
  path: /mcp
  apiKeys: ["${GUARDBEE_PROXY_KEY}"]   # ajanlar Authorization: Bearer <key> gönderir
  oidc:                       # ve/veya: kullanıcılar kimlik sağlayıcınızla girer
    issuer: https://login.acme.com
    audience: guardbee-gateway
  maxSessions: 100
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
  linear:
    url: https://mcp.linear.app/mcp     # bir Streamable HTTP upstream
    headers: { Authorization: "Bearer ${LINEAR_TOKEN}" }
    network: { mode: allowlist, allowHosts: ["mcp.linear.app"] }   # yönlendirme olsa bile yalnızca bu host'lar
audit:
  sink: file
  filePath: /var/log/guardbee/audit.jsonl
  dashboard:
    url: https://app.guardbee.ai/api/v1/gateway/events
    apiKeyEnv: GUARDBEE_API_KEY        # gateway.write scope'lu workspace API key'i
```

- **Oturumlar birbirinden ayrık.** Her MCP oturumunun kendi taint durumu, PII token'ları ve tool pin'leri vardır; bir ajanın toxic flow'u başka bir ajanı asla engellemez. Tüm oturumlar upstream bağlantılarını paylaşır. Audit olayları `sessionId` taşır. MCP 2026-07-28'de oturum yoktur; yerine ne geçtiği için [MCP Protokol Sürümleri](#mcp-protokol-sürümleri).
- **Key yoksa ağ da yok.** `listen.apiKeys` ya da `listen.oidc` olmadan loopback dışında dinlemek config hatasıdır. Key'ler sabit zamanda karşılaştırılır; yanlış veya eksik key `401` alır.
- **Key yoksa yalnızca bu makine.** `listen.apiKeys` ya da `listen.oidc` olmadan loopback'te dinleyen gateway, yalnızca `Host` değeri `localhost`, `127.0.0.1` veya `[::1]` olan ve varsa `Origin` değeri de bunlardan biri olan isteklere cevap verir; diğerleri `403` alır ve `http:origin` denetim olayı yazılır. Böylece tarayıcınızda açık bir web sayfası gateway'i kullanamaz. Gateway'e başka bir adla ulaşıyorsanız (reverse proxy, `host.docker.internal`) o adı `listen.allowedHosts` listesine ekleyin ya da daha iyisi bir key tanımlayın. MCP ve LLM uçları için geçerlidir.
- **Ağ çıkışı (`upstreams.<ad>.network`):** proxy'nin bir HTTP upstream'e açtığı her bağlantı (yönlendirmenin her adımı dahil) bağlantı anında denetlenir: ad çözülür, her adres kontrol edilir ve soket kontrol edilen adrese bağlanır; böylece kontrol ile bağlantı arasında değişen bir DNS cevabı (rebinding) iç ağa ulaşamaz. Link-local adresler (`169.254.169.254` gibi bulut metadata servisleri), `0.0.0.0` ve ayrılmış aralıklar her kodlamada (sekizlik/onaltılık IPv4, IPv4-mapped veya NAT64 IPv6) her zaman reddedilir. `blockPrivate` loopback ve özel adresleri (RFC 1918, CGNAT, `fc00::/7`) reddeder; verilmezse yapılandırılan URL'e göre karar verilir: `localhost` veya özel adresteki bir sunucu orada kalabilir, herkese açık bir sunucu iç ağınıza ulaşamaz. `mode: allowlist` ve `allowHosts` (`*.example.com` glob'ları) host'ları sınırlar. Reddedilen bağlantılar `type: blocked`, `ruleId: network:private | network:metadata | network:reserved | network:host` audit olayıdır ve `destination` (host ve adres, isteğin kendisi asla) taşır; SIEM aktarımına ve dashboard'a da gider. Stdio sunucuları kendi soketlerini açar; bunları sınırlamak bir işletim sistemi sandbox'ı gerektirir ve burada kapsanmaz.
- **Dizin grupları (`listen.ldap`):** LDAP / Active Directory grupları, kimliği zaten bilinen çağırana (OIDC kullanıcısı veya LLM gateway anahtarının kullanıcısı) eklenir; kurallar, kotalar, `llm.access` ve bütçelerdeki `group` eşleşmeleri bunları kullanır. Dizin kimlik doğrulamaz. `{user}` RFC 4515'e göre kaçışlanır; dizine ulaşılamazsa varsayılan `503` (`onError: token-groups` ile token grupları ile devam). SAML proxy ayarı değildir: SAML konuşan IdP'ler (Entra ID, Okta, ADFS, Keycloak) OIDC token da verir — `listen.oidc` kullanın. Örnek için [README](../http.md#remote-mode-http).
- **Kullanıcılar (`listen.oidc`):** proxy, API key'lerin yanında ya da yerine OpenID Connect sağlayıcınızın (Okta, Entra ID, Auth0, Keycloak, Google…) JWT'lerini kabul eder. İmzayı issuer'ın JWKS'ine göre (discovery belgesinden ya da `jwksUri`'den), issuer'ı, `audience`'ı (zorunlu: başka bir servis için verilmiş token reddedilir) ve süreyi doğrular. Kullanıcı `userClaim`'den (varsayılan `sub`; `email` yaygındır), gruplar `groupsClaim`'den (varsayılan `groups`, liste ya da boşlukla ayrılmış metin) gelir. Kurallar `user` (glob, ör. `"*@contractor.com"`) ve `group` ile eşleşebilir, her audit event'i `user` taşır. Oturum onu açan kullanıcıya aittir: başka bir kullanıcının token'ı o oturumda `403` alır. `401` cevabı `WWW-Authenticate: Bearer resource_metadata=…` taşır ve `/.well-known/oauth-protected-resource` (RFC 9728) issuer'ı bildirir; böylece yetkilendirme spec'ini uygulayan MCP istemcileri nerede giriş yapacağını bulur. Reverse proxy arkasında `oidc.resource`'u herkese açık URL'e ayarlayın.
- **Log nereye gider (`audit.sink`):** `console` (varsayılan) her olayı `[guardbee-proxy]` önekiyle stderr'e yazar; `file` `filePath`'e ekler ve hash zincirini yeniden başlatmalar arasında sürdürür; `stdout` (yalnızca HTTP modunda; stdio'da stdout MCP mesajlarını taşır) her olayı önek olmadan tek satır JSON olarak yazar, Cloud Logging ve Kubernetes log toplayıcıları bunu yapılandırılmış kayıt olarak saklar. `/dev/stdout`'a işaret eden bir `file` sink yerine `stdout` kullanın: file sink açılışta dosyayı okur ve config bu yolu reddeder.
- **SIEM aktarımı (`audit.exporters`):** her audit event'i, istek yolunu bekletmeden batch'ler halinde Splunk HEC'e, Elasticsearch/OpenSearch `_bulk`'a, bir syslog toplayıcısına (UDP/TCP/TLS, RFC 5424, CEF veya JSON) Chronicle ingestion API üzerinden Google Security Operations'a veya Azure Monitor Logs Ingestion API üzerinden Microsoft Sentinel'e de gönderilir; Google SecOps için token bir service account anahtarından ya da metadata sunucusundan (Cloud Run, GKE, GCE), Sentinel için bir Entra ID uygulama kaydından ya da managed identity'den alınır. Kimlik bilgileri ortam değişkenlerinden okunur; Elasticsearch'e event hash'i `_id` olarak yazıldığı için tekrar gönderilen batch çoğalmaz. Ayrıntılar ve örnek için [README](../http.md#remote-mode-http).
- **Birden fazla replika (`state`):** kotalar ve LLM bütçeleri varsayılan olarak süreç içinde sayılır; yük dengeleyici arkasındaki her replika tam limiti verir. `state.backend: redis` ile her replika aynı sayaçları kullanır: kontrol ve sayım tek bir Lua betiğinde çalışır, böylece iki replika son çağrıyı birlikte alamaz; anahtarlar pencereleriyle birlikte sona erer (Redis 6 ve üstü; anahtarlar tek hash tag'i paylaştığı için Redis Cluster da çalışır). Proxy RESP'i kendisi konuşur, kurulacak bir şey yoktur. Redis'e ulaşılamazsa `onError` karar verir: `local` (varsayılan) Redis dönene kadar süreç içinde sayar, `fail-open` çağrıları saymadan geçirir, `fail-closed` kota veya bütçesi olan çağrıları reddeder; kesinti ve düzelme audit olaylarıdır (`ruleId: state:unavailable | state:recovered`). Anomali pencereleri oturum başınadır; bir MCP oturumu zaten tek replikada yaşar. Örnek için [README](../http.md#remote-mode-http).
- **Tenant'lar (`tenant`):** birden fazla müşteriye veya iş birimine hizmet verirken **her tenant için ayrı bir gateway** çalıştırın. Bir gateway süreci tek bir güven alanıdır: oturumları upstream bağlantılarını (bir stdio sunucusu her çağıran için tek bir süreçtir), politikayı ve pin'leri paylaşır; tenant'lar tek süreç içinde değil, süreçle ayrılır. Gateway'ler aynı IdP'yi, Redis'i veya diski paylaşıyorsa `tenant` bunu güvenli kılar: `id` her audit olayına (hash'in içinde) `tenant` olarak yazılır ve Redis anahtarlarını (`{<keyPrefix>:tenant:<id>}`), pin dosyasını (`pins.<id>.json`) ve upstream token deposunu (`upstream-tokens.<id>.enc`) ayırır; `listen.oidc` ile `claim` (Entra ID `tid`, Auth0/Okta `org_id`, Google Workspace `hd`…) ve `value` (varsayılan `id`), aynı IdP'nin başka bir tenant için verdiği token'ları reddeder (`401`, audit olayı `ruleId: auth:tenant_mismatch`). `tenant` olmadan iki tenant'taki aynı kullanıcı adı aynı kota sayacını paylaşır ve aynı issuer ile audience'a sahip başka bir tenant'ın token'ı kabul edilir. Ayrıntılar ve tablo için [README](../http.md#remote-mode-http).
- `GET /healthz` `{"ok": true, "sessions": N, "contexts": M}` döner (2025 oturumları ve 2026-07-28 bağlamları). `maxSessions` üstündeki oturum ve bağlamlar `503` alır.
- **Dashboard:** `audit.dashboard` her audit olayını toplu halde, `apiKeyEnv`'den alınan workspace API key'iyle GuardBee dashboard'una gönderir; key dosyada durmaz. Dashboard'a ulaşılamazsa olaylar bellekte bekler (en fazla 10.000) ve sonra gönderilir. Reddedilen key stderr'e bir kez raporlanır. Tool çağrıları dashboard'u asla beklemez.
- `init` artık Streamable HTTP server'ları (`url` + `headers`) da proxy'nin arkasına taşır. Eski SSE server'lar istemci config'inde kalır ve raporlanır.

Docker (yayınlanan imaj imzalıdır; doğrulama ve Helm chart için [INSTALL.md](https://github.com/GuardBee/guardbee-mcp/blob/main/INSTALL.md)):

```bash
docker run -p 8787:8787 -e GUARDBEE_PROXY_KEY=... -e GUARDBEE_API_KEY=... \
  -v "$PWD/guardbee-proxy.yaml:/etc/guardbee/guardbee-proxy.yaml:ro" ghcr.io/guardbee/mcp-security-proxy:1
```

## MCP Protokol Sürümleri

Proxy her iki tarafta da MCP **2026-07-28** ve **2025-11-25** (ve ondan önceki 2025 sürümlerini) konuşur ve bunları karıştırabilir: 2025 sürümündeki bir ajan proxy üzerinden 2026-07-28 sunucusunu kullanabilir, tersi de geçerli. MCP TypeScript SDK v2 üzerine kuruludur.

- **Ajanlar.** stdio'da sürüm bağlantı açılırken belirlenir. HTTP'de her istek hangi sürümü konuştuğunu söyler: 2025 istemcileri eskisi gibi oturum alır (`Mcp-Session-Id`), 2026-07-28 istekleri oturumsuz karşılanır.
- **Upstream'ler.** Varsayılan olarak proxy her sunucuya önce 2026-07-28'i sorar (`server/discover`), olmazsa 2025 `initialize` el sıkışmasına döner. Upstream başına `protocol` ile sabitlenebilir: `auto` (varsayılan), `2025-11-25` (yoklama yok) veya `2026-07-28` (yalnızca yeni). stdio'da `auto` yoklama için sunucuyu kısa süreliğine bir kez daha başlatır; iki kez başlatılmaması gereken sunucular için `protocol: 2025-11-25` verin. `docker` veya `podman` sandbox'ındaki sunucuda varsayılan `2025-11-25`'tir; `auto` veya `2026-07-28` ile kendi container'ında yoklanır.
- **Oturumun yerine ne geçer (HTTP, 2026-07-28).** Taint, PII token'ları, tool pin'leri ve anomali sayaçları **kullanıcı ve bağlam** başına tutulur: kullanıcı OIDC token'dan (API key ile gelenler tek kullanıcı sayılır), bağlam isteğe bağlı `X-GuardBee-Context` header'ından (1–128 harf, rakam, `.`, `_`, `:`, `-`; örneğin ajan sohbeti başına bir değer) gelir. Header yoksa kullanıcının çağrıları tek bağlamı paylaşır; bu engellemeden yana hata yapar: bir sohbetin okuduğu veri, başka biri dışarı bir şey göndermeye çalıştığında da sayılır. Bağlam `listen.contextIdleSeconds` (varsayılan 1800) saniye istek gelmezse düşer; oturum ve bağlamların toplamını `listen.maxSessions` sınırlar. Keşif ve `subscriptions/listen` istekleri (`Mcp-Method` header'ından tanınır) bağlam almaz.
- **Onaylar.** 2026-07-28 sunucusu çağrının ortasında istemciye elicitation isteği gönderemez. Bir kural çağrıdan önce onay istediğinde proxy çağrıyı `input_required` ile cevaplar; istemci formu gösterir, cevapla çağrıyı tekrar gönderir ve çağrı ancak o zaman sunucuya ulaşır. Cevap kullanıcıya, araca ve argümanların kendisine bağlı, imzalı bir `requestState` içinde taşınır; başka bir çağrıda kullanılamaz, uydurulamaz. Ancak sunucu cevap verdikten sonra sorulabilen onaylar (sonuçlardaki konu kuralları) ve sampling onayları `approval.channels`'ta dashboard varsa oraya gider, yoksa reddedilir. Yük dengeleyici arkasında her replikaya aynı anahtarı verin: `listen.stateKeyEnv: GUARDBEE_STATE_KEY` (en az 32 bayt; varsayılan: süreç başına rastgele).
- **Sampling.** 2026-07-28 istemcisinden başka bir sunucunun çağrısının ortasında tamamlama istenemez; böyle bir istemciyle sunucuların sampling istekleri reddedilir (`sampling:unavailable`). Ajan 2025-11-25'teyken çağrı sırasında sampling isteyen bir 2026-07-28 *sunucusu* eskisi gibi karşılanır.
- **Eski SSE upstream'leri.** Yalnızca eski HTTP+SSE transport'unu sunan bir sunucu `transport: sse` ile proxy'nin arkasına girer; Streamable HTTP upstream'iyle aynı politika, header, `auth` ve `network` kuralları uygulanır (egress kuralları hem akışı hem sunucunun bildirdiği mesaj uç noktasını korur). 2025-11-25 el sıkışmasıyla konuşulur; `protocol: 2026-07-28` Streamable HTTP ister. Proxy'nin kendisi ajanlara yalnızca stdio ve Streamable HTTP sunar.

  ```yaml
  upstreams:
    legacy:
      url: https://mcp.example.com/sse
      transport: sse          # varsayılan: streamable-http
  ```
