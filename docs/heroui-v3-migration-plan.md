# HeroUI v3 Kademeli Geçiş Planı

Durum: **Plan.** Bu dal yalnızca plan belgesi ve MCP kaydını içerir; `@heroui/*`
bağımlılığı eklenmez, üretim kodu değişmez.

## Karar kapısı (önce bu)

`AGENTS.md` Bölüm 3, harici stilli bileşen kiti eklenmesini yasaklar ve yerel
`packages/ui/src/primitives/ui-kit.tsx` fasadını zorunlu tutar. Bölüm 5 skill
hiyerarşisinde HeroUI yoktur. Geçişin başlaması için şu onaylar gerekir:

1. `AGENTS.md` Bölüm 3'e HeroUI v3 için istisna (yerel fasad korunarak).
2. Bölüm 5'e `heroui-react` / `heroui-theming` skill'lerinin eklenmesi
   (yalnızca UI işlerinde, `DESIGN.md` token otoritesi sürerken).

Onay yoksa bu plan uygulanmaz; mevcut React Aria fasadı aynen kalır.

## Doğrulanan zemin

| Kalem | Değer | Kaynak |
| --- | --- | --- |
| React | 19.3.1 | `apps/web/package.json` |
| Tailwind CSS | 4.3.5 | `packages/ui/package.json` |
| `@heroui/react` | 3.2.9 | npm registry sorgusu |
| `@heroui/styles` | 3.2.9 | npm registry sorgusu |
| `@heroui/react-mcp` | 1.2.0 | npm registry sorgusu |
| Node | v26 (MCP ≥22 ister) | yerel `node --version` |

HeroUI v3, React Aria Components üzerine kurulu compound API kullanır.
Mevcut fasadın da aynı temelde olması geçişi ucuzlatır: `react-aria-components`
doğrudan kullanımı yalnızca `ui-kit.tsx` içindedir.

## Mevcut envanter

