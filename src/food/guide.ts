/**
 * Plain-English notes for the nutrient guide sheet: what each nutrient does for you, and what too little or too
 * much looks like. Based on NHS and SACN guidance for adults. A guide for balancing meals, not medical advice.
 */

export interface GuideEntry {
  /** What it does for you */
  does: string;
  /** What having too little looks like */
  low: string;
  /** What having too much looks like */
  high: string;
  /** Where to find it (or, for limits, where it hides). Falls back to the nutrient's hint. */
  sources?: string;
  sourcesLabel?: string;
  /**
   * The NHS "unlikely to cause harm" daily level, mostly written for supplements. A day above it is flagged gently:
   * food alone rarely gets there, so it usually means a supplement or fortified foods stacking up.
   */
  upper?: number;
}

export const GUIDE: Record<string, GuideEntry> = {
  // ----- on the wheel -----
  prot: {
    does: 'Builds and repairs muscle and every other tissue, and makes enzymes and hormones. It also keeps you full for longer than carbs or fat.',
    low: 'Slower recovery after exercise, gradual loss of muscle, and feeling hungry soon after meals. Real deficiency is rare in the UK.',
    high: 'No proven harm for healthy kidneys at food amounts. Very high intakes mostly crowd out fibre and carbs, and the extra is simply used as energy.',
  },
  fibre: {
    does: 'Keeps your gut regular, feeds the helpful bacteria in it, slows how fast sugar reaches your blood and helps lower cholesterol. Diets high in fibre are linked to less heart disease, type 2 diabetes and bowel cancer.',
    low: 'Constipation, energy dips after meals and feeling hungry sooner. Most UK adults get under 20 g a day.',
    high: 'Bloating and wind if you add a lot at once. Raise it over a couple of weeks and drink more water alongside.',
  },
  fluids: {
    does: 'Keeps you hydrated: controls body temperature, carries nutrients, and keeps your kidneys, concentration and energy working.',
    low: 'Headaches, tiredness, poor focus, dark yellow urine and constipation. Thirst often shows up after you are already a little dehydrated.',
    high: 'Rarely a problem. Drinking several litres in a short time with no salt (for example during a long, sweaty run) can dilute the sodium in your blood. Pale straw-coloured urine means you are about right.',
  },
  fiveADay: {
    does: 'Fruit and veg bring fibre, vitamin C, folate, potassium and plant compounds you don\'t get elsewhere. Eating 5 or more portions a day is linked to lower risk of heart disease, stroke and some cancers.',
    low: 'Usually shows up as low fibre, vitamin C, folate and potassium on the other spokes.',
    high: 'No upper limit: more is better. Fruit juice and smoothies only count as one portion a day, however much you drink, because of their sugar.',
  },
  folate: {
    does: 'Helps make healthy red blood cells and new DNA. It works together with vitamin B12.',
    low: 'Folate deficiency anaemia: tiredness, lack of energy, breathlessness, a sore red tongue, mouth ulcers and pins and needles.',
    high: 'Folate from food is safe. Folic acid from supplements above 1 mg (1,000 µg) a day can hide the signs of a B12 deficiency.',
    upper: 1000,
  },
  iron: {
    does: 'Makes haemoglobin, which carries oxygen in your blood to your muscles and brain.',
    low: 'Iron deficiency anaemia: tiredness, shortness of breath, pale skin, heart palpitations and feeling cold. Plant iron is absorbed better with vitamin C in the same meal; tea and coffee with meals reduce it.',
    high: 'Above 17 mg a day from supplements can cause stomach pain, nausea and constipation. Men don\'t lose iron every month, so long-term high doses aren\'t advised.',
    upper: 17,
  },
  calcium: {
    does: 'Builds and maintains bones and teeth, helps muscles contract (your heart included) and helps blood clot.',
    low: 'No quick symptoms, but over years bones get weaker (osteoporosis). Without much dairy, fortified soya milk and tofu set with calcium are your main sources.',
    high: 'Above 1,500 mg a day from supplements can cause stomach pain and diarrhoea.',
    upper: 1500,
  },
  potassium: {
    does: 'Balances the fluids in your body, keeps your heart beating steadily, and helps offset the effect of salt on blood pressure.',
    low: 'Higher blood pressure over time, especially alongside a salty diet. Serious lack (muscle weakness, cramps) usually comes from illness, not food.',
    high: 'Healthy kidneys clear any extra from food. Supplements are only a risk for people with kidney problems or on some blood pressure medicines.',
  },
  vitC: {
    does: 'Protects cells; keeps skin, blood vessels, bones and cartilage healthy; helps wounds heal; and helps you absorb iron from plant foods. Your body can\'t store it, so you need some every day.',
    low: 'Long-term very low intake leads to scurvy: tiredness, bleeding gums and slow healing. Rare, but easy to fall short on days with little fruit or veg.',
    high: 'Above 1,000 mg a day can cause stomach pain, diarrhoea and wind. It goes away once you take less.',
    upper: 1000,
  },
  vitD: {
    does: 'Helps you absorb calcium and phosphate, keeping bones, teeth and muscles healthy. In the UK most of it comes from summer sunlight on your skin.',
    low: 'Bone pain and muscle weakness, and over time soft bones. Very common in UK winters, which is why the NHS advises 10 µg a day from October to March.',
    high: 'Above 100 µg a day for a long time can raise the calcium in your blood (hypercalcaemia), which can harm your kidneys and heart. You can\'t get too much from sunlight.',
    upper: 100,
  },
  b12: {
    does: 'Makes red blood cells, keeps your nerves healthy and helps release energy from food. It is found almost only in animal foods and fortified products.',
    low: 'B12 deficiency anaemia: tiredness, pins and needles, a sore red tongue, mouth ulcers, and problems with memory or mood. Nerve damage can become permanent if left.',
    high: 'No known harm from food. The NHS says up to 2 mg (2,000 µg) a day from supplements is unlikely to cause harm.',
    upper: 2000,
  },
  iodine: {
    does: 'Makes thyroid hormones, which set your metabolism: how fast your body uses energy.',
    low: 'An underactive thyroid over time: tiredness, weight gain and feeling cold. A real risk if you eat little dairy and no seafood, so iodine-fortified soya milk and eggs matter for you.',
    high: 'Above 500 µg a day for long periods can upset the thyroid too. Seaweed and kelp supplements can contain very large amounts.',
    upper: 500,
  },

  // ----- energy and macros -----
  kcal: {
    does: 'The energy that powers everything, from breathing to training. Your target comes from your age, height, weight and activity in Diet settings.',
    low: 'Tiredness, feeling cold, irritable or hungry, and poor focus. Regularly well under target leads to weight and muscle loss.',
    high: 'Energy you don\'t use is stored as fat, so regularly going over makes weight creep up. One big day doesn\'t matter; the weekly average does.',
    sources: 'Every food and most drinks. Fat has 9 kcal per gram, alcohol 7, protein and carbs 4.',
    sourcesLabel: 'Where it comes from',
  },
  carb: {
    does: 'Your body\'s main and quickest fuel, especially for your brain and for exercise. Wholegrains, potatoes and beans bring fibre with them.',
    low: 'Low energy, flat workouts, headaches, and usually low fibre too.',
    high: 'Mostly a problem when it comes from sugary food and drink or white, refined starches: energy spikes and crashes, and extra calories.',
    sources: 'Oats, potatoes, rice, pasta, bread, beans, lentils, fruit.',
  },
  fat: {
    does: 'Long-lasting energy. It helps you absorb vitamins A, D, E and K, and builds cell walls and hormones. Aim mostly for unsaturated fats.',
    low: 'Poor absorption of fat-soluble vitamins, dry skin, and meals that don\'t keep you full.',
    high: 'Fat is energy-dense (9 kcal per gram), so too much easily pushes your calories over.',
    sources: 'Better choices: olive and rapeseed oil, nuts, seeds, avocado.',
  },
  sat: {
    does: 'A type of fat found mainly in animal and processed foods. Your body makes what it needs, so you don\'t need any from food.',
    low: 'No downside. Swapping it for unsaturated fat (oils, nuts, seeds) is good for your heart.',
    high: 'Regularly above the limit raises LDL ("bad") cholesterol, which raises the risk of heart disease and stroke.',
    sources: 'Butter, cheese, fatty and processed meat, pastry, cakes, biscuits, coconut and palm oil.',
    sourcesLabel: 'Where it hides',
  },
  sugar: {
    does: 'This counts all sugars, including the natural sugar in fruit and milk, which is fine. The part to watch is free sugars (added sugar, honey, syrups and juice): under 30 g a day.',
    low: 'No downside: fruit, veg and starchy foods give your body all the sugar it needs.',
    high: 'Free sugars add calories without filling you up, cause tooth decay and energy crashes, and over time raise the risk of weight gain and type 2 diabetes.',
    sources: 'Fizzy drinks, juice, sweets, chocolate, cakes, biscuits, sweetened cereals, ketchup and other sauces.',
    sourcesLabel: 'Where it hides',
  },
  salt: {
    does: 'Its sodium balances your fluids and lets nerves and muscles work. You need far less than most people eat.',
    low: 'Very rare from food. You may need extra after long, very sweaty exercise.',
    high: 'Regularly above 6 g raises blood pressure, a leading cause of heart attacks and strokes. Salty food also makes you thirstier.',
    sources: 'About three quarters is already in food you buy: bread, sauces, ready meals, processed meat, cheese, crisps.',
    sourcesLabel: 'Where it hides',
  },

  // ----- more vitamins and minerals -----
  omega3: {
    does: 'Healthy fats your body can\'t make. They support your heart, brain and eyes. Your target is ALA, the plant form; oily fish gives the EPA and DHA forms, which you don\'t eat.',
    low: 'Linked to a higher risk of heart disease over time. Dry skin can be a sign.',
    high: 'Not a concern from food. Very high doses of fish oil supplements can thin the blood.',
  },
  magnesium: {
    does: 'Helps turn food into energy and keeps your muscles, nerves, bones and heart rhythm working.',
    low: 'Tiredness, muscle cramps or twitches, weakness and poor sleep.',
    high: 'Food amounts are fine. Above 400 mg a day from supplements can cause diarrhoea.',
  },
  zinc: {
    does: 'Helps make new cells and enzymes, supports your immune system and wound healing, and helps you use carbs, fat and protein.',
    low: 'Getting ill more often, slow wound healing, losing taste or smell, and hair loss.',
    high: 'Above 25 mg a day for a long time lowers copper in the body, which can lead to anaemia and weaker bones.',
    upper: 25,
  },
  selenium: {
    does: 'Helps your immune system work, protects cells from damage, and is needed to make thyroid hormones.',
    low: 'Can affect your thyroid and immunity. UK soils are low in selenium, so intakes here are often under target.',
    high: 'Above 350 µg a day can cause selenosis: hair and nail loss and skin rashes. Brazil nuts are very rich, so 1 or 2 a day is plenty.',
    upper: 350,
  },
  vitA: {
    does: 'Keeps your immune system working, helps you see in dim light, and keeps your skin and the lining of your nose and gut healthy.',
    low: 'Poorer night vision and more infections. Rare in the UK.',
    high: 'Above 1,500 µg a day of retinol for years can weaken bones. Liver and liver pâté are very high, so no more than once a week. Beta-carotene from orange and green veg doesn\'t cause this.',
    upper: 1500,
  },
  alcohol: {
    does: 'Not something your body needs. It gives 7 kcal per gram with no vitamins or minerals.',
    low: 'No downside.',
    high: 'The UK guideline is no more than 14 units a week, spread over 3 or more days with some drink-free days. Above that raises the risk of liver disease, several cancers and high blood pressure, and hurts sleep and mood. Alcohol also dehydrates you, so have a glass of water with each drink.',
    sources: '1 unit is 10 ml of pure alcohol: about half a pint of 4% beer, or a single 25 ml spirit. A 175 ml glass of 12% wine is 2.1 units.',
    sourcesLabel: 'Units',
  },
};

export const GUIDE_GROUPS: { title: string; keys: string[] }[] = [
  { title: 'Energy and macros', keys: ['kcal', 'carb', 'fat', 'sat', 'sugar', 'salt'] },
  { title: 'More vitamins and minerals', keys: ['omega3', 'magnesium', 'zinc', 'selenium', 'vitA'] },
];
