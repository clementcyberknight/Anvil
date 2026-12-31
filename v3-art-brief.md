# Anvil v3 — NFT & Art Asset Brief (Artist Handoff)

**For:** the artist / art vendor
**From:** Anvil / Frostpeak Valley
**Companion document:** `v3.md` (product, contracts, store rules, fee/liquidity model)
**Status:** pre-production planning handoff. This document lists the art; it is not final product copy or a contract.

---

## 1. What needs to be created

| Group | Quantity | Notes |
|---|---:|---|
| NFT collectible designs | **16** | 4 Founder's Golden Citadel + 12 proposed Anvil Heirlooms Series 1 |
| NFT card artworks | **16** | 2048×2048 full-card images, one per NFT |
| In-game equip art for those NFTs | **6 building skins** (winter + summer), **5 hero outfit walk sheets**, **5 nameplates** | The NFTs for these are the same designs |
| Soulbound passes / vouchers | **3** | Royal Yeti Pass, Town Steward, Reward Voucher |
| Achievement badges | **18** | Soulbound badge art for the achievement system |
| Store SKU card art | **8** | One illustrated card for each store SKU |
| Website artwork | Logo suite, 1 layered hero, 5 feature illustrations, 3 banners, 3 social cards, collection artwork | Marketing/store/marketplace pages |
| Currency & pool marks | 5 commodity token logos + 3 treasury/fee emblems | For marketplace and transparency pages |
| In-game UI icons | 12 | Store, wallet, exchange, achievements, etc. |
| Collection support art | Collection emblem and card back | Used on the website and in wallet/marketplace views |

Counts are for the complete v3 art set. The **Founder's Golden Citadel** is the only NFT bundle explicitly named in `v3.md`; the 12 Heirlooms are a proposed launch collection to give the Kiosk/NFT marketplace and buyback programme inventory. The owner can cut or rename Series 1 without changing the formats.

The **Founder's Golden Citadel bundle** contains four NFT products: the Golden Bear Town Hall skin, the Golden Watchtower skin, the Golden Sovereign Yeti outfit and the VIP Gold Nameplate. The bundle's included Royal Pass, shields and other consumables are not NFTs and need their own store/receipt art.

---

## 2. Game world and style

### The world

- The game is **Anvil**, set in **Frostpeak Valley**: a snowy alpine town of Yetis, warm hearths, winter markets and northern lights.
- **The player is the Yeti mayor from day one.** Rival AI-powered NPCs campaign against the player in elections. Show the player as a capable, likable mayor/leader, not a passive villager.
- Tone: cozy but adventurous. The economy is real, raids are real, politics is dramatic, but the art should stay warm, readable and family-friendly. Avoid grimdark, gore, photoreal grittiness or generic mobile-game gloss.
- Brand feeling: frost-blue snow, carved oak, glowing lanterns, golden status ornaments, plush Yeti faces. The raid rework already establishes a "yetis, snow and wooden village" identity; keep building and character assets visually consistent with it.

### Existing references to match

Use these files as the benchmark for style, proportions, lighting and camera:

- **Town Hall:** `assets/game_asset/Snowy Bear Town Hall.png` (the existing Winter Town Hall source). Note its 3/4 isometric view, snow-laden blue roof, bear crest and stone-and-timber structure.
- **Watchtower:** `assets/game_asset/Snowy Guard Watchtower.jfif` (existing source).
- **Hero character:** `assets/villager-asset/Chibi Yeti Explorer Walking Cycle.png` — the blue Yeti with white fur and gold goggles. The source is laid out as **4 columns × 3 rows** (front, right, back; 4 frames each). Left is mirrored by the game pipeline.
- **Other buildings and icons:** `assets/game_asset/`, `assets/resource-asset/compiled/icons-atlas.webp`, `assets/survival-asset/`, `assets/combat-asset/` and the in-game UI. Match the existing hand-painted, dark-outlined, soft-shaded style rather than re-imagining the game's look.

### Style pillars

1. **Cozy Alpine storybook:** thick dark-navy/brown outlines, soft hand-painted shading, rounded shapes, generous snow, warm window/hearth light.
2. **Blue Yeti identity:** blue fur, white shaggy faces and cuffs, big paws, large expressive eyes. Golden/costume elements sit on top of the Yeti, not replace the species.
3. **3/4 isometric buildings:** the existing buildings are viewed from slightly above and from the front/side. Preserve that camera. A building's footprint and visible silhouette must stay compatible with the current game placement rules.
4. **Readable at small size:** town maps shrink sprites to roughly 200–310 px wide. Big shapes, clear silhouettes, no busy fine detail that disappears.
5. **Collectible card energy:** NFT cards should feel like premium illustrated storybook plates, not flat icons. Hero items are centered in a small scenic background, with a series frame. Founder cards use gold/royal blue; Heirloom cards use carved oak, ice and lantern amber.

