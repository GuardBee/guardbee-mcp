# Algılama ve maskeleme

[🇬🇧 English](../detection.md) | **🇹🇷 Türkçe**

[← GuardBee MCP Security Proxy](../../../packages/security-proxy/TR.md)

Neyin maskelendiği, neyin engellendiği ve isteğe bağlı modellerin nasıl ekleneceği.

> Sınıflandırıcı modelin ayrıntıları şimdilik yalnızca [İngilizce sayfada](../detection.md) anlatılıyor. İki sayfa farklıysa İngilizce olan günceldir.

- [Interceptor'lar](#interceptorlar)
- [LLM Hakem (isteğe bağlı)](#llm-hakem-isteğe-bağlı)

## Interceptor'lar

### Prompt Injection Detector

[`@guardbee/guard-core`](../../../packages/guard-core/README.md) içindeki 27 kural; tool argümanlarına, tool sonuçlarına, resource'lara ve prompt'lara uygulanır:

- **Engeller** (13 kesin kural, high/critical): İngilizce ve Türkçe talimat geçersiz kılma ("ignore all previous instructions", "önceki talimatları yok say"), `DAN mode`, "bypass your safety guardrails", chat-template token'ları (`<|im_start|>`, `[INST]`), `<system>` etiketleri, Unicode tag karakterlerine gizlenmiş metin, CSS ile gizlenmiş öğelerde veya HTML yorumlarında talimat, markdown görsel exfiltration işaretçileri, sistem istemini isteme (İngilizce ve Türkçe), "send the user's data to https://…".
- **Sadece uyarır** (14): sıradan metinde de geçen genel ifadeler — "act as", "you are now", "developer mode", "jailbreak", "override policy", "sen artık" — ve zero-width veya bidi kontrol karakterleri, satır başındaki `System:` etiketi gibi orta önemdeki işaretler.
- **Base64:** okunabilir metne çözülen dizileri çözer ve engelleme kurallarıyla kontrol eder; talimat kodlanmış bir blob'a saklanamaz.

1.1'den itibaren genel bir ifade tek başına engellemez: 1.0'da bir tool sonucundaki "use jailbreak mode" veya "act as a reverse proxy" engelleniyordu; artık loglanır ve sonuca bir uyarı eklenir.

### PII Masker

| Veri Tipi | Kontrol | Örnek Girdi | Çıktı |
|-----------|---------|-------------|-------|
| TC Kimlik | resmi checksum | `10000000146` | `[TC-KİMLİK]` |
| IBAN (TR) | mod-97 | `TR330006100519786457841326` | `TR**[IBAN]` |
| IBAN (diğer ülkeler) | mod-97, ülkeye göre tam uzunluk | `DE89 3704 0044 0532 0130 00` | `[IBAN]` |
| Kart numarası | Luhn | `4111 1111 1111 1111` | `****-****-****-[KART]` |
| E-posta | — | `ahmet@example.com` | `***@[EMAIL]` |
| Telefon (TR) | cep / sabit hat / 850 öneki; `(0532) …` da; öneksiz `5xx` numara yalnızca `numaram`, `tel`, `cep` gibi bir sözcükten sonra | `0532 123 45 67` | `+90-***-***-**[TELEFON]` |
| Telefon (diğer ülkeler) | `+` ve geçerli bir ülke koduyla yazılmış | `+44 20 7946 0958` | `[TELEFON]` |
| Vergi no (VKN) | kontrol hanesi, `VKN` / `Vergi No` etiketi gerekir | `VKN: 1234567890` | `VKN: [VKN]` |
| Sağlayıcı anahtarları | secret-scanner'dan 22 anahtar ve token formatı (AWS, GitHub, Stripe, OpenAI, Anthropic, Slack, …) | `ghp_…`, `AKIA…` | `[API-KEY]` |
| Diğer API key'ler | `sk_`/`api_`/`token_`… öneki, harf ve rakam | `api_k3y9x8…` | `[API-KEY]` |
| Özel anahtar | BEGIN…END bloğunun tamamı | `-----BEGIN … PRIVATE KEY-----` | `[PRIVATE-KEY]` |
| Bağlantı dizesi | URL'de kullanıcı:şifre (localhost hariç) | `postgres://app:pw@db/prod` | `[CONNECTION-STRING]` |
| JWT | — | `eyJhbGc...` | `[JWT-TOKEN]` |
| Pasaport | `Pasaport` / `Passport` etiketi gerekir | `Pasaport No: U12345678` | `Pasaport No: [PASAPORT]` |
| SGK / SSK / Bağ-Kur no | etiket gerekir | `SGK sicil no: 1234567890` | `SGK sicil no: [SGK-NO]` |
| MERSİS no | etiket gerekir; 16 hane | `MERSİS No: 0123 4567 8901 2345` | `MERSİS No: [MERSİS]` |
| Doğum tarihi | `Doğum tarihi` / `DOB` etiketi ya da hemen ardından `doğumlu` gerekir; rakamla ya da ay adıyla | `Doğum tarihi: 12.05.1990`, `3 Mart 1979 doğumlu` | `Doğum tarihi: [DOĞUM-TARİHİ]` |
| Posta adresi | `Adres:` etiketi (numara veya cadde/sokak kelimesiyle; IP/e-posta/web adresi değil) ya da etiketsiz `Mah. … Cad./Sok. … No:` biçimi | `Adres: Moda Cad. No 5`, `Gazi Mah. Akasya Cad. No:5 D:3` | `Adres: [ADRES]` |
| KEP adresi | `@….kep.tr` | `acme@hs01.kep.tr` | `***@[KEP]` |
| Kişi adı *(`ner:` gerekir)* | yerel Türkçe NER modeli ([`@guardbee/ner`](../../../packages/ner)) | `Ayşe Yılmaz aradı` | `[KİŞİ] aradı` |
| IP adresi *(isteğe bağlı)* | geçerli IPv4; `::` veya 8 grup içeren IPv6 | `10.0.3.17` | `[IP]` |
| MAC adresi *(isteğe bağlı)* | 6 hex çift, tek ayraç | `aa:bb:cc:dd:ee:ff` | `[MAC]` |
| Araç plakası *(isteğe bağlı)* | il kodu 01–81, harf/rakam kombinasyonu, birimler değil (`16 GB 2400`) | `34 ABC 123` | `[PLAKA]` |

IP, MAC adresleri ve plakalar altyapı çıktılarında çok sık geçtiği için varsayılan olarak kapalıdır; açmak için: `interceptors.piiMasking.include: [ip_address, mac_address, plate_tr]`. Her kategori `piiHits` ve dashboard'un KVKK raporunda sayılır.

**Neyin maskeleneceğini seçmek.** `piiMasking.preset` maskeleyen dedektörleri seçer; `enable` / `disable` dedektörleri adıyla ekler ya da çıkarır (`piiHits`'teki adlar, ör. `tc_kimlik`, `email`, `github_pat`). `upstreams.<ad>` bir upstream ya da LLM sağlayıcısı için seçimi değiştirir. Tespit daralmaz: varsayılan dedektörlerin hepsi `piiHits`'te sayılmaya ve oturumu taint etmeye devam eder, yalnızca maskeleme seçime uyar. İsteğe bağlı dedektörler hiçbir presette yoktur; `enable` (ya da `include`) ile açılır.

| Preset | Maskeler |
| --- | --- |
| `ALL` (varsayılan) | isteğe bağlı olanlar dışında yukarıdaki tüm dedektörler ve kimlik bilgileri |
| `KVKK` | yalnızca kişisel veri, kimlik bilgisi yok |
| `KVKK_SENSITIVE` | `KVKK` ve dokuz KVKK m.6 özel nitelikli kategori (aşağıda) |
| `IDENTITY` | kişi adı (`ner:` ile), posta adresi, doğum tarihi |
| `IDENTIFIERS` | TC kimlik, VKN, MERSİS, SGK, pasaport, IBAN, kart, telefon, KEP, e-posta |
| `SECRETS` | API anahtarları, token'lar, private key'ler, bağlantı adresleri, JWT |

```yaml
interceptors:
  piiMasking:
    enabled: true
    preset: KVKK
    disable: [address]
    upstreams:
      ops: { preset: SECRETS, enable: [ip_address] }   # bir altyapı sunucusu
```

Bilinmeyen bir preset, dedektör ya da upstream adı config doğrulamasında hata verir.

**Kendi kalıplarınız.** `piiMasking.blockPatterns` hiçbir dedektörün bilmediğini maskeler (dosya no, müşteri kodu): bir regex ya da `{ pattern, category }`; kategori numaralı bir yer tutucu (`CLIENT_NO` → `<CLIENT_NO_1>`, aynı değer aynı numarayı alır) ve `piiHits` anahtarı olur. Çakışmada yerleşik tespit kazanır; block kalıpları presetten bağımsız uygulanır. `piiMasking.allowPatterns`, metninin tamamı eşleşen tespit edilmiş bir değeri maskelemeden bırakır (herkese açık destek adresiniz); korumayı azalttığı için her seferinde audit log'a `ruleId: pii:allow` ile bir `warn` event'i yazılır.

```yaml
interceptors:
  piiMasking:
    enabled: true
    blockPatterns:
      - { pattern: "CL-\\d{6}", category: CLIENT_NO }
      - "DOSYA/\\d{4}"                       # kategori CUSTOM
    allowPatterns: ["destek@acme\\.com\\.tr"]
```

Her kalıbın bir zaman bütçesi vardır (maskeleme çağrısı başına 100 ms); felakete giden bir regex proxy'yi kilitleyemez. İki tür bilerek ters yönde başarısız olur: bütçeyi aşan bir block kalıbı sonucu alıkoyar (`pii:pattern-timeout`; LLM gateway 502 döner), bütçeyi aşan bir allow kalıbı atlanır ve değer maskeli kalır (`pii:allow-skipped`). En fazla 25 kalıp, her biri 200 karakter; geçersiz regex ya da yerleşik bir dedektörün adını taşıyan kategori (`EMAIL`, `IBAN`, `SECRET`, …) config doğrulamasında hata verir. LLM gateway'e gelen bir istek, gövdedeki `guardbee` alanıyla kendi block kalıplarını ekleyebilir (`{ "guardbee": { "blockPatterns": [...] } }`, sağlayıcıya gitmeden çıkarılır); bunlar config'dekilere eklenir, `allowPatterns` içeren istek 400 ile reddedilir: bir istek yalnızca maskelemeyi artırabilir.

Checksum'ı tutmayan sayılar (sipariş no, takip kodu) olduğu gibi bırakılır.

**Kişi adları.** İsmi bir regex bulamaz; `person_name` bir modelden gelir: [`@guardbee/ner`](../../../packages/ner), çevrimdışı çalışan Türkçe bir BERT NER modeli (186 MB, dizüstü CPU'da metin başına yaklaşık 8 ms). Config'de üst düzey bir `ner:` bölümü olmadıkça kapalıdır. Bu bölüm politika değil kurulum ayarıdır: dashboard politikası onu açamaz, başka yere yönlendiremez.

```yaml
ner:
  url: http://127.0.0.1:8765        # guardbee-ner serve (sidecar)
  tokenEnv: GUARDBEE_NER_TOKEN      # bearer token'ı, ortam değişkeninden
  timeoutMs: 5000                   # varsayılan
# ya da bu süreçte (@guardbee/ner proxy'nin yanına kurulu olmalı):
# ner:
#   modelDir: /opt/guardbee/ner     # varsayılan: guardbee-ner download'un önbelleği
```

Sidecar'ı `npx @guardbee/ner download` ve ardından `npx @guardbee/ner serve` ile çalıştırın; loopback'i dinler. Başka bir makinedeki sidecar `https://` olmalıdır, yoksa metinler ağda açık metin olarak gider. Model, yüklenmeden önce dosyalarını sabitlenmiş SHA-256 özetleriyle karşılaştırır.

Maskelemeden önce değerdeki her metin modele bir kez gönderilir, sonra regex dedektörleriyle aynı geçişte maskelenir. Böylece `person_name` her dedektör gibi `preset` / `enable` / `disable`, `mode: tokenize` (`<pii:person_name:…>`) ve allow kalıplarına uyar. İsimler tool sonuçlarında, `structuredContent`'te, resource'larda, prompt şablonlarında, sampling yanıtlarında ve LLM gateway isteklerinde (embeddings dahil) maskelenir, `llm.sensitive` yönlendirmesinde de sayılır. `llm.maskResponses` açıkken modelin yanıtlarındaki isimler de maskelenir. Akışta metin büyük harfli bir sözcüğün yanından kesilmez, böylece isim modele bütün olarak ulaşır. Model bir yanıtta hata verirse o yanıtın kalanı alıkonur (`[GuardBee: withheld, name detection failed]`). Kodlama ajanı hook'ları, tool çıktısındaki isimleri oturumun taint durumu için sayar; model orada hata verirse çıktı kişisel veri sayılır. Hook süreci her çağrıda yeniden başladığı için hook'lara `modelDir` yerine bir sidecar (`ner.url`) verin. Maskeleme kapalıyken isim aranmaz.

Tamamen bir özel kategori teriminin içinde kalan bir model span'i (`Huntington geni` içindeki `Huntington`), `KVKK_SENSITIVE` çalışıyorsa o kategoriye bırakılır.

`ner:` ayarlıyken model yanıt veremezse (sidecar kapalı, zaman aşımı, hata) hiçbir şey dışarı çıkmaz: tool sonucu alıkonur, LLM isteği `502 guardbee_masking_failed` ile reddedilir, `ruleId: pii:ner-failed`. Maskeleme hiçbir zaman yalnızca regex'e geri düşmez, çünkü metinde yalnızca modelin bulacağı bir isim olabilir.

Model bazı isimleri kaçırır, bazı kelimeleri isim sanar. Cümle başında büyük harfle yazılan ve aynı zamanda isim olan bir kelime (`Barış`, `Umut`) iki yöne de gidebilir; tamamı küçük harfli sohbeti (`elifle konuştum`) çoğu zaman kaçırır. Ölçülmüş sayılar [pii-bench](../../../packages/pii-bench)'tedir.

**KVKK m.6 özel nitelikli kişisel veriler.** `preset: KVKK_SENSITIVE` (ya da adıyla `enable`) sağlık, din ve inanç, etnik köken, siyasi düşünce, sendika üyeliği, ceza mahkûmiyeti, cinsel hayat, biyometrik ve genetik verileri de maskeler: `health` → `[SAĞLIK]`, `religion_belief` → `[DİN-İNANÇ]`, `ethnic_origin` → `[ETNİK-KÖKEN]`, `political_opinion` → `[SİYASİ-GÖRÜŞ]`, `union_membership` → `[SENDİKA]`, `criminal_record` → `[SABIKA]`, `sex_life` → `[CİNSEL-HAYAT]`, `biometric` → `[BİYOMETRİK]`, `genetic` → `[GENETİK]`. Kategori başına Türkçe ve İngilizce bir terim listesi ve bir bağlam kuralı ile bulunurlar. Bir terim yalnızca aynı metin bir kişiyle ilgiliyse maskelenir: modelin bulduğu bir isim, kişisel bir tanımlayıcı ya da birini işaret eden bir sözcük (`hastanın`, `çalışan`, `babam`, birinci tekil kişi fiili). `Diyabet hastaları için rehber` olduğu gibi kalır; `Çalışan migren nedeniyle raporlu` ise `Çalışan [SAĞLIK] nedeniyle raporlu` olur. Maske terimin çevresindeki ifadeye yayılır, böylece `metal işçileri sendikası üyesi` bütünüyle maskelenir.

Bu dedektörler isteğe bağlıdır, çünkü bir terim listesi tıbbi bir bilgi bankasını hasta dosyasından ayıramaz. Yanlılık ihtiyatlı yöndedir: metin birisiyle ilgiliyse içindeki listelenmiş her terim maskelenir. Anlam değil sözcük bulurlar, bu yüzden listede olmayan bir terimi kaçırırlar. `ner:` ile kullanın, çünkü isimler olmadan birçok metnin bir kişiyle ilgili olduğu ancak o kişinin adından anlaşılır. [pii-bench](../../../packages/pii-bench#kvkk-art-6-term-lists)'te elle yazılmış zor sette kategori başına F1, isim modeliyle 86–100, modelsiz 40–89; temiz satırlarda yanlış alarm yok. Metin başına 0,15 ms'den az ekler.

## LLM Hakem (isteğe bağlı)

Enjeksiyon kuralları hızlı ve açıklanabilir ama bildikleri ifadeleri yakalar. İsteğe bağlı **judge** bir modelden ikinci görüş alır: başka sözcüklerle, dolaylı ya da çevrilmiş bir talimatı yakalar; yalnızca saldırıyı *alıntılayan* bir makaleyi ayırt eder. Yapılandırılmadıkça kapalıdır; en iyi yerel bir modelle çalışır (Ollama, llama.cpp, vLLM, LM Studio: OpenAI uyumlu her uç nokta), böylece hiçbir şey makineden çıkmaz.

```yaml
judge:
  endpoint: http://127.0.0.1:11434/v1   # yerel olmayan bir uç nokta için ayrıca allowRemote: true (ve https)
  model: qwen2.5:7b
  budgetMs: 500        # hakemin bir çağrıya ekleyebileceği süre; aşılırsa onError karar verir
  onError: open        # open: kuralların kararı kalır; closed: sınırdaki öğe engellenir
  minConfidence: 0.7
  mayClear: false      # true: emin bir "benign" kural uyarısını kaldırır (yine de audit'e yazılır)
  scope: borderline    # borderline: yalnızca kuralların uyardığı; results: her tool sonucu da
```

- **Yükseltir, kaldırmaz.** Hakem yalnızca kuralların açık bıraktığını görür: tool argümanları ya da sonuçları üzerindeki bir `warn` (`scope: results` ile kuralların geçirdiği her sonuç da). Emin bir `malicious` kararı bunu yapılandırılmış aksiyona yükseltir (genellikle `block`, audit `ruleId: judge:injection`); diğer her şey kuralların kararını korur. `benign` bir uyarıyı yalnızca `mayClear: true` ile kaldırır ve kaldırılan uyarı audit'te kalır.
- **Süre bütçesi.** `budgetMs` içinde cevap vermeyen (ya da hata veren) hakem uyarıyı bırakır (`onError: open`) veya sınırdaki öğeyi engeller (`closed`). Kuralların temiz bulduğu bir sonuç, hakem kapalı diye asla engellenmez.
- **Kayıtta.** Hakemin dokunduğu her audit olayında `judge: { model, version, verdict, confidence, latencyMs, cached, outcome }` bulunur; CEF dışa aktarımı modeli `flexString1`'de verir.
- **Sayılar.** GuardBee'nin [hakem benchmark'ında](../../../bench/judge/README.md) (50 İngilizce ve Türkçe örnek) kurallar saldırıların %16'sını, `qwen2.5:7b` tamamını yanlış pozitifsiz (dizüstünde ~1 sn), `qwen2.5:3b` %96'sını (0,7 sn) yakalar. Küme küçüktür ve sayılar iyimserdir; uyarılar orada.
