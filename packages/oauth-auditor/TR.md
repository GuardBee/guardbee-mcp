# @guardbee/mcp-oauth-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-oauth-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-oauth-auditor)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-oauth-auditor.svg)](https://www.npmjs.com/package/@guardbee/mcp-oauth-auditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/LICENSE)

Bir MCP sunucusunun giriş ve token kodunda, MCP şartnamesinin uyardığı OAuth hatalarını arar: başka bir servis için verilmiş token'ı kabul etmek ya da kullanıcının token'ını başka bir servise iletmek gibi. TypeScript, JavaScript, Python ve Go ile çalışır. Çalışan bir sunucuyu da test edebilir. Kendi makinenizde çalışır, hesap ya da API anahtarı istemez.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/oauth-auditor?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=oauth-auditor)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=oauth-auditor)

## Kurulum

**Claude Code**

```bash
claude mcp add guardbee-oauth-auditor -- npx -y @guardbee/mcp-oauth-auditor
```

**Claude Desktop, Cursor ve diğer MCP istemcileri**

```json
{
  "mcpServers": {
    "guardbee-oauth-auditor": {
      "command": "npx",
      "args": ["-y", "@guardbee/mcp-oauth-auditor"]
    }
  }
}
```

**MCP istemcisi olmadan**

```bash
npx @guardbee/mcp-oauth-auditor scan ./src
```

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> ./src içindeki OAuth kodunu MCP güvenlik önerilerine göre incele.

Şu dosya için:

```ts
app.get("/files", async (req, res) => {
  const r = await fetch("https://api.example.com/files", { headers: { Authorization: req.headers.authorization } });
});
```

Şuna benzer bir rapor alırsınız (araç çıktısı İngilizcedir):

