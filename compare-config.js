/* Item comparisons (/compare/). Copy is ours; stats come from data/compare/stats.json, pulled from
   the OSRS Wiki by `node build-compare.js --stats` (run it after a game update changes an item).
   Prices are filled in every day.

   Each side is a list of worn items, so a set is compared as a whole. An item is a GE item, or a
   name in PARTS here or in gear-config.js when you buy it as something else.
   metric: the stat that matters most, for the price of each extra point. */

const PARTS = {
    'Tumeken\'s shadow': { parts: [['Tumeken\'s shadow (uncharged)', 1]] },
    'Avernic defender': { parts: [['Avernic defender hilt', 1]] },
    'Neitiznot faceguard': { parts: [['Basilisk jaw', 1]] },
    'Berserker ring (i)': { parts: [['Berserker ring', 1]] },
    'Archers ring (i)': { parts: [['Archers ring', 1]] },
    'Seers ring (i)': { parts: [['Seers ring', 1]] },
    // Earned, so there is nothing to sell when you replace them
    'Barrows gloves': { parts: [] },
    'Dragon defender': { parts: [] }
};

const COMPARISONS = [
    {
        slug: 'tumekens-shadow-vs-sanguinesti-staff',
        a: { name: 'Tumeken\'s shadow', label: 'Shadow', items: ['Tumeken\'s shadow'] },
        b: { name: 'Sanguinesti staff', label: 'Sang', items: ['Sanguinesti staff'] },
        verdict: 'The shadow is far stronger, but only once the rest of your magic gear is good. Buy the Sanguinesti staff first, build your armour, then save for the shadow.',
        why: 'The shadow multiplies the magic attack and magic damage from everything you wear by three, or by four in the Tombs of Amascut. With basic robes there is little to multiply. With Ancestral or Virtus, Confliction gauntlets and a Magus ring, it out-damages every other powered staff.',
        pickA: ['You already own most of a good magic set', 'You do the Tombs of Amascut often, where the boost is largest', 'You fight bosses with high Magic Defence, where other staves miss'],
        pickB: ['You are still building your magic gear', 'You want an off-hand, because the shadow is two-handed', 'You like the healing: one successful hit in five heals you for half the damage dealt']
    },
    {
        slug: 'eye-of-ayak-vs-sanguinesti-staff',
        a: { name: 'Eye of Ayak', label: 'Ayak', items: ['Eye of Ayak'] },
        b: { name: 'Sanguinesti staff', label: 'Sang', items: ['Sanguinesti staff'] },
        verdict: 'The Eye of Ayak is the better staff for damage, and one of the cheaper ways to make a big jump in magic. Keep the Sanguinesti staff if you want the healing.',
        why: 'The Wiki ranks the Eye of Ayak as the second strongest powered staff, between the Sanguinesti staff and the shadow. It hits lower but attacks every 3 ticks, and its special attack lowers a target\'s Magic Defence for the rest of the fight.',
        pickA: ['You want the best magic damage without buying a shadow', 'You fight one tough target at a time and can use the special attack', 'You do the Doom of Mokhaiotl and have spare demon tears to charge it'],
        pickB: ['You fight where healing saves supplies, such as Zulrah or Dagannoth Rex', 'You need every GP for armour first']
    },
    {
        slug: 'torva-vs-bandos',
        a: { name: 'Torva platebody and platelegs', label: 'Torva', items: ['Torva platebody', 'Torva platelegs'] },
        b: { name: 'Bandos chestplate and tassets', label: 'Bandos', items: ['Bandos chestplate', 'Bandos tassets'] },
        title: 'Torva vs Bandos', metric: 'str',
        verdict: 'Torva is the best melee armour, but it is one of the worst deals for damage. Buy it after your weapon, ring, amulet and gloves are done.',
        why: 'Each Torva piece adds only 2 strength over its Bandos match. The defence is better in every melee style, which helps you stay longer per trip, but the damage gain per GP is small next to an Ultor ring or Ferocious gloves.',
        pickA: ['Everything else you wear is already top tier', 'You tank bosses, or you want longer trips', 'You want gear that needs no later upgrade'],
        pickB: ['You have any cheaper strength upgrade left to buy', 'You mostly range or mage and only need a melee switch', 'You may want Torva later: Bandos pieces are broken down to repair it']
    },
    {
        slug: 'torva-vs-oathplate',
        a: { name: 'Torva armour', label: 'Torva', items: ['Torva full helm', 'Torva platebody', 'Torva platelegs'] },
        b: { name: 'Oathplate armour', label: 'Oathplate', items: ['Oathplate helm', 'Oathplate chest', 'Oathplate legs'] },
        title: 'Torva vs Oathplate', metric: 'str',
        verdict: 'Buy Oathplate if you use slash weapons such as the Scythe of Vitur or Blade of Saeldor on bosses with high Defence. Torva is better with stab and crush weapons, and against low Defence.',
        why: 'Torva gives strength where Oathplate gives slash accuracy. The full Torva set has 6 more strength, which counts for every weapon. Accuracy matters most when a boss has high Defence, so the Wiki recommends Oathplate for Vardorvis, Duke Sucellus, Verzik Vitur and Yama.',
        pickA: ['You use the Osmumten\'s fang, Dragon hunter lance or a crush weapon', 'Your targets have low Defence, or your team lowers it first', 'You want the prayer bonus'],
        pickB: ['Your main weapon slashes', 'You fight Vardorvis, Duke Sucellus, Verzik or Yama', 'You want to keep the price difference for a weapon']
    },
    {
        slug: 'masori-vs-armadyl',
        a: { name: 'Masori armour (f)', label: 'Masori (f)', items: ['Masori mask (f)', 'Masori body (f)', 'Masori chaps (f)'] },
        b: { name: 'Armadyl armour', label: 'Armadyl', items: ['Armadyl helmet', 'Armadyl chestplate', 'Armadyl chainskirt'] },
        title: 'Masori vs Armadyl', metric: 'rstr',
        verdict: 'Masori is a real damage upgrade and worth it for anyone who ranges at raids or Nex. If you only need magic defence and accuracy, Armadyl does that for far less.',
        why: 'Armadyl gives accuracy but no ranged strength. The full Masori set adds 8 ranged strength and more accuracy on top, and it doesn\'t lower your melee accuracy when you swap weapons.',
        pickA: ['Ranged is your main style at raids or Nex', 'You swap to a melee weapon in the same armour', 'You already have a strong ranged weapon'],
        pickB: ['You are still saving for a better bow or crossbow', 'You mainly want magic defence at a low price', 'You plan to fortify Masori later, which uses up Armadyl pieces']
    },
    {
        slug: 'ancestral-vs-virtus',
        a: { name: 'Ancestral robes', label: 'Ancestral', items: ['Ancestral hat', 'Ancestral robe top', 'Ancestral robe bottom'] },
        b: { name: 'Virtus robes', label: 'Virtus', items: ['Virtus mask', 'Virtus robe top', 'Virtus robe bottom'] },
        title: 'Ancestral vs Virtus', metric: 'mdmg',
        verdict: 'Buy Virtus. It has the same accuracy, more defence, a prayer bonus and better Ancient Magicks damage for much less. Ancestral is a last upgrade, mostly for shadow owners.',
        why: 'Ancestral gives 9% magic damage and Virtus gives 6% with powered staves. With Ancient Magicks it flips: each Virtus piece adds 3% more, for 15% in total. Tumeken\'s shadow multiplies magic damage from gear, so its owners get more out of Ancestral\'s extra 3%.',
        pickA: ['You own Tumeken\'s shadow', 'Your other magic slots are already finished'],
        pickB: ['You barrage for Slayer or Magic XP', 'You want value: most of the damage for much less GP', 'You take it into fights where the extra defence matters']
    },
    {
        slug: 'twisted-bow-vs-bow-of-faerdhinen',
        a: { name: 'Twisted bow', label: 'Twisted bow', items: ['Twisted bow'] },
        b: { name: 'Bow of Faerdhinen and crystal armour', label: 'Bowfa', items: ['Bow of Faerdhinen', 'Crystal helm', 'Crystal body', 'Crystal legs'], statsFrom: ['Bow of Faerdhinen'] },
        title: 'Twisted bow vs Bow of Faerdhinen',
        verdict: 'The Bow of Faerdhinen is the better buy for nearly everyone. The Twisted bow is the best ranged weapon against high Magic bosses, but it costs many times more.',
        why: 'The Twisted bow gets stronger as the target\'s Magic level or magic accuracy rises, up to 250, or 350 in the Chambers of Xeric. Against a target with low Magic it does very little. The Bow of Faerdhinen doesn\'t depend on Magic level, and full crystal armour adds 15% damage and 30% accuracy.',
        pickA: ['You do the Chambers of Xeric regularly', 'You fight high Magic bosses such as Commander Zilyana or TzKal-Zuk', 'You already own the rest of a top ranged setup'],
        pickB: ['You want one bow for most bosses', 'You don\'t want to pay for arrows', 'You have finished Song of the Elves and can use crystal armour'],
        note: 'The Bowfa price here includes all three crystal armour pieces, because the bow depends on them. Crystal shards for charging are extra.'
    },
    {
        slug: 'amulet-of-rancour-vs-amulet-of-torture',
        a: { name: 'Amulet of rancour', label: 'Rancour', items: ['Amulet of rancour'] },
        b: { name: 'Amulet of torture', label: 'Torture', items: ['Amulet of torture'] },
        metric: 'str',
        verdict: 'Rancour is worth it once your ring and gloves are done. It adds strength and accuracy for every melee style, and no other amulet beats it.',
        why: 'Rancour adds 2 strength and 10 accuracy in all three melee styles. That accuracy is the part people forget: it helps most on bosses with high Defence. The one downside is a small penalty to ranged and magic accuracy.',
        pickA: ['You melee bosses with high Defence', 'You have Ferocious gloves and a good ring already'],
        pickB: ['You are still buying armour or a weapon', 'You swap styles without swapping amulets', 'You have under 90 Hitpoints, which rancour needs']
    },
    {
        slug: 'necklace-of-rupture-vs-necklace-of-anguish',
        a: { name: 'Necklace of rupture', label: 'Rupture', items: ['Necklace of rupture'] },
        b: { name: 'Necklace of anguish', label: 'Anguish', items: ['Necklace of anguish'] },
        metric: 'rstr',
        verdict: 'Anguish is the right buy for most players. Rupture is the best ranged necklace, and a fair late upgrade if ranged is your main style.',
        why: 'Rupture adds 3 ranged strength, 5 ranged accuracy and 1 prayer over anguish. No ring or pair of gloves adds that much ranged strength, but anguish already gives most of the bonus for much less.',
        pickA: ['You range most of your bosses', 'You already have your weapon and armour sorted'],
        pickB: ['You are building your first ranged setup', 'You have under 90 Hitpoints, which rupture needs']
    },
    {
        slug: 'ghrazi-rapier-vs-osmumtens-fang',
        a: { name: 'Ghrazi rapier', label: 'Rapier', items: ['Ghrazi rapier'] },
        b: { name: 'Osmumten\'s fang', label: 'Fang', items: ['Osmumten\'s fang'] },
        verdict: 'Pick by the target. The fang is better against high Defence and in the Tombs of Amascut. The rapier is better when you already hit often.',
        why: 'The fang rolls its accuracy again when a stab misses, so it keeps working on bosses that other weapons can\'t hit. The rapier has no such effect but attacks every 4 ticks instead of 5, so it deals more damage once accuracy stops being a problem.',
        pickA: ['You fight targets with low or medium Defence', 'Your team lowers the boss\'s Defence first'],
        pickB: ['You do the Tombs of Amascut', 'You fight high Defence bosses, especially alone', 'You want one melee weapon that works almost everywhere']
    },
    {
        slug: 'ultor-ring-vs-bellator-ring',
        a: { name: 'Ultor ring', label: 'Ultor', items: ['Ultor ring'] },
        b: { name: 'Bellator ring', label: 'Bellator', items: ['Bellator ring'] },
        metric: 'str',
        verdict: 'The Ultor ring is better for general use and with every weapon. The Bellator ring is a strong budget choice if you only slash.',
        why: 'Ultor gives 12 strength and nothing else. Bellator gives 6 strength and 20 slash accuracy. With a Scythe of Vitur or Blade of Saeldor against high Defence that accuracy makes up part of the gap. With a stab or crush weapon it does nothing.',
        pickA: ['You use stab or crush weapons at all', 'You want the largest strength bonus from any ring'],
        pickB: ['You mostly use the Scythe, Blade of Saeldor or an abyssal whip', 'You want to save the difference for a weapon'],
        note: 'To wear an Ultor ring you must have beaten Vardorvis once, and the Bellator ring asks for the Whisperer.'
    },
    {
        slug: 'elder-maul-vs-dragon-warhammer',
        a: { name: 'Elder maul', label: 'Elder maul', items: ['Elder maul'] },
        b: { name: 'Dragon warhammer', label: 'Warhammer', items: ['Dragon warhammer'] },
        verdict: 'The maul\'s special attack is better in every way, but the warhammer does most of the job. Buy the maul if you raid often, and the warhammer if you need a Defence drain now.',
        why: 'The maul removes 35% of a target\'s current Defence and has 25% more accuracy on the special attack. The warhammer removes 30% with no accuracy boost. Both cost 50% special attack energy, so a missed hit hurts.',
        pickA: ['You raid the Chambers of Xeric or Theatre of Blood regularly', 'You fight alone and can\'t afford a miss'],
        pickB: ['You need your first Defence-lowering weapon', 'You have under 75 Attack or Strength', 'Your team already brings a maul']
    },
    {
        slug: 'zaryte-crossbow-vs-armadyl-crossbow',
        a: { name: 'Zaryte crossbow', label: 'Zaryte', items: ['Zaryte crossbow'] },
        b: { name: 'Armadyl crossbow', label: 'Armadyl', items: ['Armadyl crossbow'] },
        verdict: 'You buy the Zaryte crossbow for its special attack, not its normal shots. It is worth it at Nex and on bosses with a lot of Hitpoints. Everywhere else the Armadyl crossbow is enough.',
        why: 'The Zaryte special attack doubles your accuracy and guarantees your bolt effect if it hits. With enchanted ruby bolts that is up to 110 damage at once on a target with enough Hitpoints. On normal shots the gap is only 10 accuracy and slightly stronger bolt effects.',
        pickA: ['You fight Nex or other bosses with over 500 Hitpoints', 'You have a Lightbearer to use the special attack more'],
        pickB: ['You want a solid crossbow for most fights', 'You want to keep the option open: an Armadyl crossbow is used to make a Zaryte']
    },
    {
        slug: 'confliction-gauntlets-vs-tormented-bracelet',
        a: { name: 'Confliction gauntlets', label: 'Gauntlets', items: ['Confliction gauntlets'] },
        b: { name: 'Tormented bracelet', label: 'Bracelet', items: ['Tormented bracelet'] },
        metric: 'mdmg',
        verdict: 'Worth it if you use a one-handed staff on bosses that resist magic. If you own Tumeken\'s shadow, you still gain the stats but lose the gauntlets\' special effect.',
        why: 'The gauntlets add 10 magic accuracy and 2% magic damage. Their effect makes your next cast roll accuracy twice after a miss, but only with a one-handed weapon, so it never triggers with the shadow.',
        pickA: ['You use an Eye of Ayak or Sanguinesti staff', 'You often miss, because the effect is strongest at low accuracy'],
        pickB: ['You are still buying robes or a staff', 'You have under 90 Hitpoints, which the gauntlets need']
    }
];

