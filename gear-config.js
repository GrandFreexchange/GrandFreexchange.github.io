/* Budget gear setups (/gear/). Every setup uses items from that raid or boss's equipment tables on
   the OSRS Wiki, picked to fit its budget. Prices are filled in every day by build-gear.js.

   A setup is groups of [slot, item]. An item is a GE item, a name in PARTS (charged, assembled or
   upgraded from GE items) or a name in EARNED (can't be bought). [slot, item, quantity] for ammo. */

// What you buy on the GE for items that aren't traded as you wear them
const PARTS = {
    'Toxic blowpipe': { parts: [['Toxic blowpipe (empty)', 1]], note: 'plus scales and darts' },
    'Trident of the Swamp': { parts: [['Uncharged toxic trident', 1]], note: 'plus charges' },
    'Sanguinesti staff': { parts: [['Sanguinesti staff (uncharged)', 1]], note: 'plus blood runes' },
    'Eye of Ayak': { parts: [['Eye of Ayak (uncharged)', 1]], note: 'plus charges' },
    'Serpentine helm': { parts: [['Serpentine helm (uncharged)', 1]], note: 'plus scales' },
    'Bow of Faerdhinen': { parts: [['Enhanced crystal weapon seed', 1]], note: 'plus crystal shards' },
    'Blade of Saeldor': { parts: [['Blade of Saeldor (inactive)', 1]], note: 'plus crystal shards' },
    'Crystal helm': { parts: [['Crystal armour seed', 1]], note: 'plus crystal shards' },
    'Crystal legs': { parts: [['Crystal armour seed', 2]], note: 'plus crystal shards' },
    'Crystal body': { parts: [['Crystal armour seed', 3]], note: 'plus crystal shards' },
    'Ferocious gloves': { parts: [['Hydra leather', 1]], note: 'made from Hydra leather' },
    'Berserker ring (i)': { parts: [['Berserker ring', 1]], note: 'imbued with points' }
};

// Untradeable items: where they come from
const EARNED = {
    'Void ranger helm': 'Pest Control',
    'Void melee helm': 'Pest Control',
    'Elite void top': 'Pest Control, Western Provinces hard diary',
    'Elite void robe': 'Pest Control, Western Provinces hard diary',
    'Void knight gloves': 'Pest Control',
    'Fire cape': 'Fight Caves',
    'Ava\'s assembler': 'Dragon Slayer II',
    'Barrows gloves': 'Recipe for Disaster',
    'Dragon defender': 'Warriors\' Guild',
    'Imbued god cape': 'Mage Arena II',
    'Book of the Dead': 'A Kingdom Divided',
    'Salve amulet(ei)': 'Tarn\'s Lair, then imbued',
    'Slayer helmet (i)': 'Slayer points, then imbued',
    'Fighter torso': 'Barbarian Assault'
};

const BOLTS = ['Ammo', 'Ruby dragon bolts (e)', 300];
const CRYSTAL = [['Head', 'Crystal helm'], ['Body', 'Crystal body'], ['Legs', 'Crystal legs']];
const VOID_RANGED = [['Head', 'Void ranger helm'], ['Body', 'Elite void top'], ['Legs', 'Elite void robe'], ['Hands', 'Void knight gloves']];