### Palette anchors

| Use | Colour |
|---|---|
| Yeti Blue / brand | `#40A7FC` |
| Periwinkle Ice | `#C0CEF5` |
| Snow highlight | `#F5FAFF` |
| Warm lantern / gold | `#F59E0B` |
| Deep pine | `#2F5D50` |
| Carved oak | `#8B5A2B` |
| Warm amber wood | `#C67432` |
| Ink outline | `#2E1A0B` / dark navy-brown |
| Hearth cream | `#F5ECD8` / `#FFF9EC` |

Use these as anchors; do not force flat fills. The existing reference art has rich shading and soft light.

### Originality and do-not-copy rules

- **Do not copy Clash of Clans, Supercell, or any other game's characters, buildings, logos, UI, promotional layouts or artwork.** The website can take structural energy from a big game landing page (hero, feature panels, news, store CTA), but every character, building, frame and illustration must be original Anvil/Frostpeak Valley work.
- Do not depict real people, real political figures, real flags, real brands, real currencies, QR codes, wallet addresses, or third-party logos.
- Do not imply gambling, guaranteed earnings, yields or investment returns. No loot-box imagery.
- No fan-art; no assets sourced from other games or copyrighted packs.
- If the artist uses generative tools, the artist must confirm the rights and originality of the result, disclose the tools in the delivery note, and provide layered final files. The owner may reject generative work that does not match the style or rights requirements.

### Text rules for the artist

- **Do not bake names, prices, stats, SKU copy, rarity labels, serial numbers, dates, URLs or UI labels into artwork.** The app/website overlays text so it can be localised and updated. The exceptions are the game/website **logo/wordmark** and decorative lettering that the owner specifically commissions.
- **Nameplates must leave the player-name area blank.** No player names or example names baked in; the game/website will render the name.
- **No serial numbers** ("#001/500") or edition counts in the art. Editions and traits are metadata. One master design per item is enough; the owner will tell you if unique 1-of-1 variants or colourways are wanted later.
- Keep all artwork in **sRGB**. Do not use CMYK, Pantone-only colours or print profiles.

---

## 3. Technical delivery rules

### General file rules

- Deliver **PNG-24 with alpha** (sRGB) for cutouts and game sprites; **WebP** exports can be generated by the developer from your PNGs, so do not over-compress.
- Deliver **layered source files** (PSD/PSB, Clip Studio, Procreate or equivalent) for collectible cards, store cards, passes, the website hero/feature panels and in-game sprites. Name/label layers clearly. Keep a hidden/visible toggle for background, character, frame and FX.
- Do **not** directly edit `src/game/town-atlas.ts`, `villager-atlas.ts`, `hero-outfit-atlas.ts` or any compiled atlas. Deliver source art and the developer will run the existing Sharp pipeline.
- Do **not** bake a big drop shadow or rectangular ground slab behind game sprites unless it matches the existing reference. The map uses transparent sprites with anchored feet.
- Keep assets at 2× the final game display size so the pipeline can downscale without losing edge quality.

### File naming

Use the IDs in this brief in lowercase snake_case. No spaces, no version numbers in the final names (put versions in your own working files).

```
v3-art-inbox/
  01_founder/
    golden_bear_town_hall/
      golden_bear_town_hall_card.png
      golden_bear_town_hall_cutout.png
      golden_bear_town_hall_sprite_winter.png
      golden_bear_town_hall_sprite_summer.png
      golden_bear_town_hall_meta.md
  02_heirlooms/
    ...
  03_passes_badges/
  04_store/
  05_website/
  06_icons_tokens/
  _source/
  _contact-sheets/
```

Each asset folder should contain a short `*_meta.md` with the working name, description, intended use and any variant notes. Do not put production art into the compiled game asset folders.

### Master sizes and exports