// Single-slot upgrades ranked by GP for each extra point of damage bonus. [from, to]
const UPGRADES = {
    str: [
        ['Amulet of fury', 'Amulet of torture'], ['Amulet of torture', 'Amulet of rancour'],
        ['Barrows gloves', 'Ferocious gloves'], ['Dragon boots', 'Primordial boots'],
        ['Berserker ring (i)', 'Ultor ring'], ['Dragon defender', 'Avernic defender'],
        ['Neitiznot faceguard', 'Torva full helm'], ['Bandos chestplate', 'Torva platebody'], ['Bandos tassets', 'Torva platelegs']
    ],
    rstr: [
        ['Amulet of fury', 'Necklace of anguish'], ['Necklace of anguish', 'Necklace of rupture'],
        ['Barrows gloves', 'Zaryte vambraces'], ['Archers ring (i)', 'Venator ring'],
        ['Armadyl helmet', 'Masori mask'], ['Armadyl chestplate', 'Masori body'], ['Armadyl chainskirt', 'Masori chaps'],
        ['Aranea boots', 'Pegasian boots']
    ],
    mdmg: [
        ['Barrows gloves', 'Tormented bracelet'], ['Tormented bracelet', 'Confliction gauntlets'],
        ['Ahrim\'s hood', 'Virtus mask'], ['Ahrim\'s robetop', 'Virtus robe top'], ['Ahrim\'s robeskirt', 'Virtus robe bottom'],
        ['Virtus mask', 'Ancestral hat'], ['Virtus robe top', 'Ancestral robe top'], ['Virtus robe bottom', 'Ancestral robe bottom'],
        ['Seers ring (i)', 'Magus ring'], ['Aranea boots', 'Eternal boots']
    ]
};

module.exports = { COMPARISONS, UPGRADES, PARTS };
