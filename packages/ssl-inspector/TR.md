# @guardbee/mcp-ssl-inspector

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-ssl-inspector.svg)](https://www.npmjs.com/package/@guardbee/mcp-ssl-inspector)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-ssl-inspector.svg)](https://www.npmjs.com/package/@guardbee/mcp-ssl-inspector)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Bir sitenin TLS ayarlarını AI asistanınızdan ya da CI'dan kontrol edin: Sertifika geçerli mi, ne zaman bitiyor, sunucu hâlâ eski protokolleri veya zayıf şifreleri kabul ediyor mu? Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/ssl-inspector?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ssl-inspector)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=ssl-inspector)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-ssl-inspector -- npx -y @guardbee/mcp-ssl-inspector
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-ssl-inspector": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-ssl-inspector"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-ssl-inspector inspect example.com
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> guardbee.ai'nin sertifikası geçerli mi, sunucu eski bir şey kabul ediyor mu?

Şuna benzer bir rapor alırsınız (kısaltılmış; araç çıktısı İngilizcedir):

```
┌─ guardbee.ai:443
│  Protocol  : TLSv1.3
│  Chain     : depth=3 valid=yes
│  Accepts   : TLS 1.2, TLS 1.3
│  Validity  : Dec  4 12:55:54 2026 GMT → Mar  4 12:55:53 2027 GMT (expires in 71 days)
│  HSTS      : enabled (max-age=63072000, includeSubdomains)
│  ⚠️  2 issue(s) found:
│    [LOW] The server does not staple an OCSP response (clients must ask the CA themselves)
│    [LOW] No CAA DNS record: any certificate authority may issue certificates for this domain
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Yalnızca adını verdiğiniz sunucular ve DNS çözümleyiciniz. TLS el sıkışmaları yapar, HSTS başlığını okumak için de tek bir HTTPS `HEAD` isteği gönderir. |
| **Okudukları** | CLI kullanırken bulunduğunuz klasördeki ya da en fazla dört üst klasördeki `guardbee.yml`. |
| **Değiştirdikleri** | Hiçbir şey; ne makinenizde ne de kontrol ettiği sunucuda. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

MCP sunucusu `localhost`, `10.0.0.0/8` ve `192.168.0.0/16` gibi özel adreslere bağlanmayı reddeder; herkese açık bir alan adı böyle bir adrese çözülse bile. Böylece kimse onu ağınızın içine ulaşmak için kullanamaz. İç servisleri kontrol etmek için sunucunun `env` ayarına `GUARDBEE_SSL_ALLOW_PRIVATE=1` ekleyin. Bulut metadata adresleri her durumda reddedilir. CLI'ı siz çalıştırdığınız için o, bu ayar olmadan da özel adreslere ulaşabilir.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `inspect_ssl` | Tek bir sunucuyu eksiksiz kontrol etmek: sertifika, protokoller, şifreler ve HSTS |
| `inspect_ssl_bulk` | Birden çok sunucuyu aynı anda kontrol etmek |
| `check_cert_expiry` | Birden çok sunucunun sertifika bitiş tarihini görmek |
| `get_cert_info` | Bir sertifikanın ayrıntılarını okumak: adlar, veren kurum, seri numarası, parmak izi |

Normal bir bağlantı yalnızca iki tarafın da desteklediği en iyi protokolü gösterir. Bu yüzden TLS 1.0'ı *da* kabul eden bir sunucu sorunsuz görünür. `inspect_ssl` bunu yakalamak için her biri tek bir eski seçeneği deneyen yaklaşık sekiz ek el sıkışma yapar. `inspect_ssl_bulk`, `probes: true` ile istemediğiniz sürece bunları atlar.

## Neleri bulur

**Sertifika**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `CERT_EXPIRED` | Kritik | Sertifikanın süresi dolmuş |
| `CERT_EXPIRY_CRITICAL` | Kritik | 7 günden az kalmış |
| `CERT_EXPIRY_SOON` | Yüksek | 21 günden az kalmış. Otomatik yenileme genelde 30 gün kala yapılır, büyük ihtimalle çalışmıyordur |
| `CERT_EXPIRY_WARN` | Orta | 30 günden az kalmış |
| `HOSTNAME_MISMATCH` | Kritik | Sertifika başka bir ada ait |
| `CERT_REVOKED` | Kritik | Veren kurum sertifikayı iptal etmiş |
| `CERT_SELF_SIGNED` | Yüksek | Kendinden imzalı, tarayıcılar güvenmez |
| `CERT_CHAIN_INCOMPLETE` | Yüksek | Sunucu ara sertifikasını göndermiyor |
| `CERT_CHAIN_INVALID` | Yüksek | Zincir başka bir nedenle doğrulanamıyor |
| `WEAK_KEY` | Yüksek veya kritik | 2048 bitten kısa RSA (1024 altı kritik) ya da 256 bitten kısa EC anahtarı |
| `WEAK_SIGNATURE` | Yüksek | SHA-1 veya MD5 ile imzalanmış |
| `CERT_NO_SAN` | Orta | Sertifikada hiç alan adı listelenmemiş |

**Sunucu ayarları**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `OBSOLETE_PROTOCOL` | Kritik | SSLv2 veya SSLv3 kullanıyor |
| `DEPRECATED_PROTOCOL` | Yüksek | TLS 1.0 veya 1.1 kabul ediyor |
| `WEAK_CIPHER` | Yüksek veya kritik | NULL, EXPORT, RC4 (kritik) ya da 3DES (yüksek) kabul ediyor |
| `WEAK_CIPHER_STRENGTH` | Yüksek | Seçilen şifrenin anahtarı 128 bitten kısa |
| `WEAK_DH` | Yüksek veya kritik | 2048 bitten küçük Diffie-Hellman grubu (1024 altı kritik) |
| `NO_FORWARD_SECRECY` | Orta | RSA anahtar değişimini kabul ediyor; çalınan bir anahtar, kaydedilmiş trafiği çözebilir |
| `NO_HSTS` | Orta | Tarayıcılara her zaman HTTPS kullanmaları söylenmiyor |
| `HSTS_SHORT_MAX_AGE` | Düşük | HSTS süresi 180 günden kısa |
| `NO_TLS13` | Düşük | TLS 1.3 desteklenmiyor |
| `NO_OCSP_STAPLING` | Düşük | İstemciler iptal durumunu veren kuruma kendileri sormak zorunda |
| `NO_CAA` | Düşük | Her sertifika kurumu bu alan adı için sertifika verebilir |

**Bağlantı**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `CONNECTION_ERROR`, `TIMEOUT` | Yüksek | Sunucu kontrol edilemedi |
| `ADDRESS_REFUSED` | Yüksek | Adres özel veya ayrılmış olduğu için bağlantı kurulmadı |

## CI'da kullanım

```yaml
name: Certificates
on:
  schedule:
    - cron: "0 9 * * 1" # Pazartesi 09:00

jobs:
  tls:
    runs-on: ubuntu-latest
    steps:
      - run: npx -y @guardbee/mcp-ssl-inspector inspect example.com api.example.com --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `high` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`, `low` |
| `--port=<n>` | `443` | Portu belirtilmeyen sunucular için port. `example.com:8443` yazımı da çalışır |
| `--no-probes` | kapalı | Ek el sıkışmaları atlar |
| `--format=json` | `text` | Programların okuyabileceği çıktı |

Yalnızca tarihleri kontrol etmek için `inspect` yerine `expiry` kullanın. Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
ssl-inspector:
  fail-on: high
  hosts:
    - example.com
    - api.example.com
```

## Sınırlar

- Yalnızca belirttiğiniz portlardaki TLS'i kontrol eder. Açık port taramaz, arkadaki uygulamayı test etmez.
- Node.js 22; 3DES, RC4 ve EXPORT şifrelerini sunamadığı için bunları test edemez. Rapor bunları güvenli saymaz, `Not tested` satırında gösterir.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/ssl-inspector/LICENSE) © GuardBee
