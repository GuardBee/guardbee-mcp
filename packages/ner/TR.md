# @guardbee/ner

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/ner.svg)](https://www.npmjs.com/package/@guardbee/ner)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/ner.svg)](https://www.npmjs.com/package/@guardbee/ner)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/LICENSE)

Türkçe metinlerdeki kişi adlarını bulur; böylece metin bir yapay zekâya ulaşmadan maskelenebilirler. Sabit kurallar bir kimlik numarasını veya e-posta adresini tanıyabilir ama bir adı tanıyamaz; bu paket bunun için küçük bir dil modeli kullanır. Kendi bilgisayarınızda, ekran kartı gerektirmeden çalışır. MCP sunucusu değil, bir kütüphanedir.

## Kurulum

```bash
npm install @guardbee/ner
npx guardbee-ner download     # model, yaklaşık 186 MB
npx guardbee-ner detect "Av. Mehmet Karaca dosyayı aldı"
```

Node.js 18 veya üstü gerekir.

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Yalnızca `download` çalıştırdığınızda `huggingface.co`. Sonrasında internet olmadan çalışır. |
| **Okudukları** | Verdiğiniz metin ve model dosyaları. |
| **Değiştirdikleri** | Modeli `~/.cache/guardbee/ner` içine kaydeder. Yerini `GUARDBEE_NER_CACHE` veya `--dir` değiştirir. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Paketin kendisi hiçbir script çalıştırmaz. Modeli çalıştıran bağımlılığı `onnxruntime-node`, kendi yerel kitaplığını hazırlayan bir kurulum script'i içerir. |

İndirilen dosyalar sabit SHA-256 değerleriyle karşılaştırılır; farklıysa model yüklenmez. Metinler hiçbir zaman kaydedilmez.

## Kullanım

**Kodunuzda**

```ts
import { NerModel } from "@guardbee/ner";
import { maskPiiInText } from "@guardbee/guard-core";

const ner = await NerModel.load();
const text = "Müşteri Ayşe Yılmaz'ın TC'si 10000000146";
const [found] = await ner.detect([text]);
maskPiiInText(text, undefined, undefined, undefined, () => found);
// → "Müşteri [KİŞİ]'ın TC'si [TC-KİMLİK]"
```

**Ayrı bir servis olarak**; böylece modeli uygulamanız yüklemek zorunda kalmaz:

```bash
GUARDBEE_NER_TOKEN=change-me npx guardbee-ner serve --port 8765
curl -s localhost:8765/v1/detect -H 'authorization: Bearer change-me' \
  -d '{"texts":["DAVACI: AYŞE YILMAZ"]}'
# {"spans":[[{"start":8,"end":19,"detector":"person_name"}]]}
```

`--host` vermediğiniz sürece yalnızca kendi bilgisayarınızı dinler. Ağa açarsanız `GUARDBEE_NER_TOKEN` ayarlayın. Hazır olunca `GET /healthz` yanıt verir.

**GuardBee proxy'sinde** kullanmak için [security-proxy](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-proxy) sayfasına bakın.

**İnterneti olmayan bir bilgisayarda** kullanmak için `download` komutunu başka yerde çalıştırın, klasörü kopyalayın ve `npx guardbee-ner verify --dir <klasör>` ile kontrol edin.

## Bir şey ters giderse

Eksik veya değişmiş bir model dosyası ya da başarısız bir algılama hata verir. Her hatayı "bu metni gönderme" olarak yorumlayın: kontrol edilmemiş bir metin hiçbir zaman temiz sayılmamalıdır.

## Ne kadar doğru

| [pii-bench](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/pii-bench/README.md) testi | F1 puanı |
|---|---|
| Üretilmiş metinler | 99,5 |
| Elle yazılmış zor adlar | 97,1 |

Apple M1 Max üzerinde belgelerin yarısı en fazla 8 ms, %95'i en fazla 15 ms sürer. Kullanılan model [akdeniz27/bert-base-turkish-cased-ner](https://huggingface.co/akdeniz27/bert-base-turkish-cased-ner) (MIT lisanslı).

## Sınırlar

- Yalnızca kişi adlarını bulur; yer ve kurum adlarını bulmaz.
- Barış, Umut, Deniz gibi aynı zamanda ad olan kelimeler cümle başında yanlış yorumlanabilir.
- Sohbetlerdeki gibi küçük harfle yazılmış adlar daha sık kaçırılır.
- Bir kurum adının içindeki kişi adı da maskelenebilir.
- Türkçe metinler için yapılmıştır.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ner/LICENSE) © GuardBee
