/**
 * Everyday foods with the words you'd actually type and realistic portion sizes.
 * Most point at a CoFID food by its exact name (nutrients come from there).
 * A few aren't in CoFID (gluten-free products, branded items, cocktails) and carry their own values:
 * `src: 'label'` = copied from the packet, `src: 'estimate'` = typical UK values.
 *
 * Units: grams (or ml) per one of that unit. `unit` is what's used when you don't type one,
 * e.g. "2 eggs" = 2 × egg (50 g), "toast" = 1 × slice.
 */
import type { Nutrients } from '../types';
import { TAG } from './tags';

export interface CatalogueEntry {
  id: string;
  name: string;
  /** Exact CoFID food name to take nutrients from */
  cofid?: string;
  /** Own nutrients per 100 g/ml, when not from CoFID */
  per100?: Nutrients;
  src?: 'label' | 'estimate';
  aliases: string[];
  units: Record<string, number>;
  unit: string;
  liquid?: boolean;
  /** CoFID-style group code for own foods, used to work out tags (e.g. 'FA' fruit) */
  group?: string;
  /** Extra tag bits to add (e.g. TAG.glutenFree) */
  addTags?: number;
  /** Show the word that was typed ("Gin", "Malbec") instead of the entry's name */
  nameFromAlias?: boolean;
  /** Expands into several foods, e.g. "beans on toast" */
  combo?: { id: string; units: number; unit?: string }[];
}

const c = (id: string, cofid: string, aliases: string[], units: Record<string, number>, unit?: string, extra: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  id,
  name: aliases[0] ? cap(aliases[0]) : cofid,
  cofid,
  aliases,
  units,
  unit: unit ?? Object.keys(units)[0],
  ...extra,
});

const own = (id: string, name: string, per100: Nutrients, aliases: string[], units: Record<string, number>, unit: string, extra: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  id, name, per100, src: 'estimate', aliases, units, unit, ...extra,
});

const combo = (id: string, name: string, aliases: string[], parts: CatalogueEntry['combo']): CatalogueEntry => ({
  id, name, aliases, units: { portion: 0 }, unit: 'portion', combo: parts,
});

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const MUG = { mug: 260, cup: 200, ml: 1 };
const PINT = { pint: 568, half: 284, bottle: 330, can: 440, ml: 1 };
const WINE = { glass: 175, small: 125, large: 250, bottle: 750, ml: 1 };
const SOFT = { glass: 250, can: 330, bottle: 500, ml: 1 };
const VEG = { portion: 80, handful: 80 };