const SETUPS = [
    {
        slug: 'the-fractured-archive', name: 'The Fractured Archive', short: 'Raids 4', icon: 'Obligator (uncharged)', wiki: 'The Fractured Archive/Strategies',
        kind: 'raid', related: ['/guides/fractured-archive-raid-4-items', 'Raids 4 item guide'],
        title: 'OSRS Raids 4 Gear: 100m, 250m and 500m Setups (Live Prices)',
        intro: 'The Fractured Archive asks for all three styles. Most melee damage there is crush, several bosses want ranged, and magic is mainly for elemental weaknesses. Spend on a crush weapon and a good ranged switch first.',
        tiers: [
            {
                budget: 100, why: 'Void does the work of two armour sets, so the gold goes into weapons and amulets. The bludgeon covers crush and the dragon crossbow with ruby bolts is the Wiki\'s budget ranged pick.',
                next: 'Replace the dragon crossbow with an Armadyl crossbow, then swap void for Bandos in melee.',
                groups: [
                    ['Ranged', [['Weapon', 'Dragon crossbow'], BOLTS, ['Off-hand', 'Twisted buckler'], ...VOID_RANGED, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Melee', [['Weapon', 'Abyssal bludgeon'], ['Head', 'Void melee helm'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Spec', 'Dragon warhammer']]],
                    ['Magic', [['Weapon', 'Twinflame staff'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]],
                    ['Boots and ring', [['Feet', 'Aranea boots'], ['Ring', 'Lightbearer']]]
                ]
            },
            {
                budget: 250, why: 'Bandos and a Rondache replace void in melee, an Armadyl crossbow takes over ranged, and the Crimson kisten is one of the Wiki\'s two top special attack weapons here because it hits so hard with crush.',
                next: 'The Inquisitor\'s mace is the big crush upgrade. Masori is the next ranged one.',
                groups: [
                    ['Ranged', [['Weapon', 'Armadyl crossbow'], BOLTS, ['Off-hand', 'Twisted buckler'], ['Head', 'Eclipse Moon helm'], ['Body', 'Eclipse Moon chestplate'], ['Legs', 'Eclipse Moon tassets'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler'], ['Hands', 'Barrows gloves']]],
                    ['Melee', [['Weapon', 'Abyssal bludgeon'], ['Head', 'Serpentine helm'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Spec', 'Crimson kisten']]],
                    ['Magic', [['Weapon', 'Twinflame staff'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet']]],
                    ['Boots and ring', [['Feet', 'Primordial boots'], ['Ring', 'Lightbearer']]]
                ]
            },
            {
                budget: 500, why: 'The Inquisitor\'s mace is a fast, strong crush weapon, and Masori gives the ranged switch real damage. Both are worth using at Nex too.',
                next: 'Ascension crossbows or a Scythe of Vitur come after this, and both are far past 100m on their own.',
                groups: [
                    ['Ranged', [['Weapon', 'Armadyl crossbow'], BOLTS, ['Off-hand', 'Twisted buckler'], ['Head', 'Masori mask'], ['Body', 'Masori body'], ['Legs', 'Masori chaps'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler'], ['Hands', 'Barrows gloves']]],
                    ['Melee', [['Weapon', 'Inquisitor\'s mace'], ['Off-hand', 'Rondache'], ['Head', 'Serpentine helm'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Spec', 'Crimson kisten']]],
                    ['Magic', [['Weapon', 'Twinflame staff'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]],
                    ['Boots and ring', [['Feet', 'Primordial boots'], ['Ring', 'Lightbearer']]]
                ]
            }
        ]
    },
    {
        slug: 'chambers-of-xeric', name: 'Chambers of Xeric', short: 'CoX', icon: 'Twisted bow', wiki: 'Chambers of Xeric/Strategies', kind: 'raid',
        intro: 'Chambers of Xeric needs all three styles, and the Great Olm is a dragon, so dragon hunter weapons are worth more here than their price suggests. A Defence-lowering special attack matters as much as armour.',
        tiers: [
            {
                budget: 100, why: 'Eclipse and Blood Moon armour cover two styles for a few million, which leaves room for both amulets and a Dragon warhammer for Tekton and Olm.',
                next: 'A Dragon hunter lance is the best next buy, because you hit Olm\'s melee hand with it every raid.',
                groups: [
                    ['Ranged', [['Weapon', 'Dragon crossbow'], BOLTS, ['Switch', 'Toxic blowpipe'], ['Head', 'Eclipse Moon helm'], ['Body', 'Eclipse Moon chestplate'], ['Legs', 'Eclipse Moon tassets'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Trident of the Swamp'], ['Off-hand', 'Mage\'s book'], ['Body', 'Ahrim\'s robetop'], ['Legs', 'Ahrim\'s robeskirt'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]],
                    ['Melee', [['Weapon', 'Dual macuahuitl'], ['Body', 'Blood Moon chestplate'], ['Legs', 'Blood Moon tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Spec', 'Dragon warhammer']]],
                    ['Gloves, boots and ring', [['Hands', 'Barrows gloves'], ['Feet', 'Aranea boots'], ['Ring', 'Lightbearer']]]
                ]
            },
            {
                budget: 250, why: 'The Bow of Faerdhinen with crystal armour handles every ranged room and uses no ammo. The Dragon hunter lance speeds up the slowest part of Olm.',
                next: 'Bandos and primordial boots for melee, then a Dragon hunter crossbow for Olm\'s head.',
                groups: [
                    ['Ranged', [['Weapon', 'Bow of Faerdhinen'], ['Switch', 'Toxic blowpipe'], ...CRYSTAL, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Trident of the Swamp'], ['Off-hand', 'Mage\'s book'], ['Body', 'Ahrim\'s robetop'], ['Legs', 'Ahrim\'s robeskirt'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]],
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Body', 'Blood Moon chestplate'], ['Legs', 'Blood Moon tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Spec', 'Dragon warhammer']]],
                    ['Gloves, boots and ring', [['Hands', 'Barrows gloves'], ['Feet', 'Aranea boots'], ['Ring', 'Lightbearer']]]
                ]
            },
            {
                budget: 500, why: 'The Elder maul\'s Defence drain beats the warhammer\'s, Virtus lifts every magic room, and the Dragon hunter crossbow takes over on Olm\'s head.',
                next: 'Save for a Twisted bow. Nothing between this setup and that changes the raid as much.',
                groups: [
                    ['Ranged', [['Weapon', 'Bow of Faerdhinen'], ['Olm', 'Dragon hunter crossbow'], BOLTS, ['Switch', 'Toxic blowpipe'], ...CRYSTAL, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Sanguinesti staff'], ['Off-hand', 'Elidinis\' ward'], ['Head', 'Virtus mask'], ['Body', 'Virtus robe top'], ['Legs', 'Virtus robe bottom'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet']]],
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Spec', 'Elder maul']]],
                    ['Boots and ring', [['Feet', 'Primordial boots'], ['Ring', 'Lightbearer']]]
                ]
            }
        ]
    },
    {
        slug: 'theatre-of-blood', name: 'Theatre of Blood', short: 'ToB', icon: 'Scythe of Vitur (uncharged)', wiki: 'Theatre of Blood/Strategies', kind: 'raid',
        intro: 'Theatre of Blood is mostly melee, with short ranged and magic phases at Nylocas and Verzik. A strong slash or stab weapon and a Defence-lowering special attack do more for your team than armour.',
        tiers: [
            {
                budget: 100, why: 'This is the Wiki\'s learner setup: elite void covers all three styles, so you carry fewer switches while you learn the rooms.',
                next: 'A Blade of Saeldor is a large step up, because you swing it in nearly every room.',
                groups: [
                    ['Melee', [['Weapon', 'Osmumten\'s fang'], ['Off-hand', 'Dragon defender'], ['Head', 'Void melee helm'], ['Body', 'Elite void top'], ['Legs', 'Elite void robe'], ['Hands', 'Void knight gloves'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Feet', 'Aranea boots'], ['Ring', 'Berserker ring (i)']]],
                    ['Special attacks', [['Spec', 'Bandos godsword'], ['Spec', 'Burning claws']]],
                    ['Ranged', [['Weapon', 'Toxic blowpipe'], ['Head', 'Void ranger helm'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Sanguinesti staff'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]]
                ]
            },
            {
                budget: 250, why: 'The Blade of Saeldor is among the Wiki\'s top weapons here, and Bandos with primordial boots gives you the strength bonus that void doesn\'t.',
                next: 'Dragon claws for your special attack, then an Ultor ring.',
                groups: [
                    ['Melee', [['Weapon', 'Blade of Saeldor'], ['Off-hand', 'Dragon defender'], ['Head', 'Serpentine helm'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Hands', 'Barrows gloves'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Feet', 'Primordial boots'], ['Ring', 'Bellator ring']]],
                    ['Special attacks', [['Spec', 'Bandos godsword'], ['Spec', 'Burning claws']]],
                    ['Ranged', [['Weapon', 'Toxic blowpipe'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Sanguinesti staff'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]]
                ]
            },
            {
                budget: 500, why: 'Ultor, rancour and Ferocious gloves stack melee strength without paying for Torva. Dragon claws end phases, and Virtus makes your magic at Verzik count.',
                next: 'The Scythe of Vitur is the goal: every boss here is large enough for its extra hits.',
                groups: [
                    ['Melee', [['Weapon', 'Blade of Saeldor'], ['Off-hand', 'Dragon defender'], ['Head', 'Serpentine helm'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Hands', 'Ferocious gloves'], ['Neck', 'Amulet of rancour'], ['Cape', 'Fire cape'], ['Feet', 'Primordial boots'], ['Ring', 'Ultor ring']]],
                    ['Special attacks', [['Spec', 'Bandos godsword'], ['Spec', 'Dragon claws']]],
                    ['Ranged', [['Weapon', 'Toxic blowpipe'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Sanguinesti staff'], ['Body', 'Virtus robe top'], ['Legs', 'Virtus robe bottom'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet']]]
                ]
            }
        ]
    },
    {
        slug: 'tombs-of-amascut', name: 'Tombs of Amascut', short: 'ToA', icon: 'Tumeken\'s shadow (uncharged)', wiki: 'Tombs of Amascut/Strategies', kind: 'raid',
        intro: 'Tombs of Amascut is the friendliest raid for a small budget, because you set the difficulty. Osmumten\'s fang is the best melee weapon in the raid and costs very little for what it does.',
        tiers: [
            {
                budget: 100, why: 'The fang, a blowpipe and a trident cover every room. Moons of Peril armour gives good stats for the price, and you can raise the raid level as you learn.',
                next: 'A Bow of Faerdhinen with crystal armour. It is the biggest upgrade for solo raids.',
                groups: [
                    ['Melee', [['Weapon', 'Osmumten\'s fang'], ['Off-hand', 'Dragon defender'], ['Body', 'Blood Moon chestplate'], ['Legs', 'Blood Moon tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Spec', 'Bandos godsword']]],
                    ['Ranged', [['Weapon', 'Dragon crossbow'], BOLTS, ['Switch', 'Toxic blowpipe'], ['Head', 'Eclipse Moon helm'], ['Body', 'Eclipse Moon chestplate'], ['Legs', 'Eclipse Moon tassets'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Trident of the Swamp'], ['Body', 'Ahrim\'s robetop'], ['Legs', 'Ahrim\'s robeskirt'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape']]],
                    ['Gloves, boots and ring', [['Hands', 'Barrows gloves'], ['Feet', 'Aranea boots'], ['Ring', 'Lightbearer']]]
                ]
            },
            {
                budget: 250, why: 'A Bow of Faerdhinen in crystal armour is a big ranged step and uses no ammo. The Eye of Ayak covers the magic rooms, so you can push the raid level without a Tumeken\'s shadow.',
                next: 'Virtus for magic damage, then Bandos.',
                groups: [
                    ['Ranged', [['Weapon', 'Bow of Faerdhinen'], ...CRYSTAL, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Melee', [['Weapon', 'Osmumten\'s fang'], ['Off-hand', 'Dragon defender'], ['Body', 'Blood Moon chestplate'], ['Legs', 'Blood Moon tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Spec', 'Bandos godsword']]],
                    ['Magic', [['Weapon', 'Eye of Ayak'], ['Body', 'Ahrim\'s robetop'], ['Legs', 'Ahrim\'s robeskirt'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet']]],
                    ['Gloves, boots and ring', [['Hands', 'Barrows gloves'], ['Feet', 'Aranea boots'], ['Ring', 'Lightbearer']]]
                ]
            },
            {
                budget: 500, why: 'Virtus, a Magus ring and the Eye of Ayak are the best magic you can build without a shadow at this budget. The Voidwaker\'s special attack always hits, which helps when you need to end a phase.',
                next: 'Tumeken\'s shadow. In this raid it beats every other upgrade you can buy.',
                groups: [
                    ['Ranged', [['Weapon', 'Bow of Faerdhinen'], ...CRYSTAL, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]],
                    ['Magic', [['Weapon', 'Eye of Ayak'], ['Off-hand', 'Elidinis\' ward'], ['Head', 'Virtus mask'], ['Body', 'Virtus robe top'], ['Legs', 'Virtus robe bottom'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet'], ['Ring', 'Magus ring']]],
                    ['Melee', [['Weapon', 'Osmumten\'s fang'], ['Off-hand', 'Dragon defender'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Feet', 'Primordial boots']]],
                    ['Special attacks and ring', [['Spec', 'Voidwaker'], ['Spec', 'Bandos godsword'], ['Ring', 'Lightbearer']]]
                ]
            }
        ]
    },
    {
        slug: 'vorkath', name: 'Vorkath', icon: 'Skeletal visage', wiki: 'Vorkath/Strategies', kind: 'boss',
        intro: 'Vorkath is undead and a dragon, so a Salve amulet and a dragon hunter weapon both boost your damage. That makes cheap setups unusually good here.',
        tiers: [
            {
                budget: 100, why: 'Ranged is the safer way to learn Vorkath. Void and the Dragon hunter crossbow are among the Wiki\'s top picks, and most of this setup is earned, not bought.',
                next: 'Move to melee with a Dragon hunter lance, which is faster once you know the fight.',
                groups: [
                    ['Ranged', [['Weapon', 'Dragon hunter crossbow'], BOLTS, ['Off-hand', 'Dragonfire ward'], ...VOID_RANGED, ['Neck', 'Salve amulet(ei)'], ['Cape', 'Ava\'s assembler'], ['Feet', 'Aranea boots'], ['Ring', 'Lightbearer'], ['Spec', 'Bandos godsword']]]
                ]
            },
            {
                budget: 250, why: 'The Dragon hunter lance with Bandos is the standard farming setup. An Ultor ring is its biggest single strength upgrade, and you will use it everywhere.',
                next: 'Torva, one piece at a time. Start with the platebody.',
                groups: [
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Head', 'Serpentine helm'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Neck', 'Salve amulet(ei)'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Feet', 'Primordial boots'], ['Ring', 'Ultor ring'], ['Spec', 'Burning claws']]]
                ]
            },
            {
                budget: 500, why: 'Torva body and legs add strength and Hitpoints, which means fewer trips as well as faster kills. Everything else is already close to the best you can use here.',
                next: 'The Torva full helm, then Avernic treads.',
                groups: [
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Head', 'Serpentine helm'], ['Body', 'Torva platebody'], ['Legs', 'Torva platelegs'], ['Neck', 'Salve amulet(ei)'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Feet', 'Primordial boots'], ['Ring', 'Ultor ring'], ['Spec', 'Voidwaker']]]
                ]
            }
        ]
    },
    {
        slug: 'zulrah', name: 'Zulrah', icon: 'Tanzanite fang', wiki: 'Zulrah/Strategies', kind: 'boss',
        intro: 'Zulrah takes magic and ranged, and any hit over 50 is cut down to between 45 and 50, so very expensive gear gains less here than elsewhere. Getting both styles to a solid level beats maxing one.',
        tiers: [
            {
                budget: 100, why: 'A Sanguinesti staff heals you through the fight and a blowpipe handles the magic phase. Both amulets are worth having because you use them at every other boss.',
                next: 'A Bow of Faerdhinen with crystal armour replaces the blowpipe and never needs darts.',
                groups: [
                    ['Magic', [['Weapon', 'Sanguinesti staff'], ['Off-hand', 'Mage\'s book'], ['Head', 'Serpentine helm'], ['Body', 'Ahrim\'s robetop'], ['Legs', 'Ahrim\'s robeskirt'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet'], ['Feet', 'Eternal boots'], ['Ring', 'Ring of recoil']]],
                    ['Ranged', [['Weapon', 'Toxic blowpipe'], ['Body', 'Hueycoatl hide body'], ['Legs', 'Hueycoatl hide chaps'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]]
                ]
            },
            {
                budget: 250, why: 'The Eye of Ayak is in the Wiki\'s top tier for Zulrah at a tiny part of a shadow\'s price. Virtus and a Bow of Faerdhinen round out both styles.',
                next: 'Ancestral for magic. Zulrah spends most of the fight weak to it.',
                groups: [
                    ['Magic', [['Weapon', 'Eye of Ayak'], ['Off-hand', 'Elidinis\' ward'], ['Body', 'Virtus robe top'], ['Legs', 'Virtus robe bottom'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Tormented bracelet'], ['Feet', 'Eternal boots'], ['Ring', 'Ring of recoil']]],
                    ['Ranged', [['Weapon', 'Bow of Faerdhinen'], ...CRYSTAL, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]]
                ]
            },
            {
                budget: 500, why: 'Ancestral and Confliction gauntlets raise magic accuracy and damage together. You will keep both for raids, so this is a good place to spend if Zulrah isn\'t your last stop.',
                next: 'A Necklace of rupture for the ranged phases.',
                groups: [
                    ['Magic', [['Weapon', 'Eye of Ayak'], ['Off-hand', 'Elidinis\' ward'], ['Head', 'Virtus mask'], ['Body', 'Ancestral robe top'], ['Legs', 'Ancestral robe bottom'], ['Neck', 'Occult necklace'], ['Cape', 'Imbued god cape'], ['Hands', 'Confliction gauntlets'], ['Feet', 'Eternal boots'], ['Ring', 'Magus ring']]],
                    ['Ranged', [['Weapon', 'Bow of Faerdhinen'], ...CRYSTAL, ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler']]]
                ]
            }
        ]
    },
    {
        slug: 'nex', name: 'Nex', icon: 'Nihil horn', wiki: 'Nex/Strategies', kind: 'boss',
        intro: 'Most teams range Nex, and she hits hard with magic, so you want ranged damage without giving up magic defence. Many groups ask for a minimum setup, usually an Armadyl crossbow with enchanted ruby bolts.',
        tiers: [
            {
                budget: 100, why: 'An Armadyl crossbow with ruby dragon bolts is the entry ticket for most groups. The Armadyl chainskirt gives ranged and magic defence in one slot.',
                next: 'Finish the Armadyl set, then look at Zaryte vambraces.',
                groups: [
                    ['Ranged', [['Weapon', 'Armadyl crossbow'], BOLTS, ['Off-hand', 'Twisted buckler'], ['Head', 'Karil\'s coif'], ['Body', 'Karil\'s leathertop'], ['Legs', 'Armadyl chainskirt'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler'], ['Hands', 'Barrows gloves'], ['Feet', 'Ancient d\'hide boots'], ['Ring', 'Lightbearer'], ['Spec', 'Toxic blowpipe']]]
                ]
            },
            {
                budget: 250, why: 'Full Armadyl is the Wiki\'s second choice behind fortified Masori, for well under half the price. The vambraces are its top gloves.',
                next: 'The Zaryte crossbow, for its special attack with ruby bolts.',
                groups: [
                    ['Ranged', [['Weapon', 'Armadyl crossbow'], BOLTS, ['Off-hand', 'Twisted buckler'], ['Head', 'Armadyl helmet'], ['Body', 'Armadyl chestplate'], ['Legs', 'Armadyl chainskirt'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler'], ['Hands', 'Zaryte vambraces'], ['Feet', 'Ancient d\'hide boots'], ['Ring', 'Lightbearer'], ['Spec', 'Toxic blowpipe']]]
                ]
            },
            {
                budget: 500, why: 'The Zaryte crossbow is one of the two best weapons at Nex, and a Lightbearer lets you use its special attack, which triggers your bolt effect whenever it hits, twice as often.',
                next: 'Zaryte vambraces, then fortified Masori.',
                groups: [
                    ['Ranged', [['Weapon', 'Zaryte crossbow'], BOLTS, ['Off-hand', 'Twisted buckler'], ['Head', 'Armadyl helmet'], ['Body', 'Armadyl chestplate'], ['Legs', 'Armadyl chainskirt'], ['Neck', 'Necklace of anguish'], ['Cape', 'Ava\'s assembler'], ['Hands', 'Barrows gloves'], ['Feet', 'Pegasian boots'], ['Ring', 'Lightbearer']]]
                ]
            }
        ]
    },
    {
        slug: 'alchemical-hydra', name: 'Alchemical Hydra', icon: 'Hydra\'s claw', wiki: 'Alchemical Hydra/Strategies', kind: 'boss',
        intro: 'You can only fight the Alchemical Hydra on a Slayer task, so the Slayer helmet is always on. It is a dragon as well, which makes the Dragon hunter lance the best value weapon by a distance.',
        tiers: [
            {
                budget: 100, why: 'Half the budget is the Dragon hunter lance, and it is worth it. Blood Moon body and legs give the same strength bonus as Bandos for about a third of the price.',
                next: 'Primordial boots and Ferocious gloves, which the Hydra drops the leather for.',
                groups: [
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Head', 'Slayer helmet (i)'], ['Body', 'Blood Moon chestplate'], ['Legs', 'Blood Moon tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Hands', 'Barrows gloves'], ['Feet', 'Aranea boots'], ['Ring', 'Lightbearer'], ['Spec', 'Bandos godsword']]]
                ]
            },
            {
                budget: 250, why: 'Every slot gets a real strength upgrade, led by the Ultor ring. The Bandos godsword lowers Defence early in each phase.',
                next: 'Swap the torture for an Amulet of rancour.',
                groups: [
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Head', 'Slayer helmet (i)'], ['Body', 'Bandos chestplate'], ['Legs', 'Bandos tassets'], ['Neck', 'Amulet of torture'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Feet', 'Primordial boots'], ['Ring', 'Ultor ring'], ['Spec', 'Bandos godsword']]]
                ]
            },
            {
                budget: 500, why: 'Oathplate sits beside Torva in the Wiki\'s top tier here for much less gold, and rancour is its top amulet.',
                next: 'A Scythe of Vitur, if you plan to raid as well. For Hydra alone, stop here.',
                groups: [
                    ['Melee', [['Weapon', 'Dragon hunter lance'], ['Off-hand', 'Dragon defender'], ['Head', 'Slayer helmet (i)'], ['Body', 'Oathplate chest'], ['Legs', 'Oathplate legs'], ['Neck', 'Amulet of rancour'], ['Cape', 'Fire cape'], ['Hands', 'Ferocious gloves'], ['Feet', 'Primordial boots'], ['Ring', 'Ultor ring'], ['Spec', 'Elder maul']]]
                ]
            }
        ]
    }
];

module.exports = { SETUPS, PARTS, EARNED };