| Asset class | Master | Additional exports / notes |
|---|---|---|
| NFT card (16) | **2048×2048 PNG**, full card, opaque background included | 1024×1024 and 512×512 WebP (developer can export); layered source |
| NFT clean cutout (16) | **2048×2048 transparent PNG**, no background/frame | Used on website/cards; may be the same art as the in-game render for equipables |
| Building skin sprite (6) | **At least 2048 px on the long side, transparent PNG**, separate winter and summer files | Anchors/proportions as Section 4.6 |
| Hero outfit source sheet (5) | **4 columns × 3 rows PNG** (front/right/back, 4 walk frames each), **512 px per cell** (2048×1536), transparent | The pipeline mirrors left; do not draw a separate left row. Also provide a 1024×1024 portrait/render for the NFT card |
| Nameplate (5) | **2048×512 PNG**, transparent, 4:1 | Center 60% clear for player name; optional flat version without shadow |
| Pass / voucher card (3) | **2048×2048 PNG**, full card | Same style as NFT cards; no text |
| Achievement badge (18) | **1024×1024 transparent PNG**, medallion/badge art | 512×512 and 128×128 WebP exports; no text |
| Store SKU illustration (8) | **2048×2560 PNG** (4:5 portrait), full-bleed art | Also provide a 1:1 crop/2048×2048 version if composition allows; no text |
| Website hero | **2880×1800 layered master** | 1920×1080 and 1440×1800 crops; layered for parallax; no text |
| Website feature illustration (5) | **1600×1000 layered PNG** | Compose with space for copy; no text |
| Website banner (3) | **2400×1000 PNG** | No text |
| Social share/OG image (3) | **1200×630 PNG** | No text, safe margins |
| Logo suite | **SVG vector + PNG 2048px transparent** | Horizontal, stacked, icon; light/dark/gold variants; plus a 512×512 favicon/site mark |
| Commodity token logo (5) | **512×512 transparent PNG + SVG** | Coin and/or flat symbol; no text |
| Treasury/fee emblems (3) | **512×512 PNG + SVG** | FeeVault, TreasuryLiquidityPool, RewardPool |
| UI icon (12) | **512×512 master PNG**, 256/128 WebP exports | Clean alpha; one consistent icon family; no text |
| Collection card back / emblem | **2048×2048 PNG** and vector emblem | Card back art + small emblem/crest |

If a 2048 master is heavy, deliver a 4096 px source for the 16 NFT cards and the website hero where practical; the final exported card should still be 2048×2048.

### In-game sprite anchors (critical)

- **Town Hall:** follow the reference `Snowy Bear Town Hall.png`; 3/4 isometric, base anchored around **(0.5, 0.84)** of the sprite box. Current in-game draw width is about **310 px** (source is larger; the pipeline downsizes).
- **Watchtower:** follow `Snowy Guard Watchtower.jfif`; anchor around **(0.5, 0.88)**; current in-game draw width is about **215 px**.
- Keep the same footprint/ground contact and transparent margins. The new skin must occupy the same plot footprint and not look like a different building size. Do not change the camera angle.
- Every building skin needs **winter and summer** source sprites. If the current pipeline lacks a seasonal slot for a particular building, still deliver both; the developer will map it.
- Hero outfits: preserve the Yeti's body proportions and feet baseline from the explorer sheet; all four walk frames should feel like a smooth cycle. The game uses 78–88 px cells in current atlases; source at 512 px per cell is fine, the pipeline downscales.

---

## 4. NFT collectible collection

### 4.1 Founder's Golden Citadel — 4 NFTs

These are the flagship items for the 10 SUI bundle. All four must feel like one premium set: royal blue, winter white, carved oak and warm gold. They are **permanent** NFTs.

| Asset ID | Name | Type / in-game use | Metadata description (working copy) | Art direction |
|---|---|---|---|---|
| `golden_bear_town_hall` | Golden Bear Town Hall | Town Hall building skin | "A snowbound hall crowned with a golden bear, built to outshine every valley." | Upgrade the familiar blue-roofed Town Hall into a ceremonial golden edition: gilded bear crest over the door, gold roof ridges/clock rim, royal-blue tiles, warm glowing windows, deeper carved-stone base. Keep it recognisably the same Town Hall footprint. |
| `golden_watchtower` | Golden Watchtower | Watchtower building skin | "A gleam of gold and lantern light above the snow, watching every road into Frostpeak." | Tall timber-and-stone watchtower with gold bands, a gilded bear/antler finial, royal-blue banner and gold lantern. Must read clearly at raid/sprite scale and preserve the current watchtower footprint. |
| `golden_sovereign_outfit` | Golden Sovereign Yeti | Hero Yeti outfit | "The founding Yeti in a royal blue mantle and gold trim." | The established blue-fur/white-fur Yeti wearing a royal blue coat with gold hems, a small gold crown/circlet, gold goggles and a snow-white fur collar. Keep the Yeti's face and body proportions; don't turn the whole character gold. |
| `vip_gold_nameplate` | VIP Gold Nameplate | Nameplate | "A gilded nameplate for a founder of the valley." | Carved oak and ice-blue enamel, gold filigree, a small golden bear/Yeti crown crest at the ends. Leave the middle blank for the player name. |

**Supporting key art:** a Founder's Golden Citadel bundle illustration showing the Golden Bear Town Hall and Golden Watchtower in a snowy plaza at dusk, with the Golden Sovereign Yeti in front and warm lanterns. This is used for the 10 SUI store card and website banner. It can reuse the individual designs, but should be a composed scene.

### 4.2 Anvil Heirlooms — Series 1 (12 NFTs, proposed)

