/* Bosses and raids on the /bosses/ pages. Each one:
   - slug: its URL, /bosses/<slug>
   - name: shown on the page
   - kind: 'boss' (default) or 'raid' (changes "kill" to "raid" or "run" in the copy)
   - unit: what one completion is called: 'kill' (default), 'raid' or 'run'
   - page: its OSRS Wiki page, for combat level and drops you can't sell (optional)
   - from: extra "Dropped from" variants of that page to read drops from (optional)
   - methods: OSRS Wiki money making guides, [label, guide page without the
     "Money making guide/" prefix]. The first is the default. Supplies, loot and kills per hour
     come from these guides.
   - intro: our own short write-up
   Run `node build-boss-loot.js --drops` after changing this file. */

module.exports = [
    {
        slug: 'vorkath', name: 'Vorkath', page: 'Vorkath', from: ['Vorkath#Post-quest'],
        methods: [
            ['Dragon hunter lance', 'Killing Vorkath (Dragon hunter lance)'],
            ['Dragon hunter crossbow', 'Killing Vorkath (Dragon hunter crossbow)'],
            ['Toxic blowpipe', 'Killing Vorkath (Toxic blowpipe)']
        ],
        intro: 'Vorkath is the undead dragon you unlock by finishing Dragon Slayer II. Its loot is steady rather than lucky: every kill drops superior dragon bones and blue dragonhide, plus two rolls on a big table of runes, dragonhide, bolt tips, ores and dragon equipment. That steady loot is why it is one of the most popular money makers in the game.'
    },
    {
        slug: 'zulrah', name: 'Zulrah', page: 'Zulrah',
        methods: [
            ['Standard', 'Killing Zulrah'],
            ['Max efficiency', 'Killing Zulrah (max efficiency)']
        ],
        intro: 'Zulrah is the snake boss of Zul-Andra that switches between ranged, magic and melee forms in set rotations. Every kill drops 100 to 299 Zulrah\'s scales and two rolls on its main table, which holds the tanzanite fang, magic fang, serpentine visage and uncut onyx.'
    },
    {
        slug: 'alchemical-hydra', name: 'Alchemical Hydra', page: 'Alchemical Hydra',
        methods: [['Standard', 'Killing the Alchemical Hydra']],
        intro: 'The Alchemical Hydra is a four-phase Slayer boss in the Karuulm Slayer Dungeon, and you can only fight it on a hydra task. Alongside a solid common table, it drops the hydra\'s claw, hydra leather, hydra tail and the three brimstone ring pieces.'
    },
    {
        slug: 'cerberus', name: 'Cerberus', page: 'Cerberus',
        methods: [['Standard', 'Killing Cerberus']],
        intro: 'Cerberus is the hellhound Slayer boss under Taverley Dungeon, fought on a hellhound task. Kills are quick, and its value comes mostly from three crystals that upgrade boots: primordial, pegasian and eternal.'
    },
    {
        slug: 'phantom-muspah', name: 'Phantom Muspah', page: 'Phantom Muspah',
        methods: [['Twisted bow', 'Killing Phantom Muspah (Twisted bow)']],
        intro: 'The Phantom Muspah is the boss you meet in Secrets of the North and can fight again once the quest is done. Its loot mixes a steady stream of supplies and ancient essence with the rare venator shard, which makes the venator bow.'
    },
    {
        slug: 'vardorvis', name: 'Vardorvis', page: 'Vardorvis', from: ['Vardorvis#Normal'],
        methods: [['Normal kills', 'Killing Vardorvis']],
        intro: 'Vardorvis is the melee boss of Desert Treasure II. Like the other three DT2 bosses, each kill drops resources such as ores, gems and runes, and it has its own uniques: the ultor vestige, the executioner\'s axe head, chromium ingots and Virtus robes. The vestige and axe head can\'t be sold as they drop, so they are valued as the Ultor ring and Soulreaper axe you would make from them.'
    },
    {
        slug: 'duke-sucellus', name: 'Duke Sucellus', page: 'Duke Sucellus', from: ['Duke Sucellus#Normal'],
        methods: [['Normal kills', 'Killing Duke Sucellus']],
        intro: 'Duke Sucellus is the Desert Treasure II boss you fight with melee while dodging his gaze and the falling debris. His uniques are the magus vestige, the eye of the duke, chromium ingots and Virtus robes. The vestige and eye can\'t be sold as they drop, so they are valued as the finished items you would make from them.'
    },
    {
        slug: 'the-leviathan', name: 'The Leviathan', page: 'The Leviathan', from: ['The Leviathan#Normal'],
        methods: [['Normal kills', 'Killing The Leviathan']],
        intro: 'The Leviathan is the Desert Treasure II boss usually fought with ranged. Its uniques are the venator vestige, the leviathan\'s lure, chromium ingots and Virtus robes. The vestige and lure can\'t be sold as they drop, so they are valued as the finished items you would make from them.'
    },
    {
        slug: 'the-whisperer', name: 'The Whisperer', page: 'The Whisperer', from: ['The Whisperer#Normal'],
        methods: [['Normal kills', 'Killing The Whisperer']],
        intro: 'The Whisperer is the Desert Treasure II boss fought with magic, switching between the real world and the shadow realm. Its uniques are the bellator vestige, the siren\'s staff, chromium ingots and Virtus robes. The vestige and staff can\'t be sold as they drop, so they are valued as the finished items you would make from them.'
    },
    {
        slug: 'general-graardor', name: 'General Graardor', page: 'General Graardor',
        methods: [['Standard', 'Killing General Graardor']],
        intro: 'General Graardor leads the Bandos room of the God Wars Dungeon. You need 40 kills of Bandos followers to enter. His best-known drops are the Bandos chestplate, tassets and boots, the Bandos hilt and godsword shards.'
    },
    {
        slug: 'commander-zilyana', name: 'Commander Zilyana', page: 'Commander Zilyana',
        methods: [['Standard', 'Killing Commander Zilyana']],
        intro: 'Commander Zilyana leads the Saradomin room of the God Wars Dungeon, entered after 40 Saradomin follower kills. Her uniques include the Armadyl crossbow, Saradomin sword, Saradomin\'s light, the Saradomin hilt and godsword shards.'
    },
    {
        slug: 'kree-arra', name: 'Kree\'arra', page: 'Kree\'arra',
        methods: [['Standard', 'Killing Kree\'arra']],
        intro: 'Kree\'arra leads the Armadyl room of the God Wars Dungeon and can only be hit with ranged or magic. You need 40 Armadyl follower kills to enter. Its uniques are the Armadyl helmet, chestplate and chainskirt, the Armadyl hilt and godsword shards.'
    },
    {
        slug: 'kril-tsutsaroth', name: 'K\'ril Tsutsaroth', page: 'K\'ril Tsutsaroth',
        methods: [['Standard', 'Killing K\'ril Tsutsaroth']],
        intro: 'K\'ril Tsutsaroth leads the Zamorak room of the God Wars Dungeon, entered after 40 Zamorak follower kills. Its uniques include the staff of the dead, the Zamorakian spear, the steam battlestaff, the Zamorak hilt and godsword shards.'
    },
    {
        slug: 'nex', name: 'Nex', page: 'Nex',
        methods: [['Duo', 'Killing Nex (Duo)'], ['Team', 'Killing Nex (Team)']],
        intro: 'Nex is the Zarosian general held in the Ancient Prison of the God Wars Dungeon, behind the frozen door. She is usually fought in a duo or a team. Her uniques are the Torva armour (dropped damaged), the Nihil horn, Zaryte vambraces and the Ancient hilt.'
    },
    {
        slug: 'chambers-of-xeric', name: 'Chambers of Xeric', kind: 'raid', unit: 'raid',
        methods: [['Normal mode', 'Chambers of Xeric (Normal Mode)'], ['Challenge mode', 'Chambers of Xeric (Challenge Mode)']],
        intro: 'The Chambers of Xeric is Old School\'s first raid, on Mount Quidamortem. Loot is based on points: the more points your team earns, the better the chance of a purple such as the Twisted bow, Dragon hunter crossbow, Ancestral robes, Elder maul or a prayer scroll. Everyone else gets common loot.'
    },
    {
        slug: 'theatre-of-blood', name: 'Theatre of Blood', kind: 'raid', unit: 'raid',
        methods: [['Trio', 'Theatre of Blood']],
        intro: 'The Theatre of Blood is the raid in Ver Sinhaza, Morytania. Its uniques are the Scythe of Vitur, Ghrazi rapier, Sanguinesti staff, Justiciar armour and the Avernic defender hilt. These figures follow the Wiki guide\'s trio team.'
    },
    {
        slug: 'tombs-of-amascut', name: 'Tombs of Amascut', kind: 'raid', unit: 'raid',
        methods: [
            ['Solo 450', 'Tombs of Amascut (solo 450 raid level)'],
            ['Solo 545', 'Tombs of Amascut (solo 545 raid level)'],
            ['Expert', 'Tombs of Amascut (Expert)']
        ],
        intro: 'The Tombs of Amascut is the raid in the Kharidian Desert, unlocked by Beneath Cursed Sands. You choose the raid level with invocations: higher levels are harder and raise the chance of uniques such as Tumeken\'s shadow, Masori armour and Osmumten\'s fang.'
    },
    {
        slug: 'doom-of-mokhaiotl', name: 'Doom of Mokhaiotl', page: 'Doom of Mokhaiotl',
        methods: [['Delve 1 to 8', 'Killing the Doom of Mokhaiotl (Delve 1-8)'], ['Delve 1 to 16', 'Killing the Doom of Mokhaiotl (Delve 1-16)']],
        intro: 'The Doom of Mokhaiotl is the delve boss unlocked by The Final Dawn. Each deeper level is harder and has a better chance of its uniques: the Avernic treads, the Eye of Ayak and Mokhaiotl cloth. The two methods compare stopping at level 8 with pushing on to level 16.'
    },
    {
        slug: 'yama', name: 'Yama', page: 'Yama', from: ['Yama#Normal'],
        methods: [
            ['Solo', 'Killing Yama (solo)'],
            ['Oathplate contract', 'Killing Yama (Contract of Oathplate Acquisition)'],
            ['Shard contract, duo', 'Killing Yama (Contract of Shard Acquisition, duo)'],
            ['Catalyst contract, duo', 'Killing Yama (Contract of Catalyst Acquisition, duo)']
        ],
        intro: 'Yama is the demon boss unlocked by A Kingdom Divided. Its uniques include the Oathplate armour and the Soulflame horn. Besides normal kills, contracts target a particular reward, and the methods below cover solo kills and the contracts the Wiki has guides for.'
    },
    {
        slug: 'phosanis-nightmare', name: 'Phosani\'s Nightmare', page: 'Phosani\'s Nightmare',
        methods: [['Solo', 'Killing Phosani\'s Nightmare']],
        intro: 'Phosani\'s Nightmare is the harder, solo version of The Nightmare, fought in the Sisterhood Sanctuary under Slepe. Its uniques are the Inquisitor\'s armour and mace, the Nightmare staff and the three orbs that upgrade it: eldritch, harmonised and volatile.'
    },
    {
        slug: 'the-nightmare', name: 'The Nightmare', page: 'The Nightmare',
        methods: [['Group', 'Killing The Nightmare']],
        intro: 'The Nightmare is the group boss of the Sisterhood Sanctuary under Slepe. It shares Phosani\'s uniques: the Inquisitor\'s armour and mace, the Nightmare staff and its three orbs. These figures follow the Wiki guide\'s group setup.'
    },
    {
        slug: 'araxxor', name: 'Araxxor', page: 'Araxxor',
        methods: [['Standard', 'Killing Araxxor']],
        intro: 'Araxxor is the araxyte boss in Morytania\'s spider cave. Its uniques are the three Noxious halberd pieces and the Araxyte fang. They can\'t be sold as they drop, so the Wiki values them by what you can make or sell them for.'
    },
    {
        slug: 'corporeal-beast', name: 'Corporeal Beast', page: 'Corporeal Beast',
        methods: [['Standard', 'Killing the Corporeal Beast']],
        intro: 'The Corporeal Beast is a tough spirit boss whose value comes almost all from three sigils: elysian, arcane and spectral. Most kills drop only commons, so it is a long-term grind for the sigils.'
    },
    {
        slug: 'fortis-colosseum', name: 'Fortis Colosseum', kind: 'raid', unit: 'run',
        methods: [['Wave 12', 'Completing the Fortis Colosseum (Wave 12)']],
        intro: 'The Fortis Colosseum in Varlamore is a solo wave challenge unlocked by Children of the Sun. You can leave with your rewards after a wave or keep going for better ones. These figures follow a full run to wave 12, where the Tonalztics of Ralos and Dizana\'s quiver come from.'
    },
    {
        slug: 'corrupted-gauntlet', name: 'Corrupted Gauntlet', kind: 'raid', unit: 'run',
        methods: [['Corrupted', 'Completing The Corrupted Gauntlet'], ['Normal', 'Completing The Gauntlet']],
        intro: 'The Gauntlet is a solo challenge in Prifddinas, unlocked by Song of the Elves. You gather and make your own gear inside, then fight the Crystalline Hunllef, or the Corrupted Hunllef in the harder version. Its main rewards are the enhanced crystal weapon seed, crystal armour seeds and crystal shards.'
    },
    {
        slug: 'maggot-king', name: 'Maggot King', page: 'Maggot King',
        methods: [['Standard', 'Killing the Maggot King'], ['Ranged', 'Killing the Maggot King (Ranged)']],
        intro: 'The Maggot King is fought in the Vampyrium, reached after Blood Moon Rises. Its best drops are the elder venator fang and the crimson kisten.'
    },
    {
        slug: 'venenatis', name: 'Venenatis', page: 'Venenatis',
        methods: [['Standard', 'Killing Venenatis']],
        intro: 'Venenatis is the spider boss of the Wilderness, where other players can attack you. Its uniques include the Voidwaker gem, the Fangs of Venenatis and the Treasonous ring. Spindel is its smaller, singles version.'
    },
    {
        slug: 'spindel', name: 'Spindel', page: 'Spindel',
        methods: [['Standard', 'Killing Spindel']],
        intro: 'Spindel is the smaller, single-combat version of Venenatis in the Wilderness. It shares Venenatis\'s uniques, including the Voidwaker gem, Fangs of Venenatis and Treasonous ring, at lower rates but with faster kills.'
    },
    {
        slug: 'vetion', name: 'Vet\'ion', page: 'Vet\'ion',
        methods: [['Standard', 'Killing Vet\'ion']],
        intro: 'Vet\'ion is the skeletal Wilderness boss, where other players can attack you. Its uniques include the Voidwaker blade, the Skull of Vet\'ion and the Ring of the gods. Calvar\'ion is its smaller, singles version.'
    },
    {
        slug: 'calvarion', name: 'Calvar\'ion', page: 'Calvar\'ion',
        methods: [['Standard', 'Killing Calvar\'ion']],
        intro: 'Calvar\'ion is the smaller, single-combat version of Vet\'ion in the Wilderness. It shares Vet\'ion\'s uniques, including the Voidwaker blade, Skull of Vet\'ion and Ring of the gods, at lower rates but with faster kills.'
    },
    {
        slug: 'callisto', name: 'Callisto', page: 'Callisto',
        methods: [['Standard', 'Killing Callisto']],
        intro: 'Callisto is the bear boss of the Wilderness, where other players can attack you. Its uniques include the Voidwaker hilt, the Claws of Callisto and the Tyrannical ring. Artio is its smaller, singles version.'
    },
    {
        slug: 'artio', name: 'Artio', page: 'Artio',
        methods: [['Standard', 'Killing Artio']],
        intro: 'Artio is the smaller, single-combat version of Callisto in the Wilderness. It shares Callisto\'s uniques, including the Voidwaker hilt, Claws of Callisto and Tyrannical ring, at lower rates but with faster kills.'
    },
    {
        slug: 'scorpia', name: 'Scorpia', page: 'Scorpia',
        methods: [['Standard', 'Killing Scorpia']],
        intro: 'Scorpia is the scorpion boss in a cave in the Wilderness. Her rare drops are the third odium and malediction shards, used with shards from other Wilderness bosses to make the ward and the amulet.'
    },
    {
        slug: 'chaos-elemental', name: 'Chaos Elemental', page: 'Chaos Elemental',
        methods: [['Standard', 'Killing Chaos Elemental']],
        intro: 'The Chaos Elemental roams the deep Wilderness and can unequip your gear with its attacks. Its loot is mostly runes and dragon equipment, with the dragon pickaxe as its rarest drop.'
    },
    {
        slug: 'abyssal-sire', name: 'Abyssal Sire', page: 'Abyssal Sire',
        methods: [['Standard', 'Killing the Abyssal Sire']],
        intro: 'The Abyssal Sire is the abyssal demon Slayer boss in the Abyssal Nexus, fought on an abyssal demon task. Its uniques are the Abyssal bludgeon pieces, the Abyssal dagger and the Abyssal whip.'
    },
    {
        slug: 'grotesque-guardians', name: 'Grotesque Guardians', page: 'Grotesque Guardians',
        methods: [['Standard', 'Killing the Grotesque Guardians']],
        intro: 'The Grotesque Guardians, Dusk and Dawn, are the gargoyle Slayer bosses on the roof of the Slayer Tower, fought on a gargoyle task. Their uniques are the Granite maul, Granite gloves, Granite ring, Granite hammer and the Black tourmaline core.'
    },
    {
        slug: 'thermonuclear-smoke-devil', name: 'Thermonuclear smoke devil', page: 'Thermonuclear smoke devil',
        methods: [['Standard', 'Killing the Thermonuclear smoke devil']],
        intro: 'The Thermonuclear smoke devil is the smoke devil Slayer boss, fought on a smoke devil task. It is fast to kill, and its uniques are the Occult necklace and the Smoke battlestaff.'
    },
    {
        slug: 'kraken', name: 'Kraken', page: 'Kraken',
        methods: [['Standard', 'Killing the Kraken']],
        intro: 'The Kraken is the cave kraken Slayer boss, fought with magic on a cave kraken task. Its uniques are the Kraken tentacle and the Trident of the seas.'
    },
    {
        slug: 'dagannoth-kings', name: 'Dagannoth Kings', page: 'Dagannoth Rex',
        methods: [['Solo tribrid', 'Killing Dagannoth Kings (Solo tribrid)'], ['Rex only', 'Killing Dagannoth Kings (Rex only)']],
        intro: 'The Dagannoth Kings, Rex, Prime and Supreme, live at the bottom of the Waterbirth Island Dungeon. Their best-known drops are the rings: the Berserker and Warrior rings from Rex, the Seers ring from Prime and the Archers ring from Supreme. The drops you can\'t sell listed below are Rex\'s.'
    },
    {
        slug: 'blood-moon', name: 'Blood Moon', page: 'Blood Moon',
        methods: [['Standard', 'Killing Blood Moon']],
        intro: 'The Blood Moon is one of the three Moons of Peril, unlocked by Perilous Moons. Its drops include the Blood Moon armour and the Dual macuahuitl. This guide is for farming the Blood Moon alone.'
    },
    {
        slug: 'hueycoatl', name: 'The Hueycoatl', page: 'The Hueycoatl',
        methods: [['Solo', 'Killing Hueycoatl (Solo)']],
        intro: 'The Hueycoatl is the giant serpent boss of Varlamore. Its rarest drop is the Dragon hunter wand, alongside Hueycoatl hides and seeds.'
    },
    {
        slug: 'sarachnis', name: 'Sarachnis', page: 'Sarachnis',
        methods: [['Standard', 'Killing Sarachnis']],
        intro: 'Sarachnis is the spider boss in the Forthos Dungeon. Its unique is the Sarachnis cudgel, and it also drops grubby keys for the Forthos Dungeon chest.'
    },
    {
        slug: 'giant-mole', name: 'Giant Mole', page: 'Giant Mole',
        methods: [['Twisted bow', 'Killing the Giant Mole (Twisted bow)']],
        intro: 'The Giant Mole lives under Falador Park. It has no big uniques: its value comes from mole skins and claws, which you can also trade to Wyson the gardener for bird nests.'
    },
    {
        slug: 'kalphite-queen', name: 'Kalphite Queen', page: 'Kalphite Queen',
        methods: [['Standard', 'Killing the Kalphite Queen']],
        intro: 'The Kalphite Queen is fought in two forms in the Kalphite Lair, in the desert. Its rarest drops are the dragon chainbody and the dragon pickaxe.'
    },
    {
        slug: 'king-black-dragon', name: 'King Black Dragon', page: 'King Black Dragon',
        methods: [['Standard', 'Killing the King Black Dragon']],
        intro: 'The King Black Dragon is the three-headed dragon in its lair under the Wilderness, reached through a lever so the lair itself is safe. Its rarest drops are the dragon pickaxe and the Draconic visage.'
    },
    {
        slug: 'amoxliatl', name: 'Amoxliatl', page: 'Amoxliatl', from: ['Amoxliatl#Post-quest'],
        methods: [['Standard', 'Killing Amoxliatl']],
        intro: 'Amoxliatl is the boss you first meet in The Heart of Darkness. Its loot is mostly seeds, runes and rune equipment.'
    },
    {
        slug: 'scurrius', name: 'Scurrius', page: 'Scurrius', from: ['Scurrius#Group'],
        methods: [['Group', 'Killing Scurrius']],
        intro: 'Scurrius, the rat king under Varrock, is the first boss many players fight. Its loot is mostly rune equipment, so this is a low-level option rather than a big money maker.'
    }
];