export const CATALOGUE: CatalogueEntry[] = [
  // ---------- your usual milk ----------
  own('alpro-soya', 'Alpro Soya Original', {
    kcal: 42, fat: 1.9, sat: 0.3, carb: 2.6, sugar: 2.5, fibre: 0.6, prot: 3.03, salt: 0.09,
    vitD: 0.75, b12: 0.38, calcium: 120, iodine: 22.5, lactose: 0,
  }, ['soya milk', 'soy milk', 'milk', 'alpro', 'alpro soya', 'plant milk', 'soya'], { serving: 100, splash: 30, glass: 200, ml: 1 }, 'serving', { src: 'label', liquid: true, addTags: TAG.drink }),
  // Cow's milk, for when it's actually dairy ("milk" on its own means your usual milk, above).
  c('milk-whole', 'Milk, whole, pasteurised, average', ['whole milk', 'full fat milk', 'cows milk', 'dairy milk'], { glass: 200, splash: 30, ml: 1 }, 'glass', { liquid: true, addTags: TAG.drink }),
  c('milk-semi', 'Milk, semi-skimmed, pasteurised, average', ['semi skimmed milk', 'semi skimmed', 'semi'], { glass: 200, splash: 30, ml: 1 }, 'glass', { liquid: true, addTags: TAG.drink }),
  c('milk-skimmed', 'Milk, skimmed, pasteurised, average', ['skimmed milk', 'skim milk'], { glass: 200, splash: 30, ml: 1 }, 'glass', { liquid: true, addTags: TAG.drink }),

  // ---------- water ----------
  own('water', 'Water', { kcal: 0 }, ['water', 'glass of water', 'tap water', 'still water', 'sparkling water', 'fizzy water'], { glass: 250, bottle: 500, ml: 1 }, 'glass', { liquid: true, addTags: TAG.drink }),

  // ---------- breakfast ----------
  c('egg', 'Eggs, chicken, whole, boiled', ['egg', 'boiled egg', 'hard boiled egg', 'soft boiled egg', 'dippy egg'], { egg: 50 }),
  c('egg-scrambled', 'Eggs, chicken, whole, scrambled, without milk', ['scrambled egg', 'scrambled eggs'], { egg: 55 }),
  c('egg-fried', 'Eggs, chicken, whole, fried in sunflower oil', ['fried egg'], { egg: 55 }),
  c('egg-poached', 'Eggs, chicken, whole, poached', ['poached egg'], { egg: 50 }),
  c('omelette', 'Omelette, plain, homemade', ['omelette', 'omelet', 'plain omelette'], { omelette: 120 }),
  c('omelette-cheese', 'Omelette, cheese, homemade', ['cheese omelette'], { omelette: 140 }),
  c('toast', 'Bread, white, toasted', ['toast', 'white toast'], { slice: 30 }),
  c('toast-wholemeal', 'Bread, wholemeal, toasted', ['wholemeal toast', 'brown toast'], { slice: 30 }),
  c('bread', 'Bread, white, sliced', ['bread', 'white bread', 'slice of bread'], { slice: 36 }),
  c('bread-wholemeal', 'Bread, wholemeal, average', ['wholemeal bread', 'brown bread'], { slice: 36 }),
  c('bread-seeded', 'Bread, seeded', ['seeded bread', 'granary bread'], { slice: 40 }),
  c('sourdough', 'Bread, white, premium', ['sourdough', 'sourdough toast'], { slice: 45 }),
  own('gf-bread', 'Gluten-free bread', { kcal: 245, fat: 5.5, sat: 0.6, carb: 40, sugar: 3.5, fibre: 7.5, prot: 4.5, salt: 1.0 },
    ['gluten free bread', 'gf bread', 'gf toast', 'gluten free toast', 'gluten-free bread', 'gluten-free toast'], { slice: 33 }, 'slice', { addTags: TAG.glutenFree }),
  c('bagel', 'Bagels, plain', ['bagel'], { bagel: 85 }),
  c('croissant', 'Croissants', ['croissant'], { croissant: 60 }),
  c('crumpet', 'Crumpets, toasted', ['crumpet'], { crumpet: 45 }),
  c('english-muffin', 'Muffins, English style, white, toasted', ['english muffin'], { muffin: 60 }),
  c('porridge', 'Porridge, made with water', ['porridge', 'bowl of porridge'], { bowl: 250 }),
  c('oats', 'Porridge oats, unfortified', ['oats', 'porridge oats', 'rolled oats'], { portion: 40, g: 1 }),
  c('cornflakes', 'Breakfast cereal, cornflakes, fortified', ['cornflakes', 'corn flakes', 'cereal'], { bowl: 40 }),
  c('weetabix', 'Breakfast cereal, wheat biscuits, Weetabix type, fortified', ['weetabix', 'wheat biscuit'], { biscuit: 19 }),
  c('bran-flakes', 'Breakfast cereal, bran flakes, fortified', ['bran flakes'], { bowl: 40 }),
  c('rice-krispies', 'Breakfast cereal, rice, toasted/crisp, fortified', ['rice krispies', 'rice pops', 'crispy rice cereal'], { bowl: 30 }),
  c('choco-pops', 'Breakfast cereal, rice, chocolate flavoured, fortified', ['coco pops', 'chocolate rice pops', 'chocolate cereal', 'choco krispies', 'coco krispies'], { bowl: 30 }),
  // M&S Made Without gluten free Choco Pops: values from the pack (per 100 g). Matt's usual, so plain "choco pops" means this.
  own('gf-choco-pops', 'M&S gluten free Choco Pops', { kcal: 390, fat: 3.1, sat: 1.2, carb: 79.9, sugar: 19.0, fibre: 4.6, prot: 8.3, salt: 0.35 },
    ['choco pops', 'gluten free choco pops', 'gf choco pops', 'gluten free coco pops', 'gf coco pops', 'gluten free chocolate rice pops', 'made without choco pops'],
    { bowl: 30, g: 1 }, 'bowl', { src: 'label', group: 'AI', addTags: TAG.glutenFree }),
  c('muesli', 'Muesli, Swiss style, unfortified', ['muesli'], { bowl: 50 }),
  c('granola', 'Breakfast cereal, crunchy/crispy muesli type cereal, with nuts, unfortified', ['granola', 'crunchy nut'], { bowl: 45 }),
  c('yogurt-soya', 'Yogurt, soya, non-dairy alternative to yogurt, fruit, fortified', ['soya yogurt', 'soy yogurt', 'alpro yogurt', 'dairy free yogurt'], { pot: 125, tbsp: 30 }),
  c('yogurt-greek', 'Yogurt, Greek style, plain', ['greek yogurt'], { pot: 150, tbsp: 30 }),
  c('banana', 'Bananas, flesh only', ['banana'], { banana: 100 }),
  c('apple', 'Apples, eating, raw, flesh and skin', ['apple'], { apple: 140 }),
  c('orange', 'Oranges, flesh only', ['orange'], { orange: 130 }),
  own('satsuma', 'Satsuma / clementine', { kcal: 39, prot: 0.8, carb: 8.5, sugar: 8.5, fibre: 1.7, fat: 0.3, sat: 0, salt: 0, vitC: 27, folate: 16, potassium: 166, calcium: 37 },
    ['satsuma', 'clementine', 'easy peeler', 'mandarin', 'tangerine'], { satsuma: 70 }, 'satsuma', { group: 'FA' }),
  c('pear', 'Pears, average, raw, flesh only', ['pear'], { pear: 150 }),
  c('kiwi', 'Kiwi fruit, flesh only, raw', ['kiwi'], { kiwi: 60 }),
  c('grapes', 'Grapes, average', ['grapes', 'grape'], VEG),
  c('blueberries', 'Blueberries', ['blueberries', 'blueberry'], VEG),
  c('strawberries', 'Strawberries, raw', ['strawberries', 'strawberry'], VEG),
  c('raspberries', 'Raspberries, raw', ['raspberries', 'raspberry'], VEG),
  c('mango', 'Mangoes, ripe, flesh only, raw', ['mango'], VEG),
  c('pineapple', 'Pineapple, flesh only, raw', ['pineapple'], VEG),
  c('fruit-salad', 'Fruit salad, homemade', ['fruit salad', 'fruit pot'], { pot: 150 }),
  c('raisins', 'Raisins, dried', ['raisins', 'sultanas'], { handful: 30 }),
  c('avocado', 'Avocado, Hass, flesh only', ['avocado', 'avo'], { avocado: 140, half: 70 }, 'half'),
  c('peanut-butter', 'Peanut butter, smooth', ['peanut butter', 'pb'], { serving: 20, tbsp: 16, tsp: 6 }),
  c('jam', 'Jam, fruit with edible seeds', ['jam'], { serving: 15, tsp: 7 }),
  c('honey', 'Honey', ['honey'], { serving: 10, tsp: 7 }),
  c('marmalade', 'Marmalade', ['marmalade'], { serving: 15 }),
  c('butter', 'Butter, salted', ['butter'], { serving: 7, knob: 10, tsp: 5 }),
  c('spread', 'Fat spread, reduced fat (41-62%), not polyunsaturated, with olive oil', ['spread', 'margarine', 'flora', 'olive spread'], { serving: 7 }),
  c('baked-beans', 'Baked beans, canned in tomato sauce', ['baked beans', 'beans', 'heinz beans'], { portion: 200, can: 415 }),
  c('bacon', 'Bacon rashers, back, grilled', ['bacon', 'bacon rasher', 'back bacon'], { rasher: 25 }),
  c('sausage', 'Sausages, pork, chilled, grilled', ['sausage', 'pork sausage', 'banger'], { sausage: 45 }),
  c('hash-brown', 'Potato products, shaped, frozen, baked', ['hash brown'], { 'hash brown': 45 }),
  c('mushrooms', 'Mushrooms, white, fried in rapeseed oil', ['mushrooms', 'fried mushrooms', 'mushroom'], VEG),
  c('tomato-grilled', 'Tomatoes, standard, grilled, flesh and seeds only', ['grilled tomato', 'grilled tomatoes'], { tomato: 85 }),
  combo('full-english', 'Full English', ['full english', 'fry up', 'full breakfast'], [
    { id: 'bacon', units: 2 }, { id: 'sausage', units: 2 }, { id: 'egg-fried', units: 1 }, { id: 'baked-beans', units: 0.7 },
    { id: 'toast', units: 1 }, { id: 'mushrooms', units: 0.6 }, { id: 'hash-brown', units: 1 }, { id: 'tomato-grilled', units: 1 },
  ]),
  combo('beans-on-toast', 'Beans on toast', ['beans on toast'], [{ id: 'baked-beans', units: 1 }, { id: 'toast', units: 2 }, { id: 'butter', units: 1 }]),
  combo('cheese-toastie', 'Cheese toastie', ['cheese toastie', 'toastie', 'cheese toasty'], [{ id: 'bread', units: 2 }, { id: 'cheddar', units: 1.3 }, { id: 'butter', units: 1 }]),

  // ---------- meat, fish, protein ----------
  c('chicken', 'Chicken, breast, grilled without skin, meat only', ['chicken', 'chicken breast', 'grilled chicken'], { portion: 130, breast: 150 }),
  c('chicken-roast', 'Chicken, meat, average, roasted', ['roast chicken'], { portion: 130 }),
  c('chicken-thigh', 'Chicken, thighs, casseroled, meat only, diced', ['chicken thigh', 'chicken thighs'], { portion: 130, thigh: 70 }),
  c('chicken-coated', 'Chicken pieces, coated, takeaway', ['fried chicken', 'kfc', 'chicken nuggets', 'nuggets', 'chicken strips', 'chicken goujons'], { portion: 150, piece: 50 }),
  c('mince', 'Beef, mince, stewed', ['mince', 'beef mince'], { portion: 125 }),
  c('steak', 'Beef, rump steak, grilled, lean only', ['steak', 'rump steak'], { steak: 170 }),
  c('steak-sirloin', 'Beef, sirloin steak, from steakhouse, lean and fat', ['sirloin', 'sirloin steak', 'ribeye', 'rib eye'], { steak: 200 }),
  c('roast-beef', 'Beef, topside, roasted medium-rare, lean', ['roast beef'], { portion: 120 }),
  c('ham', 'Ham', ['ham', 'sliced ham'], { slice: 23 }),
  c('turkey', 'Turkey, breast, fillet, grilled, meat only', ['turkey', 'turkey breast'], { portion: 130 }),
  c('pork-mince', 'Pork, mince, stewed', ['pork mince'], { portion: 125 }),
  c('pulled-pork', 'Pork, hand, shoulder joint, roasted, lean and fat', ['pulled pork', 'pork shoulder', 'carnitas'], { portion: 120 }),
  c('lamb-mince', 'Lamb, mince, stewed', ['lamb mince'], { portion: 125 }),
  c('burger-patty', 'Burger, beef, 98-99% beef, grilled', ['beef burger', 'burger patty', 'beef patty'], { burger: 85 }),
  c('burger', 'Burger, beef, with bun, grilled, homemade', ['burger', 'burger and bun', 'cheeseburger meal'], { burger: 220 }),
  c('doner', 'Doner kebab in pitta bread with salad', ['kebab', 'doner kebab', 'doner'], { kebab: 400 }),
  c('tofu', 'Tofu, soya bean, steamed', ['tofu'], { portion: 100 }),
  c('quorn', 'Quorn, pieces, as purchased', ['quorn', 'quorn pieces'], { portion: 100 }),
  c('salmon', 'Salmon, farmed, flesh only, baked', ['salmon', 'salmon fillet'], { fillet: 120 }),
  c('tuna', 'Tuna, canned in brine, drained', ['tuna', 'tin of tuna', 'canned tuna'], { can: 112, portion: 60 }, 'portion'),
  c('fish-batter', 'Cod, in batter, fried, takeaway', ['battered cod', 'cod in batter', 'battered fish'], { portion: 200 }),
  c('prawns', 'Prawns, king, purchased cooked', ['prawns', 'king prawns'], { portion: 80 }),
  // Boots A-Z multivitamin. Stored "per 100 g" as 100 × one tablet, with 1 tablet = 1 g, so grams = tablets.
  // From the label, per tablet: A 800 µg, D3 10 µg, C 80 mg, folic acid 200 µg, B12 2.5 µg, calcium 200 mg,
  // magnesium 100 mg, iron 14 mg, zinc 10 mg, selenium 55 µg, iodine 150 µg (plus E, K, B1-B6, biotin, etc.).
  own('boots-az', 'Boots A-Z multivitamin', {
    kcal: 0, vitA: 80000, vitD: 1000, vitC: 8000, folate: 20000, b12: 250,
    iron: 1400, zinc: 1000, iodine: 15000, selenium: 5500, calcium: 20000, magnesium: 10000,
  }, ['boots a-z', 'boots a to z', 'a-z multivitamin', 'multivitamin', 'multivit', 'vitamin tablet', 'vitamins'], { tablet: 1 }, 'tablet', { src: 'label' }),
  own('protein-shake', 'Protein shake (whey, made with water)', { kcal: 380, prot: 75, carb: 8, sugar: 6, fibre: 0, fat: 6, sat: 3.5, salt: 0.5, calcium: 450, lactose: 5 },
    ['protein shake', 'whey', 'protein powder', 'scoop of protein', 'protein'], { scoop: 30 }, 'scoop'),
  // Gluten free. Contains a little lactose (milk powder in the chocolate), too little to flag.
  own('nv-protein-peanut', 'Nature Valley Protein Peanut & Chocolate bar', {
    kcal: 489, fat: 28.3, sat: 7.4, carb: 27.5, sugar: 17.2, fibre: 11, prot: 25.6, salt: 0.94,
  }, ['nature valley protein', 'nature valley protein bar', 'nature valley peanut', 'nature valley bar', 'nature valley', 'peanut protein bar'], { bar: 40, pack: 160 }, 'bar', { src: 'label', addTags: TAG.glutenFree }),
  own('protein-bar', 'Protein bar', { kcal: 370, prot: 33, carb: 35, sugar: 5, fibre: 10, fat: 13, sat: 6, salt: 0.5 },
    ['protein bar', 'grenade bar', 'barebells'], { bar: 60 }, 'bar'),

  // ---------- carbs ----------
  c('rice', 'Rice, white, basmati, boiled in unsalted water', ['rice', 'basmati rice', 'white rice', 'boiled rice', 'basmati'], { portion: 180, bowl: 250 }),
  c('rice-brown', 'Rice, brown, wholegrain, boiled in unsalted water', ['brown rice', 'wholegrain rice'], { portion: 180 }),
  c('rice-pouch', 'Rice, ready-cooked, "plain", re-heated', ['microwave rice', 'rice pouch', 'pouch rice', 'uncle bens'], { pouch: 250, portion: 180 }),
  c('rice-egg-fried', 'Rice, egg fried, takeaway', ['egg fried rice', 'fried rice'], { portion: 250 }),
  c('pasta', 'Pasta, white, dried, boiled in unsalted water', ['pasta', 'penne', 'fusilli', 'spaghetti', 'linguine', 'rigatoni', 'tagliatelle', 'macaroni'], { portion: 220, bowl: 300 }),
  own('gf-pasta', 'Gluten-free pasta (cooked)', { kcal: 152, prot: 2.8, carb: 33, sugar: 0.4, fibre: 1.2, fat: 0.8, sat: 0.2, salt: 0.01 },
    ['gluten free pasta', 'gf pasta', 'gluten-free pasta', 'gf spaghetti', 'gf penne'], { portion: 220, bowl: 300 }, 'portion', { addTags: TAG.glutenFree }),
  c('noodles', 'Noodles, egg, medium, dried, boiled in unsalted water', ['noodles', 'egg noodles'], { portion: 200 }),
  c('rice-noodles', 'Noodles, rice, fine, dried, boiled in unsalted water', ['rice noodles', 'vermicelli'], { portion: 200 }),

  // M&S "Meal in minutes" stir fry range (each pack serves 2). Front-of-pack values where readable, the rest estimated.
  c('ms-beef-strips', 'Beef, rump steak, raw, lean', ['beef strips', 'stir fry beef', 'beef stir fry strips', 'british beef strips'], { serving: 125, pack: 250 }, 'serving', { name: 'M&S British beef stir fry strips' }),
  own('ms-rice-noodles', 'M&S fine rice noodles', { kcal: 118, fat: 1.1, sat: 0.2, carb: 25, sugar: 0.2, fibre: 0.8, prot: 2, salt: 0.03 },
    ['fine rice noodles', 'stir fry rice noodles', 'stir fry noodles'], { serving: 150, pack: 300 }, 'serving', { src: 'estimate', group: 'AD', addTags: TAG.glutenFree }),
  own('ms-rainbow-veg', 'M&S rainbow stir fry vegetables', { kcal: 31, fat: 0.4, sat: 0.1, carb: 4.5, sugar: 3.0, fibre: 2.8, prot: 2.2, salt: 0.09, vitC: 40, folate: 40, potassium: 250, vitA: 300 },
    ['rainbow vegetables', 'rainbow veg', 'stir fry vegetables', 'stir fry veg', 'stir fry veg pack'], { serving: 150, pack: 300 }, 'serving', { src: 'estimate', group: 'DG' }),
  // Teriyaki usually contains soy sauce made with wheat, so it counts as gluten.
  own('ms-teriyaki', 'M&S teriyaki stir fry sauce', { kcal: 167, fat: 3.7, sat: 0.5, carb: 33, sugar: 28, fibre: 0.3, prot: 1.5, salt: 2.5 },
    ['teriyaki sauce', 'teriyaki', 'stir fry teriyaki', 'teriyaki stir fry sauce'], { serving: 60, pack: 120, pouch: 120 }, 'serving', { src: 'estimate', group: 'WC', addTags: TAG.gluten }),
  combo('ms-beef-stir-fry', 'Beef teriyaki stir fry', ['beef stir fry', 'beef teriyaki stir fry', 'teriyaki beef stir fry', 'beef noodle stir fry', 'teriyaki beef noodles'], [
    { id: 'ms-beef-strips', units: 1, unit: 'serving' },
    { id: 'ms-rice-noodles', units: 1, unit: 'serving' },
    { id: 'ms-rainbow-veg', units: 1, unit: 'serving' },
    { id: 'ms-teriyaki', units: 1, unit: 'serving' },
    { id: 'olive-oil', units: 1, unit: 'tsp' },
  ]),
  c('couscous', 'Couscous, plain, cooked', ['couscous', 'cous cous'], { portion: 150 }),
  own('quinoa', 'Quinoa (cooked)', { kcal: 120, prot: 4.4, carb: 21.3, sugar: 0.9, fibre: 2.8, fat: 1.9, sat: 0.2, salt: 0.02, iron: 1.5, magnesium: 64, potassium: 172, zinc: 1.1, folate: 42 },
    ['quinoa'], { portion: 150 }, 'portion', { addTags: TAG.glutenFree }),
  c('jacket-potato', 'Potatoes, old, baked, flesh and skin', ['jacket potato', 'baked potato', 'jacket'], { potato: 220 }),
  c('mash', 'Potatoes, old, mashed with butter', ['mash', 'mashed potato', 'mashed potatoes'], { portion: 180 }),
  c('roast-potatoes', 'Potatoes, old, roasted in rapeseed oil', ['roast potatoes', 'roasties', 'roast potato'], { portion: 200, potato: 50 }),
  c('new-potatoes', 'Potatoes, new and salad, boiled in unsalted water, flesh and skin', ['new potatoes', 'boiled potatoes', 'baby potatoes'], { portion: 175 }),
  c('sweet-potato', 'Sweet potato, baked', ['sweet potato'], { potato: 180 }),
  c('sweet-potato-fries', 'Sweet potato, wedges, flesh and skin, baked in rapeseed oil', ['sweet potato fries', 'sweet potato wedges'], { portion: 150 }),
  c('chips', 'Potato chips, fried in rapeseed oil, from takeaway fish and chip shops', ['chips', 'chunky chips'], { portion: 200 }),
  c('fries', 'Potato chips, fine cut, from fast food outlets', ['fries', 'french fries', 'skinny fries'], { portion: 115 }),
  c('wrap', 'Tortilla, wheat, soft', ['wrap', 'tortilla', 'tortilla wrap'], { wrap: 62 }),
  own('gf-wrap', 'Gluten-free wrap', { kcal: 280, prot: 4, carb: 48, sugar: 2, fibre: 6, fat: 7, sat: 1, salt: 1.1 },
    ['gluten free wrap', 'gf wrap', 'gluten-free wrap'], { wrap: 45 }, 'wrap', { addTags: TAG.glutenFree }),
  c('pitta', 'Bread, pitta, white', ['pitta', 'pitta bread', 'pita'], { pitta: 60 }),
  c('naan', 'Bread, naan, retail', ['naan', 'naan bread'], { naan: 130, half: 65 }),
  c('roll', 'Bread rolls, white, soft', ['bread roll', 'roll', 'bap', 'bun'], { roll: 60 }),
  c('pizza', 'Pizza, cheese and tomato, retail', ['pizza', 'margherita', 'margherita pizza', 'cheese pizza'], { pizza: 350, slice: 75 }, 'pizza'),
  c('pizza-ham', 'Pizza, ham and pineapple, retail', ['ham and pineapple pizza', 'hawaiian pizza'], { pizza: 380, slice: 80 }, 'pizza'),
  c('sandwich', 'Sandwich, white bread, chicken salad', ['sandwich', 'chicken sandwich', 'chicken salad sandwich', 'meal deal sandwich', 'baguette', 'sub', 'chicken baguette'], { sandwich: 190 }),
  c('sandwich-blt', 'Sandwich, white bread, bacon, lettuce and tomato', ['blt', 'blt sandwich'], { sandwich: 180 }),
  c('sandwich-ham', 'Sandwich, white bread, ham salad', ['ham sandwich', 'ham salad sandwich'], { sandwich: 180 }),
  c('sandwich-egg', 'Sandwich, white bread, egg mayonnaise', ['egg mayo sandwich', 'egg sandwich', 'egg mayonnaise sandwich'], { sandwich: 180 }),
  c('sandwich-cheese', 'Sandwich, white bread, cheddar cheese and pickle', ['cheese sandwich', 'cheese and pickle sandwich', 'ploughmans'], { sandwich: 170 }),

  // ---------- dishes ----------
  c('bolognese', 'Bolognese sauce (with meat), homemade', ['bolognese', 'bolognese sauce', 'ragu'], { portion: 200 }),
  combo('spag-bol', 'Spaghetti bolognese', ['spag bol', 'spaghetti bolognese', 'pasta bolognese'], [{ id: 'pasta', units: 1 }, { id: 'bolognese', units: 1 }]),
  combo('fish-and-chips', 'Fish and chips', ['fish and chips', 'fish n chips', 'fish & chips'], [{ id: 'fish-batter', units: 1 }, { id: 'chips', units: 1.25 }]),
  c('lasagne', 'Lasagne, retail, reheated', ['lasagne', 'lasagna'], { portion: 350 }),
  c('shepherds-pie', "Pie, Cottage/Shepherd's, reheated", ["shepherd's pie", 'shepherds pie', 'cottage pie'], { portion: 350 }),
  c('chilli', 'Chilli con carne, retail, reheated', ['chilli con carne', 'chilli', 'chili'], { portion: 300 }),
  c('tikka-masala', 'Curry, chicken tikka masala, retail, reheated', ['chicken tikka masala', 'tikka masala', 'curry', 'chicken curry'], { portion: 350 }),
  c('korma', 'Curry, chicken korma, homemade', ['korma', 'chicken korma'], { portion: 350 }),
  c('risotto', 'Risotto, chicken, homemade', ['risotto', 'chicken risotto'], { portion: 350 }),
  c('stir-fry', 'Chicken, stir-fried with rice and vegetables, retail, reheated', ['stir fry', 'chicken stir fry', 'stir-fry'], { portion: 350 }),
  c('fajita', 'Fajita, chicken, meat only, takeaway and restaurant', ['fajita', 'fajitas', 'chicken fajita'], { portion: 200 }),
  c('macaroni-cheese', 'Macaroni cheese, homemade', ['mac and cheese', 'macaroni cheese', 'mac n cheese'], { portion: 300 }),
  c('soup-tomato', 'Soup, cream of tomato, canned', ['tomato soup', 'soup'], { bowl: 300 }),
  c('soup-veg', 'Soup, minestrone, canned', ['minestrone', 'vegetable soup'], { bowl: 300 }),
  c('salad', 'Salad, green', ['salad', 'side salad', 'green salad', 'mixed salad', 'leaves'], { portion: 80, bowl: 150 }),
  c('greek-salad', 'Salad, Greek', ['greek salad'], { bowl: 250 }),
  c('coleslaw', 'Coleslaw, not low calorie, retail', ['coleslaw', 'slaw'], { portion: 50 }),
  c('houmous', 'Houmous', ['houmous', 'hummus', 'humous'], { portion: 50, tbsp: 30 }),
  c('sushi', 'Sushi, vegetable', ['sushi', 'veggie sushi', 'vegetable sushi'], { piece: 30, pack: 200 }, 'pack'),

  // ---------- veg ----------
  c('broccoli', 'Broccoli, green, boiled in unsalted water', ['broccoli', 'tenderstem'], VEG),
  c('carrots', 'Carrots, old, boiled in unsalted water', ['carrots', 'carrot', 'boiled carrots'], VEG),
  c('carrot-raw', 'Carrots, old, raw', ['raw carrot', 'carrot sticks'], VEG),
  c('peas', 'Peas, boiled in unsalted water', ['peas', 'garden peas', 'petit pois'], VEG),
  c('sweetcorn', 'Sweetcorn kernels, canned in water, drained', ['sweetcorn', 'corn'], VEG),
  c('green-beans', 'Beans, green, boiled in unsalted water', ['green beans', 'fine beans'], VEG),
  c('spinach', 'Spinach, baby, raw', ['spinach', 'baby spinach'], { handful: 30, portion: 80 }, 'handful'),
  c('kale', 'Curly kale, boiled in unsalted water', ['kale'], VEG),
  c('cauliflower', 'Cauliflower, boiled in unsalted water', ['cauliflower'], VEG),
  c('courgette', 'Courgette, raw', ['courgette', 'zucchini'], VEG),
  c('tomato', 'Tomatoes, standard, raw', ['tomato', 'tomatoes'], { tomato: 85 }),
  c('cherry-tomatoes', 'Tomatoes, cherry, raw', ['cherry tomatoes', 'cherry tomato'], { handful: 80, tomato: 15 }, 'handful'),
  c('cucumber', 'Cucumber, raw, flesh and skin', ['cucumber'], VEG),
  c('lettuce', 'Lettuce, average, raw', ['lettuce'], VEG),
  c('pepper', 'Peppers, capsicum, green, raw', ['pepper', 'peppers', 'bell pepper', 'red pepper'], { pepper: 150, portion: 80 }, 'portion'),
  c('mushrooms-raw', 'Mushrooms, white, raw', ['raw mushrooms', 'button mushrooms'], VEG),
  c('edamame', 'Beans, edamame, frozen, boiled in unsalted water', ['edamame'], VEG),
  c('chickpeas', 'Beans, chick peas, canned, re-heated, drained', ['chickpeas', 'chick peas'], { portion: 80, can: 240 }),
  c('lentils', 'Lentils, red, split, dried, boiled in unsalted water', ['lentils', 'red lentils'], { portion: 80 }),
  c('kidney-beans', 'Beans, red kidney, canned in water, re-heated, drained', ['kidney beans'], { portion: 80 }),
  // Not in CoFID. Cooked black beans, lightly salted as restaurants and burrito bars serve them.
  own('black-beans', 'Black beans', {
    kcal: 132, prot: 8.9, carb: 23.7, sugar: 0.3, fibre: 8.7, fat: 0.5, sat: 0.1, salt: 0.6, lactose: 0, water: 66,
    potassium: 355, calcium: 27, magnesium: 70, iron: 2.1, zinc: 1.1, selenium: 1, folate: 149, vitA: 0, vitC: 0, vitD: 0, b12: 0,
  }, ['black beans', 'black bean', 'black turtle beans', 'frijoles'], { portion: 80, can: 240, spoon: 40 }, 'portion', { group: 'DB' }),

  // ---------- snacks ----------
  c('almonds', 'Almonds, whole kernels', ['almonds'], { handful: 30 }),
  c('walnuts', 'Walnuts, kernel only', ['walnuts'], { handful: 30 }),
  c('cashews', 'Cashew nuts, kernel only, roasted and salted', ['cashews', 'cashew nuts'], { handful: 30 }),
  c('peanuts', 'Peanuts, dry roasted', ['peanuts', 'dry roasted peanuts'], { handful: 30, bag: 50 }),
  c('mixed-nuts', 'Nuts, mixed', ['mixed nuts', 'nuts'], { handful: 30 }),
  c('brazil-nuts', 'Brazil nuts, kernel only', ['brazil nuts', 'brazil nut'], { nut: 4 }),
  c('pumpkin-seeds', 'Pumpkin seeds', ['pumpkin seeds'], { tbsp: 10, handful: 30 }, 'tbsp'),
  own('chia', 'Chia seeds', { kcal: 486, prot: 16.5, carb: 7.7, sugar: 0, fibre: 34.4, fat: 30.7, sat: 3.3, omega3: 17.8, salt: 0.04, calcium: 631, magnesium: 335, iron: 7.7, zinc: 4.6 },
    ['chia', 'chia seeds'], { tbsp: 12 }, 'tbsp', { addTags: TAG.glutenFree }),
  own('flaxseed', 'Ground flaxseed (linseed)', { kcal: 534, prot: 18.3, carb: 1.6, sugar: 1.6, fibre: 27.3, fat: 42.2, sat: 3.7, omega3: 22.8, salt: 0.08, calcium: 255, magnesium: 392, iron: 5.7, zinc: 4.3 },
    ['flaxseed', 'linseed', 'ground flaxseed', 'flax'], { tbsp: 10 }, 'tbsp', { addTags: TAG.glutenFree }),
  c('crisps', 'Potato crisps, fried in sunflower oil', ['crisps', 'packet of crisps', 'walkers'], { bag: 25, 'sharing bag': 150 }),
  c('tortilla-chips', 'Tortilla chips fried in sunflower oil', ['tortilla chips', 'nachos', 'doritos'], { handful: 30, bag: 40 }),
  c('popcorn', 'Popcorn, salted, retail', ['popcorn'], { bag: 30 }),
  c('chocolate', 'Chocolate, milk', ['chocolate', 'milk chocolate', 'dairy milk', 'chocolate bar'], { bar: 45, square: 7 }),
  c('dark-chocolate', 'Chocolate, plain', ['dark chocolate', 'plain chocolate'], { bar: 45, square: 10 }, 'square'),
  c('biscuit', 'Biscuits, digestive, with oats, plain', ['biscuit', 'digestive', 'biscuits'], { biscuit: 15 }),
  c('cookie', 'Biscuits, cookies, chocolate chip, standard', ['cookie', 'chocolate chip cookie'], { cookie: 25 }),
  c('flapjack', 'Flapjacks, retail', ['flapjack'], { flapjack: 70 }),
  c('cereal-bar', 'Cereal bars, with fruit and/or nuts, no chocolate, unfortified', ['cereal bar', 'nakd bar', 'nature valley'], { bar: 30 }),
  c('kitkat', 'Chocolate covered wafer biscuit', ['kitkat', 'kit kat', 'wafer'], { bar: 42 }),
  c('cheddar', 'Cheese, Cheddar, English', ['cheese', 'cheddar', 'cheddar cheese'], { slice: 30, portion: 30 }),
  c('mozzarella', 'Cheese, Mozzarella, fresh', ['mozzarella'], { portion: 60, ball: 125 }),
  c('parmesan', 'Cheese, Parmesan, fresh', ['parmesan', 'parmigiano'], { tbsp: 10 }),
  c('feta', 'Cheese, Feta', ['feta'], { portion: 30 }),
  // Not in CoFID. Typical UK full-fat soured cream.
  own('soured-cream', 'Soured cream', {
    kcal: 191, prot: 2.7, carb: 3.9, sugar: 3.9, fibre: 0, fat: 18.4, sat: 11.5, salt: 0.1, lactose: 3.9, water: 74,
    potassium: 141, calcium: 93, magnesium: 9, iron: 0.1, zinc: 0.3, iodine: 20, selenium: 1, folate: 10, vitA: 180, vitC: 1, vitD: 0.1, b12: 0.3,
  }, ['sour cream', 'soured cream'], { tbsp: 15, dollop: 30, portion: 30 }, 'dollop', { group: 'BA' }),
  c('halloumi', 'Cheese, Halloumi', ['halloumi'], { portion: 80, slice: 25 }),
  c('ice-cream-dairy-free', 'Ice cream, non dairy, vanilla, soft scoop', ['dairy free ice cream', 'vegan ice cream', 'oat ice cream'], { scoop: 60 }),
  c('sorbet', 'Sorbet, fruit', ['sorbet'], { scoop: 60 }),

  // ---------- sauces ----------
  c('ketchup', 'Tomato ketchup', ['ketchup', 'tomato ketchup', 'tomato sauce'], { tbsp: 15 }),
  c('mayo', 'Mayonnaise, standard, retail', ['mayo', 'mayonnaise'], { tbsp: 15 }),
  c('soy-sauce', 'Soy sauce, light and dark varieties', ['soy sauce'], { tbsp: 15 }),
  c('pesto', 'Pesto, green', ['pesto'], { tbsp: 15 }),
  c('olive-oil', 'Oil, olive', ['olive oil', 'oil'], { tbsp: 11, tsp: 4 }),
  c('gravy', 'Gravy instant granules, made up with water', ['gravy'], { portion: 70 }),

  // ---------- hot and soft drinks ----------
  c('tea', 'Tea, black, infusion, average', ['tea', 'cup of tea', 'builders tea', 'english breakfast tea'], MUG),
  c('green-tea', 'Tea, green, infusion', ['green tea'], MUG),
  c('herbal-tea', 'Tea, herbal, infusion', ['herbal tea', 'peppermint tea', 'chamomile tea'], MUG),
  c('coffee', 'Coffee, infusion, average', ['coffee', 'black coffee', 'americano', 'filter coffee'], MUG),
  c('espresso', 'Coffee, infusion, strong', ['espresso', 'double espresso'], { shot: 30 }),
  own('soya-latte', 'Soya latte', { kcal: 33, prot: 2.4, carb: 2.1, sugar: 1.9, fibre: 0.5, fat: 1.5, sat: 0.25, salt: 0.07, calcium: 95, vitD: 0.6, b12: 0.3 },
    ['soya latte', 'soy latte', 'latte', 'flat white', 'cappuccino', 'soy flat white', 'soya flat white', 'soy cappuccino'], { regular: 350, small: 250, large: 450, ml: 1 }, 'regular', { nameFromAlias: true, liquid: true, addTags: TAG.drink }),
  c('cola', 'Cola', ['coke', 'cola', 'coca cola', 'pepsi'], SOFT, 'can', { nameFromAlias: true }),
  c('diet-cola', 'Cola, diet', ['diet coke', 'coke zero', 'pepsi max', 'diet cola'], SOFT, 'can'),
  c('lemonade', 'Lemonade', ['lemonade', 'sprite', '7up'], SOFT),
  c('tonic', 'Tonic water', ['tonic', 'tonic water', 'slimline tonic'], { mixer: 150, can: 150, ml: 1 }, 'mixer'),
  c('orange-juice', 'Orange juice, chilled', ['orange juice', 'oj', 'juice'], { glass: 150, ml: 1 }),
  c('apple-juice', 'Apple juice, clear, ambient and chilled', ['apple juice'], { glass: 150, ml: 1 }),
  c('smoothie', 'Smoothies', ['smoothie', 'innocent smoothie'], { bottle: 250, glass: 150, ml: 1 }, 'bottle'),
  c('energy-drink', 'Energy drink, carbonated', ['energy drink', 'red bull', 'monster'], { can: 250, 'big can': 500, ml: 1 }),
  c('squash', 'Fruit juice drink/squash, no sugar added, diluted', ['squash', 'robinsons', 'diluted squash'], { glass: 250, ml: 1 }),

  // ---------- alcohol (per drink) ----------
  c('lager', 'Lager, premium', ['lager', 'beer', 'pint', 'pint of lager', 'peroni', 'stella', 'camden hells', 'madri', 'birra moretti', 'heineken', 'asahi', 'corona'], PINT, undefined, { nameFromAlias: true }),
  c('lager-standard', 'Lager, standard', ['carling', 'fosters', 'standard lager', 'coors'], PINT),
  c('lager-0', 'Lager, alcohol-free', ['alcohol free beer', 'alcohol free lager', '0% beer', 'lucky saint', 'beer 0'], PINT),
  c('guinness', 'Stout, Guinness', ['guinness', 'stout'], PINT),
  c('ale', 'Beer, bitter, best, premium', ['ale', 'ipa', 'pale ale', 'bitter', 'craft beer', 'neck oil'], PINT, undefined, { nameFromAlias: true }),
  c('cider', 'Cider, dry', ['cider', 'strongbow', 'pint of cider', 'aspall'], PINT, undefined, { nameFromAlias: true }),
  c('cider-fruit', 'Cider, sweet', ['fruit cider', 'kopparberg', 'rekorderlig', 'sweet cider'], { bottle: 500, pint: 568, ml: 1 }, 'bottle'),
  c('wine-white', 'Wine, white, dry', ['white wine', 'wine', 'sauvignon blanc', 'pinot grigio', 'chardonnay', 'glass of wine'], WINE, undefined, { nameFromAlias: true }),
  c('wine-red', 'Wine, red', ['red wine', 'malbec', 'merlot', 'rioja', 'shiraz', 'pinot noir'], WINE, undefined, { nameFromAlias: true }),
  c('wine-rose', 'Wine, rose, medium', ['rose', 'rose wine'], WINE),
  c('prosecco', 'Wine, white, sparkling', ['prosecco', 'champagne', 'cava', 'fizz', 'sparkling wine'], { glass: 125, bottle: 750, ml: 1 }, undefined, { nameFromAlias: true }),
  c('spirit', 'Spirits, 40% volume', ['vodka', 'gin', 'rum', 'whisky', 'whiskey', 'tequila', 'shot', 'spirit', 'bourbon', 'brandy', 'sambuca', 'jagermeister', 'jager'], { single: 25, shot: 25, double: 50, ml: 1 }, undefined, { nameFromAlias: true }),
  own('cocktail', 'Cocktail (average)', { kcal: 100, carb: 11, sugar: 10, alcohol: 7.9, prot: 0, fat: 0, sat: 0, fibre: 0, salt: 0 },
    ['cocktail', 'espresso martini', 'pornstar martini', 'mojito', 'margarita', 'daiquiri', 'cosmopolitan', 'pina colada', 'long island iced tea', 'old fashioned', 'negroni', 'french martini'], { cocktail: 200, ml: 1 }, 'cocktail', { nameFromAlias: true, liquid: true, addTags: TAG.alcohol }),
  own('aperol-spritz', 'Aperol spritz', { kcal: 70, carb: 6.8, sugar: 6.5, alcohol: 7.1, prot: 0, fat: 0, sat: 0, fibre: 0, salt: 0 },
    ['aperol spritz', 'aperol', 'spritz', 'hugo spritz'], { glass: 200, ml: 1 }, 'glass', { nameFromAlias: true, liquid: true, addTags: TAG.alcohol }),
];

export const CATALOGUE_BY_ID = new Map(CATALOGUE.map((e) => [e.id, e]));