These are tradeable collectibles sold in the Kiosk marketplace and eligible for the low-price buyback policy (perpetual cosmetic NFTs only). They share a Heirloom frame: carved oak, pale ice-blue enamel, frost filigree and small brass/gold accents.

| Asset ID | Name | Type / in-game use | Metadata description (working copy) | Art direction |
|---|---|---|---|---|
| `froststone_town_hall` | Froststone Hall | Town Hall skin | "An ice-veined hall that shimmers like morning frost." | Pale blue-white stone Town Hall with embedded crystals, silver-blue roof, icy blue banners, soft frost light; same footprint as the reference Town Hall. |
| `great_pine_lodge` | Great Pine Lodge | Town Hall skin | "A warm timber lodge with antlers over the door and pine smoke in the eaves." | A grand timber lodge Town Hall: log walls, evergreen roof, antler crown, copper chimney, hearth glow, pine garlands; same footprint/silhouette. |
| `aurora_spire` | Aurora Spire | Watchtower skin | "A watchtower crowned with ribbons of northern light." | Slender watchtower with teal/green Aurora ribbons, starry lantern at the top, frost-blue stone and silver trim; same watchtower footprint. |
| `pine_crown_watchtower` | Pine-Crown Watchtower | Watchtower skin | "Evergreen boughs and carved antlers guard this old watch." | Timber watchtower wrapped in evergreens, rope bridges/ladders, carved antler crown, warm hanging lanterns; same footprint. |
| `frost_ranger_outfit` | Frost Ranger Yeti | Hero outfit | "A fur-hooded ranger dressed for the long snow." | Blue Yeti in a snow-fox hood, thick blue scarf, leather satchel, snow boots and silver clasps; walk-friendly silhouette; keep the explorer's face/body. |
| `hearth_keeper_outfit` | Hearth Keeper Yeti | Hero outfit | "A warm kitchen outfit for the Yeti who keeps the valley fed." | Cozy baker/hearth-keeper outfit: cream apron, amber oven mitts, flour smudge, small wooden spoon, warm tan and blue layers; friendly and full of hearth warmth. |
| `ice_delver_outfit` | Ice Delver Yeti | Hero outfit | "Miner's goggles and a lantern for the deep crystal caves." | Explorer-miner Yeti with reinforced goggles, cool blue-grey padded suit, belt lantern, small crystal pick emblem and rope coils; no weapon focus, adventure feel. |
| `alpine_councillor_outfit` | Alpine Councillor Yeti | Hero outfit | "Formal robes for a Yeti who speaks for the town." | Ceremonial blue-and-cream robes, snow-fur mantle, a simple mayoral chain and rolled scroll; political/diplomatic, not modern politician. |
| `hearthlight_nameplate` | Hearthlight Nameplate | Nameplate | "Lantern-light and carved oak for a name that warms the room." | Warm oak plaque with little glowing lanterns/fireflies and amber-gold trim; blank center for the name. |
| `frostpine_nameplate` | Frostpine Nameplate | Nameplate | "Blue enamel and snow-dusted pine for the north wind." | Cool blue enamel plaque with a frosted pine branch, tiny icicles, silver and white trim; blank center. |
| `aurora_nameplate` | Aurora Nameplate | Nameplate | "Northern lights across a dark sky, for a name that shimmers." | Dark blue-violet banner with ribbons of green/teal/pink aurora, stars and a thin silver frame; blank center. |
| `old_guard_nameplate` | Old Guard Nameplate | Nameplate | "An iron shield and old banner for the first line of defence." | Weathered oak and dark iron with a simple shield emblem, crossed halberds/banner or old town guard crest; should feel established and sturdy; blank center. |

### 4.3 NFT card art

Every NFT needs a **full card** for Sui wallet/Kiosk/marketplace display and a **clean cutout** for website/marketplace hero use. Use the full card as the primary NFT image.

- Canvas: **2048×2048** square.
- Composition: item centered, roughly 55–70% of the card height; scenic seasonal background (snowy peak / hearth / market / aurora) appropriate to the item; consistent series frame; small collection emblem at a corner.
- Founder card frame: royal blue and warm gold with carved bear motif. Heirloom card frame: carved oak and ice-blue enamel with small brass accents.
- No item names, rarity labels, serial numbers, prices or "NFT" text baked in.
- Cutout: 2048×2048 transparent PNG of just the item/character, with clean edges and no background; for building/outfit/nameplate items this can be reused for the in-game/website render.
- Thumbnails: 1024×1024 and 512×512 WebP of the card.
- Provide a layered source with character, background, frame and glow/effect layers separated.

### 4.4 In-game assets for the collectibles

**Building skins — 6 total, winter + summer each (12 sprites):**

