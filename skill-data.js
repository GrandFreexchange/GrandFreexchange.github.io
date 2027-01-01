// The skill calculators' data: every training action with its level, XP, ingredients and products.
// Used by build-calculators.js (calculators/*.html) and build-cost-to-99.js (cost-to-99/*.html).
// Run `node build-calculators.js` after changing it.

// Each action: name, level, xp, inputs/outputs as [itemId, quantity], optional coin `fee`.
// `kind` ties an action to the methods that can use it (e.g. bones on an altar, ashes on an offering).
// Methods multiply the XP; `save` is the chance the input isn't used up (Chaos altar), and `free`
// lists inputs the method doesn't pay for (elemental runes with a staff).

module.exports = [
    {
        slug: 'prayer',
        example: ['Dragon bones', 'dragon bones on a Gilded altar'],
        name: 'Prayer',
        icon: 'https://oldschool.runescape.wiki/images/Prayer_icon.png',
        title: 'OSRS Prayer Calculator - Bones Needed & Cost to 99 (Live GE Prices)',
        description: 'OSRS Prayer calculator: bones or ashes needed for any level and the cost at live GE prices, for the Gilded altar, Chaos altar, Ectofuntus or burying.',
        lead: 'How many bones or ashes you need for your target level, and what they cost at live Grand Exchange prices.',
        methods: [
            { id: 'gilded', label: 'Gilded altar (350%)', mult: 3.5, kinds: ['bone'] },
            { id: 'chaos', label: 'Chaos altar (350%, 50% chance to keep the bone)', mult: 3.5, save: 0.5, kinds: ['bone'] },
            { id: 'ecto', label: 'Ectofuntus (400%)', mult: 4, kinds: ['bone'] },
            { id: 'sinister', label: 'Sinister offering (300%)', mult: 3, kinds: ['bone'] },
            { id: 'demonic', label: 'Demonic offering (300%)', mult: 3, kinds: ['ash'] },
            { id: 'bury', label: 'Bury bones or scatter ashes (100%)', mult: 1, kinds: ['bone', 'ash'] }
        ],
        actions: [
            { name: 'Bones', id: 526, level: 1, xp: 4.5, kind: 'bone' },
            { name: 'Big bones', id: 532, level: 1, xp: 15, kind: 'bone' },
            { name: 'Wyrmling bones', id: 28899, level: 1, xp: 21, kind: 'bone' },
            { name: 'Babydragon bones', id: 534, level: 1, xp: 30, kind: 'bone' },
            { name: 'Wyrm bones', id: 22780, level: 1, xp: 50, kind: 'bone' },
            { name: 'Dragon bones', id: 536, level: 1, xp: 72, kind: 'bone' },
            { name: 'Wyvern bones', id: 6812, level: 1, xp: 72, kind: 'bone' },
            { name: 'Drake bones', id: 22783, level: 1, xp: 80, kind: 'bone' },
            { name: 'Lava dragon bones', id: 11943, level: 1, xp: 85, kind: 'bone' },
            { name: 'Frost dragon bones', id: 31729, level: 1, xp: 100, kind: 'bone' },
            { name: 'Hydra bones', id: 22786, level: 1, xp: 110, kind: 'bone' },
            { name: 'Dagannoth bones', id: 6729, level: 1, xp: 125, kind: 'bone' },
            { name: 'Ourg bones', id: 4834, level: 1, xp: 140, kind: 'bone' },
            { name: 'Superior dragon bones', id: 22124, level: 70, xp: 150, kind: 'bone' },
            { name: 'Fiendish ashes', id: 25766, level: 1, xp: 10, kind: 'ash' },
            { name: 'Vile ashes', id: 25769, level: 1, xp: 25, kind: 'ash' },
            { name: 'Malicious ashes', id: 25772, level: 1, xp: 65, kind: 'ash' },
            { name: 'Abyssal ashes', id: 25775, level: 1, xp: 85, kind: 'ash' },
            { name: 'Infernal ashes', id: 25778, level: 1, xp: 110, kind: 'ash' }
        ].map(a => ({ ...a, inputs: [[a.id, 1]] })),
        notes: [
            'Prices are for the bones or ashes only. The Ectofuntus also needs a pot and a bucket of slime per bone, and the offering spells use runes.',
            'On the Chaos altar in the Wilderness each bone has a 50% chance not to be used, so on average a bone gives twice the XP. Bring only what you can afford to lose.'
        ],
        guide: [
            ['Which altar should I use?', 'A Gilded altar in a player-owned house with both burners lit gives 350% XP and is safe, so it is the usual choice. The Chaos altar gives the same 350% and keeps half your bones on average, which halves the cost, but it is in level 38 Wilderness. The Ectofuntus gives the most XP per bone (400%) but is slow.'],
            ['Cheapest bones per XP', 'Sort the table by GP/XP to see which bone is cheapest right now. Dragon bones and wyvern bones give the same XP, so buy whichever is cheaper today. Superior dragon bones need level 70 Prayer.'],
            ['Ashes', 'Demonic ashes from demons can be scattered or offered with the Demonic offering spell for 300% XP. Pick "Demonic offering" or "Bury or scatter" above to see them.']
        ]
    },
    {
        slug: 'construction',
        example: ['Mahogany table', 'mahogany tables'],
        name: 'Construction',
        icon: 'https://oldschool.runescape.wiki/images/Construction_icon.png',
        title: 'OSRS Construction Calculator - Planks Needed & Cost to 99 (Live GE Prices)',
        description: 'OSRS Construction calculator: oak larders, mahogany tables and other builds needed for any level, with the plank cost at live GE prices.',
        lead: 'How many builds and planks you need for your target level, and what the planks cost at live Grand Exchange prices.',
        methods: [
            { id: 'planks', label: 'Buy planks on the GE', mult: 1 },
            {
                id: 'sawmill', label: 'Buy logs and pay the sawmill', mult: 1,
                // plank -> [log, sawmill fee per plank]
                swap: { 960: [1511, 100], 8778: [1521, 250], 8780: [6333, 500], 8782: [6332, 1500] }
            }
        ],
        bonus: { label: "Full carpenter's outfit (+2.5% XP)", mult: 1.025 },
        actions: [
            { name: 'Wooden bookcase', link: 960, level: 4, xp: 115, inputs: [[960, 4], [1539, 4]] },
            { name: 'Oak chair', link: 8778, level: 19, xp: 120, inputs: [[8778, 2]] },
            { name: 'Oak larder', link: 8778, level: 33, xp: 480, inputs: [[8778, 8]] },
            { name: 'Mythical cape (mounted)', link: 8780, level: 47, xp: 370, inputs: [[8780, 3]] },
            { name: 'Mahogany table', link: 8782, level: 52, xp: 840, inputs: [[8782, 6]] },
            { name: 'Oak dungeon door', link: 8778, level: 74, xp: 600, inputs: [[8778, 10]] },
            { name: 'Gnome bench', link: 8782, level: 77, xp: 840, inputs: [[8782, 6]] }
        ],
        notes: [
            'Costs count planks (and nails for the bookcase) only, not a butler or the Plank Make spell. Removing furniture you built gives the materials back for the mythical cape, so the cape is not counted.',
            'The sawmill option uses the log price plus the sawmill fee: 100 gp for a plank, 250 for oak, 500 for teak and 1,500 for mahogany.'
        ],
        guide: [
            ['Fastest way to level', 'Oak larders from level 33 and mahogany tables from 52 are the usual training methods, with a demon butler fetching planks. Gnome benches give the same XP as mahogany tables and are quicker to build in a garden.'],
            ['Buying planks or logs', 'Switch the method above to compare buying planks with buying logs and paying the sawmill fee. Whichever is cheaper changes with the market.'],
            ['Mythical cape', 'Building and removing a mythical cape mount uses 3 teak planks for 370 XP. It needs the Dragon Slayer II cape, which you get back.']
        ]
    },
    {
        slug: 'herblore',
        example: ['Prayer potion', 'prayer potions'],
        name: 'Herblore',
        icon: 'https://oldschool.runescape.wiki/images/Herblore_icon.png',
        title: 'OSRS Herblore Calculator - Potions Needed & Profit per XP (Live GE Prices)',
        description: 'OSRS Herblore calculator: potions needed for any level, with the cost and profit per XP for prayer potions, super restores and brews at live GE prices.',
        lead: 'How many potions you need for your target level, and the profit or loss of each at live Grand Exchange prices.',
        sellToggle: 'Sell the finished potions (after the 2% GE tax)',
        actions: [
            ['Attack potion', 3, 25, 249, 221, 121],
            ['Strength potion', 12, 50, 253, 225, 115],
            ['Prayer potion', 38, 87.5, 257, 231, 139],
            ['Super attack', 45, 100, 259, 221, 145],
            ['Super energy', 52, 117.5, 261, 2970, 3018],
            ['Super strength', 55, 125, 263, 225, 157],
            ['Super restore', 63, 142.5, 3000, 223, 3026],
            ['Super defence', 66, 150, 265, 239, 163],
            ['Antifire potion', 69, 157.5, 2481, 241, 2454],
            ['Ranging potion', 72, 162.5, 267, 245, 169],
            ['Magic potion', 76, 172.5, 2481, 3138, 3042],
            ['Saradomin brew', 81, 180, 2998, 6693, 6687]
        ].map(([name, level, xp, herb, secondary, potion]) => ({
            name, level, xp, link: potion,
            inputs: [[herb, 1], [secondary, 1], [227, 1]],
            outputs: [[potion, 1]]
        })),
        notes: [
            'Each potion is a clean herb, a vial of water and the secondary ingredient, making one 3-dose potion. Ingredients are priced at the instant-buy price and potions at the instant-sell price.',
            'XP is for making the finished potion from the herb, including the unfinished potion step.'
        ],
        guide: [
            ['Making money from Herblore', 'Sort by Profit to see which potions are worth making today. Prayer potions, super restores and Saradomin brews sell fast because players use them for bossing.'],
            ['Cheapest XP', 'Sort by GP/XP. A negative number is what each XP costs you, a positive one means you make money while you train.'],
            ['Buy limits', 'Herbs and secondaries have GE buy limits, so for big batches you may need to buy over several 4-hour windows. Check an ingredient on its osrs.lol price page for its limit.']
        ]
    },
    {
        slug: 'cooking',
        example: ['Karambwan', 'karambwans'],
        name: 'Cooking',
        icon: 'https://oldschool.runescape.wiki/images/Cooking_icon.png',
        title: 'OSRS Cooking Calculator - Fish Needed & Profit per XP (Live GE Prices)',
        description: 'OSRS Cooking calculator: karambwans, sharks, wines and other food needed for any level, with the cost and profit at live GE prices.',
        lead: 'How much food you need to cook for your target level, and the profit or loss at live Grand Exchange prices.',
        sellToggle: 'Sell the cooked food (after the 2% GE tax)',
        actions: [
            ['Trout', 15, 70, 335, 333],
            ['Salmon', 25, 90, 331, 329],
            ['Tuna', 30, 100, 359, 361],
            ['Karambwan', 30, 190, 3142, 3144],
            ['Jug of wine', 35, 200, [[1987, 1], [1937, 1]], 1993],
            ['Lobster', 40, 120, 377, 379],
            ['Swordfish', 45, 140, 371, 373],
            ['Monkfish', 62, 150, 7944, 7946],
            ['Shark', 80, 210, 383, 385],
            ['Sea turtle', 82, 211.3, 395, 397],
            ['Anglerfish', 84, 230, 13439, 13441],
            ['Dark crab', 90, 215, 11934, 11936],
            ['Manta ray', 91, 216.2, 389, 391]
        ].map(([name, level, xp, raw, cooked]) => ({
            name, level, xp, link: cooked,
            inputs: Array.isArray(raw) ? raw : [[raw, 1]],
            outputs: [[cooked, 1]]
        })),
        notes: [
            'The numbers assume nothing burns. At low levels you will burn some food, so you need a little more than shown.',
            'Jug of wine is grapes plus a jug of water. It gives its XP when the wine finishes fermenting.'
        ],
        guide: [
            ['Fastest Cooking XP', '1-tick karambwans from level 30 and wines from level 35 are the fastest methods. Wines are made from your bank, so you can train them anywhere.'],
            ['Cooking for profit', 'Sort by Profit. Raw fish that sell for less than the cooked fish make money, but the margin moves with the market, so check before you buy in bulk.'],
            ['Burning food', 'Every fish has a level where you stop burning it, lower with Cooking gauntlets or at the Hosidius kitchen. Until then budget some extra fish.']
        ]
    },
    {
        slug: 'smithing',
        example: ['Gold bar', 'gold bars without goldsmith gauntlets'],
        name: 'Smithing',
        icon: 'https://oldschool.runescape.wiki/images/Smithing_icon.png',
        title: 'OSRS Smithing Calculator - Bars Needed & Cost to 99 (Live GE Prices)',
        description: 'OSRS Smithing calculator: gold bars, platebodies, dart tips and cannonballs needed for any level, with the cost and profit per XP at live GE prices.',
        lead: 'How many bars you need for your target level, and the profit or loss of each method at live Grand Exchange prices.',
        sellToggle: 'Sell what you make (after the 2% GE tax)',
        actions: [
            { name: 'Bronze dagger', link: 1205, level: 1, xp: 12.5, inputs: [[2349, 1]], outputs: [[1205, 1]] },
            { name: 'Bronze dart tips (10)', link: 819, level: 4, xp: 12.5, inputs: [[2349, 1]], outputs: [[819, 10]] },
            { name: 'Bronze scimitar', link: 1321, level: 5, xp: 25, inputs: [[2349, 2]], outputs: [[1321, 1]] },
            { name: 'Bronze platebody', link: 1117, level: 18, xp: 62.5, inputs: [[2349, 5]], outputs: [[1117, 1]] },
            { name: 'Iron dart tips (10)', link: 820, level: 19, xp: 25, inputs: [[2351, 1]], outputs: [[820, 10]] },
            { name: 'Steel bar (Blast Furnace)', link: 2353, level: 30, xp: 17.5, inputs: [[440, 1], [453, 1]], outputs: [[2353, 1]] },
            { name: 'Iron platebody', link: 1115, level: 33, xp: 125, inputs: [[2351, 5]], outputs: [[1115, 1]] },
            { name: 'Steel dart tips (10)', link: 821, level: 34, xp: 37.5, inputs: [[2353, 1]], outputs: [[821, 10]] },
            { name: 'Steel cannonballs (4)', link: 2, level: 35, xp: 25.6, inputs: [[2353, 1]], outputs: [[2, 4]] },
            { name: 'Gold bar', link: 2357, level: 40, xp: 22.5, inputs: [[444, 1]], outputs: [[2357, 1]] },
            { name: 'Gold bar (goldsmith gauntlets)', link: 2357, level: 40, xp: 56.2, inputs: [[444, 1]], outputs: [[2357, 1]] },
            { name: 'Steel platebody', link: 1119, level: 48, xp: 187.5, inputs: [[2353, 5]], outputs: [[1119, 1]] },
            { name: 'Mithril bar (Blast Furnace)', link: 2359, level: 50, xp: 30, inputs: [[447, 1], [453, 2]], outputs: [[2359, 1]] },
            { name: 'Mithril dart tips (10)', link: 822, level: 54, xp: 50, inputs: [[2359, 1]], outputs: [[822, 10]] },
            { name: 'Mithril platebody', link: 1121, level: 68, xp: 250, inputs: [[2359, 5]], outputs: [[1121, 1]] },
            { name: 'Adamantite bar (Blast Furnace)', link: 2361, level: 70, xp: 37.5, inputs: [[449, 1], [453, 3]], outputs: [[2361, 1]] },
            { name: 'Adamant dart tips (10)', link: 823, level: 74, xp: 62.5, inputs: [[2361, 1]], outputs: [[823, 10]] },
            { name: 'Runite bar (Blast Furnace)', link: 2363, level: 85, xp: 50, inputs: [[451, 1], [453, 4]], outputs: [[2363, 1]] },
            { name: 'Adamant platebody', link: 1123, level: 88, xp: 312.5, inputs: [[2361, 5]], outputs: [[1123, 1]] },
            { name: 'Rune dart tips (10)', link: 824, level: 89, xp: 75, inputs: [[2363, 1]], outputs: [[824, 10]] },
            { name: 'Rune 2h sword', link: 1319, level: 99, xp: 225, inputs: [[2363, 3]], outputs: [[1319, 1]] },
            { name: 'Rune platebody', link: 1127, level: 99, xp: 375, inputs: [[2363, 5]], outputs: [[1127, 1]] }
        ],
        notes: [
            'Bars marked Blast Furnace use half the coal of a normal furnace. The Blast Furnace fee (72,000 gp an hour for the dwarves) is not in the table.',
            'Goldsmith gauntlets come from the Family Crest quest and raise a gold bar from 22.5 to 56.2 XP. Dart tips need The Tourist Trap, and cannonballs need Dwarf Cannon.'
        ],
        guide: [
            ['Fastest Smithing XP', 'Gold bars at the Blast Furnace with goldsmith gauntlets are the fastest training from level 40, at around 380,000 XP an hour. Before that, smith the best platebody you can.'],
            ['Cheapest Smithing XP', 'Sort by GP/XP. Dart tips and cannonballs often pay for themselves or make a small profit, but they are much slower than gold bars.'],
            ['Platebodies', 'Platebodies use five bars and are the quickest thing to smith at an anvil. Most sell for less than their bars, so check the Profit column before you buy thousands of bars.']
        ]
    },
    {
        slug: 'crafting',
        example: ['Black d\'hide body', 'black d\'hide bodies'],
        name: 'Crafting',
        icon: 'https://oldschool.runescape.wiki/images/Crafting_icon.png',
        title: 'OSRS Crafting Calculator - Gems, Glass & D\'hide to 99 (Live GE Prices)',
        description: 'OSRS Crafting calculator: gems, glass, battlestaves and d\'hide bodies needed for any level, with the cost and profit per XP at live GE prices.',
        lead: 'How many gems, staves, d\'hide bodies or glass items you need for your target level, and what they cost at live Grand Exchange prices.',
        sellToggle: 'Sell what you make (after the 2% GE tax)',
        actions: [
            { name: 'Leather gloves', link: 1059, level: 1, xp: 13.8, inputs: [[1741, 1], [1734, 1]], outputs: [[1059, 1]] },
            { name: 'Beer glass', link: 1919, level: 1, xp: 17.5, inputs: [[1775, 1]], outputs: [[1919, 1]] },
            { name: 'Leather body', link: 1129, level: 14, xp: 25, inputs: [[1741, 1], [1734, 1]], outputs: [[1129, 1]] },
            { name: 'Sapphire', link: 1607, level: 20, xp: 50, inputs: [[1623, 1]], outputs: [[1607, 1]] },
            { name: 'Drift net', link: 21652, level: 26, xp: 55, inputs: [[5931, 2]], outputs: [[21652, 1]] },
            { name: 'Emerald', link: 1605, level: 27, xp: 67.5, inputs: [[1621, 1]], outputs: [[1605, 1]] },
            { name: 'Vial', link: 229, level: 33, xp: 35, inputs: [[1775, 1]], outputs: [[229, 1]] },
            { name: 'Ruby', link: 1603, level: 34, xp: 85, inputs: [[1619, 1]], outputs: [[1603, 1]] },
            { name: 'Diamond', link: 1601, level: 43, xp: 107.5, inputs: [[1617, 1]], outputs: [[1601, 1]] },
            { name: 'Unpowered orb', link: 567, level: 46, xp: 52.5, inputs: [[1775, 1]], outputs: [[567, 1]] },
            { name: 'Lantern lens', link: 4542, level: 49, xp: 55, inputs: [[1775, 1]], outputs: [[4542, 1]] },
            { name: 'Water battlestaff', link: 1395, level: 54, xp: 100, inputs: [[571, 1], [1391, 1]], outputs: [[1395, 1]] },
            { name: 'Dragonstone', link: 1615, level: 55, xp: 137.5, inputs: [[1631, 1]], outputs: [[1615, 1]] },
            { name: 'Earth battlestaff', link: 1399, level: 58, xp: 112.5, inputs: [[575, 1], [1391, 1]], outputs: [[1399, 1]] },
            { name: 'Fire battlestaff', link: 1393, level: 62, xp: 125, inputs: [[569, 1], [1391, 1]], outputs: [[1393, 1]] },
            { name: 'Green d\'hide body', link: 1135, level: 63, xp: 186, inputs: [[1745, 3], [1734, 1]], outputs: [[1135, 1]] },
            { name: 'Air battlestaff', link: 1397, level: 66, xp: 137.5, inputs: [[573, 1], [1391, 1]], outputs: [[1397, 1]] },
            { name: 'Blue d\'hide body', link: 2499, level: 71, xp: 210, inputs: [[2505, 3], [1734, 1]], outputs: [[2499, 1]] },
            { name: 'Red d\'hide body', link: 2501, level: 77, xp: 234, inputs: [[2507, 3], [1734, 1]], outputs: [[2501, 1]] },
            { name: 'Black d\'hide body', link: 2503, level: 84, xp: 258, inputs: [[2509, 3], [1734, 1]], outputs: [[2503, 1]] },
            { name: 'Amethyst arrowtips (15)', link: 21350, level: 85, xp: 60, inputs: [[21347, 1]], outputs: [[21350, 15]] }
        ],
        notes: [
            'Leather and d\'hide prices count one thread per item, which is a little high because a reel lasts five items. A costume needle needs no thread.',
            'Glass items are blown from molten glass. Making the molten glass yourself is extra XP and is not counted here.'
        ],
        guide: [
            ['Fastest Crafting XP', 'D\'hide bodies are the fastest bankstanding method from level 63, and black d\'hide bodies from 84 reach about 430,000 XP an hour. Cutting gems fills the levels before that.'],
            ['Cheapest Crafting XP', 'Molten glass is the usual cheap route. Sort by GP/XP to see whether orbs, lantern lenses or battlestaves are closest to break-even today.'],
            ['Battlestaves', 'Battlestaves give 100 to 137.5 XP each and lose little GP. Each one is an orb on a battlestaff, and 14 of each fill an inventory.']
        ]
    },
    {
        slug: 'fletching',
        example: ['Magic longbow (u)', 'magic longbows (u)'],
        name: 'Fletching',
        icon: 'https://oldschool.runescape.wiki/images/Fletching_icon.png',
        title: 'OSRS Fletching Calculator - Bows & Darts to 99 (Live GE Prices)',
        description: 'OSRS Fletching calculator: bows, darts, arrows and bolts needed for any level, with the cost and profit per XP at live GE prices.',
        lead: 'How many bows, darts or arrows you need for your target level, and the profit or loss at live Grand Exchange prices.',
        sellToggle: 'Sell what you make (after the 2% GE tax)',
        actions: [
            { name: 'Headless arrows (15)', link: 53, level: 1, xp: 15, inputs: [[52, 15], [314, 15]], outputs: [[53, 15]] },
            { name: 'Bronze darts (10)', link: 806, level: 10, xp: 18, inputs: [[819, 10], [314, 10]], outputs: [[806, 10]] },
            { name: 'Iron darts (10)', link: 807, level: 22, xp: 38, inputs: [[820, 10], [314, 10]], outputs: [[807, 10]] },
            { name: 'Oak longbow (u)', link: 56, level: 25, xp: 25, inputs: [[1521, 1]], outputs: [[56, 1]] },
            { name: 'Oak longbow', link: 845, level: 25, xp: 25, inputs: [[56, 1], [1777, 1]], outputs: [[845, 1]] },
            { name: 'Steel arrows (15)', link: 886, level: 30, xp: 75, inputs: [[53, 15], [41, 15]], outputs: [[886, 15]] },
            { name: 'Steel darts (10)', link: 808, level: 37, xp: 75, inputs: [[821, 10], [314, 10]], outputs: [[808, 10]] },
            { name: 'Willow longbow (u)', link: 58, level: 40, xp: 41.5, inputs: [[1519, 1]], outputs: [[58, 1]] },
            { name: 'Willow longbow', link: 847, level: 40, xp: 41.5, inputs: [[58, 1], [1777, 1]], outputs: [[847, 1]] },
            { name: 'Mithril arrows (15)', link: 888, level: 45, xp: 112.5, inputs: [[53, 15], [42, 15]], outputs: [[888, 15]] },
            { name: 'Mithril darts (10)', link: 809, level: 52, xp: 112, inputs: [[822, 10], [314, 10]], outputs: [[809, 10]] },
            { name: 'Broad bolts (10)', link: 11875, level: 55, xp: 30, inputs: [[11876, 10], [314, 10]], outputs: [[11875, 10]] },
            { name: 'Maple longbow', link: 851, level: 55, xp: 58.2, inputs: [[62, 1], [1777, 1]], outputs: [[851, 1]] },
            { name: 'Maple longbow (u)', link: 62, level: 55, xp: 58.3, inputs: [[1517, 1]], outputs: [[62, 1]] },
            { name: 'Adamant arrows (15)', link: 890, level: 60, xp: 150, inputs: [[53, 15], [43, 15]], outputs: [[890, 15]] },
            { name: 'Adamant darts (10)', link: 810, level: 67, xp: 150, inputs: [[823, 10], [314, 10]], outputs: [[810, 10]] },
            { name: 'Yew longbow (u)', link: 66, level: 70, xp: 75, inputs: [[1515, 1]], outputs: [[66, 1]] },
            { name: 'Yew longbow', link: 855, level: 70, xp: 75, inputs: [[66, 1], [1777, 1]], outputs: [[855, 1]] },
            { name: 'Rune arrows (15)', link: 892, level: 75, xp: 187.5, inputs: [[53, 15], [44, 15]], outputs: [[892, 15]] },
            { name: 'Rune darts (10)', link: 811, level: 81, xp: 188, inputs: [[824, 10], [314, 10]], outputs: [[811, 10]] },
            { name: 'Amethyst arrows (15)', link: 21326, level: 82, xp: 202.5, inputs: [[53, 15], [21350, 15]], outputs: [[21326, 15]] },
            { name: 'Magic longbow (u)', link: 70, level: 85, xp: 91.5, inputs: [[1513, 1]], outputs: [[70, 1]] },
            { name: 'Magic longbow', link: 859, level: 85, xp: 91.5, inputs: [[70, 1], [1777, 1]], outputs: [[859, 1]] },
            { name: 'Amethyst darts (10)', link: 25849, level: 90, xp: 210, inputs: [[25853, 10], [314, 10]], outputs: [[25849, 10]] },
            { name: 'Dragon arrows (15)', link: 11212, level: 90, xp: 225, inputs: [[53, 15], [11237, 15]], outputs: [[11212, 15]] },
            { name: 'Redwood shield', link: 22266, level: 92, xp: 216, inputs: [[19669, 2]], outputs: [[22266, 1]] },
            { name: 'Dragon darts (10)', link: 11230, level: 95, xp: 250, inputs: [[11232, 10], [314, 10]], outputs: [[11230, 10]] }
        ],
        notes: [
            'Arrows are made in sets of 15 and darts and bolts in sets of 10, so the Needed column counts sets.',
            'Longbows are listed twice: cutting the unstrung bow from logs, and stringing one you bought. Doing both gives both amounts of XP. Broad bolts are unlocked with Slayer points.'
        ],
        guide: [
            ['Fastest Fletching XP', 'Darts are the fastest because a set takes no game time: click the tips and feathers as quickly as you can. Most players make them while doing something else. They cost far more per XP than bows.'],
            ['Making money from Fletching', 'Sort by Profit. Cutting yew and magic longbows, then stringing them, often makes a small profit and can be done while you watch something else.'],
            ['Buy limits', 'Dart tips and arrowtips have GE buy limits that matter for big goals. Check the limit on each item\'s osrs.lol price page before you plan a 99.']
        ]
    },
    {
        slug: 'magic',
        example: ['High Level Alchemy (rune only)', 'High Level Alchemy casts'],
        name: 'Magic',
        icon: 'https://oldschool.runescape.wiki/images/Magic_icon.png',
        title: 'OSRS Magic Calculator - Alchs & Casts to 99 (Live GE Prices)',
        description: 'OSRS Magic calculator: alchs, bolt enchants, Plank Make and other casts needed for any level, with the cost and profit per XP at live GE prices.',
        lead: 'How many casts you need for your target level, and the profit or loss of each spell at live Grand Exchange prices.',
        methods: [
            // Ids a matching staff replaces: fire, water, air and earth runes
            { id: 'staff', label: 'With elemental staves', mult: 1, free: [554, 555, 556, 557] },
            { id: 'runes', label: 'Buying every rune', mult: 1 }
        ],
        sellToggle: 'Sell what you make (after the 2% GE tax)',
        actions: [
            { name: 'Enchant sapphire bolts (10)', link: 9240, level: 7, xp: 17.5, inputs: [[9337, 10], [555, 1], [558, 1], [564, 1]], outputs: [[9240, 10]] },
            { name: 'Enchant ring of recoil', link: 2550, level: 7, xp: 17.5, inputs: [[1637, 1], [564, 1], [555, 1]], outputs: [[2550, 1]] },
            { name: 'Varrock teleport tablet', link: 8007, level: 25, xp: 35, inputs: [[563, 1], [556, 3], [554, 1], [1761, 1]], outputs: [[8007, 1]] },
            { name: 'Enchant emerald bolts (10)', link: 9241, level: 27, xp: 37, inputs: [[9338, 10], [556, 3], [561, 1], [564, 1]], outputs: [[9241, 10]] },
            { name: 'Enchant ring of dueling', link: 2552, level: 27, xp: 37, inputs: [[1639, 1], [564, 1], [556, 3]], outputs: [[2552, 1]] },
            { name: 'Superheat gold ore', link: 2357, level: 43, xp: 53, inputs: [[444, 1], [561, 1], [554, 4]], outputs: [[2357, 1]] },
            { name: 'Camelot teleport tablet', link: 8010, level: 45, xp: 55.5, inputs: [[563, 1], [556, 5], [1761, 1]], outputs: [[8010, 1]] },
            { name: 'Enchant ruby bolts (10)', link: 9242, level: 49, xp: 59, inputs: [[9339, 10], [554, 5], [565, 1], [564, 1]], outputs: [[9242, 10]] },
            { name: 'Enchant amulet of strength', link: 1725, level: 49, xp: 59, inputs: [[1698, 1], [564, 1], [554, 5]], outputs: [[1725, 1]] },
            { name: 'High Level Alchemy (rune only)', link: 561, level: 55, xp: 65, inputs: [[561, 1]] },
            { name: 'Enchant diamond bolts (10)', link: 9243, level: 57, xp: 67, inputs: [[9340, 10], [557, 10], [564, 1], [563, 2]], outputs: [[9243, 10]] },
            { name: 'Enchant amulet of power', link: 1731, level: 57, xp: 67, inputs: [[1700, 1], [564, 1], [557, 10]], outputs: [[1731, 1]] },
            { name: 'Charge air orb', link: 573, level: 66, xp: 76, inputs: [[567, 1], [556, 30], [564, 3]], outputs: [[573, 1]] },
            { name: 'Enchant dragonstone bolts (10)', link: 9244, level: 68, xp: 78, inputs: [[9341, 10], [557, 15], [566, 1], [564, 1]], outputs: [[9244, 10]] },
            { name: 'Superglass Make (giant seaweed)', link: 1775, level: 77, xp: 78, inputs: [[1783, 18], [21504, 3], [9075, 2], [554, 6], [556, 10]], outputs: [[1775, 28.8]] },
            { name: 'Tan green dragonhide (5)', link: 1745, level: 78, xp: 81, inputs: [[1753, 5], [561, 1], [9075, 2], [554, 5]], outputs: [[1745, 5]] },
            { name: 'Tan blue dragonhide (5)', link: 2505, level: 78, xp: 81, inputs: [[1751, 5], [561, 1], [9075, 2], [554, 5]], outputs: [[2505, 5]] },
            { name: 'Tan red dragonhide (5)', link: 2507, level: 78, xp: 81, inputs: [[1749, 5], [561, 1], [9075, 2], [554, 5]], outputs: [[2507, 5]] },
            { name: 'Tan black dragonhide (5)', link: 2509, level: 78, xp: 81, inputs: [[1747, 5], [561, 1], [9075, 2], [554, 5]], outputs: [[2509, 5]] },
            { name: 'String ruby amulet', link: 1698, level: 80, xp: 83, inputs: [[1679, 1], [555, 5], [557, 10], [9075, 2]], outputs: [[1698, 1]] },
            { name: 'String diamond amulet', link: 1700, level: 80, xp: 83, inputs: [[1681, 1], [555, 5], [557, 10], [9075, 2]], outputs: [[1700, 1]] },
            { name: 'Plank Make: oak', link: 8778, level: 86, xp: 90, inputs: [[1521, 1], [561, 1], [9075, 2], [557, 15]], outputs: [[8778, 1]], fee: 175 },
            { name: 'Plank Make: teak', link: 8780, level: 86, xp: 90, inputs: [[6333, 1], [561, 1], [9075, 2], [557, 15]], outputs: [[8780, 1]], fee: 350 },
            { name: 'Plank Make: mahogany', link: 8782, level: 86, xp: 90, inputs: [[6332, 1], [561, 1], [9075, 2], [557, 15]], outputs: [[8782, 1]], fee: 1050 },
            { name: 'Enchant onyx bolts (10)', link: 9245, level: 87, xp: 97, inputs: [[9342, 10], [554, 20], [560, 1], [564, 1]], outputs: [[9245, 10]] }
        ],
        notes: [
            'Elemental staves mean you don\'t buy fire, water, air or earth runes. High Level Alchemy counts the nature rune only. The item you alch is extra: pick one whose high alch value covers its price and the rune, and the training is close to free.',
            'Combat spells are not listed because their XP depends on your damage. Plank Make includes its coin fee, and Superglass Make uses 18 sand and 3 giant seaweed for about 28.8 molten glass on average.'
        ],
        guide: [
            ['The usual way to 99', 'High Level Alchemy from level 55 is the classic choice: 65 XP a cast, about 78,000 XP an hour, and you can do it while doing something else. Level 55 to 99 is about 198,000 casts.'],
            ['Faster Magic XP', 'Bursting and barraging monsters is the fastest Magic training but costs a lot in runes. Enchanting bolts is the fastest without combat, at up to 325,000 XP an hour from level 49.'],
            ['Magic for profit', 'Charging orbs, tanning dragonhide, making planks and enchanting jewellery can all make money. Sort by Profit to see which pays today.']
        ]
    }
];
