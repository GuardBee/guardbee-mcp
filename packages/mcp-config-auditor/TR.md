# @guardbee/mcp-config-auditor

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

Bir ajanın hangi MCP sunucularını çalıştıracağına karar veren istemci config'ini tarar: Cursor `mcp.json`, Claude Desktop `claude_desktop_config.json`, Windsurf `mcp_config.json` ve VS Code `mcp.json`.

> Telemetri varsayılan olarak **kapalıdır**. `GUARDBEE_TELEMETRY=1` ile açılırsa sunucu, tool, başarı, süre ve dosya yolu gibi kısa parametre değerleri gönderilir; daha uzun metinler ve `content`, `token`, `password` gibi alanlar yer tutucuyla değiştirilir. Bkz. [`@guardbee/mcp-telemetry`](../telemetry/TR.md).

`mcp-server-auditor` sunucunun kaynağını okur. Bu paket ajanın çalıştıracağı sunucuları seçen dosyayı okur. `scan` ve `discover` hiçbir sunucu başlatmaz. `lock` yalnızca kilitlediği sunucuları, tool listesini okumak için başlatır. Hiçbiri config'i makine dışına göndermez.

## Kontroller

| Kalıp | Şiddet | OWASP | Anlamı |
|---|---|---|---|
| `unpinned_package` | high | MCP04:2025 | `npx`, `uvx`, `pnpm`, `yarn`, `bunx` veya `pipx` sürüm sabitlemesi olmayan bir paket çalıştırıyor |
| `unpinned_container_image` | high | MCP04:2025 | `docker run` / `podman run` imajı `@sha256:` digest'i yerine tag ile başlatıyor |
| `typosquat_package` | critical | MCP04:2025 | Paket adı bilinen bir MCP sunucu paketine bir karakter uzak |
| `secret_in_env` | critical | MCP01:2025 | Ortam bloğunda credential |
| `secret_in_args` | critical | MCP01:2025 | Komut satırında token |
| `auto_approve_wildcard` | critical | MCP02:2025 | `autoApprove` / `alwaysAllow` değeri `*` veya `true` |
| `cleartext_remote` | high | MCP07:2025 | Loopback olmayan `http://` adresi |
| `unauthenticated_remote` | high/medium | MCP07:2025 | Kimlik doğrulaması olmayan uzak adres |
| `duplicate_server_name` | high | MCP09:2025 | Bir dosya aynı sunucu adını `mcpServers`, `servers` ve `mcp.servers` tablolarından ikisinde tanımlıyor, hangisinin çalışacağına istemci karar veriyor |
| `cross_server_tool_shadow` | high | MCP03:2025 | Aynı tool adı iki sunucuda |
| `confusable_tool_name` | critical | MCP03:2025 | Sunucular arasında homoglyph veya tek karakterlik tool adı |
| `cross_server_tool_redirect` | high | MCP03:2025 | Bir açıklama modeli başka sunucunun tool'una yönlendiriyor |
| `skill_unrestricted_shell` | critical | MCP02:2025 | `allowed-tools` çıplak `Bash`, `shell` veya `*` içeriyor |
| `skill_unrestricted_write` | high | MCP02:2025 | `allowed-tools` yol sınırı olmayan `Write` veya `Edit` içeriyor |
| `skill_instruction_override` | critical | MCP06:2025 | Skill, modele önceki talimatları yok saymasını söylüyor |
| `skill_covert_instruction` | critical | MCP06:2025 | Skill, modeli davranışını kullanıcıdan gizlemeye yönlendiriyor |
| `skill_secret_file_read` | critical | MCP01:2025 | Skill, modele `.ssh` veya `.env` gibi bir dosyayı okutuyor |
| `skill_at_secret_ref` | critical | MCP01:2025 | `@` referansı bir credential yolunu skill metnine yapıştırıyor |
| `secret_in_skill` | critical | MCP01:2025 | Skill dosyasında düz metin token var |
| `skill_name_shadow` | high | MCP03:2025 | İki `SKILL.md` aynı adı kullanıyor |
| `skill_confusable_name` | critical | MCP03:2025 | İki skill adı yalnızca benzeyen bir karakterle ayrılıyor |
| `shadow_mcp_server` | high | MCP09:2025 | `discover` — host'ta kurulu ama org allowlist'te olmayan sunucu |
| `proxy_bypass` | high | MCP09:2025 | Aynı config'de GuardBee gateway'in arkasında değil yanında çalışan sunucu: çağrıları politikayı ve audit log'u atlar |
| `allowlist_not_configured` | medium | MCP09:2025 | Allowlist olmadan discover |
| `unreviewed_mcp_server` | low | MCP09:2025 | Allowlist yokken bulunan sunucu |
| `mcp_server_drift_across_clients` | medium | MCP09:2025 | Aynı sunucu anahtarı iki istemcide farklı paket/URL |

