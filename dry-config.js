/* Drops for the dry calculator (/calculators/dry). Drop rates come from data/boss-loot/<slug>.json
   (the OSRS Wiki drop tables the boss pages use); this file says which drops count, and covers the
   raids, whose chances depend on team size or points.

   { slug, drops: [names] } takes each drop's rate from the boss's Wiki drop table, or with `method`
   from that Wiki money making guide's loot per run.
   choice: a dropdown that scales every rate: [label, multiplier]. */

// Raid uniques: chance of any unique, times the item's weight
const weighted = (any, total, items) => items.map(([name, weight]) => ({ name, p: any * weight / total }));

const COX_POINTS = 867600;     // points for a 100% unique chance (1% per 8,676)
const COX_DEFAULT = 30000;

module.exports.DRY_BOSSES = [
    // ---------- Raids ----------
    {
        slug: 'the-fractured-archive', name: 'The Fractured Archive (Raids 4)', group: 'Raids', unit: 'raid',
        drops: weighted(1, 15, [['Obligator (uncharged)', 1], ['Ascension crossbows', 2], ['Horn of Bran', 3], ['Zorya\'s tome (uncharged)', 4], ['Rondache', 5]]),
        any: 'Any unique',
        // The Wiki's chance of a team unique by team size, split evenly between the players
        choice: {
            label: 'Team size',
            options: [17, 17, 12.5, 10.5, 9.5, 8.5, 8, 7.5].map((rate, i) => [i ? `${i + 1} players` : 'Solo', 1 / rate / (i + 1)])
        },
        note: 'Your own chance per raid with no deaths and an equal share of the contribution.'
    },
    {
        slug: 'chambers-of-xeric', name: 'Chambers of Xeric', group: 'Raids', unit: 'raid',
        drops: weighted(COX_DEFAULT / COX_POINTS, 60, [['Twisted bow', 2], ['Kodai insignia', 2], ['Elder maul', 2], ['Dragon claws', 3], ['Ancestral hat', 4], ['Ancestral robe top', 4], ['Ancestral robe bottom', 4], ['Dinh\'s bulwark', 3], ['Dragon hunter crossbow', 4], ['Twisted buckler', 4], ['Dexterous prayer scroll', 14], ['Arcane prayer scroll', 14]]),
        any: 'Any unique',
        choice: {
            label: 'Your points per raid',
            options: [20000, 25000, 30000, 35000, 40000, 50000].map(points => [points.toLocaleString('en-US'), points / COX_DEFAULT]),
            selected: 2
        },
        note: 'Normal mode, where every 8,676 points is a 1% chance of a unique.'
    },
    {
        slug: 'theatre-of-blood', name: 'Theatre of Blood', group: 'Raids', unit: 'raid',
        drops: weighted(1 / 9.1, 19, [['Scythe of Vitur (uncharged)', 1], ['Ghrazi rapier', 2], ['Sanguinesti staff (uncharged)', 2], ['Justiciar faceguard', 2], ['Justiciar chestguard', 2], ['Justiciar legguards', 2], ['Avernic defender hilt', 8]]),
        any: 'Any unique',
        choice: { label: 'Team size', options: [1, 2, 3, 4, 5].map(n => [n === 1 ? 'Solo' : `${n} players`, 1 / n]), selected: 3 },
        note: 'Normal mode with no deaths: 1 in 9.1 raids has a unique, shared between the team.'
    },
    {
        slug: 'tombs-of-amascut', name: 'Tombs of Amascut (solo 450)', group: 'Raids', unit: 'raid', method: 0,
        drops: ['Tumeken\'s shadow (uncharged)', 'Masori body', 'Masori chaps', 'Masori mask', 'Elidinis\' ward', 'Osmumten\'s fang', 'Lightbearer'],
        any: 'Any unique',
        note: 'Solo at raid level 450 with no deaths. Lower raid levels and deaths cut the chance.'
    },
    {
        slug: 'tombs-of-amascut-545', data: 'tombs-of-amascut', name: 'Tombs of Amascut (solo 545)', group: 'Raids', unit: 'raid', method: 1,
        drops: ['Tumeken\'s shadow (uncharged)', 'Masori body', 'Masori chaps', 'Masori mask', 'Elidinis\' ward', 'Osmumten\'s fang', 'Lightbearer'],
        any: 'Any unique',
        note: 'Solo at raid level 545 with no deaths.'
    },
    {
        slug: 'fortis-colosseum', name: 'Fortis Colosseum', group: 'Raids', unit: 'run', method: 0,
        drops: ['Tonalztics of Ralos (uncharged)', 'Sunfire fanatic helm', 'Sunfire fanatic cuirass', 'Sunfire fanatic chausses'],
        note: 'Per full run of all 12 waves, as in the Wiki guide.'
    },
    {
        slug: 'corrupted-gauntlet', name: 'Corrupted Gauntlet', group: 'Raids', unit: 'run', method: 0,
        drops: ['Enhanced crystal weapon seed', 'Crystal armour seed', 'Crystal weapon seed'],
        extra: [{ name: 'Youngllef', p: 1 / 800 }]
    },
    // ---------- Bosses ----------
    { slug: 'vorkath', drops: ['Skeletal visage', 'Draconic visage', 'Vorki'] },
    { slug: 'zulrah', drops: ['Tanzanite fang', 'Magic fang', 'Serpentine visage', 'Uncut onyx', 'Tanzanite mutagen', 'Magma mutagen', 'Pet Snakeling'] },
    {
        slug: 'nex', drops: ['Torva full helm (damaged)', 'Torva platebody (damaged)', 'Torva platelegs (damaged)', 'Nihil horn', 'Zaryte vambraces', 'Ancient hilt', 'Nexling'],
        choice: { label: 'Team size', options: [1, 2, 3, 4, 5, 6, 8, 10, 20, 40].map(n => [n === 1 ? 'Solo' : `${n} players`, 1 / n]), selected: 4 },
        note: 'Your share of the team\'s chance with an equal contribution.'
    },
    { slug: 'phosanis-nightmare', drops: ['Inquisitor\'s mace', 'Inquisitor\'s great helm', 'Inquisitor\'s hauberk', 'Inquisitor\'s plateskirt', 'Nightmare staff', 'Harmonised orb', 'Eldritch orb', 'Volatile orb', 'Little Nightmare'] },
    { slug: 'yama', drops: ['Oathplate helm', 'Oathplate chest', 'Oathplate legs', 'Soulflame horn', 'Yami'] },
    { slug: 'doom-of-mokhaiotl', drops: ['Avernic treads', 'Eye of Ayak (uncharged)', 'Mokhaiotl cloth', 'Dom'] },
    { slug: 'maggot-king', drops: ['Elder venator fang', 'Crimson kisten', 'Maggot marquess'] },
    { slug: 'vardorvis', drops: ['Ultor vestige', 'Executioner\'s axe head', 'Virtus mask', 'Virtus robe top', 'Virtus robe bottom', 'Butch'] },
    { slug: 'duke-sucellus', drops: ['Magus vestige', 'Eye of the Duke', 'Virtus mask', 'Virtus robe top', 'Virtus robe bottom', 'Baron'] },
    { slug: 'the-leviathan', drops: ['Venator vestige', 'Leviathan\'s lure', 'Virtus mask', 'Virtus robe top', 'Virtus robe bottom', 'Lil\'viathan'] },
    { slug: 'the-whisperer', drops: ['Bellator vestige', 'Siren\'s staff', 'Virtus mask', 'Virtus robe top', 'Virtus robe bottom', 'Wisp'] },
    { slug: 'araxxor', drops: ['Araxyte fang', 'Noxious pommel', 'Noxious point', 'Noxious blade', 'Nid'] },
    { slug: 'alchemical-hydra', drops: ['Hydra\'s claw', 'Hydra leather', 'Hydra\'s eye', 'Hydra\'s fang', 'Hydra\'s heart', 'Ikkle Hydra'] },
    { slug: 'cerberus', drops: ['Primordial crystal', 'Pegasian crystal', 'Eternal crystal', 'Smouldering stone', 'Hellpuppy'] },
    { slug: 'abyssal-sire', drops: ['Unsired'] },
    { slug: 'kraken', drops: ['Kraken tentacle', 'Trident of the Seas (full)', 'Pet Kraken'] },
    { slug: 'thermonuclear-smoke-devil', drops: ['Occult necklace', 'Smoke battlestaff', 'Pet Smoke Devil'] },
    { slug: 'grotesque-guardians', drops: ['Granite hammer', 'Black tourmaline core', 'Noon'] },
    { slug: 'general-graardor', drops: ['Bandos chestplate', 'Bandos tassets', 'Bandos boots', 'Bandos hilt', 'Pet General Graardor'] },
    { slug: 'kree-arra', drops: ['Armadyl helmet', 'Armadyl chestplate', 'Armadyl chainskirt', 'Armadyl hilt', 'Pet Kree\'arra'] },
    { slug: 'commander-zilyana', drops: ['Armadyl crossbow', 'Saradomin hilt', 'Saradomin sword', 'Pet Zilyana'] },
    { slug: 'kril-tsutsaroth', drops: ['Staff of the Dead', 'Zamorakian spear', 'Zamorak hilt', 'Pet K\'ril Tsutsaroth'] },
    { slug: 'corporeal-beast', drops: ['Elysian sigil', 'Arcane sigil', 'Spectral sigil', 'Holy elixir', 'Pet dark core'], note: 'Per kill for whoever gets the loot. In a team, divide your kill count by the team size.' },
    { slug: 'phantom-muspah', drops: ['Venator shard', 'Ancient icon', 'Muphin'] },
    { slug: 'dagannoth-kings', name: 'Dagannoth Rex', drops: ['Berserker ring', 'Warrior ring', 'Dragon axe', 'Pet Dagannoth Rex'] },
    { slug: 'hueycoatl', drops: ['Dragon hunter wand', 'Tome of Earth (empty)', 'Huberte'] },
    { slug: 'callisto', drops: ['Voidwaker hilt', 'Dragon pickaxe', 'Callisto cub'] },
    { slug: 'venenatis', drops: ['Voidwaker gem', 'Dragon pickaxe', 'Venenatis spiderling'] },
    { slug: 'vetion', drops: ['Voidwaker blade', 'Ring of the gods', 'Dragon pickaxe', 'Vet\'ion Jr.'] },
    { slug: 'kalphite-queen', drops: ['Dragon pickaxe', 'Kalphite Princess'] },
    { slug: 'king-black-dragon', drops: ['Dragon pickaxe', 'Draconic visage', 'Prince Black Dragon'] },
    { slug: 'giant-mole', drops: ['Baby Mole'] },
    { slug: 'sarachnis', drops: ['Sarachnis cudgel', 'Sraracha'] }
];