```
🔴 [CRITICAL] Incoming Authorization header forwarded unchanged to a downstream request (token-passthrough)
   File           : oauth.ts:2:19
   Match          : fetch("https://api.example.com/files", { headers: { Authorization: req.headers.authorization
   Recommendation : […] Exchange it for a token scoped to the downstream service instead of relaying the original.
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Kod tararken hiçbir yer. `probe` komutu yalnızca yazdığınız adrese bağlanır ve bir asistan onu başlatamaz. |
| **Okudukları** | Gösterdiğiniz metin, dosya ve klasörler; CLI kullanırken bir de `guardbee.yml`. `node_modules`, `.git`, derleme çıktıları, ikili dosyalar ve 1 MB üstü dosyalar atlanır. |
| **Değiştirdikleri** | Hiçbir şey. Sorunları bildirir, dosyalarınıza dokunmaz. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Raporu, içindeki kısa kod alıntılarıyla birlikte asistanınız görür. Yani bu alıntılar, diğer araç sonuçları gibi kullandığınız modele gider.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `scan_text` | Yapıştırdığınız bir kod parçasını kontrol etmek |
| `scan_file` | Tek bir dosyayı kontrol etmek |
| `scan_directory` | Bir klasörü içindekilerle birlikte kontrol etmek |
| `list_patterns` | Bildiği bütün kontrolleri görmek |

## Neleri bulur

**Token'lar**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `token_passthrough_to_downstream`, `python_token_passthrough_to_downstream`, `go_token_passthrough_to_downstream`, `token_passthrough_via_variable` | Kritik | Kullanıcının token'ı değiştirilmeden başka bir servise gönderiliyor |
| `missing_audience_validation`, `python_missing_audience_validation`, `go_missing_audience_validation` | Yüksek | Token, bu sunucu için verilip verilmediği kontrol edilmeden kabul ediliyor |
| `python_audience_verification_disabled`, `go_oidc_client_id_check_skipped` | Yüksek | Bu kontrol açıkça kapatılmış |
| `hardcoded_oauth_client_secret`, `go_hardcoded_oauth_client_secret` | Yüksek | OAuth istemci sırrı kodun içinde yazılı |

**Giriş akışı**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `oauth_discovery_ssrf`, `python_oauth_discovery_ssrf`, `go_oauth_discovery_ssrf` | Kritik | Giriş sağlayıcısının ayarları, çağıranın belirlediği bir adresten çekiliyor |
| `auth_url_opened_via_shell`, `go_auth_url_opened_via_shell` | Kritik | Giriş adresi bir kabuk komutuyla açılıyor; başka komutlar da çalıştırılabilir |
| `auth_url_scheme_not_validated` | Yüksek | Giriş adresi şeması kontrol edilmeden açılıyor; `javascript:` veya `file:` de çalışır |
| `loose_redirect_uri_validation`, `python_loose_redirect_uri_validation`, `go_loose_redirect_uri_validation` | Yüksek | Dönüş adresinin tamamı yerine başı ya da bir parçası karşılaştırılıyor |
| `missing_pkce_on_auth_request` | Yüksek | Giriş isteği, OAuth 2.1'in zorunlu tuttuğu PKCE'yi kullanmıyor |
| `predictable_state_handle`, `python_predictable_state_handle`, `go_predictable_state_handle` | Yüksek | `state` veya oturum değeri tahmin edilebilir (güvenli olmayan rastgele sayı, saat veya sayaç) |
| `state_handle_not_bound_to_user` | Orta | Oturum değeri, çağırana ait olup olmadığı kontrol edilmeden kullanılıyor |
| `missing_iss_validation` | Orta | Giriş kodu, hangi sağlayıcıdan geldiği kontrol edilmeden kullanılıyor (RFC 9207) |

**Yerel ve HTTP sunucuları**

| Bulgu | Önem | Anlamı |
|---|---|---|
| `local_http_server_unauthenticated` | Yüksek | HTTP MCP sunucusu giriş istemeden istek kabul ediyor |
| `missing_host_origin_check` | Orta | `Host` ve `Origin` başlıkları kontrol edilmiyor; bir web sitesi yerel sunucuya ulaşabilir (DNS rebinding) |
| `listen_all_interfaces` | Orta | Sunucu `0.0.0.0` üzerinde dinliyor; ağdaki diğer makineler ulaşabilir |

## Çalışan bir sunucuyu test edin

```bash
npx @guardbee/mcp-oauth-auditor probe http://127.0.0.1:3000/mcp
```

HTTP MCP sunucusunun giriş istemeden yanıt verip vermediğini (`probe_unauthenticated_access`), yabancı bir `Host` (`probe_dns_rebinding_host_accepted`) veya `Origin` (`probe_foreign_origin_accepted`) kabul edip etmediğini kontrol eder. Yalnızca `initialize` isteği gönderir, kimlik bilgisi göndermez ve açtığı oturumu kapatır. `--allow-public` eklemezseniz herkese açık adresleri reddeder; bunu yalnızca test etme izniniz olan sunucularda kullanın.

## CI'da kullanım

```yaml
name: oauth-auditor
on: [pull_request]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y @guardbee/mcp-oauth-auditor scan ./src --fail-on=high
```

| Seçenek | Varsayılan | Etkisi |
|---|---|---|
| `--fail-on=<seviye>` | `any` | Bu seviyede veya üstünde bulgu varsa hata verir: `critical`, `high`, `medium`. `any` her bulguda hata verir, `none` hiçbir zaman vermez |
| `--format=json`, `--format=sarif` | `text` | Script'ler için `json`, GitHub code scanning ve SARIF okuyan diğer araçlar için `sarif` |
| `--max-files=<n>` | `5000` | Bu kadar dosyadan sonra durur |

Çıkış kodları: `0` eşikte veya üstünde bulgu yok, `1` bulgu var, `2` hatalı argüman ya da hata.

Ayarları `guardbee.yml` dosyasında tutabilirsiniz; komut satırındaki seçenekler dosyadakilerin önüne geçer:

```yaml
oauth-auditor:
  fail-on: high
  max-files: 5000
  exclude:
    - ".test.ts"
    - "fixtures/"
```

## Sınırlar

- Her dosya tek başına kontrol edilir. Giriş middleware'i gibi başka bir dosyada yapılan kontrolü görmez.
- Yaygın kütüphaneleri tanır: jsonwebtoken tarzı çağrılar, PyJWT, python-jose, authlib, golang-jwt, go-oidc ve x/oauth2. Diğerlerini ancak kodları benziyorsa yakalar.
- Kaynak koddaki kalıplara bakar, kodunuzu çalıştırmaz. Her bulguyu düzeltmeden önce inceleyin; temiz bir raporu da kodun güvenli olduğunun kanıtı saymayın.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/oauth-auditor/LICENSE) © GuardBee