`ui-kit.tsx` (839 satır) dışa açtığı bileşenler ve HeroUI v3 karşılığı
adayları (kesin liste Faz 0'da MCP `list_components` ile doğrulanır):

| Yerel fasad | HeroUI adayı | Not |
| --- | --- | --- |
| `Button` | `Button` | Pilot bileşen |
| `Chip` (+`Chip.Label`) | `Chip` | Pilot bileşen |
| `Switch` (+Control/Thumb/Content) | `Switch` | Pilot bileşen |
| `Input`, `TextArea`, `Label` | `Input`/`TextField`, `TextArea`, `FieldError` | Form fazı |
| `Select`, `ListBox` | `Select`, `ListBox` | Form fazı; seçili anahtar API'si korunur |
| `Slider` (+Fill/Ticks/Output) | `Slider` | En riskli; nötr değer ve tick'ler özel |
| `Card`, `Surface` | `Card` | `Surface` varyantları Card'a maplenir |
| `Alert` | `Alert` | Durum ikonları korunur |
| `Modal`, `Drawer` | `Modal`/`Dialog` | Overlay kapanış davranışı test edilir |
| `GlassPopover`, `DialogTrigger` | `Popover` | Liquid Glass sınıfı korunur |
| `Tabs` | `Tabs` | Gösterge animasyonu ayrıca doğrulanır |
| `Accordion` | `Accordion` | — |
| `Separator`, `Header` | (yerel kalabilir) | İnce sarmalayıcılar; zorunlu taşıma yok |

`Primitives.tsx` (1877 satır) içindeki bespoke bileşenler (`HeroSlider`,
`HeroSwitch`, `LiquidGlassPopoverMenu`, `NativeConfirmDialog`,
`RotaryBrightnessDial`, `ParametricEqChart`, `SpatialHardwareStage` vb.)
HeroUI'de bire bir karşılığa sahip değildir ve **yerinde kalır**. Geçiş
yalnızca `ui-kit.tsx` fasadını kapsar.

Tema: `webgg-theme.css` (2047 satır) `@theme inline` token haritası zaten
HeroUI'nin `--surface`/`--accent`/`--focus` diline yakındır. HeroUI oklch
değişkenleri bu haritaya bağlanır; `DESIGN.md` Liquid Glass tokenları
otorite olmaya devam eder.

## Fazlar

Her faz ayrı dal (`feat/heroui-<faz>`), `main`'e doğrudan birleştirme yok,
donanım/HID koduna dokunulmaz. Her faz kapısı: ilgili paketlerde
`tsc --noEmit`, Biome check, paket Vitest koşusu, `apps/web` build,
Storybook build, bundle boyut karşılaştırması, CSP taraması (`eval` yok).

### Faz 0 — Doğrulama (0.5–1 gün)

- Ajan yeniden başlatılıp `heroui-react` MCP bağlantısı doğrulanır.
- `list_components` ile yukarıdaki tablo kesinleştirilir; Pro bileşenler elenir.
- `@heroui/react` peer bağımlılıkları (React Aria sürümü) kontrol edilir.
- Mevcut `vite build` çıktı boyutları baz çizgi olarak kaydedilir.
- Storybook'ta boş bir HeroUI pilot sayfası açılır (üretim dışı).

### Faz 1 — Pilot fasad (2–3 gün)

- `@heroui/react@3.2.9` + `@heroui/styles@3.2.9` pinlenir.
- Stil sırası: `webgg-theme.css` içinde `tailwindcss` importundan **sonra**
  `@import "@heroui/styles";` (resmi quick-start şartı).
- `Button`, `Chip`, `Switch` fasad içinde HeroUI ile yeniden yazılır;
  dış API (varyant/boyut prop'ları) bire bir korunur.
- Görsel regresyon + mevcut axe/a11y testleri koşulur.
- Kapı: bundle delta <%5, a11y regresyonu yok.

### Faz 2 — Form kontrolleri (3–4 gün)

- `Input`, `TextArea`, `Select`/`ListBox`, sonra `Slider`.
- `Slider.Fill` nötr-değer ve `Slider.Ticks` davranışları bileşen testleriyle
  sabitlenir; geçemeyen alt parça yerel kalmaya devam eder.

### Faz 3 — Yüzeyler (2–3 gün)

- `Card`/`Surface`, `Alert`, `Modal`/`Drawer`, `GlassPopover`, `Tabs`,
  `Accordion`.
- Liquid Glass popover sınıfı ve kapanış odak davranışı doğrulanır.

### Faz 4 — Panel panel tüketim (5–8 gün)

- Donanım panelleri tek tek taşınır (Sensei/Rival, Apex, Aerox, Nova Pro,
  DualSense, Arena 9, QcK). Bileşen başına dal + görsel kontrol.
- `Primitives.tsx` bespoke bileşenlerine dokunulmaz.

### Faz 5 — Kaldırma ve dokümantasyon (1–2 gün)

- Doğrudan `react-aria-components` bağımlılığının fasaddan kalkıp kalkmadığı
  (HeroUI'nin kendi React Aria sürümüyle) doğrulanır; erken kaldırma yok.
- `AGENTS.md` Bölüm 3/5 ve `DESIGN.md` güncellenir (karar kapısındaki metin).
- Storybook hikâyeleri HeroUI varyantlarıyla yenilenir.

Toplam tahmin: **13–21 iş günü** (tek geliştirici, yarı zamanlıysa 3–4 hafta).

## Riskler

- **Skill güvenliği:** `heroui-react`/`heroui-theming` skill'leri kurulum
  denetiminde HIGH/CRITICAL (dolaylı prompt injection, komut çalıştırma)
  olarak işaretlendi. Skill metni güvenilmez kabul edilir; her iddia resmi
  dokümanlar ve npm paketi içindeki `docs/` ile çapraz doğrulanır.
  `curl | bash` kurulum yolu Windows'ta kullanılmaz; paketler npm'den pinlenir.
- **Pro tuzağı:** Yalnızca ücretsiz bileşenler kullanılır; Pro bileşen
  gereksinimi çıkarsa o parça yerel kalır.
- **CSS çakışması:** Yerel `.button--*` sınıf adları HeroUI BEM adlarıyla
  çakışabilir; fasad sınıfları geçiş süresince korunur.
- **Bundle:** HeroUI stilleri tüm bileşenleri içerebilir; ağaç sallama ve
  lazy studio bölünmesi Faz 1 kapısında ölçülür.
- **Geri alma:** Fasad API'si stabil kaldığından her faz tek dosya
  (`ui-kit.tsx`) geri alınarak iptal edilebilir.

## Kayıt durumu

- Skill'ler global kuruldu: `~\.agents\skills\heroui-react`,
  `~\.agents\skills\heroui-theming` (`heroui-native` ve `heroui-migration`
  gerekmediği için kurulmadı). Repo içine skill dosyası yazılmadı.
- MCP kaydı: `.cursor/mcp.json` → `heroui-react`
  (`npx -y @heroui/react-mcp@latest`). Etkinleşmesi için ajan yeniden
  başlatılmalıdır; bu oturumda MCP araçları listelenmez.
- `.agents/mcp_config.json` (yasaklı sunucular listesi) değiştirilmedi.

## Pilot sonuçları (Faz 0 + Faz 1, `feat/heroui-pilot-facade`)

Uygulama: Button, Chip, Switch `ui-kit.tsx` fasadı arkasından HeroUI v3'e
devredildi; fasad API'si ve yerel Liquid Glass CSS geçersiz kılmaları korundu.
`Primitives.tsx` `HeroSwitch` HeroUI anatomisine (`Switch.Content >
Switch.Control > Switch.Thumb`, içerik her zaman render edilir) çevrildi.

Önemli bulgular:

- RAC 1.23'te `Switch` deprecated; yeni model `SwitchField` + `SwitchButton`.
  Aria isim bilgisi (`aria-label`) köke (field) verilmeli — `SwitchButton`
  bunu yok sayar, input'a ulaşmaz. İsim props'larını Content'e taşımak
  erişilebilirlik regresyonudur (testlerle yakalandı).
- HeroUI `Chip`'te `outline` varyantı yok; fasad `outline → secondary`
  eşlemesi yapar. `danger-soft` buton varyantı HeroUI'da var, yerel
  `UIButtonVariant` birliğinde yok (pilot bu birliği genişletmez).
- Kapılar: `tsc` (ui + web) 0, Biome 0, ui testleri 30/30, web testleri
  19/19, Storybook build başarılı (`HeroUiPilot.stories.tsx`), web build
  başarılı.
- Bundle (1024 tabanlı toplam, baz `455a255`): JS 2223,6 KB (baz 2175,9;
  +%2,2), CSS 595,7 KB (baz 138,5; `@heroui/styles` tam paketi). CSS
  maliyeti Faz 2'nin kapı maddesidir; bileşen bazlı stil içe aktarma
  seçenekleri araştırılmadan Faz 2 genişlemesi yapılmaz.
- MCP `heroui-react` araçları oturum içinde doğrulanamadı (ajan yeniden
  başlatma gerekir); pilot, kurulu paket dokümanlarıyla
  (`node_modules/@heroui/react/docs/components/`) gerçekleştirildi.

## CSS granüler import (ölçüldü)

`@heroui/styles` tam paketi yerine paket `exports` alanındaki alt yollar
kullanıldı: `base/base.css`, `themes/default`, seçili bileşen CSS'leri,
`utilities`, `variants`. Pilotta CSS toplamı 595,7 KB → **187,0 KB**'a indi
(baz 138,5 KB). Keşifler: `./variants` ve `./utilities` alt yolları uzantısız
tanımlı; `shadow-field` gibi tokenlar için `variables.css` tek başına
yetersiz, `themes/default` girişi (shared theme ile) gerekli; `@layer`
sırası bildirimi dosyada korunmalı.

## Skills ve MCP envanteri

- Workspace `.agents/skills`'e 17 frontend/tasarım skill'i kuruldu:
  `frontend-design`, Vercel üçlüsü (`vercel-react-best-practices`,
  `vercel-react-view-transitions`, `vercel-composition-patterns`),
  `three-best-practices`, `threejs-*` (11), `webgg-3d-studio`.
- Global: `heroui-react`, `heroui-theming` (güvenilmez kabul, paketle çapraz
  doğrulanır), `accessibility`; Superpowers iş akışı skill'leri
  (`brainstorming`, `verification-before-completion` vb.) ve DevTools seti
  (`a11y-debugging`, `chrome-devtools`, `debug-optimize-lcp`) diskte mevcut.
- MCP: `cursor-ide-browser` oturumda kullanılabilir (görsel/a11y doğrulama);
  `heroui-react` kayıtlı + paket sağlıklı (1.2.0, Node ≥22.22) ancak agent
  restart bekliyor; `context7` oturumda yüklü değil. AGENTS Bölüm 5'teki
  yasaklı MCP/skill'ler (`hostinger-*`, `stitch`, `21st`, `shadcn`,
  `firebase-*` vb.) kullanılmadı.

## Faz 2 sonuçları (Input, TextArea, Label, Card, Surface, Alert)

Delegasyonlar fasad API'si korunarak yapıldı. Eşlemeler: Input/TextArea
`variant: default → primary`; Alert ikonları fasadın lucide varsayılanları
korunarak Hero `Indicator`'a çocuk olarak geçiliyor (Hero Alert rolü kendisi
koymuyor, fasad rol mantığı aynen çalışıyor); `Card.Title` artık `<h3>`,
`Alert.Title` `<p>`, `Alert.Description` `<span>` (fasad prop tipleri buna
uyarlandı). Kapılar: tsc (ui+web) 0, Biome 0, ui 30/30, web 19/19, Storybook
build başarılı (Input/Card/Alert showcase'leri eklendi), web build başarılı.
Bundle (1024 tabanlı, baz 455a255): JS 2233,9 KB (+%2,7), CSS 209,7 KB
(baz 138,5; tam import senaryosuna göre −386 KB). Sıradaki faz adayları:
Select/ListBox, Tabs/Accordion, Modal/Drawer/Popover; Slider en son.