- Town Hall skins: `golden_bear_town_hall`, `froststone_town_hall`, `great_pine_lodge`.
- Watchtower skins: `golden_watchtower`, `aurora_spire`, `pine_crown_watchtower`.
- Deliver each as a transparent PNG, minimum 2048 px on the long side, season variants, with the existing camera and anchor. The final in-game display is scaled by the developer.

**Hero outfits — 5 total, each a 4×3 walk sheet:**

- `golden_sovereign_outfit`, `frost_ranger_outfit`, `hearth_keeper_outfit`, `ice_delver_outfit`, `alpine_councillor_outfit`.
- Each: transparent PNG, **4 columns × 3 rows** (front/right/back; 4 walk frames each), **512 px per cell** (2048×1536). The left direction is mirrored by the game; do not draw a separate left row. Keep the Yeti's body proportions, foot baseline and facing consistent with the existing explorer sheet.
- Also deliver a separate 1024×1024 portrait/hero render for the NFT card.

**Nameplates — 5 total:**

- `vip_gold_nameplate`, `hearthlight_nameplate`, `frostpine_nameplate`, `aurora_nameplate`, `old_guard_nameplate`.
- Each: transparent PNG **2048×512**, with the name area clear in the middle 60%; decorative ends only. Must be legible on both dark and light UI backgrounds; use subtle rim/glow, not a heavy block shadow.
- Also used as part of the NFT card (square version).

### 4.5 Collection support art

- **Collection emblem/logo:** "Anvil Heirlooms" wordmark/crest (gold-bear/anvil/snowflake motif), SVG + PNG. Deliver with and without text for card/nav use.
- **Metadata ownership:** the developer writes the on-chain metadata (name, description, traits, edition); the artist supplies the image files, confirms the names, and may include `*_meta.md` notes. Do not add metadata JSON or contract code to the art delivery.
- **Card back:** 2048×2048: oversized house sigil/Anvil/bear crest, gold linework on royal blue or oak, worn storybook texture. No text except optional series name if the owner approves; preferred text-free.
- **Founder emblem:** a small gold "Founder" stamp/mark for the Founder cards; Heirloom emblem for Series 1 (if a distinct one is wanted). Keep these as small overlays, not large labels.

---

## 5. Soulbound passes, vouchers and achievement badges

These are on-chain objects (soulbound) or UI collectibles; they need display art in wallets/profiles/website. They are **not** tradeable on Kiosk; badges are soulbound achievement art.

### 5.1 Passes and voucher (3)

| Asset ID | Name | Use | Art direction | Deliverables |
|---|---|---|---|---|
| `royal_yeti_pass_30d` | 30-Day Royal Yeti Pass | Store card, pass receipt, daily-claim UI | A crowned/robed Yeti with a golden ticket/rosette, calendar-like ring of 30 small suns/moons (no numbers), blue/gold/cream; warm and regal. | 2048×2048 card PNG, 512×512 icon, layered source |
| `town_steward_7d` | 7-Day Town Steward | Store card, pass receipt, daily-claim UI | A friendly yeti steward carrying keys/ledger, with tiny cottage, ranch and greenhouse icons; a seven-loop calendar rosette (no numbers); warm oak/teal/gold. | 2048×2048 card PNG, 512×512 icon, layered source |
| `reward_voucher` | Achievement Reward Voucher | Claims UI, profile, possibly on-chain object art | A wax-sealed voucher/ticket bearing an Anvil/bear crest, snow-scroll frame, no SUI/DEEP logos, no value text. | 2048×2048 card PNG, 1024/512 icon |

### 5.2 Achievement badges (18)

Badges are **soulbound** and displayed on the website profile, in the app and in a wallet's NFT view. Each is a single medallion/emblem with a clear central motif. Use one coherent badge shape and a category colour band; no text and no serial numbers.

**General spec:** 1024×1024 transparent PNG master (2048 source optional), 512 and 128 WebP exports; dark outline, readable central icon, subtle snow/gold particles; no text.

