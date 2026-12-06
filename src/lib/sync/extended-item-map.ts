import type { GameIconKey } from '@/game/icon-atlas';
import type { BackendPricingItemId } from '@/lib/anvil-live-sync';

export function extendedIconToBackendItem(
  icon: GameIconKey,
): BackendPricingItemId | null {
  switch (icon) {
    case 'seedBarley':
      return 'seed_barley';
    case 'seedCabbage':
      return 'seed_cabbage';
    case 'seedPumpkin':
      return 'seed_pumpkin';
    case 'seedBerryCutting':
      return 'seed_berry';
    case 'seedAppleSapling':
      return 'seed_apple';
    case 'barleySheaf':
      return 'barley_sheaf';
    case 'winterCabbage':
      return 'winter_cabbage';
    case 'alpinePumpkin':
      return 'alpine_pumpkin';
    case 'alpineApple':
      return 'alpine_apple';
    case 'glacierSalmon':
      return 'glacier_salmon';
    case 'snowHenEggs':
      return 'snow_hen_eggs';
    case 'rawYakMeat':
      return 'raw_yak_meat';
    case 'yakMilk':
      return 'yak_milk';
    case 'yakWool':
      return 'yak_wool';
    case 'honeyJar':
      return 'honey_jar';
    case 'churnedButter':
      return 'churned_butter';
    case 'curedMeat':
      return 'cured_meat';
    case 'goldenCornbread':
      return 'golden_cornbread';
    case 'mushroomSoup':
      return 'mushroom_soup';
    case 'alpineCheese':
      return 'alpine_cheese';
    case 'yakRoast':
      return 'yak_roast';
    case 'berryPie':
      return 'berry_pie';
    case 'spicedAle':
      return 'spiced_ale';
    case 'healingSalve':
      return 'healing_salve';
    case 'oakLog':
      return 'oak_log';
    case 'steelIngot':
      return 'steel_ingot';
    case 'ironNails':
      return 'iron_nails';
    case 'woolCloth':
      return 'wool_cloth';
    case 'toolRepairKit':
      return 'repair_kit';
    case 'hatchet':
      return 'iron_axe';
    case 'kiteShield':
      return 'kite_shield';
    case 'founderCoat':
      return 'winter_coat';
    case 'mayorCrown':
      return 'yeti_crown';
    default:
      return null;
  }
}

export function extendedBackendItemToClientIcon(
  itemId: BackendPricingItemId,
): GameIconKey | null {
  switch (itemId) {
    case 'seed_barley':
      return 'seedBarley';
    case 'seed_cabbage':
      return 'seedCabbage';
    case 'seed_pumpkin':
      return 'seedPumpkin';
    case 'seed_berry':
      return 'seedBerryCutting';
    case 'seed_apple':
      return 'seedAppleSapling';
    case 'barley_sheaf':
      return 'barleySheaf';
    case 'winter_cabbage':
      return 'winterCabbage';
    case 'alpine_pumpkin':
      return 'alpinePumpkin';
    case 'alpine_apple':
      return 'alpineApple';
    case 'glacier_salmon':
      return 'glacierSalmon';
    case 'snow_hen_eggs':
      return 'snowHenEggs';
    case 'raw_yak_meat':
      return 'rawYakMeat';
    case 'yak_milk':
      return 'yakMilk';
    case 'yak_wool':
      return 'yakWool';
    case 'honey_jar':
      return 'honeyJar';
    case 'churned_butter':
      return 'churnedButter';
    case 'cured_meat':
      return 'curedMeat';
    case 'golden_cornbread':
      return 'goldenCornbread';
    case 'mushroom_soup':
      return 'mushroomSoup';
    case 'alpine_cheese':
      return 'alpineCheese';
    case 'yak_roast':
      return 'yakRoast';
    case 'berry_pie':
      return 'berryPie';
    case 'spiced_ale':
      return 'spicedAle';
    case 'healing_salve':
      return 'healingSalve';
    case 'oak_log':
      return 'oakLog';
    case 'steel_ingot':
      return 'steelIngot';
    case 'iron_nails':
      return 'ironNails';
    case 'wool_cloth':
      return 'woolCloth';
    case 'repair_kit':
      return 'toolRepairKit';
    case 'iron_axe':
      return 'hatchet';
    case 'kite_shield':
      return 'kiteShield';
    case 'winter_coat':
      return 'founderCoat';
    case 'yeti_crown':
      return 'mayorCrown';
    default:
      return null;
  }
}
