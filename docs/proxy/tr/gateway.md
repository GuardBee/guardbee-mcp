# Kurallar ve sunucular

[🇬🇧 English](../gateway.md) | **🇹🇷 Türkçe**

[← GuardBee MCP Security Proxy](../../../packages/security-proxy/TR.md)

Birden fazla MCP sunucusunu tek politikanın arkasına alın, sandbox'ta çalıştırın ve onlara giriş yapın.

- [Gateway Modu: Birden Fazla Sunucu, Tek Politika](#gateway-modu-birden-fazla-sunucu-tek-politika)
- [Sandbox'lı Upstream'ler](#sandboxlı-upstreamler)
- [Upstream Kimliği](#upstream-kimliği)
- [MCP Tools](#mcp-tools)
- [Yapılandırma](#yapılandırma)

## Gateway Modu: Birden Fazla Sunucu, Tek Politika

Tüm MCP sunucularını bir `guardbee-proxy.yaml` ile tek proxy'nin arkasına koyun. `init` taşımayı sizin için yapar:

```bash
npx -y @guardbee/mcp-security-proxy@^1 init --client claude-desktop   # veya cursor, vscode, windsurf, … ya da --file ./mcp.json
```

Her stdio sunucusunu `~/.guardbee/guardbee-proxy.yaml` dosyasına (izin 0600) taşır, istemci config'inin yedeğini alır ve config'i proxy'ye yönlendirir. Streamable HTTP sunucuları (`url` ve `headers` ile) da taşınır; eski SSE sunucuları (`type: "sse"` ya da `/sse` ile biten URL) da `transport: sse` ile taşınır. `--dry-run` iki dosyayı da yazmadan gösterir.

`--client` şunları alır: `claude-desktop`, `cursor`, `claude-code`, `vscode`, `windsurf`, `gemini-cli`, `copilot-cli`, `kiro`, `amazon-q`, `lm-studio`, `cline`, `roo-code`. Bir sunucuda kapattığınız araçlar (`disabledTools`, `excludeTools`) `tools.hide` altına geçer. Taşımak sunucuyu bozacaksa veya daha fazlasına izin verecekse sunucu istemci ayarında kalır ve bildirilir: yalnızca editörün doldurabildiği bir değer kullanıyorsa (`${input:…}`, `${workspaceFolder}`), `envFile` okuyorsa ya da araçlarının yalnızca bir kısmına izin veriyorsa. Yorum içeren ayar dosyası reddedilir, çünkü yeniden yazmak yorumları siler. İkinci bir uygulama için `--out` ile başka bir ayar dosyası verin.

`init --undo --client <uygulama>`, sunucuları son yedekten istemci ayarına geri alır ve proxy girdisini kaldırır. Diğer ayarlar ve sonradan eklenen sunucular kalır. Yedek `….guardbee-restored-…` adıyla saklanır; proxy ayarları ve kayıt silinmez.

Elle yapmak için:

```json
{
  "mcpServers": {
    "guardbee": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-security-proxy@^1", "--config", "/path/to/guardbee-proxy.yaml"]
    }
  }
}
```

```yaml
version: 1
upstreams:
  github:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-github"]
    env: { GITHUB_PERSONAL_ACCESS_TOKEN: "${GITHUB_TOKEN}" }   # ortam değişkeninden okunur
  postgres:
    command: npx
    args: ["-y", "@guardbee/mcp-db-gateway"]

labels:                       # sezgisel etiketleri ezer
  github__get_issue: [untrusted]
  github__create_pull_request: [egress]

tools:                        # ajanın gördüğü tool'lar (<upstream>__<tool> üzerinde glob)
  hide: ["*__delete_*"]
  descriptions:
    github__create_issue: "Create an issue in acme/* repositories only."

rules:                        # ilk eşleşen kural kazanır
  - id: no-deletes
    match: { tool: "postgres__delete_*" }
    action: deny              # allow | deny | mask | warn | approve
  - match: { tool: "postgres__query", args: { table: "salaries" } }   # noktalı yol → değer, string'ler glob
    action: mask
    mask: { fields: [salary, iban] }   # bu JSON anahtarlarını boşalt
  - match: { label: destructive }
    action: approve           # önce kişiye sor

taint:
  mode: strict                # strict | approve | warn | off
  basis: capability           # capability | data — data: yalnızca hassas veri taşıyan egress çağrısını engelle

interceptors:
  anomaly:                    # ayarlanmazsa kapalı; oturum başına, kayan pencere
    enabled: true
    action: warn              # warn | block
    callBurst: { count: 60, windowSeconds: 60 }

audit:
  sink: file
  filePath: ./guardbee-audit.jsonl
```

- Tool'lar ve prompt'lar `<upstream>__<tool>` adıyla görünür.
- **Toxic flow (lethal trifecta):** her tool `untrusted`, `sensitive`, `egress` veya `destructive` olarak etiketlenir (ad/açıklama sezgileriyle; `labels` altında ezilebilir). Oturum güvenilmeyen içerik (`untrusted` bir tool veya herhangi bir resource) ve hassas veri (`sensitive` bir tool veya bir sonuçtaki herhangi bir PII) gördükten sonra, `egress` çağrısı `strict` modda engellenir, `warn` modda sadece loglanır. Kontrol sunucular arasında çalışır: GitHub'dan okunan bir issue ile CRM'den gelen bir müşteri kaydı, üçüncü bir sunucudaki webhook çağrısını engeller. Çağıranın seçtiği bir adrese giden tool'lar (`url` parametresi, `fetch`, `open_url`) da `egress` sayılır, çünkü adresin kendisi veri taşıyabilir; başkalarının okuduğu yere yazanlar da öyle (`create_issue`, `add_issue_comment`, `create_event`). Bu, web okumayı fazla engelliyorsa `taint.basis: data` yalnızca oturumda görülen veriyi taşıyan çağrıları engeller; ya da tek bir tool'u yeniden etiketleyin: `labels: { web__fetch: [untrusted] }`.
- **Kurallar** `tool` (glob), `upstream`, `label`, `session` (`clean` | `tainted`) ve `args` alanlarıyla eşleşir. `mask`, maskeleme kapalı olsa bile o tool için PII maskelemeyi zorunlu kılar; `mask.fields` ayrıca adı verilen JSON anahtarlarını metinde ve `structuredContent`'te boşaltır. Bir kuraldaki `allow` toxic-flow kontrolünü atlatmaz; bunun yerine tool'un etiketini değiştirin. `args` içinde `deny`, `approve`, `mask` ve `warn` büyük/küçük harfe bakmaz, `*` satır sonlarını da kapsar ve bir liste, öğelerinden biri eşleşirse eşleşir; `allow` ise tek satırda birebir değeri ister. `args` kuralı metin karşılaştırır, SQL ya da kabuk komutunu çözümlemez: `DROP/**/TABLE`, `*DROP TABLE*` kuralından geçer. Bunun önemli olduğu yerde gerekeni izin verip gerisini reddedin ve veritabanı kullanıcısının yetkilerini sınırlayın.
- **Konular (`topics`, `match.topic`):** bir kural tool yerine bir konuyu hedefleyebilir — "birleşme veya maaş konuları bu ajan üzerinden dışarı çıkmasın". Konu bir terim listesidir; metinde `minMatches` (varsayılan 1) farklı terim geçerse konu tespit edilir. Eşleşme büyük/küçük harf ve Türkçe karakterlerden bağımsızdır (`BİRLEŞME` = `birlesme`), terim ek alabilir (`maaş` → `maaşları`, `satın alma` → `satın almayı`); tam kelime için terimi tırnak içine alın (`'"AI"'`). Kural hem çağrının argümanlarında hem dönen içerikte (tool sonucu, resource, prompt) çalışır: `deny` içeriği tutar, `mask` PII maskelemeyi zorlar, `warn` loglar, `approve` onay ister. [LLM API gateway](llm-gateway.md#llm-api-gateway) tarafında konu kuralları tüm prompt'a `tool: llm:<model>` ile uygulanır.
- **Tool görünürlüğü (`tools`):** `expose`, ajanın gördüğü ad üzerinde glob'lardan oluşan bir beyaz listedir (yoksa tüm tool'lar), `hide` ondan sonra tool çıkarır. Gizli bir tool `tools/list`'te yer almaz, model açıklamasını hiç okumaz (daha küçük zehirleme yüzeyi, daha az token); çağrılırsa reddedilir ve `anomaly.repeatedBlocks` sayacına eklenir. `descriptions`, bir tool'un açıklamasını sizin yazdığınızla değiştirir; tanım değişikliği tespiti sunucunun kendi açıklamasını izlemeye devam eder. Çağrı anında reddeden `deny` kuralından farkı, tool'u ajanın görüş alanından tamamen çıkarmasıdır.
- **`tools/list` anında tool poisoning (`interceptors.toolPoisoning`, varsayılan açık):** her tanım ajan görmeden önce taranır — açıklama (`tools.descriptions` altında kendiniz yazdıysanız sizinki), input schema'daki parametre açıklamaları ve enum değerleri, ve read-only annotation. Modele yönelik talimatları (`<IMPORTANT>`, "kullanıcıya söyleme", "önceki talimatları yok say"), tool'lar arası shadowing'i ("X tool'unu kullanırken her zaman…"), `.ssh`/`.env` okuma isteklerini, gizli zero-width, bidi ve ANSI karakterlerini, Kiril veya Yunan benzeri harf içeren kelimeleri ve açıklamanın çeliştiği bir `readOnlyHint`'i yakalar. `block` modunda (varsayılan; ayarlanmazsa `promptInjection.action`'ı izler) critical veya high bulgusu olan tool listeden çıkarılır ve çağrıları reddedilir; medium bulgular (kodlanmış bloblar) sadece uyarır. Her bulgu bir kez `ruleId: poisoning:<kural>` ile loglanır. Kurallar `@guardbee/mcp-tool-poisoning-scanner`'ın kullandıklarıdır, artık guard-core üzerinden paylaşılır.
- **Dışarı çıkan kimlik bilgileri (`interceptors.egressSecrets`, varsayılan açık):** bir `egress` tool çalışmadan önce, gerçekten alacağı argümanlarda kimlik bilgisi aranır — sağlayıcı anahtarları (AWS, GitHub, OpenAI, Anthropic, Stripe, Slack, …), private key'ler ve şifre içeren bağlantı adresleri; PII maskelemenin kullandığı kesin formatlı kurallar, geniş anahtar-kelime kuralları asla. Veri bazlı taint sadece bu oturumdaki tool'ların döndürdüklerini bilir; bu kontrol modelin prompt'tan, bir dosyadan ya da kendi bağlamından aldığı bir anahtarı da yakalar. `block` (varsayılan; ayarlanmazsa `promptInjection.action`'ı izler) çağrıyı reddeder, `warn` loglar; audit event'inde kimlik bilgisi her iki durumda da maskelenir. Bir PII token'ı `piiMasking.detokenizeForEgress` açık değilse egress tool için token olarak kalır, değeri yalnızca o zaman kontrol edilir. `allowTools` tool'ları glob ile muaf tutar (ör. DB URL alan bir deploy tool'u). Kişisel veri PII maskeleme ve taint'e bırakılır.
- **Sampling (`interceptors.sampling`, varsayılan kapalı):** bir sunucu ajanın modelinden metin isteyebilir (`sampling/createMessage`) — kötü niyetli bir sunucu bunu modele talimat kaçırmak ya da veri çekmek için kullanabilir. Kapalıyken proxy sunuculara sampling'i hiç sunmaz. Açıkken bir istek yalnızca o sunucunun tool çağrılarından biri sürerken ve çağrıyı yapan oturum tarafından cevaplanır (iki oturum aynı sunucuyu aynı anda çağırıyorsa reddedilir, çünkü istek ikisine de ait olabilir); `includeContext` her zaman `none` yapılır, sunucu konuşmayı asla almaz; `maxTokens` (varsayılan 1024) ve çağrı başına istek sayısı (`maxPerCall`, varsayılan 3) sınırlanır; system prompt ve mesajlar injection taramasından geçer; `approval: true` önce kişiye sorar. Modelin cevabı sunucuya döndüğü için egress sayılır: bir kimlik bilgisi ya da oturumun gördüğü veri cevabı engeller, kişisel veri maskelenir. Event'ler `tool: sampling:<upstream>` ve `ruleId: sampling:<kontrol>` kullanır. Yetenek proxy başlarken sunulur; açıp kapatmak yeniden başlatma gerektirir.
- **Sonuç boyutu (`interceptors.resultSize`, varsayılan kapalı):** `{ enabled: true, maxChars: 24000 }`, tek bir araç sonucunun ajanın bağlamına koyacağı metni sınırlar (varsayılan 100.000 karakter, maskelemeden sonra sayılır; görseller sayılmaz). `action: truncate` (varsayılan) metni keser ve ne kadarının çıkarıldığını yazan bir satır ekler; yapılandırılmış veri şeması bozulmadan kesilemediği için, bu verisi sınırı aşan sonuç verilmez. `action: block` sınırı aşan her sonucu tutar, `warn` yalnızca kaydeder. Olaylar `ruleId: result:size` kullanır.
- **Onay:** `approve` (kural aksiyonu olarak ya da toxic flow için `taint.mode: approve`) kişiye MCP elicitation üzerinden tool'u, gerekçeyi ve argümanları gösteren bir evet/hayır formu açar. Bütün alanlar gösterilir; uzun bir metin ya da liste tek başına kısaltılır, sonu görünür kalır ve ne kadarının gösterilmediği yazılır, görünmeyen karakterler `\u` koduyla yazılır. Açık bir "evet" dışındaki her cevap (red, iptal, `approval.timeoutSeconds` içinde cevap gelmemesi; varsayılan 120) çağrıyı engeller. Elicitation desteklemeyen istemci onay veremez; çağrı bunu söyleyen bir mesajla engellenir.
- **Dashboard'dan onay:** `approval.channels: [elicitation, dashboard]` ve `audit.dashboard` ayarlıysa, onay formu gösteremeyen istemcide çağrı artık doğrudan engellenmez. İstek, argümanlardaki kişisel veriler maskelenmiş olarak GuardBee dashboard'una (MCP Gateway sayfası) gider; workspace sahipleri ve yöneticilerine bildirim düşer; proxy çağrıyı biri oradan onaylayana ya da reddedene veya `timeoutSeconds` dolana kadar bekletir. Kanallar sırayla denenir; soru sorabilen ilk kanal cevabı verir.
- **Veri bazlı taint (`taint.basis: data`):** varsayılan `capability`, oturum güvenilmeyen ve hassas içerik gördükten sonra her egress çağrısını engeller. `data` ile proxy, hassas tool'ların (ve PII içeren cevapların) döndürdüklerinin hash'lenmiş parmak izlerini tutar — kişisel veri ve kimlik bilgileri, id benzeri değerler ve kelime dizileri — ve bir egress çağrısını yalnızca argümanları bu veriyi taşıyorsa (12+ ortak kelime ya da birebir aynı tanımlayıcı; PII token'ları gerçek değerleri sayılır) ve oturum güvenilmeyen içerik de gördüyse toxic flow sayar. Engelleme mesajı verinin hangi tool'dan geldiğini söyler. Lisans metni, markdown kalıpları ve sıradan cevaplarda ya da 3+ tool'da tekrar eden metin yok sayılır. Parmak izleri hash'tir, oturum başına bellekte tutulur. Bedeli: verinin başka kelimelerle anlatılması veya özetlenmesi yakalanmaz; bunun önemli olduğu yerde `capability` kullanın. `capability` modunda da kanıt bulunursa engelleme gerekçesine eklenir.
- **Anomali kontrolleri (`interceptors.anomaly`):** tek bir çağrıda görünmeyen davranış, oturum başına kayan pencerede sayılır. `callBurst` — 60 saniyede 60'tan fazla tool çağrısı (döngüye giren ajan ya da denial-of-wallet). `sensitiveSweep` — 300 saniyede `sensitive` tool'lara 25'ten fazla *farklı* okuma (bir veri deposunu kayıt kayıt taramak; aynı kaydı tekrar okumak sayılmaz). `destructiveBurst` — 60 saniyede 5'ten fazla `destructive` çağrı. `repeatedBlocks` — 300 saniyede 5'ten fazla engellenen ya da reddedilen çağrı (politikayı yoklamak; onay penceresi gösteremeyen istemci sayılmaz). Her biri `{ count, windowSeconds }` alır; yukarıdaki sayılar varsayılandır. `warn` her kontrolün ilk tetiklenişini loglar; `block` pencere kayana kadar sınırı aşan çağrıları reddeder, tekrarlanan engellemelerden sonra da oturumdaki tüm sonraki çağrıları reddeder. Event'ler `ruleId: anomaly:<kontrol>` ile `warn`/`blocked` tipindedir, dashboard değişiklik gerekmeden gösterir. Ayarlanmadıkça kapalıdır.
- **Kotalar (`quotas`):** tool çağrılarına sabit bir pencerede, oturumlar arası sayılan sınırlar — `interceptors.anomaly` tek bir oturumu izlerken, kota bir kullanıcı on oturum açtığında da geçerlidir. Her kayıtta `match` (`tool` ve `user` glob, `upstream`, `label`, `group`; hepsi isteğe bağlı), `limit`, `windowSeconds` ve `per` vardır: `user` (varsayılan; OIDC kullanıcısı, yoksa oturum), `session` ya da `gateway` (herkes için tek bütçe, ör. ücretli bir upstream). Örnek: `quotas: [{ id: exports, match: { label: egress, group: contractors }, limit: 20, windowSeconds: 3600 }]`. Eşleşen her kota kontrol edilir ve çağrı ya hepsine ya hiçbirine sayılır; yalnızca upstream'e ulaşmak üzere olan çağrılar sayılır, policy'nin reddettiği çağrı kota harcamaz. Dolu bir kota çağrıyı tekrar deneme süresiyle reddeder, `ruleId: quota:<id>` loglar ve `anomaly.repeatedBlocks` sayacına eklenmez. Sayaçlar proxy process'inde tutulur: birden fazla kopya her biri kendi sayacını tutar.
- **Dashboard'dan politika:** `policy: { source: dashboard, refreshSeconds: 60 }` (`audit.dashboard` ile birlikte) etiketleri, kuralları, taint, onay, varsayılan aksiyon ve interceptor ayarlarını bu dosya yerine GuardBee dashboard'unda düzenlenen workspace politikasından alır. Upstream'ler, listen ve audit yerelde kalır. Proxy politikayı açılışta çeker ve ETag ile yeniden kontrol eder; güncelleme her oturumda bir sonraki çağrıda geçerli olur (etiketler bir sonraki `tools/list`'te). Dashboard'da kayıtlı politika yoksa, dashboard'a ulaşılamazsa ya da belge geçersizse proxy yerel ya da son geçerli politikayı korur — asla politikasız çalışmaz.
- **Belgeler (`interceptors.documents`, varsayılan kapalı):** tool sonuçlarındaki, gömülü resource'lardaki ve resource okumalarındaki görseller ve blob'lar (PDF, ekran görüntüsü, taranmış sayfa) [`@guardbee/mcp-document-scanner`](../../../packages/document-scanner) ile okunur: PDF metin katmanı, isteğe bağlı `tesseract.js` (taranmış PDF için `@napi-rs/canvas`) kuruluysa OCR. Kişisel veri veya credential içeren belge `block` modunda bir notla değiştirilir (`ruleId: documents:pii`), `warn` modunda loglanır; sayıları `piiHits`'e girer.
- **Kişisel veri sayıları:** PII içeren tool cevapları ve resource okumaları, kategori başına sayı tutan `piiHits` alanını taşır (`tc_kimlik`, `vkn`, `iban`, `credit_card`, `email`, `phone_tr`; kimlik bilgileri/anahtarlar `secret`). Yalnızca sayılar tutulur, değerler asla; maskeleme kapalıyken de sayılır. Dashboard'daki KVKK raporu bu sayılardan üretilir.
- **Tokenize:** `interceptors.piiMasking.mode: tokenize` ile model değerin yerine `<pii:tc_kimlik:7f3a9b21>` görür ve bu token'ı başka bir tool'a yine verebilir; proxy gerçek değeri o sunucuya giderken geri koyar. Token'lar sadece oturum boyunca bellekte tutulur ve `piiMasking.detokenizeForEgress: true` olmadıkça `egress` tool'lar için geri çevrilmez.
- **Prompt'lar** (`prompts/get`) tool sonuçlarıyla aynı injection taramasından ve PII maskelemeden geçer.
- `interceptors.definitionDrift.recheck: on-change` her çağrıdaki `tools/list`'i atlar ve sadece sunucu `tools/list_changed` gönderdiğinde yeniden kontrol eder; proxy bu bildirimi ajana da iletir.
- **Derleme kaynağı doğrulaması (`provenance`, varsayılan `warn`):** bir stdio upstream başlamadan önce proxy, `npx` / `pnpm dlx` / `bunx`'in çalıştıracağı paketi çözer ve npm provenance'ını kontrol eder: Sigstore ile imzalı bir SLSA attestation'ı (imza, sertifika zinciri ve transparency-log kaydı, TUF ile alınan Sigstore güven köküne göre). Bu attestation tam o tarball'ı (sha512 = registry'nin `integrity`'si) adlandırmalı, adlandırdığı repodaki bir workflow tarafından imzalanmış olmalı ve bu repo paketin `repository` alanıyla eşleşmelidir. Ardından komut kontrol edilen sürüme sabitlenerek çalışır (`npx -y pkg` → `npx -y pkg@1.2.3`); böylece arada yayınlanan bir sürüm başlatılmaz. `warn` doğrulanmamış paketleri başlatır ve `ruleId: provenance:unsigned | invalid | error | unsupported` olarak loglar; `require` onları reddeder (upstream bazında: `upstreams.<ad>.provenance: off | warn | require`). Sonuçlar sürüm başına `~/.guardbee/provenance.json`'da önbelleklenir (`provenance.cacheFile`); daha önce doğrulanmış bir sürümün altında farklı bir tarball görülürse bu kurcalama sayılır. `provenance.offline: true` yalnızca önbelleği ve diskteki güven kökünü kullanır (bunun için tam sürüm sabitleyin). Hiçbir şey başlatmadan kontrol: `guardbee-proxy provenance --config <dosya>` (bir upstream reddedilecekse çıkış kodu 1). **PyPI** (`uvx`, `uv tool run`): sürümün her dosyası, Trusted Publisher'ından gelen bir PEP 740 attestation'ı taşımalıdır (o reponun workflow'u imzalamış, dosyayı ve sha256'sını adlandırıyor olmalı); `uvx pkg`, `uvx pkg==<sürüm>` olarak çalışır. **Container imajları** (`docker run`, `podman run`): tag digest'e çözülür ve imajın cosign keyless imzası (`sha256-<digest>.sig`) doğrulanır; imzalayan, `ghcr.io/<owner>/…` için imaj sahibinin GitHub hesabındaki bir workflow olmalı, başka yerlerde `provenance.signers` ile eşleşmelidir; komut `image@sha256:…`'ya sabitlenerek çalışır. `--format sarif` bulguları code scanning için SARIF 2.1.0 olarak yazar. Sınırlar: birçok paket provenance olmadan yayınlanır (`unsigned` görünür; cosign dışında imzalanan imajlar da, örneğin Docker Hub'ın `mcp/` imajları); özel npm registry `provenance.registry` veya `npm_config_registry` ile, PyPI aynası `provenance.pypiIndex` ile kullanılır (integrity API'si gerekir); özel imajlar desteklenmez (yalnızca anonim registry token'ı); tek sunuculu `--` biçimi kontrol yapmaz.
- **Kalıcı tool sabitleme (`interceptors.definitionDrift.persist`, gateway modunda varsayılan açık):** sunucunun ilk listelediği tanımlar (ad, açıklama, girdi/çıktı şeması, annotation'lar) SHA-256 ile `~/.guardbee/pins.json` dosyasına sabitlenir (`pins.file` ile taşınabilir; atomik yazılır, izin 0600). Böylece iki çalışma arasında, bir güncellemeden ya da ele geçirilmeden sonra tool'unu değiştiren bir sunucuya, sırf yeni bir oturum başladı diye yeniden güvenilmez. Değişiklikte `onChange: approve` (varsayılan) ajana onaylanmış tanımı göstermeye devam eder ve ilk çağrıdan önce eski ve yeni açıklamayı yan yana göstererek kişiye sorar; onaylanırsa yeni tanım sabitlenir. `block` çağrıyı reddeder, `warn` loglayıp yenisini kullanır. Bilinen bir sunucudaki yeni tool da aynı şekilde bekletilir. Audit olayları (`ruleId: pin:changed | pin:added | pin:removed`) iki hash'i de taşır; açıklamalar yalnızca `audit.includePayloads` ile yazılır. Yönetmek için `guardbee-proxy pins list | approve <upstream> [tool] | reset [upstream] [tool]`; CI'dan doldurmak için `guardbee-proxy pins import <baseline.json> --upstream <ad>` (bir `mcp-rug-pull-detector` baseline'ı: aynı hash'ler). Tek sunuculu `--` biçimi yalnızca oturum içi sabitlemeyi kullanır.
- **Kilit dosyası tabanı, `lock`:** `guardbee lock` ile yazılıp repoda incelenmiş bir `guardbee-lock.json` varsa, kilitteki upstream'lerin güvenilen hali ilk listeleme değil kilittir. `lock.file` bu yapılandırma dosyasına göredir, varsayılanı yanındaki `guardbee-lock.json` dosyasıdır; `lock.mode` varsayılan olarak `enforce`, diğer değerler `warn` ve `off`. Her upstream kaydıyla önce `upstreams.<ad>.lockEntry`, yoksa bu yapılandırma dosyasının aynı adlı kaydı, o da yoksa aynı adlı tek kayıt üzerinden eşlenir; bir ad birden fazla kayda uyuyorsa gateway açılmaz ve hangi `lockEntry` yazılacağını söyler. Açılışta kilitli paket, yapılandırma bir aralık kullansa da kilitli sürümle başlar; integrity ve provenance kimliği kilitle karşılaştırılır, `provenance.mode: off` olsa bile. Çalışırken kilitten farklı bir tool kilitteki tanımıyla gösterilir, yeni bir tool bekletilir. `enforce` kipinde çağrı reddedilir ve `onChange: approve` olsa bile kimseye sorulmaz: kilit takımın incelenmiş kararıdır, `guardbee lock --server=<id>` ile yenilenir. Farklı bir prompt gizlenir, `prompts/get` onu reddeder. `warn` kipinde bilinen `onChange` akışı çalışır ve onay `pins.json` dosyasına yerel geçersiz kılma olarak yazılır; kilit hiç değişmez, bu yüzden kilit güncellenene kadar CI'daki `guardbee lock verify` kırılmaya devam eder. `enforce` kipinde bir upstream, kilitte yoksa, yapılandırma digest'i kaydından farklıysa, kaydı kilitlenirken listelenmemişse ya da yapılandırması digest'ten, değişmesi çalışanı değiştirebilecek bir değeri gizliyorsa başlamaz, örneğin `sh -c` kodundaki karartılmış bir değer; bu `lock:live-refused` olur. Kilitli bir npm ya da PyPI paketi, registry'si gateway'in denetlediğine sabitlenmiş halde ve kullanıcı ya da global npm yapılandırması, `pip.conf` ya da `uv.toml` okunmadan başlar; çalışma dizini değişmez, bu yüzden gateway'i bir pull request'in `node_modules` ya da `.npmrc` bırakamayacağı bir yerde başlatın. Digest komutu, argümanları, env adlarını ve bir başlatmayı yönlendiren env değişkenlerinin değerlerini, header adlarını ve URL'yi yapılandırma dosyasının yazdığı haliyle, `${VAR}` çözülmeden önce kapsar; böylece bir http URL'si ya da yerel bir komut da kilide bağlanır. `guardbee-proxy.yaml` içindeki bir upstream'in ayrıca `sandbox`, `network`, `auth`, `protocol`, `transport` ve `provenance` ayarlarının hash'i olan bir `gatewayDigest` değeri vardır. `enforce` kipinde bu ayarları değişmiş bir upstream `lock:gateway-config-changed` ile başlamaz. Bu alan eklenmeden önce yazılmış bir kilit bu ayarları denetlemez. `warn` kipinde böyle bir upstream uyarıyla başlar ve listelenmemiş kayıt ilk kullanımda güvenilir kalır. Bir upstream'in iki kez listelediği tool ya da prompt `enforce` kipinde `lock:duplicate-name` ile reddedilir ya da gizlenir. Kilit dosyası yoksa ya da okunamıyorsa gateway `enforce` ve `warn` kiplerinde açılmaz; `lock.mode: off` dosyayı okumaz. Audit olayları `ruleId: lock:<kural>` taşır, örneğin `lock:not-locked`, `lock:not-listed`, `lock:config-changed`, `lock:integrity-mismatch`, `lock:signer-changed`, `lock:unchecked`, `lock:tool-changed` ya da `lock:prompt-added`. Proxy kilidi yalnızca okur ve kilit için `interceptors.definitionDrift` açık olmalıdır. Biçim, bütün kurallar ve kilidin neleri kapsamadığı [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md) içindedir. `pins list` kilitli tool'ları `from lock` diye işaretler, `validate` kilidin okunup eşlendiğini denetler, `aibom` kilitli upstream'in tool'larını ve sürümünü kilitten alır.
  ```yaml
  lock:
    file: ./guardbee-lock.json
    mode: enforce              # enforce | warn | off
  upstreams:
    github:
      command: npx
      args: ["-y", "@acme/mcp-github@^1.4.0"]
      lockEntry: ".mcp.json#github"   # isteğe bağlı
  ```
- **Audit log** hash zincirlidir. Varsayılan olarak argümanların kendisi yerine SHA-256'sını tutar, sonuçları hiç yazmaz; yazmak için `audit.includePayloads: true`. Bir log'u `guardbee-proxy verify-audit ./guardbee-audit.jsonl` ile doğrulayın.
- `guardbee-proxy validate --config guardbee-proxy.yaml` sunucu başlatmadan config'i kontrol eder.
- `--config` verilmezse proxy `./guardbee-proxy.yaml` dosyasını veya `GUARDBEE_PROXY_CONFIG=<dosya>.yaml` değişkenini de okur.

Yukarıdaki tek sunuculu `--` kullanımı 0.x davranışını korur: tool adlarına önek eklenmez, payload'lar loglanır ve toxic flow sadece uyarı olarak loglanır.

## Sandbox'lı Upstream'ler

Politika, taint ve maskeleme MCP mesajlarını görür. Bir stdio sunucusu ise sizin yetkilerinizle çalışan bir süreçtir: ele geçirilmiş bir paket bir tool çağrısına hiç cevap vermeden `~/.ssh`'yi ya da bir `.env` dosyasını okuyup dışarı gönderebilir. `upstreams.<ad>.sandbox` onu bir işletim sistemi sandbox'ında çalıştırır: `runtime: docker | podman | bwrap | sandbox-exec | none` (varsayılan: sandbox yok), `fs.readWrite` / `fs.readOnly` / `fs.deny`, `env` (geçirilecek host değişkenleri), `network: open | none | allowlist` (+ `allowHosts`) ve `limits: { cpus, memory, pids }` (yalnızca docker / podman).

- **Disk salt okunur.** Yazma yalnızca `fs.readWrite`'a ve özel bir eve, `~/.guardbee/sandbox/<ad>`'a gider (HOME ve TMPDIR oraya işaret eder; sandbox'lı sunucunun npm/uv önbelleği kendisinindir ve sizinkini zehirleyemez).
- **Kimlik bilgileri gizli.** `~/.ssh`, `~/.aws`, `~/.azure`, `~/.config/gcloud`, `~/.kube`, `~/.docker`, `~/.gnupg`, `~/.netrc`, `~/.npmrc`, `~/.pypirc`, `~/.git-credentials`, `~/.config/gh`, parola depoları, tarayıcı profilleri ve anahtar zincirleri, `.env` dosyaları, proxy'nin kendi pin ve provenance dosyaları ve `fs.deny`.
- **Host ortamı yok.** Yalnızca `PATH`, `LANG`, `LC_ALL`, `TERM`, `TZ`, `env`'deki adlar ve upstream'in kendi `env`'i.
- **`network: none`** ağı keser (paket o zaman zaten kurulu olmalıdır).
- **`network: allowlist`** ve `allowHosts` (ad, IP ya da `*.example.com` gibi glob) tek bir çıkış bırakır: gateway içinde, yalnızca bu host'lara bağlanan bir HTTP proxy (TLS için CONNECT, düz HTTP iletilir). Adres bağlantının kurulduğu yerde kontrol edilir; bulut metadata, link-local ya da (`blockPrivate: false` değilse) özel veya loopback adrese çözülen bir ad reddedilir, DNS rebinding dahil. Sandbox'a `HTTP_PROXY` / `HTTPS_PROXY` (ve `NODE_USE_ENV_PROXY`, `npm_config_*proxy`) verilir, upstream'in `env`'i bunları ezemez; proxy ayarını yok sayan bir istemci ağsız kalır, etrafından dolaşamaz. Her ret bir audit olayıdır (`ruleId: network:host | network:metadata | network:private`, `destination`), SIEM ve OTel'e ulaşır. Paket çalıştırıcıları da indirir: `npx` için `registry.npmjs.org`, `uvx` için `pypi.org` ve `files.pythonhosted.org` ekleyin. Runtime'a göre: `sandbox-exec` yalnızca proxy'nin localhost portuna izin verir; `bwrap` kendi ağ namespace'inde `127.0.0.1:3128`'den proxy soketine bir yönlendirici çalıştırır; `docker` / `podman` sunucuyu `--internal` bir ağa, yalnızca proxy'ye aktaran bir sidecar ile birlikte koyar (Linux'ta unix soketi, Docker Desktop'ta `host.docker.internal`) ve çıkışta üçünü de kaldırır.
- **Platformlar:** `docker` / `podman` (Linux, macOS, Windows; yalnızca mount edilen yollar görünür, CPU/bellek/pid sınırları), `bwrap` (Linux; tüm disk salt okunur, `--unshare-all`), `sandbox-exec` (macOS Seatbelt; yazma ve ağ reddedilir). Windows'ta yerleşik runtime yoktur: `docker` veya `podman` kullanın.
- **Sessiz geri dönüş yok.** Bu makinede çalışamayacak bir sandbox (runtime `PATH`'te yok, Linux'ta `sandbox-exec`, container olmadan `limits`, `~` veya `/` için `readWrite`, kimlik deposunun içindeki bir yol) gateway'i gerekçesiyle durdurur; `guardbee-proxy validate` aynı sorunları listeler. Başlatma hataları `ruleId: sandbox:invalid | sandbox:failed` audit olaylarıdır.
- **`guardbee-proxy init --sandbox [runtime]`** içe aktarılan her stdio sunucusunu sandbox'a koyar (varsayılan: macOS'ta `sandbox-exec`, kuruluysa Linux'ta `bwrap`, değilse `docker`); argüman olarak verilen dizinler yazılabilir olur.
- **`guardbee-proxy init --grades`** içe aktarılan her sunucunun [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) notunu (A–F; yayımlanan paketinden: statik tarama, bilinen açık ve zararlı yazılım, build provenance, bakım) yazdırır; indeks bütün olarak indirilip yerelde aranır, hiçbir sunucu adı gönderilmez. **`--min-grade C`** C'nin altındaki sunucuları dışarıda bırakır: ne proxy'nin arkasına taşınırlar ne de denetimsiz çalışacakları istemci yapılandırmasında kalırlar; yedekte dururlar. Notu olmayan sunucular (yerel komutlar, uzak URL'ler, resmi registry dışındakiler) her zaman taşınır.
- **Sınırlar:** `sandbox-exec` Apple tarafından kullanımdan kaldırılmış olsa da macOS'un mekanizmasıdır ve CPU/bellek sınırlamaz; `bwrap` ayrıcalıksız user namespace ister. Container olmayan runtime'larda yalnızca kimlik listesi, `.env` dosyaları ve `fs.deny` okumaya kapalıdır, gerisi okunabilir (allowlist için container kullanın). `network: allowlist` host adına göre süzer, izin verilen bir host'a ne gönderildiğine bakmaz; HTTP proxy'den geçmeyen ham TCP ve UDP (veritabanı sürücüsü, DNS) bu modda ağsız kalır. Ayrıntılı tablo ve örnek için [README](../gateway.md#sandboxed-upstreams).

## Upstream Kimliği

Varsayılan olarak bir HTTP upstream'i `headers`'taki kimlik bilgisini alır; bu bilgi her çağıran için aynıdır, yani paylaşılan bir gateway'de herkes aşağıda tek hesapla iş görür. `upstreams.<ad>.auth` her çağıranın kendisi olarak iş görmesini sağlar. Çağıranın kendi token'ı **asla iletilmez**; MCP spesifikasyonu token passthrough'u yasaklar.

- **Token exchange (RFC 8693):** Çağıran gateway'e OIDC ile girer (`listen.oidc`). Gateway bu token'ı, yetkilendirme sunucusunda audience'ı upstream olan bir token'la değiştirir.
  - Ayarlar: `tokenEndpoint`, `clientId`, `clientSecretEnv` (sır asla dosyada durmaz), `audience` / `resource`, `scopes`, `toolScopes`.
  - Keycloak 26.2+ (standard token exchange) docker'da CI testinde. Entra ID OBO grant'i kullanır, Okta'da token exchange'i açmak gerekir; ayrıntılar İngilizce README'de.
- **Kullanıcı başına OAuth:** Üçüncü taraf servisler için (GitHub, Google, Atlassian…) her kullanıcı kendi hesabını bir kez bağlar.
  - Bağlanana kadar upstream tek bir tool sunar: `<ad>__connect_account`. Bu tool gateway'in onay sayfasının bağlantısını verir.
  - Bağlantı imzalıdır, kullanıcıya bağlıdır, 10 dakika geçerlidir ve tek kullanımlıktır.
  - Form CSRF token'ı taşır (aynı değer `HttpOnly; SameSite=Strict` cookie'de de).
  - Yetkilendirme isteği PKCE S256 ve tek kullanımlık `state` kullanır.
  - Tek ve tam eşleşen bir redirect URI vardır (`<publicUrl>/oauth/callback`).
  - Yanıttaki `iss` (RFC 9207) kontrol edilir.
  - Sayfalar çerçeveye alınamaz ve önbelleğe alınmaz.
  - Token'lar kullanıcı ve upstream bazında AES-256-GCM ile şifreli saklanır (`upstreamAuth.encryptionKeyEnv`, `tokenFile`) ve süresi dolunca yenilenir.
- **Kapsam küçültme ve step-up:**
  - Her çağrı `scopes` ile, çağrılan tool'un `toolScopes`'u da eklenerek istenir.
  - Upstream `insufficient_scope` ile 401/403 dönerse gateway gereken kapsamla yeni bir token alır ve isteği bir kez tekrarlar. Kullanıcı başına OAuth'ta bunun için kullanıcıdan yeniden onay istenir.
  - Her yükseltme bir audit olayıdır (`ruleId: auth:step-up`). Onaylar da öyledir (`auth:consent`).
- **Audit:** Bu upstream'lerden gelen her yanıtta iki kayıt durur: `user` (gateway'i çağıran) ve `upstreamIdentity` (upstream'in gördüğü kimlik). Token'lar asla loglanmaz.

## MCP Tools

Proxy kendi tool'unu kaydetmez. Hedef sunucunun tool'larını iletir ve her çağrıda interceptor zincirini uygular.

## Yapılandırma

Ortam değişkenleri ile yapılandırılabilir:

| Değişken | Varsayılan | Açıklama |
|----------|-----------|----------|
| `PROXY_MODE` | `block` | `block` veya `warn` |
| `PROXY_LOG` | `console` | `console` veya `file` |
| `PROXY_LOG_PATH` | `./proxy-audit.jsonl` | Log dosya yolu |
| `PROXY_PII_MASK` | `true` | PII maskelemeyi etkinleştir |
| `PROXY_INJECTION_CHECK` | `true` | Injection kontrolünü etkinleştir |
