/**
 * Food tags as bit flags, worked out from the food's name and CoFID group.
 * They're heuristics: good enough to flag things, and a Claude review can correct them.
 */
export const TAG = {
  gluten: 1,
  lactose: 2,
  seafood: 4,
  spicy: 8,
  garlicOnion: 16,
  cheese: 32,
  alcohol: 64,
  /** Raw ingredient that's normally eaten cooked (ranked lower in search) */
  raw: 128,
  /** Fruit or veg that counts towards 5 a day */
  fruitVeg: 256,
  /** Fruit juice / smoothie: counts as 1 of your 5 a day at most */
  juice: 512,
  /** Beans and pulses: count as 1 of your 5 a day at most */
  pulse: 1024,
  /** Mixed dish with some veg in it: half credit */
  someVeg: 2048,
  /** Non-alcoholic drink that counts towards fluids */
  drink: 4096,
  /** Explicitly gluten-free product */
  glutenFree: 8192,
} as const;

export type TagName = keyof typeof TAG;

export function hasTag(tags: number, t: TagName): boolean {
  return (tags & TAG[t]) !== 0;
}

const GLUTEN_FREE = /gluten[- ]?free|\bgf\b|rice noodle|noodles, rice|corn tortilla|rice cake|polenta|quinoa|buckwheat/i;
const GLUTEN = /wheat|bread|toast|\bpasta|spaghetti|macaroni|lasagne|cannelloni|ravioli|tagliatelle|noodle|flour|biscuit|cake|pastry|\bpie\b|pies\b|pizza|cracker|crumb|batter|couscous|bulgur|semolina|barley|\brye\b|beer|lager|\bale\b|stout|croissant|bagel|naan|chapati|paratha|pitta|tortilla|wrap\b|muffin|scone|crumpet|doughnut|sponge|weetabix|bran\b|shredded wheat|stuffing|yorkshire|pancake|waffle|dumpling|bun\b|buns\b|roll\b|rolls\b|sandwich|burger, .*with bun|big mac|whopper|hamburger|cheeseburger|quarter pounder|kebab in pitta|sausage roll|pasty|samosa|crumble|flapjack|cereal bar|malt|soy sauce|gravy|stuffing|brioche|focaccia|ciabatta|baguette|french stick|bloomer|teacake|digestive|cookie|wafer|brownie|cous cous|seitan|panko|tempura|breaded|coated|fishcake|fish finger|chicken nugget|nuggets|scampi|orzo|gnocchi|sausage|banger|black pudding|haggis|scotch egg/i;
const SEAFOOD = /fish|salmon|tuna|cod\b|haddock|prawn|shrimp|crab|lobster|mussel|oyster|scallop|squid|calamari|clam|cockle|anchov|sardine|mackerel|herring|kipper|trout|plaice|sole\b|hake|pollock|sea bass|bass, sea|monkfish|tilapia|caviar|roe\b|seafood|sushi|scampi|whitebait|eel\b|pilchard|sprat|whiting|kedgeree|bouillabaisse|paella/i;
const SPICY = /chilli|chili|vindaloo|madras|jalfrezi|phall|tikka|tandoori|piri|peri peri|jerk|harissa|wasabi|horseradish|sriracha|jalape|cajun|szechuan|sichuan|hot sauce|curry paste|curry powder|balti|bhuna|rogan|dopiaza|pathia|nduja|chorizo|pepperoni|kimchi|salsa|curry(?!.*korma)|bombay mix|vada|pakora|bhaji(?!, )/i;
const MILD_CURRY = /korma|pasanda/i;
const GARLIC_ONION = /garlic|onion|shallot|leek|chive|spring onion|bhaji|pakora|curry|korma|masala|bolognese|chilli con carne|chilli, |stuffing|salsa|houmous|hummus|tzatziki|aioli|french onion|gravy|casserole|stew|bourguignon|chasseur|ratatouille|dahl|dhal|pesto|kebab|samosa|biryani|pilau|risotto/i;
const CHEESE = /cheese|cheddar|mozzarella|parmesan|feta|halloumi|brie|stilton|camembert|gouda|edam|paneer|ricotta|mascarpone|cheesecake/i;
const RAW_OK = /fruit|salad|lettuce|cucumber|tomato|apple|banana|pear|berr|grape|orange|kiwi|mango|melon|pineapple|avocado|carrot|celery|pepper|radish|spinach|watercress|rocket|herb|sprouts, alfalfa|nuts|seeds|olive|smoked/i;
const JUICE = /juice|smoothie/i;
const DRINK_WORDS = /\b(water|tea|coffee|squash|cola|lemonade|tonic|juice|smoothie)\b|soya milk|milk, soya/;
const NOT_A_DRINK = /powder|undiluted|granules|leaves|beans|chestnut|cress|melon|\bin (?:unsalted |salted )?water|canned in (?:water|juice)|made (?:up )?with|cake|biscuit|loaf|cookie|jelly|ice cream|lolly|lollies|sauce|marinade|dressing|bread|squash, (?:acorn|butternut|spaghetti)/;

