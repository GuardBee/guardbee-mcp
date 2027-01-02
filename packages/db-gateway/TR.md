# @guardbee/mcp-db-gateway

[🇬🇧 English](README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](ZH.md) | [🇯🇵 日本語](JA.md) | [🇰🇷 한국어](KO.md) | [🇧🇷 Português](PT-BR.md) | [🇪🇸 Español](ES.md) | [🇩🇪 Deutsch](DE.md)

[![npm version](https://img.shields.io/npm/v/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![npm downloads](https://img.shields.io/npm/dm/@guardbee/mcp-db-gateway.svg)](https://www.npmjs.com/package/@guardbee/mcp-db-gateway)
[![Smithery](https://smithery.ai/badge/guardbee/mcp-db-gateway)](https://smithery.ai/servers/guardbee/mcp-db-gateway)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/LICENSE)

Bir yapay zekâ asistanının, içindeki her şeyi görmeden veritabanınızla çalışmasını sağlar. Asistan veritabanı yerine bu gateway'e sorar. Gateway kişisel verileri maskeler, yalnızca seçtiğiniz tablolara izin verir, ne kadar okunabileceğini sınırlar ve kayıt tutar. Siz aksine karar vermedikçe salt okunurdur.

**[guardbee.ai'de rehber](https://guardbee.ai/tr/mcp-servers/db-gateway?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=db-gateway)** · [Herkese açık MCP sunucularında ne bulduk](https://guardbee.ai/tr/blog/mcp-guvenlik-raporu-2026?utm_source=guardbee-mcp&utm_medium=readme&utm_campaign=db-gateway)

## Kurulum

**1. Demo verisiyle deneyin.** Veritabanı gerekmez:

```bash
claude mcp add guardbee-db-gateway -- npx -y @guardbee/mcp-db-gateway
```

**2. Kendi veritabanınızı bağlayın.** Bağlantınızı gateway'e veren küçük bir dosya yazın:

```bash
npm install @guardbee/mcp-db-gateway pg
```

```ts
// server.mjs
import { Pool } from "pg";
import { startStdioServer, createPgAdapter } from "@guardbee/mcp-db-gateway";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
await startStdioServer({}, createPgAdapter(pool));
```

Sonra bu dosyayı MCP istemcinize ekleyin:

```bash
claude mcp add my-database --env DATABASE_URL=postgresql://readonly@localhost:5432/shop -- node /path/to/server.mjs
```

> `npx` komutu tek başına, `DATABASE_URL` ayarlı olsa bile her zaman demo verisi sunar. Kendi veritabanınız için 2. adım gerekir.

| Veritabanı | Fonksiyon | Ne verilir |
|---|---|---|
| PostgreSQL | `createPgAdapter` | `pg` `Pool` |
| MySQL | `createMysqlAdapter` | `mysql2/promise` pool |
| SQLite | `createSqliteAdapter` | `better-sqlite3` `Database` |
| MongoDB | `createMongoAdapter` | `mongodb` `Db` |
| Prisma | `createPrismaAdapter` | `PrismaClient` |

Node.js 18 veya üstü gerekir.

## Deneyin

Asistanınıza sorun:

> users tablosundan bir kullanıcı göster.

Demo verisiyle, maskelenmiş olarak şu kaydı alırsınız:

```json
{
  "id": "user-1",
  "email": "ah***@example.com",
  "tcKimlik": "[REDACTED]",
  "firstName": "Ahmet",
  "phone": "530***67",
  "passwordHash": "[REDACTED]"
}
```

## Erişim ve gizlilik

| | |
|---|---|
| **Bağlandığı yerler** | Yalnızca bağlantısını verdiğiniz veritabanı. Denetim kaydı `http` ise onun için belirttiğiniz adres de. |
| **Okudukları** | İzin verdiğiniz tablolar. |
| **Değiştirdikleri** | Yazmayı açmadığınız sürece veritabanında hiçbir şey. Denetim kaydı `file` ise o dosyayı yazar. |
| **GuardBee'ye gönderdikleri** | Hiçbir şey. Telemetri yok, hesap yok. |
| **Kurulum sırasında** | Hiçbir kurulum script'i çalıştırmaz. |

Satırları, maskelendikten sonra asistan ve dolayısıyla yapay zekâ sağlayıcısı görür. **Hiçbir kuralın kapsamadığı değerler olduğu gibi iletilir**; yukarıdaki ad gibi. Gateway'e ayrıca mümkün olan en az yetkiye sahip bir veritabanı kullanıcısı verin.

## Araçlar

| Araç | Ne için kullanılır |
|---|---|
| `list_tables` | Hangi tabloların açık olduğunu görmek |
| `describe_table` | Tablonun sütunlarını ve nasıl maskelendiklerini görmek |
| `query_table` | Satır okumak |
| `query_audit_log` | Son istekleri ve reddedilenleri görmek |
| `gateway_status` | Geçerli kuralları ve sınırları görmek |
| `insert_row` | Satır eklemek. Yalnızca yazma açıkken |
| `update_row` | Satır değiştirmek. Yalnızca yazma açıkken |
| `delete_row` | Satır silmek. Yalnızca yazma açıkken |

## Yapay zekânın neyi görebileceğini seçin

```ts
createServer({
  tableRules: [
    { table: "audit_logs", access: "deny" },
    { table: "orders", access: "allow", maxRows: 25 },
  ],
  fieldRules: [
    { field: "salary", strategy: "redact" },
    { field: "*Token*", strategy: "redact" },
  ],
  roles: [{ name: "ai-agent", allowTables: ["products", "orders"], maxRows: 10 }],
  activeRole: "ai-agent",
  audit: { enabled: true, sink: "file", filePath: "./audit.jsonl" },
}, adapter);
```

**Tablolar.** `deny` ile işaretlenen tablo herkese kapalıdır. Rolde `allowTables` varsa yalnızca o tabloları kullanabilir. Rol, `activeRole` ya da `GATEWAY_ROLE` değişkeniyle seçilir. Bu ad `roles` içinde yoksa sunucu başlamaz.

**Sütunlar.** Kimlik numarası, IBAN, e-posta, telefon ve parola özeti gibi yaygın hassas sütunlar baştan maskelenir. Sütunla eşleşen ilk kural uygulanır:

| `strategy` | Sonuç |
|---|---|
| `redact` | `[REDACTED]` |
| `mask` | `ah***@example.com` |
| `hash` | Kısa bir SHA-256 kodu; aynı değer için hep aynıdır |
| `allow` | Değer olduğu gibi |

**Serbest metin.** Notlar ve açıklamalar da kişisel veri içerebilir. `piiScan: { enabled: true, preset: "KVKK" }` ya da `GATEWAY_PII_SCAN=KVKK`, metnin içinde tanıdığı verileri de maskeler. Varsayılan olarak kapalıdır.

**Sınırlar.** Sorgu başına en fazla 50 satır; dakikada 100 istek, bunun tablo başına en fazla 20'si. `defaultMaxRows` ve `rateLimit` ile değiştirin.

**Kayıt.** Reddedilenler dahil her istek kaydedilir. `audit.sink` kaydı `console`, `file` veya `http` hedefine gönderir. Asistan son 200 kaydı `query_audit_log` ile okuyabilir; bunlar yeniden başlatınca silinir.

## Değişikliğe izin verin

Yazma kapalıdır ve yazma araçları gizlidir; açmak için üç yerde izin vermeniz gerekir: gateway, tablo ve rol.

```ts
createServer({
  writesEnabled: true,
  maxAffectedRowsPerWrite: 10,
  tableRules: [{ table: "orders", access: "allow", write: { insert: true, update: true, delete: false } }],
  roles: [{ name: "ai-agent", allowTables: ["orders"], write: { insert: true, update: true, delete: false } }],
  activeRole: "ai-agent",
}, adapter);
```

O zaman bile asistan maskelenen sütunları değiştiremez, filtre olmadan güncelleme veya silme yapamaz ve değişiklik `maxAffectedRowsPerWrite` değerinden (varsayılan 10) fazla satırı etkileyecekse reddedilir. Kayıtta hangi sütunların yazıldığı bulunur, değerleri bulunmaz.

## Sınırlar

- Maskeleme sütun adlarına, metinlerde de `piiScan`'e bağlıdır. Gerçek veri kullanmadan önce `describe_table` ile kontrol edin.
- Satırları tam değer eşleşmesiyle arar. Serbest SQL, birleştirme (join) veya hesaplama çalıştırmaz.
- Veritabanı yetkilerinin ve yedeklerin yerine geçmez.

## Yardım ve lisans

Yanlış bir sonuç ya da eksik bir kontrol mü gördünüz? [Issue açın](https://github.com/GuardBee/guardbee-mcp/issues) veya [Discussions](https://github.com/GuardBee/guardbee-mcp/discussions)'ta sorun. Güvenlik açığı bildirmek için [SECURITY.md](https://github.com/GuardBee/guardbee-mcp/blob/main/SECURITY.md), kod üzerinde çalışmak için [CONTRIBUTING.md](https://github.com/GuardBee/guardbee-mcp/blob/main/CONTRIBUTING.md) dosyasına bakın.

[MIT](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/db-gateway/LICENSE) © GuardBee