// The DT2 vestiges take three hits of an invisible roll that is three times as common as the
// listed rate, so going very dry is rarer than the listed rate suggests
module.exports.THREE_HIT_DROPS = new Set(['Ultor vestige', 'Magus vestige', 'Venator vestige', 'Bellator vestige']);

// Untradeable drops, valued as a share of the item they make, less the tradeable parts it needs
module.exports.MAKES = {
    'Ultor vestige': ['Ultor ring', 1, [['Berserker ring', 1], ['Chromium ingot', 3], ['Blood rune', 500]]],
    'Magus vestige': ['Magus ring', 1, [['Seers ring', 1], ['Chromium ingot', 3], ['Blood rune', 500]]],
    'Venator vestige': ['Venator ring', 1, [['Archers ring', 1], ['Chromium ingot', 3], ['Blood rune', 500]]],
    'Bellator vestige': ['Bellator ring', 1, [['Warrior ring', 1], ['Chromium ingot', 3], ['Blood rune', 500]]],
    'Executioner\'s axe head': ['Soulreaper axe', 4, [['Blood rune', 2000]]],
    'Eye of the Duke': ['Soulreaper axe', 4, [['Blood rune', 2000]]],
    'Leviathan\'s lure': ['Soulreaper axe', 4, [['Blood rune', 2000]]],
    'Siren\'s staff': ['Soulreaper axe', 4, [['Blood rune', 2000]]],
    'Araxyte fang': ['Amulet of rancour', 1, [['Amulet of torture', 1]]],
    'Elder venator fang': ['Necklace of rupture', 1, [['Necklace of anguish', 1]]],
    'Mokhaiotl cloth': ['Confliction gauntlets', 1, [['Tormented bracelet', 1]]],
    'Noxious pommel': ['Noxious halberd', 3, []],
    'Noxious point': ['Noxious halberd', 3, []],
    'Noxious blade': ['Noxious halberd', 3, []],
    'Hydra\'s eye': ['Brimstone ring', 3, []],
    'Hydra\'s fang': ['Brimstone ring', 3, []],
    'Hydra\'s heart': ['Brimstone ring', 3, []]
};