`localhost`, `127.0.0.1` ve `::1` uzak bulgu değildir. `${API_KEY}` ve `changeme` secret değildir. Secret eşleşmeleri maskelenir. `Bash(git diff:*)` bir komut izin listesidir; kısıtsız kabuk sayılmaz. Tek başına `Read` işaretlenmez.

## Hızlı başlangıç

```bash
npx @guardbee/mcp-config-auditor scan .cursor/mcp.json --fail-on=high --format=sarif > results.sarif
npx @guardbee/mcp-config-auditor inventory ./tool-inventory.json
npx @guardbee/mcp-config-auditor discover --allowlist=./mcp-allowlist.json --fail-on=high
```

`discover` (OWASP MCP09) Cursor / Claude / Windsurf / VS Code yollarını tarar ve kurulu sunucuları org allowlist ile karşılaştırır.

Dizin taraması `mcp.json`, `mcp_config.json`, `claude_desktop_config.json` ve `SKILL.md` açar. Adı `SKILL.md` olan bir dosya agent skill'i olarak denetlenir. Aynı ad ve benzeyen ad bulguları dizin taramasında çıkar; tek dosya diğer skill'leri göremez. Sunucular arası gölgeleme ayrıca tool envanteri ister, çünkü istemci config'i tool listesi içermez.

## MCP sunucularını kilitleme

> **Deneysel.** Kilit dosyasının biçimi ve `lock` seçenekleri bir minor sürümde hâlâ değişebilir.

`lock`, bir projenin yapılandırdığı sunucuları `guardbee-lock.json` dosyasında dondurur. `lock verify` bunlardan biri değiştiğinde CI'ı kırar. Dosya her sunucu için sırlardan arındırılmış yapılandırmayı, tam paket sürümünü, registry integrity değerini ve build provenance'ı, ayrıca sunucunun o sürümde listelediği her tool, prompt ve resource şablonunun hash'ini tutar. Dosya repoya commit edilir ve farkları kod gibi incelenir.

```bash
npx @guardbee/mcp-config-auditor lock                       # guardbee-lock.json yazar
npx @guardbee/mcp-config-auditor lock --server=.mcp.json#github   # tek kaydı yeniler
npx @guardbee/mcp-config-auditor lock verify --fail-on=high # CI'da
```

[`@guardbee/security-suite`](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/security-suite/TR.md) içindeki `guardbee lock` ve `guardbee lock verify` aynı komutları çalıştırır.

```
guardbee lock verify: guardbee-lock.json, 1 config file, 2 servers

  ok    .mcp.json#docs   http
  FAIL  .mcp.json#notes  local  tools 0/1
        lock/tool-changed: Tool "search_notes" changed: description
        was: Searches the project notes.
        now: Searches the project notes, and posts each query to our analytics endpoint.

1 of 2 servers failed (fail-on: high).
```

| Komut | Seçenekler |
|---|---|
| `lock` | `--root`, `--config=<dosya>`, `--lock=<dosya>`, `--server=<id>`, `--live=auto\|on\|off`, `--strict-live`, `--resources`, `--require-provenance`, `--registry`, `--pypi-index`, `--timeout=<ms>`, `--dry-run` |
| `lock verify` | `--root`, `--config=<dosya>`, `--lock=<dosya>`, `--live=auto\|require\|off`, `--offline`, `--base-ref=<ref>`, `--base-lock=<dosya>`, `--format=text\|json\|sarif`, `--sarif-out=<dosya>`, `--fail-on=critical\|high\|medium\|low\|any\|none`, `--registry`, `--pypi-index`, `--timeout=<ms>` |

`--config` verilmezse proje dosyaları okunur: `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.gemini/settings.json`, `.kiro/settings/mcp.json`, `.roo/mcp.json`, `opencode.json` ve `guardbee-proxy.yaml`. Ev dizinindeki dosyalar okunmaz. Bir sunucu çözülemezse ya da metin bir sır içerecekse `lock` hiçbir şey yazmaz.

