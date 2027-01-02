/* Training speeds and copy for the cost to 99 pages (/cost-to-99/). The actions, levels, XP and
   ingredients come from skill-data.js; this file says how many of each an hour you can do and which
   ones make sense for a whole 99.

   - per: actions an hour, from the OSRS Wiki's pay-to-play training guides
   - share: the cheapest route ignores methods slower than this share of the fastest at that level
   - hourFee: GP paid per hour (the Blast Furnace dwarves)
   Actions without a speed are left off the page. */

const ANVIL = { 1: 1110, 2: 1026, 3: 964, 5: 833 };   // items an hour by bars used
const BLAST_FEE = 72000;

module.exports = [
    {
        slug: 'prayer', share: 0.2,
        // Bones with enough trade for a 99, at the two altars
        bones: ['Dragon bones', 'Wyvern bones', 'Babydragon bones', 'Wyrm bones', 'Drake bones', 'Lava dragon bones', 'Frost dragon bones', 'Hydra bones', 'Dagannoth bones', 'Superior dragon bones', 'Big bones'],
        intro: 'Prayer is the classic pay-to-level skill: you buy bones and offer them, so the cost depends almost entirely on today\'s bone prices and which altar you use.',
        cheap: 'The Chaos altar in level 38 Wilderness keeps half your bones on average, which halves the price of every level. The catch is other players: bring one inventory or noted bones you can afford to lose. Tick "Skip Wilderness methods" to price it at a Gilded altar instead.',
        fast: 'A Gilded altar with both burners lit takes about 2,550 bones an hour. Use a world 330 host if you don\'t have your own altar. Superior dragon bones need 70 Prayer.',
        notes: ['Chaos altar costs include the 50 gp per bone to un-note them there.', 'The Ectofuntus and the blessed bone shards at Varlamore\'s libation bowl give more XP per bone than a Gilded altar, but take longer.'],
        limits: 'Bones have a GE buy limit of 7,500 every four hours, so buying enough for a 99 takes a few days.'
    },
    {
        slug: 'construction', share: 0.2,
        per: { 'Wooden bookcase': 600, 'Oak chair': 900, 'Oak larder': 1020, 'Mahogany table': 1070, 'Oak dungeon door': 900, 'Gnome bench': 1310 },
        intro: 'Construction is fast but not cheap. Every route is a choice between oak planks, which cost less for each XP, and mahogany planks, which roughly double your speed.',
        cheap: 'Oak larders from level 33 and oak dungeon doors from 74 use oak planks all the way and still reach about 500,000 XP an hour.',
        fast: 'Mahogany tables from 52, then gnome benches in the superior garden from 77, reach 900,000 to 1,100,000 XP an hour.',
        notes: ['A demon butler costs 10,000 gp for every eight trips, which is not counted.', 'The carpenter\'s outfit adds 2.5% XP. Buying logs and paying the sawmill can be cheaper than planks: compare both in the calculator.', 'Speeds below level 33 are our estimates. They are a tiny part of the XP.'],
        limits: 'Oak and mahogany planks have a buy limit of 13,000 every four hours, which is under two hours of fast building, so stock up before you start.'
    },
    {
        slug: 'herblore', share: 0.2, perAll: 2500,
        intro: 'Herblore used to be the skill everyone lost money on. Now several potions sell for close to what they cost, so the route you pick changes the bill more than in most skills.',
        cheap: 'The cheapest route moves to whichever potion loses least, or makes most, at each level. It changes with herb prices, so check it again before each batch.',
        fast: 'XP an hour depends only on the XP of the potion, because every potion takes the same time to make. Saradomin brews at 81 are the fastest here.',
        notes: ['You need to finish Druidic Ritual first, which takes you to level 3.', 'Speeds are 2,500 potions an hour from unfinished potions. Making the unfinished potions yourself takes extra time and no extra XP.', 'Prices assume 3-dose potions. Decanting to 4-dose before you sell often earns a little more.'],
        limits: 'Clean herbs have a buy limit of 11,000 to 13,000 every four hours, about four to five hours of potion making.'
    },
    {
        slug: 'cooking', share: 0.2, perAll: 1435,
        per: { 'Karambwan': 5000, 'Jug of wine': 2450 },
        intro: 'Cooking is one of the cheapest 99s, and some fish sell for more cooked than raw. The only question is how much clicking you want to do.',
        cheap: 'Fish that sell for more than they cost make the whole 99 profitable on paper. Margins are thin and move daily, so buy a few thousand at a time.',
        fast: 'Karambwans cooked one a tick reach about 950,000 XP an hour from level 30. It needs constant clicking; at a normal pace expect around 270,000.',
        notes: ['The sums assume you burn nothing. Below the stop-burn level you will lose some food, less with Cooking gauntlets or at the Hosidius kitchen.', 'Karambwans need Tai Bwo Wannai Trio.'],
        limits: 'Raw fish have a buy limit of 13,000 to 15,000 every four hours. That is plenty for normal cooking, but 1-tick karambwans burn through it in under three hours.'
    },
    {
        slug: 'smithing', share: 0.2,
        per: {
            'Bronze dagger': ANVIL[1], 'Bronze scimitar': ANVIL[2], 'Bronze platebody': ANVIL[5], 'Iron platebody': ANVIL[5], 'Steel platebody': ANVIL[5],
            'Mithril platebody': ANVIL[5], 'Adamant platebody': ANVIL[5],
            'Bronze dart tips (10)': 1060, 'Iron dart tips (10)': 1060, 'Steel dart tips (10)': 1060, 'Mithril dart tips (10)': 1060, 'Adamant dart tips (10)': 1060, 'Rune dart tips (10)': 1060,
            'Steel cannonballs (4)': 600, 'Gold bar (goldsmith gauntlets)': 6760,
            'Steel bar (Blast Furnace)': 5400, 'Mithril bar (Blast Furnace)': 3600, 'Adamantite bar (Blast Furnace)': 2700, 'Runite bar (Blast Furnace)': 2160
        },
        hourFee: { test: /Blast Furnace|goldsmith/, gp: BLAST_FEE },
        intro: 'Smithing has the widest gap between its cheap and fast routes: you can make money slowly at the Blast Furnace, or pay a little to finish several times sooner with gold bars.',
        cheap: 'Smelting steel, adamantite or runite bars at the Blast Furnace makes money while you train, but each bar gives little XP, so it takes far longer than gold.',
        fast: 'Gold bars at the Blast Furnace with goldsmith gauntlets, from level 40 to 99, at about 380,000 XP an hour. Wear ice gloves so you can collect the bars straight away.',
        notes: ['Blast Furnace costs include the 72,000 gp an hour for the dwarves, but not stamina potions.', 'Goldsmith gauntlets need Family Crest, dart tips need The Tourist Trap and cannonballs need Dwarf Cannon.'],
        limits: 'Gold ore has a buy limit of 30,000 every four hours, which is more than you can smelt in that time.'
    },
    {
        slug: 'crafting', share: 0.2,
        perAll: 2780,
        per: {
            'Leather gloves': 1685, 'Leather body': 1685, 'Beer glass': 1750, 'Vial': 1750, 'Unpowered orb': 1750, 'Lantern lens': 1750, 'Drift net': 1000,
            'Water battlestaff': 2450, 'Earth battlestaff': 2450, 'Fire battlestaff': 2450, 'Air battlestaff': 2450,
            'Green d\'hide body': 1685, 'Blue d\'hide body': 1685, 'Red d\'hide body': 1685, 'Black d\'hide body': 1685, 'Amethyst arrowtips (15)': 0
        },
        intro: 'Crafting can be trained from a bank stall the whole way, so this 99 comes down to what you lose on each gem, battlestaff or d\'hide body.',
        cheap: 'Battlestaves, orbs and cut gems usually lose the least for each XP. You often get most of your money back when you sell what you make.',
        fast: 'Gems until the 60s, then d\'hide bodies in the best colour you can make. Black d\'hide bodies from 84 reach about 430,000 XP an hour.',
        notes: ['Battlestaves are often alched instead of sold, which can beat the GE price.', 'Buying dragonhide and tanning it with the Tan Leather spell costs less than buying leather and gives Magic XP.'],
        limits: 'Dragon leather has a buy limit of 11,000 to 13,000 every four hours, and a d\'hide body takes three, so leather runs out in a little over two hours of fast crafting.'
    },
    {
        slug: 'fletching', share: 0.1,
        per: {
            'Headless arrows (15)': 3000, 'Steel arrows (15)': 3000, 'Mithril arrows (15)': 3000, 'Adamant arrows (15)': 3000, 'Rune arrows (15)': 3000, 'Amethyst arrows (15)': 3000, 'Dragon arrows (15)': 3000,
            'Bronze darts (10)': 6000, 'Iron darts (10)': 6000, 'Steel darts (10)': 6000, 'Mithril darts (10)': 6000, 'Adamant darts (10)': 6000, 'Rune darts (10)': 6000, 'Amethyst darts (10)': 6000, 'Dragon darts (10)': 6000, 'Broad bolts (10)': 6000,
            'Oak longbow (u)': 1800, 'Willow longbow (u)': 1800, 'Maple longbow (u)': 1800, 'Yew longbow (u)': 1800, 'Magic longbow (u)': 1800,
            'Oak longbow': 2450, 'Willow longbow': 2450, 'Maple longbow': 2450, 'Yew longbow': 2450, 'Magic longbow': 2450, 'Redwood shield': 778
        },
        intro: 'Fletching gives you a real choice: make a small profit cutting and stringing bows while you watch something else, or pay for darts and finish it in the gaps of other activities.',
        cheap: 'Cutting and stringing longbows from maple upwards usually breaks even or better, with very little clicking.',
        fast: 'Darts take no game time, so many players fletch them while running, questing or doing Agility. The hours here assume one set every game tick, and rune darts are the priciest way to do it. The best value route usually picks a cheaper dart.',
        notes: ['Arrows are priced at 3,000 sets an hour and darts at 6,000, which is one set a tick.', 'Doing both steps of a bow, cutting then stringing, doubles the XP from each set of logs.'],
        limits: 'Rune and dragon dart tips have a buy limit of 11,000 every four hours and adamant tips 20,000. A set uses ten, so the limit, not your clicking, sets the pace for a whole 99.'
    },
    {
        slug: 'magic', share: 0.2, method: 'staff',
        per: {
            'Enchant sapphire bolts (10)': 5500, 'Enchant emerald bolts (10)': 5500, 'Enchant ruby bolts (10)': 5500, 'Enchant diamond bolts (10)': 5500, 'Enchant dragonstone bolts (10)': 5500, 'Enchant onyx bolts (10)': 5500,
            'Enchant ring of recoil': 1600, 'Enchant ring of dueling': 1600, 'Enchant amulet of strength': 1600, 'Enchant amulet of power': 1600,
            'Superheat gold ore': 1790, 'High Level Alchemy (rune only)': 1200, 'Charge air orb': 500, 'Superglass Make (giant seaweed)': 600,
            'Tan green dragonhide (5)': 1600, 'Tan blue dragonhide (5)': 1600, 'Tan red dragonhide (5)': 1600, 'Tan black dragonhide (5)': 1600,
            'String ruby amulet': 1690, 'String diamond amulet': 1690, 'Plank Make: oak': 1600, 'Plank Make: teak': 1600, 'Plank Make: mahogany': 1600
        },
        intro: 'Magic can be free or even profitable if you pick spells that make something other players buy. This page covers spells you can cast from a bank, not combat.',
        cheap: 'Enchanting jewellery, tanning dragonhide and making planks usually turn a profit. They need more clicks than alching but leave you with more gold.',
        fast: 'Enchanting bolts is the fastest Magic XP without combat, at 325,000 XP an hour from level 49. Bursting and barraging monsters can beat it if you have the gear and the runes.',
        notes: ['Costs assume a staff for the elemental runes.', 'High Level Alchemy is priced as the nature rune alone. Alching an item that returns its own cost makes the training close to free.'],
        limits: 'Ruby, diamond and dragonstone bolts have a buy limit of 11,000 every four hours. That is only 1,100 casts, so the fastest route takes weeks of buying unless you mix bolts.'
    }
];
