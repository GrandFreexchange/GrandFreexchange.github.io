/* Price watch (/price-watch/): how item prices moved around a game update. Add an update here, run
   `node build-price-watch.js --series` once to fetch its price history, and the daily build keeps it
   going. `changed` says what the update did to the item, from Jagex's own notes. Keep the copy to
   what happened and when: a move after an update isn't proof the update caused it.

   date: the day it went live, or the day it was announced when upcoming is true.
   news: the title of the update's page on the OSRS Wiki, so the weekly market report can link here. */

module.exports = [
    {
        slug: 'tumekens-shadow-rework', name: 'Tumeken\'s Shadow Rework', date: '2026-11-20', upcoming: true,
        icon: 'Tumeken\'s shadow (uncharged)', window: 150,
        source: ['Gielinor Gazette, November 2026', 'https://secure.runescape.com/m=news/gielinor-gazette---november-2026?oldschool=1'],
        when: 'Full plans due in January or February 2027',
        lead: 'Jagex says its full plans for the Tumeken\'s shadow rework are coming in January or February 2027. This page tracks magic gear prices from the day that was announced.',
        about: [
            'In the November 2026 Gazette, Jagex said it would share its full plans for the shadow early in 2027. It described the rework as not "a strict buff or nerf". No numbers have been published, so nobody knows yet which setups gain or lose.',
            'The shadow multiplies the magic attack and damage bonuses on everything you wear. Any change to that could move the price of the gear people pair with it, which is why the robes, ring and gauntlets are here too.'
        ],
        groups: [
            ['The shadow and what you wear with it', [
                ['Tumeken\'s shadow (uncharged)', 'The staff being reworked'], ['Ancestral hat', 'Top magic damage robes'], ['Ancestral robe top', 'Top magic damage robes'],
                ['Ancestral robe bottom', 'Top magic damage robes'], ['Virtus robe top', 'The cheaper robes'], ['Magus ring', 'Top magic ring'], ['Confliction gauntlets', 'Top magic gloves']
            ]],
            ['Staves you might use instead', [
                ['Eye of Ayak (uncharged)', 'Second strongest powered staff'], ['Sanguinesti staff (uncharged)', 'Budget powered staff'],
                ['Zorya\'s tome (uncharged)', 'Two-handed tome from Raids 4'], ['Harmonised orb', 'Upgrades the Nightmare staff']
            ]]
        ],
        faq: [['When is the Tumeken\'s shadow rework?', 'There is no release date. In November 2026 Jagex said it would share its full plans in January or February 2027.']]
    },
    {
        slug: 'fractured-archive-loot-changes', name: 'Raids 4 Loot Changes', date: '2026-11-11', icon: 'Ascension crossbows',
        news: 'Quest Month: Week Two & TFA Changes',
        source: ['Quest Month: Week Two & TFA Changes', 'https://secure.runescape.com/m=news/quest-month-week-two--tfa-changes?oldschool=1'],
        lead: 'On 11 November 2026 Jagex changed how often The Fractured Archive gives a unique, mostly to make bigger groups worth running. Here is how the raid\'s items have traded since.',
        about: [
            'The base unique chance for solo and duo raids went from 1 in 14 to 1 in 16. Larger groups got fixed rates that improve with size, from 1 in 12.5 for three players to 1 in 7.5 for eight. A week later, duos moved again to 1 in 17 when their 10% boss Hitpoints increase was removed.',
            'The raid was three weeks old at this point, so its items were already falling as more of them entered the game. That makes it hard to say how much of any drop came from the new rates.'
        ],
        groups: [
            ['Drops from The Fractured Archive', [
                ['Obligator (uncharged)', 'Raid drop'], ['Horn of Bran', 'Raid drop, unlocks the Zeal prayer'], ['Ascension crossbows', 'Raid drop'],
                ['Zorya\'s tome (uncharged)', 'Raid drop'], ['Rondache', 'Raid drop']
            ]],
            ['Gear people bring to the raid', [
                ['Inquisitor\'s mace', 'Crush weapon'], ['Inquisitor\'s hauberk', 'Crush armour'], ['Tonalztics of Ralos (uncharged)', 'Special attack weapon'],
                ['Twisted bow', 'Ranged weapon'], ['Scythe of Vitur (uncharged)', 'Melee weapon']
            ]]
        ],
        faq: [['What are the Raids 4 drop rates now?', 'The base unique chance is 1 in 16 solo and 1 in 17 for duos. From three players up it improves with each player, from 1 in 12.5 for three to 1 in 7.5 for eight. Use the <a href="/calculators/dry#the-fractured-archive">dry calculator</a> to see what that means for your kill count.']]
    },
    {
        slug: 'fractured-archive-release', name: 'The Fractured Archive Release', date: '2026-10-20', icon: 'Obligator (uncharged)',
        news: 'The Fractured Archive - Out Today',
        source: ['The Fractured Archive: Out Today', 'https://secure.runescape.com/m=news/the-fractured-archive---out-today?oldschool=1'],
        lead: 'The Fractured Archive, the fourth raid, came out on 20 October 2026. Within a week it had moved the price of most top-end gear, in both directions.',
        about: [
            'The raid rewards crush damage and a good ranged switch, and the Wiki lists the Tonalztics of Ralos among its top special attack weapons there. In the first week that gear rose: Tonalztics, Masori and the Inquisitor\'s armour.',
            'New weapons arrived at the same time, and several older ones fell. The Inquisitor\'s mace and abyssal bludgeon are crush weapons that now compete with the Obligator, and Zorya\'s tome gave magic another option.'
        ],
        groups: [
            ['Gear that suits the raid', [
                ['Tonalztics of Ralos (uncharged)', 'Lowers Defence with its special attack'], ['Inquisitor\'s great helm', 'Crush armour'], ['Inquisitor\'s hauberk', 'Crush armour'],
                ['Masori body (f)', 'Ranged armour'], ['Masori chaps (f)', 'Ranged armour'], ['Zaryte crossbow', 'Ranged special attack weapon'], ['Armadyl crossbow', 'Ranged weapon'], ['Twisted bow', 'Ranged weapon']
            ]],
            ['Other top gear', [
                ['Inquisitor\'s mace', 'Crush weapon'], ['Abyssal bludgeon', 'Crush weapon'], ['Harmonised orb', 'Magic weapon upgrade'], ['Twinflame staff', 'Magic weapon'],
                ['Tumeken\'s shadow (uncharged)', 'Magic weapon'], ['Scythe of Vitur (uncharged)', 'Melee weapon'], ['Torva platebody', 'Melee armour'], ['Oathplate chest', 'Melee armour'],
                ['Elysian spirit shield', 'Defensive shield'], ['Lightbearer', 'Special attack ring']
            ]]
        ],
        fresh: ['Obligator (uncharged)', 'Horn of Bran', 'Ascension crossbows', 'Zorya\'s tome (uncharged)', 'Rondache'],
        faq: [['What should I bring to The Fractured Archive?', 'See our <a href="/gear/the-fractured-archive">Raids 4 gear setups</a> for 100m, 250m and 500m, at today\'s prices.']]
    },
    {
        slug: 'summer-sweep-up-gear-changes', name: 'Summer Sweep-Up Gear Changes', date: '2026-07-22', icon: 'Ghrazi rapier',
        news: 'Summer Sweep-Up Gear & PvM Changes',
        source: ['Summer Sweep-Up: Gear & PvM Changes', 'https://secure.runescape.com/m=news/summer-sweep-up-gear--pvm-changes?oldschool=1'],
        lead: 'The Summer Sweep-Up on 22 July 2026 buffed a long list of weapons and armour. Most of them were cheaper a week later, not dearer.',
        about: [
            'Jagex raised stats on the Ghrazi rapier, Blade of Saeldor, Soulreaper axe and Inquisitor\'s gear, improved the Sanguinesti staff and made the Gauntlet quicker to prepare for. Burning claws were the main nerf for bossing.',
            'Changes like these are announced weeks ahead, so people buy early and sell on the day. That is a common reason for a buffed item to fall after an update, and the numbers below fit that pattern.'
        ],
        groups: [
            ['Buffed', [
                ['Sanguinesti staff (uncharged)', 'Heals more often and hits harder'], ['Soulreaper axe', '+4 strength, stacks no longer drain Hitpoints'], ['Ghrazi rapier', '+6 stab accuracy, +4 strength'],
                ['Blade of Saeldor (inactive)', '+6 slash accuracy, +4 strength'], ['Pegasian boots', '+1 ranged strength'], ['Master wand', '+10% magic damage'],
                ['Inquisitor\'s great helm', '+2 strength, +2 crush accuracy'], ['Inquisitor\'s hauberk', '+4 crush accuracy, bigger crush bonus'], ['Inquisitor\'s plateskirt', 'Bigger crush bonus'],
                ['Inquisitor\'s mace', '+7 strength, +7 crush accuracy'], ['Tonalztics of Ralos (uncharged)', 'Stronger special attack'], ['Aquanite hopper', 'More accurate second hit']
            ]],
            ['Nerfed or easier to get', [
                ['Burning claws', 'Special attack costs 35% energy, up from 30%'], ['Belle\'s folly', 'Drop rate 1 in 75, was 1 in 256'],
                ['Enhanced crystal weapon seed', 'The Gauntlet is quicker to prepare for'], ['Eclipse atlatl', 'Slower in PvP without the full Eclipse set']
            ]]
        ],
        faq: [['Why did buffed items fall after the Summer Sweep-Up?', 'We can\'t prove a cause, but a common one is that buyers act on the announcement. By the day of the update they already own the item, and many sell.']]
    },
    {
        slug: 'blood-moon-rises', name: 'The Blood Moon Rises', date: '2026-06-30', icon: 'Crimson kisten',
        news: 'The Blood Moon Rises - Out Today!',
        source: ['The Blood Moon Rises: Out Today', 'https://secure.runescape.com/m=news/the-blood-moon-rises---out-today?oldschool=1'],
        lead: 'The Blood Moon Rises brought the Maggot King, a new best ranged necklace and better arrows on 30 June 2026. Zenyte jewellery and ordinary arrows both fell over the next month.',
        about: [
            'The Maggot King drops the Crimson kisten and the fang used to turn a Necklace of anguish into a Necklace of rupture. Bloodwood trees give sap that upgrades arrows into seeking arrows, and the new venators drop blood shards a little more often.',
            'Anguish, torture and the tormented bracelet all fell by similar amounts, so the new necklace isn\'t the only thing behind the drop in anguish.'
        ],
        groups: [
            ['Jewellery', [
                ['Necklace of anguish', 'Upgrades into the Necklace of rupture'], ['Amulet of torture', 'Also made from a zenyte'], ['Tormented bracelet', 'Also made from a zenyte']
            ]],
            ['Arrows and vampyre drops', [
                ['Dragon arrow', 'Can be upgraded to seeking arrows'], ['Amethyst arrow', 'Can be upgraded to seeking arrows'], ['Blood shard', 'New vampyres drop it more often']
            ]],
            ['Big weapons', [['Twisted bow', 'Uses arrows'], ['Ghrazi rapier', 'Stab weapon'], ['Scythe of Vitur (uncharged)', 'Melee weapon']]]
        ],
        fresh: ['Necklace of rupture', 'Crimson kisten', 'Seeking dragon arrow', 'Seeking amethyst arrow'],
        faq: [['Is the Necklace of rupture worth it?', 'See our <a href="/compare/necklace-of-rupture-vs-necklace-of-anguish">rupture vs anguish comparison</a> for the stats and today\'s price gap.']]
    }
];