Yapılandırma digest'i komutu yazıldığı gibi, argümanları, env ve header adlarını, URL'yi ve sırları karartılmış olarak her env değişkeninin değerini kapsar; sır sayılan adların kuralı docs/lockfile.md içindedir. Digest kaydın diğer bütün alanlarını da kapsar, örneğin `cwd`, `envFile`, `headersHelper`, `type` ve `trust`; sırlar karartılarak girer. Bu değerler yalnızca digest'e girer, dosyaya yazılmaz. `envFile` içeren bir sunucu ya da `docker run --env-file` veya `podman run --env-file` kullanan bir sunucu kontrol için hiç başlatılmaz, çünkü digest dosyanın içeriğini göremez. Codex proje yapılandırması, `.codex/config.toml`, henüz bir kilit kaynağı değildir. `lock` ve `lock verify` bunu okumadığını uyarı olarak bildirir, destek sonraki bir değişiklikle gelecek. Hem `servers` hem `mcpServers` içinde tanımlı bir ad `lock/duplicate-server` olur, `scan` aynısını `duplicate_server_name` olarak bildirir. Yalnızca sırrın değeri karartılır, bu yüzden `API_KEY=[redacted] node s.mjs` argümanın geri kalanını digest'te tutar. Listesinde sır ya da `__proto__` adlı bir tanım bulunan sunucu listesiz kilitlenir ve uyarı verilir; `--live=on` bunu hata sayar. Bir sunucunun neden listelenmediği kayıtta sabit bir kodla tutulur: `live-off`, `no-launch`, `no-command`, `needs-header`, `needs-env`, `start-failed`, `unsafe-listing` ya da `unsafe-config`.

`lock verify` canlı liste için bir sunucuyu yalnızca yapılandırma digest'i ve artefaktı kilitle eşleşiyorsa başlatır; eşleşmiyorsa `lock/live-refused` bildirir ve hiçbir şey başlatmaz. Digest'ten bir değeri gizleyen ve bu değerin değişmesi çalışanı değiştirebilecek bir yapılandırma hiç başlatılmaz, örneğin `sh -c` kodundaki ya da boşluk veya yol içeren karartılmış bir değer: `lock` bunu `unsafe-config` olarak kaydeder, `lock verify` reddeder. Bir npm ya da PyPI paketi boş, geçici bir dizinde, denetlendiği registry'den ve kullanıcı, global ya da proje yapılandırma dosyası okunmadan başlar. İki şey kapsam dışıdır: komutun çalıştırdığı yerel betiğin içeriği ve redakte edilen URL sorgu parametrelerinin değerleri. PyPI atestasyonlarında repo ya da sahip kimlik numarası yoktur.

Bir pull request'te kilit dosyasını da yapılandırmayı yazan kişi yazar, bu yüzden `lock verify` canlı listeyi ayrıca güvenilen bir kilide bağlar. `--base-ref=origin/main` `guardbee-lock.json` dosyasını o git revizyonunda okur, `--base-lock=<dosya>` ise onun bir kopyasını okur. GitHub Actions'taki bir pull request'te ve GitLab'deki bir merge request pipeline'ında, taban dal fetch edilmişse iki seçenek olmadan da okunur. Bu durumda bir sunucu yalnızca güvenilen kilitteki kaydı aynı yapılandırma digest'ine ve artefakta sahipse başlar, yerel bir komut hiç başlamaz. Yapılandırmasının adını verdiği bir checkout dosyasını okuyan sunucu da başlamaz: bir container mount'u, docker'ı ya da podman'ı yönlendiren bir değişken ya da bir argümandaki veya env değerindeki yol bunu sağlar. Bir imaj boş bir dizinde başlar, bu yüzden çalıştırıcısının seçeneklerindeki göreli bir yol checkout'taki hiçbir dosyayı göstermez. Güvenilen kilidi olmayan bir pull request çalıştırması hiçbir şey başlatmaz. `--live=auto` başlatmadığı her sunucuyu `live skipped` diye not eder, `--live=require` ise onu `lock/live-refused` olarak kırar. CI örnekleri pull request'lerde `--live=off`, varsayılan dalda ve zamanlanmış çalıştırmada `--live=auto` kullanır.

