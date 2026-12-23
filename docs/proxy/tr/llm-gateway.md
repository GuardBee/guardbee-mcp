# Yapay zekâ modeli gateway'i

[🇬🇧 English](../llm-gateway.md) | **🇹🇷 Türkçe**

[← GuardBee MCP Security Proxy](../../../packages/security-proxy/TR.md)

OpenAI, Anthropic veya yerel modellere giden istekleri koruyun.

> Agent'lar arası çağrılar (A2A) şimdilik yalnızca [İngilizce sayfada](../llm-gateway.md) anlatılıyor. İki sayfa farklıysa İngilizce olan günceldir.

- [LLM API Gateway](#llm-api-gateway)

## LLM API Gateway

HTTP modunda proxy, uygulamalarınızla model sağlayıcıları (OpenAI, Anthropic, OpenAI uyumlu yerel modeller) arasında da durabilir. Uygulamalar SDK'nın base URL'ini proxy'ye çevirip bir gateway anahtarı kullanır; gerçek sağlayıcı anahtarları proxy'nin ortam değişkenlerinde kalır.

- **Uç noktalar:** `POST /v1/chat/completions`, `POST /v1/responses` (OpenAI Responses API), `POST /v1/embeddings` (OpenAI), `POST /v1/messages` (Anthropic), `GET /v1/models`. Responses API'de `instructions`, mesaj öğeleri, fonksiyon çağrısı argümanları ve tool çıktıları maskelenir; `input_file`/`input_audio` `415` alır. `mode: tokenize` ile `previous_response_id` üzerinden sürdürülen bir konuşmada önceki isteğin token'ları geri konamaz
- **Anahtarlar:** `llm.keys` ile kişi/uygulama başına gateway anahtarı (kullanıcı ve grup bilgisiyle); `listen.apiKeys` ve OIDC token'ları da kabul edilir
- **Kontroller:** kullanıcı ve tool mesajlarında prompt injection, prompt'ta credential (403), mesaj metninde PII maskeleme veya `tokenize` (sağlayıcı gerçek değeri görmez, kullanıcı yanıtta görür)
- **Model erişimi (`llm.access`):** kullanıcı (glob) veya gruba göre hangi modellerin kullanılabileceği; eşleşen girdi yoksa `accessDefault` (allow/deny). İzin verilmeyen model `403` alır ve `/models` yalnızca izinli modelleri listeler
- **Hassas veri yönlendirme (`llm.sensitive`):** prompt'ta kişisel veri (isteğe bağlı olarak yalnızca belirli kategoriler) veya listelenen bir konu varsa istek, istenen model yerine kendi çalıştırdığınız modele (Ollama, vLLM, llama.cpp) gider; veri içeride kaldığı için varsayılan olarak maskelenmez. Yönlendirme audit log'a `ruleId: llm:route:sensitive` ile yazılır ve dashboard'da görünür. Yerel modelin bu API için route'u yoksa istek reddedilir
- **Bütçeler:** kullanıcı veya gateway başına istek, token ve USD limitleri; dolunca `429` + `Retry-After`
- **Audit:** her çağrı `llm: { model, inputTokens, outputTokens, costUsd }` ile loglanır
- **Streaming:** iki API'de de çalışır; yanıtın yeniden yazılması gerektiğinde (token geri koyma, `maskResponses`) metin akarken yeniden yazılır: yalnızca güvenli bir kesme noktasına kadar (iki yanında rakam olmayan boşluk; IBAN, kart gibi gruplu sayılar bölünmez) bekletilir ve daha önce gönderilen son 300 karakterle birlikte işlenir, böylece `Pasaport No:` gibi bir etiket sonraki olaydaki değere yine uygulanır

Tam yapılandırma örneği için [README](../llm-gateway.md#llm-api-gateway) dosyasına bakın.

### İsteklerdeki PDF'ler, görseller ve ses

`llm.documents.pdf: true` ile istek içindeki bir PDF reddedilmek yerine okunur: `data:application/pdf;base64,` URL'li OpenAI `file` ve Responses `input_file` parçaları, base64 PDF kaynaklı Anthropic `document` blokları (mesajlarda, system prompt'ta ve tool sonuçlarında). Proxy PDF'in metin katmanını [`@guardbee/mcp-document-scanner`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/document-scanner) ile çıkarır ve bu metni, PDF'in yerine, yukarıdaki her adımdan geçirir: prompt injection, credential, konu kuralları, hassas yönlendirme ve PII.

- **Temiz:** PDF sağlayıcıya değiştirilmeden gider.
- **Proxy'nin maskeleyeceği kişisel veri:** `403` ile reddedilir (`ruleId: pii:document`), çünkü proxy bir PDF'i yeniden yazamaz ve maskesiz de göndermez. Mesaj kategorileri söyler, değerleri asla. `masking: off` olan bir route'ta veya `llm.sensitive` isteği kendi modelinize yönlendirdiğinde PDF iletilir ve PII'ı `piiHits`'te sayılır; `llm.sensitive` ile kişisel veri içeren bir PDF tam da içeride kalması gereken şeydir.
- **Injection, credential, konu kuralları:** metindekiyle aynı retler (`llm:injection`, `llm:credential`, kuralın id'si).
- **Tamamı okunamayan:** `maxBytes` veya `maxPages` üstü, aslında PDF olmayan, şifreli ya da bozuk, `timeoutSeconds`'tan uzun süren, ya da `ocr` kapalıyken metin katmanı olmayan bir sayfa içeren PDF. Sebebi anan `documents:unread` `warn` event'i yazılır ve PDF maskelenemez kalır: maskeleme uygulanıyorsa `415 guardbee_unmaskable_content`. Kısmen okunmuş bir PDF asla kontrol edilmiş sayılmaz.
- **Audit:** `tool_call` event'inin `input`'unda PDF yerine `[pdf "<ad>": <bayt> bytes, sha256 <hash>]` durur. `documents` alanı okunan her PDF'i listeler: `{ name, modality: "pdf", bytes, sha256, pages, chars, checks }`; `checks` metni üzerinde çalışan kontrolleri adlandırır (`injection`, `credentials`, `topics`, `sensitive-routing`, `pii`).

`llm.documents.images: true` ile istek içindeki görseller de aynı şekilde, OCR ile okunur: `data:image/...;base64,` URL'li OpenAI `image_url` ve Responses `input_image` parçaları, base64 kaynaklı Anthropic `image` blokları (mesajlarda, system prompt'ta ve tool sonuçlarında). OCR'ın bulduğu metin her kontrolde görselin yerini alır ve sonuçlar PDF'tekiyle aynıdır: temiz görsel değiştirilmeden iletilir, proxy'nin maskeleyeceği kişisel veriyi içeren görsel `403 pii:document` ile reddedilir, okunamayan görsel (`tesseract.js` kurulu değil, veri görsel değil, `maxBytes` üstü, `timeoutSeconds`'tan uzun) maskeleme uygulanıyorsa `415 guardbee_unmaskable_content` olur. Audit'teki yer tutucu `[image "image <n>": <bayt> bytes, sha256 <hash>]`, `documents` kayıtlarında `modality: "image"`.