/** Work out tags from a CoFID group code (may be '') and a name. lactoseG is per 100 g if known. */
export function inferTags(name: string, group: string, lactoseG?: number | null, alcoholG?: number | null): number {
  let t = 0;
  const n = name.toLowerCase();
  const g = group || '';

  if (GLUTEN_FREE.test(n)) t |= TAG.glutenFree;
  else if (GLUTEN.test(n) || /^A[A-T]?$/.test(g) && !/rice|oat|porridge|cornflakes|corn snack|polenta|arrowroot|buckwheat|quinoa|millet|sago|tapioca/.test(n)) t |= TAG.gluten;
  // Oats are often contaminated, but a mild intolerance usually copes; don't flag them.

  if ((lactoseG ?? 0) >= 1) t |= TAG.lactose;
  else if (!/soya|soy|oat milk|almond milk|non-dairy|dairy free|dairy-free|vegan|coconut milk/.test(n) && /\bmilk\b|ice cream|cream\b|yogurt|yoghurt|custard|milkshake|latte|cappuccino|flat white|mocha|hot chocolate|rice pudding|white sauce|cheese sauce/.test(n) && !/coconut|cream cracker|cream of tartar/.test(n)) t |= TAG.lactose;

  if (/^J/.test(g) || SEAFOOD.test(n)) t |= TAG.seafood;
  if (SPICY.test(n) && !MILD_CURRY.test(n)) t |= TAG.spicy;
  if (GARLIC_ONION.test(n)) t |= TAG.garlicOnion;
  if (CHEESE.test(n) || /^BL/.test(g)) t |= TAG.cheese;
  if ((alcoholG ?? 0) > 0.5 || /^Q/.test(g)) t |= TAG.alcohol;

  if (/\braw\b/.test(n) && !RAW_OK.test(n) && /^(M|J|A|DB|DA|C)/.test(g)) t |= TAG.raw;

  // 5 a day: veg (not potatoes), fruit, pulses. Juices and pulses count once a day at most.
  if (/^F/.test(g) || /^D[BFGI]/.test(g) || /^D$/.test(g)) {
    if (JUICE.test(n)) t |= TAG.juice;
    else if (/^DB/.test(g) || /beans|lentil|chick ?pea|dahl|dhal/.test(n)) t |= TAG.pulse;
    else if (!/dried, raw|powder|flour/.test(n)) t |= TAG.fruitVeg;
  }
  if (/^FC|^PE/.test(g) || (JUICE.test(n) && /orange|apple|fruit|grape|pineapple|tomato/.test(n))) t |= TAG.juice;
  if (/^DR/.test(g) || /vegetable|salad|ratatouille|stir-fried with/.test(n) && /^(MR|DR|WA|AT)/.test(g)) t |= TAG.someVeg;

  // Fluids: non-alcoholic drinks, plus drinks in general for the alcohol groups (handled separately).
  // Whole words only: "chocolate" contains "cola", "steak" and "steamed" contain "tea", and "boiled in water" isn't a drink.
  if (/^P/.test(g) || /^B[A-C]/.test(g) || /^FC/.test(g) || DRINK_WORDS.test(n) && !NOT_A_DRINK.test(n)) {
    if (!(t & TAG.alcohol)) t |= TAG.drink;
  }
  return t;
}

/** Short labels for the tags that matter to Matt's preferences. */
export function tagChips(tags: number): string[] {
  const out: string[] = [];
  if (hasTag(tags, 'glutenFree')) out.push('Gluten-free');
  else if (hasTag(tags, 'gluten')) out.push('Gluten');
  if (hasTag(tags, 'lactose')) out.push('Lactose');
  if (hasTag(tags, 'seafood')) out.push('Seafood');
  if (hasTag(tags, 'spicy')) out.push('Spicy');
  if (hasTag(tags, 'garlicOnion')) out.push('Garlic/onion');
  return out;
}