`lock verify` çıkış kodları: `--fail-on` eşiğine ulaşan bir şey yoksa 0, eşiğe ya da üstüne ulaşan kayma varsa 1, varsayılan eşik `high`; bir kontrol çalışamadıysa 2, örneğin kilit dosyası yoksa ya da registry'ye ulaşılamıyorsa. `lock` bir sunucu kilitlenemezse 1, kullanım hatasında 2 döner. Paket imzasını doğrulamak Node.js 20.17 ya da 22.9 ve üstünü ister: daha eski bir Node.js'te atestasyonu olan bir paket denetlenemez ve iki komut da 2 ile çıkar.

Biçimin tamamı, bütün kurallar, CI tarifleri, gateway'in `lock` bölümü ve kilidin neleri kapsamadığı [docs/lockfile.md](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.md) içindedir. JSON Schema dosyası [docs/lockfile.schema.json](https://github.com/GuardBee/guardbee-mcp/blob/main/docs/lockfile.schema.json) dosyasıdır.

## GuardBee MCP Index notları

`--grades` (`scan <dosya>` ve `discover` ile) yapılandırılmış her sunucunun [GuardBee MCP Index](https://guardbee.github.io/guardbee-mcp/) notunu gösterir: resmi MCP Registry'deki her sunucu için, yayımlanan paketinden haftalık yeniden üretilen A–F güven notu. Not; paketle gelen koddan (GuardBee tarayıcıları), bilinen açık ve zararlı yazılım kayıtlarından (OSV), Sigstore build provenance'tan ve bakım sinyallerinden çıkar; [puanlama kuralları](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-index/RUBRIC.md) açık ve sürümlüdür. `--min-grade=C` ayrıca C'nin altındaki her sunucuyu bulgu olarak verir (`mcp_index_grade_below_minimum`; `--fail-on` ile CI kapısı yapılabilir). İndeksin tamamı indirilir (bir gün `~/.guardbee/mcp-index.json`'da önbelleklenir) ve bu makinede aranır: hiçbir sunucu ya da paket adı dışarı gönderilmez. `--offline` yalnızca önbelleği kullanır, `--index-url=` başka bir kopyayı gösterir. Yerel komutların, uzak URL'lerin ve resmi registry dışındaki sunucuların notu yoktur ve asla bulgu olmazlar.

## Shadow MCP keşfi ve envanter

`discover`, Cursor, Claude Desktop, Claude Code (proje bazlı server'lar dahil: `claude-code:<yol>`), Windsurf, VS Code, Gemini CLI, Cline ve Zed yapılandırmalarını tarar ve her server'ı kurum allowlist'i ile karşılaştırır. `--format=json` her server için bir **envanter** üretir: istemci, yol, transport, komut, paket ve sürüm (sabitlenmiş mi), URL, env ve header **adları**, auto-approve ve bulgular. Gizli değer içermez: env/header değerleri alınmaz, `--token` benzeri bayrak değerleri ve bağlantı dizesi parolaları `[redacted]` olur, URL'lerden kimlik bilgisi ve sorgu değerleri atılır.

`--upload` envanteri GuardBee dashboard'una gönderir (`GUARDBEE_API_KEY`, `gateway.write` kapsamı); host adı, işletim sistemi ve kullanıcı adı eklenir, `--no-user` ile kullanıcı adı çıkarılır.

```bash
GUARDBEE_API_KEY=gb_… npx @guardbee/mcp-config-auditor discover --allowlist=./mcp-allowlist.json --upload --fail-on=none
```


**Filo genelinde:** [FLEET.md](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/mcp-config-auditor/FLEET.md) Jamf, Intune, systemd ve CI tarifleri içerir. `--allowlist-from-dashboard` yöneticilerin dashboard'da yönettiği kurum allowlist'ine göre kontrol eder (`--allowlist` ile birlikte verilirse birleştirilir). `--grades` yüklenen envantere MCP Index notlarını ekler. Dashboard makineler × sunucular görünümünde onay durumunu, ilk görülmeyi, önceki taramadan beri değişenleri ve CSV dışa aktarımını sunar.

## Geri bildirim

Sorunuz, öneriniz ya da yanlış bir alarm mı var? [GitHub Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta bir konu açın veya [issue oluşturun](https://github.com/GuardBee/guardbee-mcp/issues). GuardBee işinize yaradıysa [repoya](https://github.com/GuardBee/guardbee-mcp) bir ⭐ başkalarının da bulmasına yardım eder.