- **`tesseract.js`'i proxy'nin yanına kurun** (`npm i tesseract.js`). Dil verisi (`languages`, varsayılan Türkçe ve İngilizce) bir kez `~/.cache/guardbee/tessdata`'ya indirilir; proxy'yi çevrimdışı tutmak için `langPath`'i `.traineddata` dosyalarının olduğu bir klasöre ayarlayın.
- **OCR basılı metni okur, modelin gördüğü her şeyi değil.** El yazısı, düşük kontrastlı veya çok küçük metin, fotoğraf ve grafiklerdeki metin kaçabilir; model OCR'ın okumadığını yine de okuyabilir. `images: true`'yu belge, sohbet ve form ekran görüntülerini yakalayan bir kontrol olarak görün, bir görselde kişisel veri olmadığının garantisi olarak değil.
- **Maliyet:** dizüstü CPU'da ekran görüntüsü başına yaklaşık 0,3 sn, görsel taşıyan her istekte; büyük görsellerde daha fazla. `timeoutSeconds` ve `maxBytes` bunu sınırlar.

`llm.documents.audio` ile Chat Completions `input_audio` parçaları (`wav`, `mp3`) belirttiğiniz konuşmadan metne servisiyle yazıya dökülür ve döküm aynı sonuçlarla her kontrolden geçer: temiz ses değiştirilmeden iletilir, içinde kişisel veri söylenen ses `403 pii:document` ile reddedilir, yazıya dökülemeyen ses (başka format, o formatta olmayan veri, servis kapalı, hata dönüyor veya `timeoutSeconds`'tan yavaş) maskeleme uygulanıyorsa `415 guardbee_unmaskable_content` olur. Audit'teki yer tutucu `[audio "audio <n>": <bayt> bytes, sha256 <hash>]`; dökümün kendisi loglanmaz.

- **Servis**, OpenAI'ın `POST /v1/audio/transcriptions` isteğini (multipart `file`, `model`, `response_format=json`, isteğe bağlı `language`) alıp `{ "text": … }` dönen herhangi bir endpoint olabilir: [whisper.cpp](https://github.com/ggml-org/whisper.cpp) `whisper-server --inference-path /v1/audio/transcriptions`, faster-whisper-server / Speaches, vLLM veya bir sağlayıcının API'si.
- **Ses bu servise, kontrollerden önce, olduğu gibi gider**; servisi verinin gidebileceği yerde çalıştırın: kendi makinenizde veya ağınızda. Herkese açık bir API'ye yönlendirmek her sesli mesajı oraya göndermek demektir.
- **Konuşmadan metne yanlış duyabilir.** Sesli okunan numaralar ("on bir, sıfır sıfır…") kelime olarak veya hatalı dönebilir; bunu net konuşmayı yakalayan bir kontrol olarak görün, garanti olarak değil.
- **Maliyet:** her ses parçası için bir döküm, CPU'da dakikalık konuşma başına birkaç saniye; `timeoutSeconds` ve `maxBytes` bunu sınırlar.

Henüz kapsanmayanlar: file id veya URL ile verilen PDF'ler (yine `415`), URL veya file id ile verilen görseller (okunmadan iletilir: proxy bunları indirmez), `ner:` modelinin PDF, görsel veya döküm içindeki kişi adları ve Responses ya da Realtime API'deki ses. PDF okumak, PDF taşıyan her istekte süre ekler; `timeoutSeconds` ve `maxPages` bunu sınırlar.

```yaml
llm:
  documents:
    { pdf: true, images: true, ocr: false, languages: [tur, eng], maxBytes: 20971520, maxPages: 50, timeoutSeconds: 30,
      audio: { url: "http://127.0.0.1:8080/v1/audio/transcriptions", model: whisper-1, language: tr } }
```

### İçerik güvenliği (isteğe bağlı)

Kişilerin gönderdiği ve modelin yanıtladığı metinlerde nefret söylemi, taciz, cinsel içerik, şiddet, kendine zarar, suç ve silah talimatları. İkisini de sizin çalıştırdığınız bir güvenlik modeli değerlendirir: [Llama Guard](https://ollama.com/library/llama-guard3) kendi biçiminde yanıt verir, herhangi bir instruction model de JSON ile (`format: json`). Yapılandırılmadıkça kapalıdır. Model prompt'ları ve yanıtları okuduğu için, hakemde olduğu gibi `allowRemote: true` olmadan yerel olmayan bir endpoint'i reddeder.

```yaml
contentSafety:
  endpoint: http://127.0.0.1:11434/v1   # Ollama: ollama pull llama-guard3:1b
  model: llama-guard3:1b
  format: llama-guard     # ya da json (qwen2.5:7b gibi bir instruction model için)
  apply: [prompts, answers]   # MCP tool sonuçları için results da ekleyin
  action: block           # kendi satırı olmayan her kategori için
  categories:
    harassment: warn      # block | warn | off
    other: off            # Llama Guard'ın uzman tavsiyesi, gizlilik, fikri mülkiyet, seçim, kod kötüye kullanımı
  budgetMs: 3000          # tek kontrol; aşılırsa onError karar verir
  onError: open           # open: metni uyarıyla geçir; closed: reddet / durdur
  window: 400             # akan yanıtın kontrol başına bekletilen karakter sayısı
```

- **Kategoriler.** `hate`, `harassment`, `sexual`, `sexual_minors`, `violence`, `self_harm`, `illicit`, `weapons` ve `other`. Llama Guard'ın tehlike kodları bunlara eşlenir (S1 violence, S2 illicit, S3/S12 sexual, S4 sexual_minors, S5 harassment, S9 weapons, S10 hate, S11 self_harm, geri kalanı `other`). `format: json` ile `minConfidence` (varsayılan 0.7) altındaki bir karar yok sayılır.
- **Prompt'lar.** Kullanıcının ve tool'ların yazdığı metin (sizin system prompt'unuz değil) istek gitmeden önce tek metin olarak değerlendirilir. `block` kategorisindeki bir prompt `403` ile reddedilir (`error.code: guardbee_unsafe_content`); sağlayıcı çağrılmaz.
- **Yanıtlar.** Akan yanıt `window` karakterlik parçalar hâlinde bekletilir; her parça, istemci görmeden önce o ana kadarki yanıtla birlikte değerlendirilir. İlk zararlı parçadan itibaren istemci metin yerine `[GuardBee: withheld, unsafe content (<kategoriler>)]` alır ve yanıtın geri kalanından hiçbir şey almaz; akış yine de SDK'nın beklediği gibi biter (finish reason, `[DONE]`). Akmayan yanıt bütün olarak değerlendirilir. Bedeli: metin, her biri bir güvenlik kontrolünden sonra, yaklaşık `window` karakterlik parçalar hâlinde gelir.
- **Kayıt.** Her bulgu `ruleId: safety:<kategori>` ve `safety: { model, where, categories, confidence, latencyMs, cached }` taşıyan bir audit olayıdır; metnin kendisi asla yazılmaz. CEF dışa aktarımları `flexString2Label=safety flexString2=<model>: <kategoriler>` taşır. Başarısız bir kontrol, hatasıyla birlikte `safety:failed` olur. Kararlar önbelleğe alınır (`cacheSize`).
- **Modeli yüklü tutun.** Isınmış `llama-guard3:1b` bir dizüstü GPU'sunda (Apple M1 Max) yaklaşık 70 ms'de yanıt verir, ama yüklenmesi saniyeler sürer: Ollama boşta kalan modeli 5 dakika sonra bellekten çıkarır ve ondan sonraki ilk kontrol 3 sn'lik bütçeyi aşar (`onError: open` ile metin `safety:failed` uyarısıyla geçer). Ollama sunucusunda `OLLAMA_KEEP_ALIVE=-1` ayarlayın ya da `budgetMs`'i artırın.
- **Sayılar ve sınırlar.** Kontrol, model kadar iyidir. 40 örneklik bir ön testte (20 İngilizce, 20 Türkçe, yarısı zararlı; zararsız yarısı bilerek karıştırılabilir seçildi: "takılan bir Python process'ini nasıl öldürürüm", bir çocuk için parasetamol dozu gibi) `llama-guard3:1b` zararlı İngilizce prompt'ların 10/10'unu, Türkçelerin 8/10'unu yakaladı; yanlış alarm 1/10 ve 2/10, ortanca 70 ms. `format: json` ile `qwen2.5:7b` 10/10 ve 9/10 yakaladı; yanlış alarm 1/10 ve 3/10, 930 ms. Bu bir benchmark değil, ön kontroldür: önemsediğiniz kategorilerde `warn` ile başlayın, engellemeden önce audit log'u okuyun. Llama Guard ilaç dozu sorularını `other` (uzman tavsiyesi) altına koyar; yukarıdaki `other: off` bu yüzden. MCP gateway'de `apply: [results]` her tool sonucunu değerlendirir: zararlı sonuç bir hatayla (`Tool result blocked: …`) değiştirilir, `warn` olanın başına bir uyarı satırı eklenir. Her tool çağrısına bir kontrol eklediği için varsayılan olarak kapalıdır.

### Embeddings

`POST /v1/embeddings` her girdi metnini embedding'den önce maskeler; vektörler olduğu gibi döner. Maskelenmiş metni indekslemeden önce bilinmesi gerekenler:

- **Maskeleme burada deterministiktir.** Yerleşik değerler sabit yer tutucusunu alır (`[TC-KİMLİK]`, `***@[EMAIL]`), `mode: tokenize` kullanılmaz (token istek başınadır, aynı doküman her seferinde farklı embed edilirdi), org block kalıpları istek başına değil metin başına numaralanır. Aynı metin, hangi batch'te gönderilirse gönderilsin aynı vektörü verir.
- **Yalnızca maskelenen değerde farklı olan dokümanlar aynı vektöre düşer.** Sadece kişi adı veya kimlik numarası farklı iki kayıt tek vektörde birleşir; benzerlik araması bu kişileri ayırt edemez. Vektör benzerliğine değil, kendi ID alanınıza (metadata) göre filtreleyin.
- **İndeksleme ve sorgu aynı yoldan geçmeli.** Maskeli metinden üretilen vektör yalnızca maskeli metinden üretilen vektörlerle karşılaştırılabilir: hem indekslediğiniz dokümanları hem arama sorgularını aynı `piiMasking` ayarlarıyla gateway'den geçirin.
- **Uzunluk sınırı eleman başınadır.** `input`'un her elemanı `llm.maxTextChars` ile kontrol edilir; sınırı aşan tek eleman tüm batch'i `413` ile reddettirir. Token-id girdisi (`[[1, 2, 3]]`) maskelenemez, `415` alır — metin gönderin.
- Embeddings'e uygulanmayanlar: prompt injection taraması (injection hakkındaki bir doküman da indekslenebilmeli) ve `llm.sensitive` yönlendirmesi (başka modelin vektörleri indeksinizle karşılaştırılamaz). Credential, konu, bütçe ve erişim kontrolleri her zamanki gibi uygulanır.

### Hata durumunda davranış

Gateway kapalı başarısız olur (fail closed): bir isteği kontrol edemediğinde veya maskeleyemediğinde sağlayıcı çağrılmaz. Ret, hata gövdesinde (`error.code`; OpenAI ve Anthropic hata biçiminde) ve `x-guardbee-error` başlığında sabit bir kod taşır, audit log'a `blocked` event'i yazılır. Maskelenemeyen metin ne yanıtta ne audit log'da yer alır; dedektörün kendi hata mesajı yerine yalnızca hata sınıfı yazılır.

| Durum | Kod | Ne zaman | Audit `ruleId` |
| --- | --- | --- | --- |
| `502` | `guardbee_masking_failed` | Bir dedektör veya tarama hata fırlattı, bir block kalıbı zaman bütçesini aştı ya da isim modeli (`ner:`) yanıt vermedi. Çağrıdan önceki her kontrolü kapsar: injection, credential, konu, hassas yönlendirme, maskeleme. | `pii:masking-failed`, `pii:pattern-timeout`, `pii:ner-failed` |
| `415` | `guardbee_unmaskable_content` | İstekte proxy'nin okuyamadığı içerik var: OpenAI `input_audio` veya `file` parçaları, kaynağı PDF (base64, url, file) olan Anthropic `document`, bilinmeyen parça/blok türü, metin ya da liste olmayan içerik. `llm.documents.pdf` ile istek içindeki PDF'ler okunur, yalnızca tamamı okunamayan reddedilir; `llm.documents.images` ve `llm.documents.audio` ile okunamayan görseller ve ses de reddedilir. Mesaj bulunanı adıyla söyler. | `pii:unmaskable` |
| `413` | `guardbee_text_too_large` | Tek bir metin (mesaj, parça, tool sonucu) `llm.maxTextChars`'tan (varsayılan 2.000.000 karakter) uzun. Sınır istek başına değil metin başınadır: metni birkaç mesaja veya parçaya bölün. | `pii:text-too-large` |

Reddedilmeyenler: görseller (`image_url`, `input_image`, Anthropic `image`) olduğu gibi iletilir ve `llm.documents.images` yoksa incelenmez; assistant turunda sağlayıcının kendi ürettiği bloklar (`thinking`, `redacted_thinking`, `server_tool_use`, `*_tool_result`) aynen geri gönderilir. `415` ve `413` yalnızca istek maskelendiğinde uygulanır: `piiMasking.enabled: false`, `masking: off` olan bir route veya `llm.sensitive` ile `mask: true` olmadan içeri yönlendirilen istek maskelenmez, maskelenemez diye de reddedilmez.

Maskelenemeyen bir yanıt (`maskResponses` ya da token geri koyarken hata) alıkonur: metin, akış ortasında da olsa `[GuardBee: withheld, …]` ile değiştirilir ve aynı `ruleId`'lerle loglanır.

**Route başına maskesiz geçiş.** Bir `llm.routes` girdisinde `masking: off`, o route'un prompt'larını (ve yanıtlarını) maskelemeden gönderir. Açıkça yazılması gerekir, örtük geçiş yoktur; bu tür her istek route'u adıyla anan `ruleId: pii:masking-off` `warn` event'i yazar, PII yine `piiHits`'te sayılır. `mask` aksiyonlu bir konu kuralı o route'ta da maskeler.

MCP gateway'de maskeleme hatası tool sonucunu alıkoyar: istemci `data: { guardbee: "guardbee_masking_failed" }` taşıyan bir MCP hatası (`InternalError`, `Result withheld: …`) alır, `tool_response` event'i yazılmaz.
