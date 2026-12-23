# @guardbee/mcp-claude-usage-guard

[🇬🇧 English](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/README.md) | **🇹🇷 Türkçe** | [🇨🇳 中文](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/ZH.md) | [🇯🇵 日本語](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/JA.md) | [🇰🇷 한국어](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/KO.md) | [🇧🇷 Português](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/PT-BR.md) | [🇪🇸 Español](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/ES.md) | [🇩🇪 Deutsch](https://github.com/GuardBee/guardbee-mcp/blob/main/packages/claude-usage-guard/DE.md)

Tek bir soruyu yanıtlayan MCP sunucusu: **Claude plan kullanımımın hepsi benden mi geliyor?**

Planın 5 saatlik ve 7 günlük limitleri hesaba bağlı her şey tarafından paylaşılır: her makinedeki Claude Code, claude.ai, masaüstü ve mobil uygulamalar ve oturumunu ödünç alan her script. Limitler beklenenden hızlı bittiğinde bu sunucu, hesap genelindeki plan sayacını bu makinedeki Claude Code'un gerçekten harcadığıyla karşılaştırır ve aradaki farkı gösterir.

> Telemetri varsayılan olarak **kapalıdır**. Sunucu yalnızca yerel dosyaları okur, makineden başka bir şey çıkmaz.

## Araçlar

| Araç | Ne yapar |
|---|---|
| `detect_foreign_usage` | Bir plan okuması kaydeder, okumalar arasındaki sayaç artışını bu makinenin kullanımıyla karşılaştırır; sonuç: `insufficient-data`, `no-evidence`, `suspicious` veya `likely-other-usage`. |
| `usage_report` | Yerel transcript'lerden bu makinenin Claude Code kullanımı; oturum, gün, proje, giriş noktası veya modele göre, her oturumun en büyük bağlamıyla. |
| `usage_dashboard` | Hepsi tek görünümde: hızıyla plan sayaçları, güncel oturum, türüne göre token, zaman içinde etkinlik, en çok harcayan modeller, projeler ve oturumlar. |
| `account_status` | Claude Code'un hangi hesapla oturum açtığı ve son çektiği 5 saatlik / 7 günlük sayaçlar. |
| `plan_forecast` | Güncel 5 saatlik / 7 günlük sayaçlar, harcama hızı (tüm cihazları kapsayan plan sayacından ya da kalibrasyondan sonra bu makinenin kullanımından) ve limitin sıfırlanmadan önce dolup dolmayacağı. |
| `install_hooks` / `uninstall_hooks` | Plan okumalarını otomatik kaydeden ve yabancı kullanım alarmını veren (istenirse masaüstü bildirimiyle) Claude Code hook'larını ekler/kaldırır. Varsayılan dry run. |

## Tespit nasıl çalışır

1. **Plan okumaları.** Claude Code, `/usage`'da gösterdiği sayaçları `~/.claude.json` içinde önbelleğe alır. Her çağrı bu okumayı `~/.guardbee/claude-usage-guard/snapshots.jsonl`'e yazar.
2. **Yerel harcama.** `~/.claude/projects` altındaki transcript'ler bu makinenin her model çağrısını içerir. Claude Code her içerik bloğu için ayrı satır yazıp yanıtın usage'ını her satırda tekrarladığı için çağrılar mesaj kimliğine göre bir kez sayılır (tüm satırları toplamak kullanımı 2-3 kat şişirir).
3. **Ağırlıklandırma.** Limitler ham token'ı değil maliyeti izler: girdi, artı 1,25× (5 dakikalık) ya da 2× (1 saatlik, Claude Code'un çoğunlukla kullandığı) cache yazma, modele göre 0,025-0,1× cache okuma ve 5× çıktı; modelin liste fiyatına göre ölçeklenir.
4. **Karşılaştırma.** Aynı limit penceresindeki her okuma çifti için:
   - sayaç **bu makine boştayken 3+ puan arttıysa** kalibrasyona gerek kalmadan işaretlenir;
   - aksi halde, üç yoğun aralıktan bir puanın kaç ağırlıklı token olduğunu öğrendikten sonra, bu makinenin artışın yarısından azını açıkladığı aralıklar işaretlenir.
5. **Yerel sinyaller.** Oturum açık hesaptan farklı bir hesap için çekilmiş plan okuması, oturumunu harcayan SDK/script giriş noktaları (`sdk-ts`, `sdk-py`, …), `who`'da görünen uzak girişler, etkileşimsiz Claude Code süreçleri.

"Başka yerden gelen kullanım" mutlaka başka bir kişi demek değildir: kendi claude.ai, masaüstü veya mobil sohbetlerin de aynı limitleri kullanır. Rapor bunu belirtir.

### Yeterli okuma toplamak: hook'lar