| # | Badge name | Category / colour | Art idea |
|---:|---|---|---|
| 1 | Apprentice Mason | Builder — oak/amber | Small snowy cottage, trowel and wooden mallet crossed. |
| 2 | Master Builder | Builder — oak/amber | Blueprint scroll, hammer, scaffold-ready stone tower. |
| 3 | Valley Architect | Builder — oak/amber | Frostpeak town silhouette on a surveyor's compass/blueprint. |
| 4 | First Raid Victory | Raider — iron/crimson | Round raid shield with a snowflake star and a torn enemy banner (no gore). |
| 5 | Hall Breaker | Raider — iron/crimson | Cracked stone town-hall emblem with a small crown knocked loose. |
| 6 | Warbringer | Raider — iron/crimson | War horn and crossed standards/axes, stylised and heroic; avoid gore. |
| 7 | Campaigner | Politics — royal blue/gold | Snow-scroll, campaign ribbons and a raised speech star. |
| 8 | Mayor of Frostpeak | Politics — royal blue/gold | Mayoral chain with a blue sash and town seal. |
| 9 | Voice of the Valley | Politics — royal blue/gold | Cluster of small yeti faces/silhouettes around a bright endorsement star. |
| 10 | Market Trader | Trade — copper/teal | Balance scales, a yeti coin and a trout icon. |
| 11 | Caravan Master | Trade — copper/teal | Snow sled/wagon with trade crates and a lantern. |
| 12 | Exchange Magnate | Trade — copper/teal | Ledger, stacked coins and a simple rising-line motif; fantasy not modern finance. |
| 13 | Frost Survivor | Survival/Exploration — ice/silver | Snow-flurry yeti silhouette with a full red heart, steaming bowl and shield. |
| 14 | Deep Delver | Survival/Exploration — ice/silver | Crystal pickaxe, lantern and cave opening with blue crystals. |
| 15 | Master Angler | Survival/Exploration — ice/silver | Lake trout leaping from an ice-fishing hole, hook and line. |
| 16 | First Settler | Special — gold/cream | Tiny first cabin beneath a large compass star and snow ridge. |
| 17 | Heirloom Collector | Special — gold/cream | Glass-fronted wooden display cabinet holding relic skins/artifacts. |
| 18 | Season Champion | Special — gold/cream | Laurel wreath of frosted leaves around a seasonal snowflake/laurel medallion. |

These achievement names are working names aligned with `v3.md`'s example categories; the owner may rename them. The **art format** is fixed: no purchase-based SUI-reward implication, no text, soulbound badge style.

---

## 6. Store SKU illustration (8 cards)

Each store SKU needs a **4:5 portrait illustration** for the store card and website store. Leave a calm area near the bottom (or top, to be confirmed by the UI designer) for the title/price/button overlay; do **not** include prices, dates, text, or the word "NFT".

| SKU | Art to create |
|---|---|
| **Emergency Hearth & Stew Pack** | A roaring stone hearth, steaming cauldron of hot fish stew, fresh snow outside, a wooden tray with a bowl, 3 stew jars and split firewood logs; warm cream/amber light. |
| **Instant Rush & Pickaxe Reforge** | A glowing pickaxe being reforged/a blue-hot spark on an anvil, snow-clock/rush swirl, hints of a mining cave and a glass greenhouse; energetic blue/amber. |
| **24h Sovereign Peace Shield** | A translucent blue-gold shield dome over a cozy Town Hall and snowbound roofs, sun-and-moon clock ring, soft stars; calm and protective. |
| **War Marshal Ration Crate** | A sturdy carved military crate full of army rations/stew jars, a war banner/horn, two yeti soldier silhouettes in the background; proud and warm, no gore. |
| **Plaza Campaign Feast** | A long lantern-lit table in the Town Hall plaza, yeti citizens and rival candidates sharing stew, campaign ribbons, a raised toast; the player-mayor can be one of the central yetis. |
| **30-Day Royal Yeti Pass** | Royal Yeti in blue/gold with crown, golden ticket/rosette, month/season ring motif, cosy alpine backdrop; premium but friendly. |
| **7-Day Town Steward** | A yeti steward with a key ring and ledger, tiny cottage, ranch and greenhouse in the background, two small construction cranes/blocks for the second build slot; oak/teal/amber. |
| **Founder's Golden Citadel Bundle** | The Golden Bear Town Hall and Golden Watchtower at dusk, Golden Sovereign Yeti in front, golden nameplate, pass and shield motifs grouped as a premium bundle; royal blue/gold/snow. This may reuse the Founder NFT designs in a composed scene. |

Spec: 2048×2560 PNG, layered source; 1024×1280 final export; 1:1 crop where practical. Existing item icons (fish stew, firewood, pickaxe, shield, etc.) may be reused from the in-game assets; don't redraw them unless needed for the composition.

Optional (low priority): one **store card frame/backdrop** overlay with carved wood and gold trim, plus a small "Founder" seal. If the UI designer builds frames in code, the artist does not need this.

---

## 7. Website / marketing artwork

The website is a separate app and should feel like a real game homepage: big, character-forward, warm and dramatic, in the spirit of the reference game-site energy — but completely original Anvil art. Do not copy the reference's compositions, characters, logos or text.

Aim for a **premium illustrated key art** that could sit next to major mobile-game marketing sites, while keeping the Frostpeak Valley cozy-yeti identity.

### 7.1 Logo suite

- Game wordmark: **Anvil** (suggested subtitle: "Frostpeak Valley").
- A Yeti/anvil/mountain/snow emblem that works as an app/site mark.
- Deliver: horizontal lockup, stacked lockup, icon-only mark; SVG + transparent PNG at 2048 px; light version, dark version and gold version; plus a 512×512 favicon/site mark.
- Use a strong custom display lettering style; if the owner already has a logo, use that instead. Do not copy the reference game's lettering.
- If typography needs licensed fonts, name the font and licence in the handoff; no unlicensed font files.

### 7.2 Landing hero (deliver layered)

- 2880×1800 master: Yeti mayor/hero on a snowy ridge or plaza overlooking the living town, mountains, aurora, steam/fires, banners and distant raid silhouettes. Character-forward, readable, joyful but adventurous.
- Leave the **left/top 40%** calmer for the site headline and CTA (final layout TBD). Keep faces/key action out of the extreme edge crops.
- Layers for parallax: sky/aurora, far mountains, town, midground characters/buildings, snowfall/FX, foreground.
- Derivations: 1920×1080 crop, 1440×1800 mobile crop. No baked text.
- High energy, but no combat gore or copied Supercell imagery.

### 7.3 Feature illustrations (5)

Each 1600×1000, layered, no text; they illustrate a homepage feature card/section.

1. **Build your town** — cozy snow-bound town from above, new buildings, happy yetis, construction cranes.
2. **Raid & defend** — yeti watchtower/catapult and a band of attacker yetis in the snow, burning watchtower/burning buildings visible in the distance; readable action, no gore.
3. **The mayor & the campaign** — the player Yeti mayor at the Town Hall, rival yetis with campaign ribbons, voting urn/ballot, bell and crowd.
4. **Market & trade** — a lively snow market, DeepBook-style order book/ledger visual cues on a parchment board, crates of fish/wood/ore, an exchange booth; fantasy, not modern trading UI.
5. **Heirlooms & achievements** — a display of collectible cards/skins and gleaming achievement badges in a cozy vault; gold and ice accents.

### 7.4 Banners and social cards

- **Banners (3):** Store, Frostpeak Exchange, Anvil Heirlooms collection; 2400×1000 PNG; no text (site overlays copy); layered source preferred.
- **Social/OG cards (3):** 1200×630 PNG for home/store/exchange; use key art crops and leave safe margins; no text, or only the approved logo if the owner requests.
- **Collection card back / emblem:** 2048×2048 card back and 1024px emblem; see Section 4.5.
- Optional marketing extras: website favicon/social mark derived from the logo (512×512), and one **1024×500 Play Store feature graphic** if requested later. No screenshots are needed from the artist.

### 7.5 Website usage notes

- The hero and feature art should work on both dark (midnight blue/obsidian) and light/cream site backgrounds. Avoid art that only works on pure white or pure black.
- The website's order-book/marketplace UI is built by the developer; the artist supplies the atmosphere (hero, banners, collection art) and token icons, not screenshots of an interface.
- For the Yeti, keep the established blue fur/white ruff/gold goggle motif. Show a range of occupations (builder, ranger, baker, councillor, guard) consistent with the game.

---

## 8. Commodity token and pool marks

### 8.1 Commodity tokens (5)

Frostpeak Exchange uses selected on-chain resource tokens. Each needs a 512×512 transparent PNG + SVG mark that reads as a game coin; no text. Use a circle/medallion format with a subtle Anvil emblem, embossed yeti-world motifs and distinct colours.

| Token | Art motif |
|---|---|
| Lake Trout / Fish | Stylised blue-silver trout, snowflake ripple, teal-blue coin. |
| Firewood | Split log bundle with amber glow, honey-gold/copper coin. |
| Stone | Carved stone block/pebble stack, slate-grey coin. |
| Iron Ore | Dark iron chunk with orange ore veins, steel-blue coin. |
| Wheat | Golden wheat sheaf, cream/gold coin. |

Final token symbols will also need simple monochrome versions for tiny UI sizes; an SVG plus 512 transparent PNG is enough; the developer can derive sizes.

### 8.2 Treasury/fee emblems (3)

For transparency pages, receipts and the marketplace UI. 512×512 PNG + SVG, no text.

- **FeeVault:** a coin pouch/vault with an anvil or crown mark, warm gold; represents platform fees.
- **TreasuryLiquidityPool:** a snow-well/treasured chest or frozen basin with a bear crest; represents buyback liquidity.
- **RewardPool:** a hearth/chest with a star or laurel, warm amber/blue; represents achievement rewards.

Do **not** redraw Sui, DEEP, USDC or wallet-provider logos (including their brand colours) unless the owner confirms a current brand-guideline pack. Use official logos supplied by the developer in those contexts.

---

## 9. In-game UI icons (12)

Create a single family of hand-painted icons matching the game's existing UI (warm, dark-outlined, readable at 48–64 px). Deliver 512×512 transparent master PNGs and 256/128 WebP exports. No text.