Tek okuma yetmez. Hook'ları bir kez kur; her Claude Code oturum başlangıcı ve tur sonu güncel okumayı kaydeder (fetch zamanına göre tekilleştirilir, sessizdir, oturumu asla engellemez):

```bash
npx @guardbee/mcp-claude-usage-guard install-hooks          # değişikliği gösterir
npx @guardbee/mcp-claude-usage-guard install-hooks --apply  # ~/.claude/settings.json'a yazar (önce yedekler)
npx @guardbee/mcp-claude-usage-guard uninstall-hooks --apply
```

Diğer hook'larına dokunulmaz; bizimkiler komuttaki `# guardbee:claude-usage-guard` etiketiyle bulunur. Claude Code önbellekteki sayaçları açılışta ve `/usage` açıldığında yeniler; yalnızca hook'larla okumalar dakikalık değil oturum başına gelir.

**Her mesajda okuma.** Claude Code son yanıtın canlı sayaçlarını status line'a da verir. [`token-optimizer` status line'ı](https://github.com/GuardBee/guardbee-mcp/tree/main/packages/token-optimizer#status-line) bunları buraya kaydeder (yalnızca taze bir yanıttan sonra ve sayaç oynadıysa ya da on dakika geçtiyse); böylece okumalar oturum başına değil mesaj başına gelir.

### Yabancı kullanım alarmı

Hook'lar kuruluysa her yeni okuma hemen kontrol edilir. Bu makinenin açıklayamadığı bir kullanım dönemi ilk kez görüldüğünde oturumda bir mesaj çıkar (`--notify` ile macOS/Linux masaüstü bildirimi de):

```
🚨 GuardBee: Plan sayacı 20 Kas 09:10 – 20 Kas 11:00 arasında 8,0 puan arttı; bu makinedeki Claude Code o sırada boştaydı. Kullanım başka bir yerden geliyor: başka bir cihaz ya da kişi, veya senin claude.ai web/masaüstü/mobil sohbetlerin (aynı limiti paylaşır). …
```

Her dönem için bir kez uyarır; yeni okuma yoksa kontrol bedavadır, varsa ~0,2 sn sürer. Bu makinede hesap değişmesi de alarm verir.

```bash
npx @guardbee/mcp-claude-usage-guard install-hooks --lang tr --notify --apply
```

## Panel

Plan sayaçlarını, güncel oturumu, türüne göre token dağılımını, saatlik veya günlük etkinliği ve en çok harcayan modelleri, projeleri ve oturumları terminalde gösterir. `--session ID` başka bir oturumu açar, `--json` ham veriyi verir. Plan sayaçları tüm hesabı, geri kalanı bu makinedeki Claude Code'u kapsar.

```bash
npx @guardbee/mcp-claude-usage-guard dashboard --lang tr                 # son 24 saat
npx @guardbee/mcp-claude-usage-guard dashboard --lang tr --hours 168     # son 7 gün
npx @guardbee/mcp-claude-usage-guard dashboard --lang tr --watch 5       # canlı, 5 saniyede bir (varsayılan 10)
```

## Plan tahmini ve plan payı

`plan_forecast` her pencereyi ileriye taşır: `5-hour: 62%, 18.0 pt/hour ⚠️ bu hızla limit 14:20 UTC'de, sıfırlanmadan önce dolar`. Pencere sıfırlandıktan sonra kalan bayat okuma tahmin edilmez, bayat olarak raporlanır.

Kalibrasyondan sonra `usage_report` bir **5h plan** sütunu ekler: her oturumun (gün, proje, model) tam bir 5 saatlik limitin ne kadarını harcadığı.

## Kurulum

```bash
claude mcp add claude-usage-guard -- npx -y @guardbee/mcp-claude-usage-guard
```

```bash
npx @guardbee/mcp-claude-usage-guard detect
npx @guardbee/mcp-claude-usage-guard report --hours 168 --by entrypoint
npx @guardbee/mcp-claude-usage-guard snapshot
```

## Sınırlamalar

- Yalnızca bu makinedeki Claude Code görünür. Başka bir cihaz isimle değil, açıklanamayan plan kullanımı olarak görünür.
- `cachedUsageUtilization` Claude Code'un iç alanıdır; kaybolur veya biçimi değişirse sunucu yalnızca yerel sinyallerle devam eder ve bunu söyler.
- Sayaçlar tam yüzde olduğu için 1 puanlık hareket yuvarlama sayılır.
- Model ağırlıkları yaklaşık göreli fiyatlardır.

## İlgili

[`@guardbee/mcp-token-optimizer`](https://github.com/GuardBee/guardbee-mcp/tree/main/packages/token-optimizer) bu makinede token yakan şeyleri bulur ve durdurur.