1. **Store / Hearth & Crown** — awning/tent with a coin or crown.
2. **Wallet** — snow-trimmed pouch/wallet with a coin, no SUI logo baked.
3. **Exchange / Marketplace** — scales and a snow-crate or anvil.
4. **Achievements** — ribboned medal/badge.
5. **Collection / Inventory** — heirloom display or chest.
6. **Pass** — ticket/rosette with a crown.
7. **Rush Token** — snow-wind/stopwatch with a stylised arrow.
8. **Sovereign Shield (24h)** — blue-gold shield with snowflake/clock hint.
9. **Buyback** — circular return arrow around a small heirloom gem/NFT.
10. **Platform Fee / FeeVault** — small coin pouch/vault mark.
11. **Treasury Liquidity** — snow-well/liquid drop inside a vault ring.
12. **Reward Voucher** — wax-sealed ticket.

Optional: rarity frame overlays or ownership badge stamps (Founder/Heirloom) if the UI team requests them; do not replace the icon set.

---

## 10. Delivery order, process and acceptance

### Suggested delivery batches

1. **Founder batch (start here):** the four Founder NFT cards/cutouts, Golden Bear Town Hall winter/summer sprites, Golden Watchtower winter/summer sprites, Golden Sovereign outfit sheet + portrait, VIP Gold Nameplate, Founder's Golden Citadel store key art, collection emblem and Founder frame style. This gives the flagship 10 SUI bundle a complete visual set.
2. **Marketplace batch:** remaining 12 Heirloom cards + their sprites/outfits/nameplates; collection card back and Heirloom emblem.
3. **Soulbound batch:** Royal Yeti Pass, Town Steward, Reward Voucher, and 18 badges.
4. **Store & UI batch:** the other 7 store SKU illustrations, 12 UI icons, 5 commodity token marks, 3 treasury emblems.
5. **Website batch:** logo suite, hero, 5 feature illustrations, 3 banners, 3 OG cards.

Earlier delivery of **all store card illustrations** or **logo/hero** is fine if the owner wants the website sooner; the above is a priority, not a restriction.

### Approval process

- Deliver a **low-res contact sheet or sketch pass** first for: the 4 Founder designs, the Founder bundle key art, and one example Heirloom card. Get approval on style, palette and composition before rendering all assets.
- During production, send a mid-resolution contact sheet of the full set for consistency check.
- Final delivery: high-res assets, layered source files, naming-compliant folders, a contact sheet and an asset index/CSV listing every file and status.
- No final art should contain placeholder text such as "NAME HERE" in the final PNG (use blank safe areas instead).

### Acceptance checklist

- [ ] Art matches the existing Yeti/Frostpeak Valley style, palette and camera.
- [ ] All 16 NFT cards are present, 2048×2048, with matching clean cutouts and layered sources.
- [ ] All building skins have both winter and summer sprites, correct anchors/footprints and transparent backgrounds.
- [ ] All hero outfits use the 4×3 front/right/back walk-sheet layout and preserve the Yeti's proportions.
- [ ] All nameplates have a blank center and work on dark/light backgrounds.
- [ ] No price, date, serial or other text is baked into artwork (except the approved logo).
- [ ] No copied or third-party copyrighted characters, buildings, logos or layouts.
- [ ] Files are named with the asset IDs, in the requested folder structure; source files are included.
- [ ] The original-work/NFT-use licence document is signed and delivered.

### Rights and usage

The artist must confirm in writing that all delivered art is original and that Anvil/the owner has the rights to use, edit, crop, display and mint it as NFTs, list it on the marketplace and use it in the game, website, store and marketing. The agreement should also cover portfolio use by the artist. No third-party assets are allowed unless explicitly approved and licensed. Include a short `LICENSES.md` with any fonts, brushes, textures or tools that carry attribution requirements; do not include unlicensed fonts.

### Open questions for the owner/artist (resolve before batch 2)

1. Are the **12 Anvil Heirlooms Series 1 names/concepts** approved, or should the list be pared down/renamed?
2. Is the website wordmark **"Anvil"** with subtitle **"Frostpeak Valley"**, or another brand lockup?
3. Should the **Founder's Golden Citadel** be a limited edition? Art is one master per item; edition numbers are metadata unless the owner wants bespoke 1-of-1 variants later.
4. Are the **per-category badge colours** and 18 achievement names final? Badge shapes can be standardised while names are adjusted.
5. Do the nameplates get any display text ("VIP", "Founder") baked in, or remain text-free? The brief assumes **text-free**, with labels added by the UI.
6. Does the website use an existing font/branding kit? If not, the artist may propose a custom wordmark plus a licensed display font, subject to owner approval.
7. Are we allowed to use generative image tools? The brief allows original, rights-cleared work only; disclose tools and provide layered sources.

---

*This brief covers art only. The product, smart-contract, fee/liquidity and marketplace plan is in `v3.md`. The developer handles contracts, metadata, atlases and wallet logic.*
