#!/usr/bin/env node
/* Boss loot value pages: /bosses/ (every boss ranked by loot per hour) and /bosses/<slug>
   ("Is Vorkath worth it?": average loot per kill at today's GE prices, what to sell and what to
   high alch, and the drops you can't sell).

   Two steps:
   - `node build-boss-loot.js --drops` downloads each boss's drop table and combat stats from the
     OSRS Wiki into data/boss-loot/<slug>.json. Run it by hand when a drop table changes; the
     files are committed so the daily build never depends on the Wiki's page data.
   - The pages themselves are rebuilt every day by build.js (buildBossPages) with that day's
     prices, and `node build-boss-loot.js` rebuilds them on their own with fresh prices.
   In the browser, assets/bossloot.js swaps in live prices from the Wiki's /latest endpoint. */

const fs = require('fs');
const path = require('path');
const https = require('https');

const BOSS_ASSET_VERSION = 1;
const SITE = 'https://osrs.lol';
const OUT_DIR = path.join(__dirname, 'bosses');
const DATA_DIR = path.join(__dirname, 'data', 'boss-loot');
const WIKI = 'https://oldschool.runescape.wiki';
const PRICES = 'https://prices.runescape.wiki/api/v1/osrs';
const API_HEADERS = { 'User-Agent': 'osrs.lol bot (GrandFreexchange.github.io) - Contact @DOPEY on Discord' };
const NATURE_RUNE = 561;
const COINS = 'Coins';
// A drop of 1 in 100 kills or rarer counts as a "rare" drop in the write-up (the small margin
// keeps a 1/100 drop like the venator shard in, despite rounding)
const RARE_CHANCE = 1 / 99;
// The drops table shows this many rows until "Show all drops" is pressed (all rows stay in the HTML)
const TABLE_PREVIEW_ROWS = 25;

// Each boss: the Wiki page its drops come from, which variant of the page to use, the Wiki money
// making guide whose kills per hour we use as the default, and a short write-up of our own.
const BOSSES = [
    {
        slug: 'vorkath', page: 'Vorkath', from: ['Vorkath#Post-quest'], kph: 30,
        guide: 'Money making guide/Killing Vorkath (Dragon hunter crossbow)',
        requirement: 'Dragon Slayer II',
        intro: 'Vorkath is the undead dragon you unlock by finishing Dragon Slayer II. Its loot is steady rather than lucky: every kill drops superior dragon bones and blue dragonhide, plus two rolls on a big table of runes, dragonhide, bolt tips, ores and dragon equipment. That steady loot is why it is one of the most popular money makers in the game.'
    },
    {
        slug: 'zulrah', page: 'Zulrah', kph: 20,
        guide: 'Money making guide/Killing Zulrah',
        requirement: 'Started Regicide',
        intro: 'Zulrah is the snake boss of Zul-Andra that switches between ranged, magic and melee forms in set rotations. Every kill drops 100 to 299 Zulrah\'s scales and two rolls on its main table, which holds the tanzanite fang, magic fang, serpentine visage and uncut onyx.'
    },
    {
        slug: 'alchemical-hydra', page: 'Alchemical Hydra', kph: 25,
        guide: 'Money making guide/Killing the Alchemical Hydra',
        requirement: '95 Slayer, on a hydra task',
        intro: 'The Alchemical Hydra is a four-phase Slayer boss in the Karuulm Slayer Dungeon, and you can only fight it on a hydra task. Alongside a solid common table, it drops the hydra\'s claw, hydra leather, hydra tail and the three brimstone ring pieces.'
    },
    {
        slug: 'cerberus', page: 'Cerberus', kph: 50,
        guide: 'Money making guide/Killing Cerberus',
        requirement: '91 Slayer, on a hellhound task',
        intro: 'Cerberus is the hellhound Slayer boss under Taverley Dungeon, fought on a hellhound task. Kills are quick, and its value comes mostly from three crystals that upgrade boots: primordial, pegasian and eternal.'
    },
    {
        slug: 'phantom-muspah', page: 'Phantom Muspah', kph: 25,
        guide: 'Money making guide/Killing Phantom Muspah',
        requirement: 'Secrets of the North',
        intro: 'The Phantom Muspah is the boss you meet in Secrets of the North and can fight again once the quest is done. Its loot mixes a steady stream of supplies and ancient essence with the rare venator shard, which makes the venator bow.'
    },
    {
        slug: 'vardorvis', page: 'Vardorvis', from: ['Vardorvis#Normal'], kph: 32,
        guide: 'Money making guide/Killing Vardorvis',
        requirement: 'Desert Treasure II',
        skip: ['Temple key (Desert Treasure II)', 'Ancient blood ornament kit'],
        intro: 'Vardorvis is the melee boss of Desert Treasure II. Like the other three DT2 bosses, each kill drops resources such as ores, gems and runes, and it has its own unique set: the ultor vestige, the executioner\'s axe head, chromium ingots and Virtus robes. These figures are for normal kills, not awakened ones.'
    },
    {
        slug: 'duke-sucellus', page: 'Duke Sucellus', from: ['Duke Sucellus#Normal'], kph: 34,
        guide: 'Money making guide/Killing Duke Sucellus',
        requirement: 'Desert Treasure II',
        skip: ['Temple key (Desert Treasure II)', 'Ancient blood ornament kit'],
        intro: 'Duke Sucellus is the Desert Treasure II boss you fight with melee while dodging his gaze and the falling debris. His uniques are the magus vestige, the eye of the duke, chromium ingots and Virtus robes. These figures are for normal kills, not awakened ones.'
    },
    {
        slug: 'the-leviathan', page: 'The Leviathan', from: ['The Leviathan#Normal'], kph: 24,
        guide: 'Money making guide/Killing The Leviathan',
        requirement: 'Desert Treasure II',
        skip: ['Temple key (Desert Treasure II)', 'Ancient blood ornament kit'],
        intro: 'The Leviathan is the Desert Treasure II boss usually fought with ranged. Its uniques are the venator vestige, the leviathan\'s lure, chromium ingots and Virtus robes. These figures are for normal kills, not awakened ones.'
    },
    {
        slug: 'the-whisperer', page: 'The Whisperer', from: ['The Whisperer#Normal'], kph: 20,
        guide: 'Money making guide/Killing The Whisperer',
        requirement: 'Desert Treasure II',
        skip: ['Temple key (Desert Treasure II)', 'Ancient blood ornament kit'],
        intro: 'The Whisperer is the Desert Treasure II boss fought with magic, switching between the real world and the shadow realm. Its uniques are the bellator vestige, the siren\'s staff, chromium ingots and Virtus robes. These figures are for normal kills, not awakened ones.'
    },
    {
        slug: 'general-graardor', page: 'General Graardor', kph: 27,
        guide: 'Money making guide/Killing General Graardor',
        requirement: 'Troll Stronghold (defeat Dad), 70 Strength',
        intro: 'General Graardor leads the Bandos room of the God Wars Dungeon. You need 40 kills of Bandos followers to enter. His best-known drops are the Bandos chestplate, tassets and boots, the Bandos hilt and godsword shards.'
    },
    {
        slug: 'commander-zilyana', page: 'Commander Zilyana', kph: 27,
        guide: 'Money making guide/Killing Commander Zilyana',
        requirement: 'Troll Stronghold (defeat Dad), 70 Agility',
        intro: 'Commander Zilyana leads the Saradomin room of the God Wars Dungeon, entered after 40 Saradomin follower kills. Her uniques include the Armadyl crossbow, Saradomin sword, Saradomin\'s light, the Saradomin hilt and godsword shards.'
    },
    {
        slug: 'kree-arra', page: 'Kree\'arra', kph: 27,
        guide: 'Money making guide/Killing Kree\'arra',
        requirement: 'Troll Stronghold (defeat Dad), 70 Ranged',
        intro: 'Kree\'arra leads the Armadyl room of the God Wars Dungeon and can only be hit with ranged or magic. You need 40 Armadyl follower kills to enter. Its uniques are the Armadyl helmet, chestplate and chainskirt, the Armadyl hilt and godsword shards.'
    },
    {
        slug: 'kril-tsutsaroth', page: 'K\'ril Tsutsaroth', kph: 26,
        guide: 'Money making guide/Killing K\'ril Tsutsaroth',
        requirement: 'Troll Stronghold (defeat Dad), 70 Hitpoints',
        intro: 'K\'ril Tsutsaroth leads the Zamorak room of the God Wars Dungeon, entered after 40 Zamorak follower kills. Its uniques include the staff of the dead, the Zamorakian spear, the steam battlestaff, the Zamorak hilt and godsword shards.'
    }
];

// Same GE tax rules as the dashboard (dev.html) and build.js
const GE_TAX_EXEMPT_IDS = new Set([13190, 1755, 5325, 1785, 2347, 1733, 233, 5341, 8794, 5329, 5343, 1735, 952, 5331]);
function geTaxPerItem(itemId, sellPrice) {
    if (!sellPrice || GE_TAX_EXEMPT_IDS.has(itemId)) return 0;
    return Math.min(Math.floor(sellPrice * 0.02), 5000000);
}

// ---------- Helpers ----------

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function inlineJSON(value) {
    return JSON.stringify(value).replace(/</g, '\\u003c');
}

// Same slugs as build.js uses for /items/ pages
function nameToSlug(name) {
    return name
        .toLowerCase()
        .trim()
        .replace(/\+/g, '-plus')
        .replace(/[^\w\s-]/g, ' ')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');
}

const num = value => Math.round(value).toLocaleString('en-US');
const gp = value => `${num(value)} GP`;

// 1,234,567 -> "1.23m", 45,600 -> "45.6k"
function shortGp(value) {
    const abs = Math.abs(value);
    const fmt = (v, unit) => `${(Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 })}${unit}`;
    if (abs >= 1e9) return fmt(value / 1e9, 'b');
    if (abs >= 1e6) return fmt(value / 1e6, 'm');
    if (abs >= 1e3) return fmt(value / 1e3, 'k');
    return num(value);
}

// "It drops about once every 5,000 kills."
function everyText(chance) {
    if (chance >= 0.999) return 'It drops every kill.';
    const n = 1 / chance;
    return `It drops about once every ${n >= 100 ? num(n) : (Math.round(n * 10) / 10).toLocaleString('en-US')} kills.`;
}

// "1 in 5,000" from a per-kill chance
function chanceText(chance) {
    if (chance >= 0.999) return 'Always';
    const n = 1 / chance;
    return `1 in ${n >= 100 ? num(n) : (Math.round(n * 10) / 10).toLocaleString('en-US')}`;
}

function dateText(date) {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function fetchJSON(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: API_HEADERS }, res => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
                try { resolve(JSON.parse(body)); } catch (err) { reject(new Error(`Bad JSON from ${url}`)); }
            });
        }).on('error', reject);
    });
}

function bucket(query) {
    return fetchJSON(`${WIKI}/api.php?action=bucket&format=json&query=${encodeURIComponent(query)}`).then(json => {
        if (json.error) throw new Error(`Wiki bucket query failed: ${json.error}`);
        return json.bucket;
    });
}

const wikiUrl = page => `${WIKI}/w/${encodeURIComponent(page.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%27/g, '\'')}`;

// ---------- Step 1: download drop tables (by hand, --drops) ----------

// "5/150" -> 0.0333, "Always" -> 1. Anything else ("Rare", "Varies") can't be priced.
function parseRarity(text) {
    if (/^always$/i.test(text)) return 1;
    const m = String(text).replace(/,/g, '').match(/^~?\s*([\d.]+)\s*\/\s*([\d.]+)$/);
    return m ? Number(m[1]) / Number(m[2]) : null;
}

async function downloadDrops() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    for (const boss of BOSSES) {
        const page = JSON.stringify(boss.page);
        const rows = await bucket(`bucket('dropsline').select('page_name','item_name','drop_json').where('page_name',${page}).limit(1000).run()`);
        const info = await bucket(`bucket('infobox_monster').select('page_name','page_name_sub','combat_level','hitpoints','slayer_level').where('page_name',${page}).limit(20).run()`);
        const accept = new Set([boss.page, ...(boss.from || [])]);
        const skip = new Set(boss.skip || []);
        const drops = [];
        const unpriced = [];
        for (const row of rows) {
            const d = JSON.parse(row.drop_json);
            if (!accept.has(d['Dropped from']) || skip.has(d['Dropped item'])) continue;
            const rate = parseRarity(d.Rarity);
            const low = Number(d['Quantity Low']);
            const high = Number(d['Quantity High']);
            if (rate === null || !low) {
                unpriced.push(`${d['Dropped item']} (${d.Rarity}, ${d['Drop Quantity']})`);
                continue;
            }
            drops.push({
                item: d['Dropped item'],
                quantity: d['Drop Quantity'],
                low, high: high || low,
                rarity: d.Rarity,
                rate,
                rolls: Number(d.Rolls) || 1
            });
        }
        if (drops.length < 10) throw new Error(`Only ${drops.length} drops found for ${boss.page}; check its "from" setting`);
        // Stats of the version you farm: post-quest (Vorkath, DT2 bosses), else the highest combat level
        const variants = info.filter(i => i.combat_level).sort((a, b) => b.combat_level - a.combat_level);
        const stats = variants.find(i => /#Post-quest/.test(i.page_name_sub || '')) || variants[0] || {};
        const out = {
            page: boss.page,
            fetched: new Date().toISOString().slice(0, 10),
            source: wikiUrl(boss.page),
            combat: stats.combat_level || null,
            hitpoints: stats.hitpoints || null,
            slayer: stats.slayer_level || null,
            unpriced,
            drops
        };
        fs.writeFileSync(path.join(DATA_DIR, `${boss.slug}.json`), JSON.stringify(out, null, 1) + '\n');
        console.log(`🐉 ${boss.page}: ${drops.length} drop lines${unpriced.length ? `, skipped ${unpriced.length} without a fixed rate: ${unpriced.join('; ')}` : ''}`);
    }
}

// ---------- Step 2: price the loot ----------

function loadBoss(boss) {
    const file = path.join(DATA_DIR, `${boss.slug}.json`);
    if (!fs.existsSync(file)) throw new Error(`Missing ${file}; run node build-boss-loot.js --drops`);
    return { ...boss, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

// Merge the drop lines of one item (Vorkath drops dragonstone bolt tips from two tables) into
// the expected number per kill and the chance of getting at least one in a kill
function groupDrops(lines) {
    const byItem = new Map();
    for (const line of lines) {
        const entry = byItem.get(line.item) || { item: line.item, perKill: 0, miss: 1, quantities: [] };
        entry.perKill += line.rolls * line.rate * (line.low + line.high) / 2;
        entry.miss *= Math.pow(1 - Math.min(line.rate, 1), line.rolls);
        if (!entry.quantities.includes(line.quantity)) entry.quantities.push(line.quantity);
        byItem.set(line.item, entry);
    }
    return [...byItem.values()].map(e => ({ ...e, chance: 1 - e.miss }));
}

// Value of one of an item: sell it to the GE at the instant-sell price after tax, or high alch
// it (less a nature rune), whichever pays more
function itemValue(item, latest, naturePrice) {
    const price = latest[item.id] || {};
    const sellPrice = price.low || price.high || 0;
    const ge = sellPrice ? sellPrice - geTaxPerItem(item.id, sellPrice) : 0;
    const alch = item.highalch && naturePrice ? item.highalch - naturePrice : 0;
    return { sellPrice, ge, alch, best: Math.max(ge, alch, 0), use: alch > ge ? 'alch' : 'sell' };
}

function priceBoss(boss, itemsByName, latest) {
    const naturePrice = (latest[NATURE_RUNE] || {}).high || 0;
    const tradeable = [];
    const untradeable = [];
    for (const drop of groupDrops(boss.data.drops)) {
        if (drop.item === COINS) {
            tradeable.push({ ...drop, id: null, coins: true, value: { sellPrice: 1, ge: 1, alch: 0, best: 1, use: 'coins' } });
            continue;
        }
        const item = itemsByName.get(drop.item.toLowerCase());
        if (!item) { untradeable.push(drop); continue; }
        tradeable.push({ ...drop, id: item.id, name: item.name, highalch: item.highalch || 0, value: itemValue(item, latest, naturePrice) });
    }
    for (const d of tradeable) d.perKillGp = d.perKill * d.value.best;
    tradeable.sort((a, b) => b.perKillGp - a.perKillGp);
    untradeable.sort((a, b) => b.chance - a.chance);
    const total = tradeable.reduce((sum, d) => sum + d.perKillGp, 0);
    const rare = tradeable.filter(d => d.chance < RARE_CHANCE);
    const rareGp = rare.reduce((sum, d) => sum + d.perKillGp, 0);
    // The page's picture is the boss's most valuable tradeable drop
    const showcase = tradeable.filter(d => !d.coins).sort((a, b) => b.value.sellPrice - a.value.sellPrice)[0];
    return { ...boss, icon: showcase ? showcase.id : 995, tradeable, untradeable, total, rareGp, rareShare: total ? rareGp / total : 0, perHour: total * boss.kph };
}

// ---------- Page shell (header, footer and head assets copied from dev.html) ----------

function makeShell(dashboardTemplate) {
    const part = (pattern, label) => {
        const match = dashboardTemplate.match(pattern);
        if (!match) throw new Error(`dev.html is missing ${label}`);
        return match[0];
    };
    const siteHead = part(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">[\s\S]*?<script src="\/assets\/theme\.js"><\/script>/, 'shared <head> assets');
    const tailwindLink = part(/<link rel="stylesheet" href="\/assets\/tailwind\.css\?v=\d+">/, 'tailwind.css link');
    const siteHeader = part(/<header class="site-header">[\s\S]*?<\/header>/, 'site header')
        .replace(/<h1 class="site-title">(.*?)<\/h1>/, '<p class="site-title">$1</p>');
    const siteFooter = part(/<footer class="site-footer">[\s\S]*?<\/footer>/, 'site footer');

    return function page({ title, description, canonical, image, breadcrumb, body, schema = [], data }) {
        const crumbs = [{ name: 'Home', url: `${SITE}/` }, ...breadcrumb];
        const breadcrumbSchema = {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url }))
        };
        const crumbHtml = crumbs.map((c, i) => i === crumbs.length - 1
            ? `<li aria-current="page">${escapeHtml(c.name)}</li>`
            : `<li><a href="${c.url.replace(SITE, '')}" class="text-accent hover:underline">${escapeHtml(c.name)}</a></li>\n                <li aria-hidden="true">›</li>`
        ).join('\n                ');

        return `<!DOCTYPE html>
<html lang="en" data-theme="dark">

<head>
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-JK70X6NNKM"></script>
    <script>
        window.dataLayer = window.dataLayer || [];
        function gtag() { dataLayer.push(arguments); }
        gtag('js', new Date());
        gtag('config', 'G-JK70X6NNKM');
    </script>

    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <link rel="canonical" href="${canonical}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${image}">
    <link rel="icon" type="image/png" href="https://oldschool.runescape.wiki/images/Coins_10000.png">
    ${siteHead}
    <link rel="stylesheet" href="/assets/bossloot.css?v=${BOSS_ASSET_VERSION}">
    ${tailwindLink}
    <script type="application/ld+json">${inlineJSON(breadcrumbSchema)}</script>${schema.map(s => `
    <script type="application/ld+json">${inlineJSON(s)}</script>`).join('')}
</head>

<body>

    <div class="container mx-auto max-w-4xl p-4 md:p-8">

        ${siteHeader}

        <nav aria-label="Breadcrumb" class="text-sm text-secondary mt-5">
            <ol class="flex flex-wrap items-center gap-2">
                ${crumbHtml}
            </ol>
        </nav>
${body}
        ${siteFooter}

    </div>

    <!-- Today's snapshot from the daily build; bossloot.js swaps in live prices -->
    <script type="application/json" id="boss-data">${inlineJSON(data)}</script>
    <script src="/assets/bossloot.js?v=${BOSS_ASSET_VERSION}"></script>
</body>

</html>
`;
    };
}

// ---------- Boss page ----------

const icon = id => `https://static.runelite.net/cache/item/icon/${id}.png`;

function itemCell(d) {
    if (d.coins) return '<th scope="row">Coins</th>';
    return `<th scope="row"><a href="/items/${nameToSlug(d.name)}">${escapeHtml(d.name)}</a></th>`;
}

function useText(d) {
    if (d.coins) return '–';
    if (!d.value.best) return 'No price';
    return d.value.use === 'alch' ? 'High alch' : 'Sell';
}

// Everything bossloot.js needs to recalculate the page from live prices:
// [item id (0 for coins), expected number per kill, high alch value, 1 if rarer than 1 in 100]
function bossData(b) {
    return {
        slug: b.slug,
        kph: b.kph,
        total: Math.round(b.total),
        drops: b.tradeable.map(d => d.coins ? [0, round4(d.perKill), 0, 0] : [d.id, round4(d.perKill), d.highalch, d.chance < RARE_CHANCE ? 1 : 0])
    };
}

const round4 = n => Math.round(n * 1e4) / 1e4;

function bossPage(b, all, context) {
    const canonical = `${SITE}/bosses/${b.slug}`;
    const name = b.page;
    const nameHtml = escapeHtml(name);
    const updated = dateText(context.now);
    const top = b.tradeable.slice(0, 3);
    const best = [...b.tradeable].filter(d => !d.coins).sort((a, x) => x.value.best - a.value.best)[0];
    const alchList = b.tradeable.filter(d => !d.coins && d.value.use === 'alch' && d.perKillGp > 0);
    const steady = b.total - b.rareGp;
    const rareNames = b.tradeable.filter(d => d.chance < RARE_CHANCE && !d.coins).sort((a, x) => x.perKillGp - a.perKillGp).slice(0, 4);
    const pets = b.untradeable.filter(d => /^(pet |vorki|baby mole|hellpup|ikkle hydra|butch|baron|lil'viathan|wisp|muphin|general graardor jr|prince black dragon|pet zilyana|pet kree'arra|pet k'ril tsutsaroth|pet snakeling)/i.test(d.item));

    const description = `${name} loot is worth about ${shortGp(b.total)} GP per kill at today's GE prices, or ${shortGp(b.perHour)} an hour at ${b.kph} kills. See every drop, what to sell and what to alch.`.slice(0, 160);
    const title = `${name} Loot: GP per Kill & Is It Worth It? (OSRS)`;

    const verdict = b.rareShare >= 0.5
        ? `Most of that, ${Math.round(b.rareShare * 100)}%, comes from drops of 1 in 100 kills or rarer${rareNames.length ? `, mainly ${listText(rareNames.slice(0, 3).map(d => d.name))}` : ''}. So the average is real over hundreds of kills, but a normal hour pays much less, about ${shortGp(steady * b.kph)} GP from the steady drops, and one unique can make your week.`
        : b.rareShare >= 0.3
        ? `About ${Math.round(b.rareShare * 100)}% of that comes from drops of 1 in 100 kills or rarer${rareNames.length ? `, mainly ${listText(rareNames.slice(0, 3).map(d => d.name))}` : ''}. A normal hour without them earns about ${shortGp(steady * b.kph)} GP, and the rare drops make up the rest over time.`
        : `Only ${Math.round(b.rareShare * 100)}% of that comes from drops of 1 in 100 kills or rarer, so ${nameHtml} pays out steadily: a normal hour earns close to the average, about ${shortGp(steady * b.kph)} GP from the steady drops alone.`;

    const facts = [
        ['Average loot per kill', `<span data-boss="per-kill" class="text-profit">${gp(b.total)}</span>`],
        [`Per hour at <span data-boss="kph-label">${b.kph}</span> kills`, `<span data-boss="per-hour" class="text-profit">${gp(b.perHour)}</span>`],
        ['Combat level', b.data.combat ? num(b.data.combat) : '–'],
        ['Requirement', escapeHtml(b.requirement)]
    ].map(([dt, dd]) => `
                <div>
                    <dt>${dt}</dt>
                    <dd>${dd}</dd>
                </div>`).join('');

    const rows = b.tradeable.map((d, i) => {
        const classes = [d.chance < RARE_CHANCE ? 'is-rare' : '', i >= TABLE_PREVIEW_ROWS ? 'is-more' : ''].filter(Boolean);
        const rowClass = classes.length ? ` class="${classes.join(' ')}"` : '';
        return `                        <tr data-row="${d.coins ? 0 : d.id}"${rowClass}>
                            ${itemCell(d)}
                            <td>${escapeHtml(d.quantities.join(', ').replace(/\d{4,}/g, n => Number(n).toLocaleString('en-US')))}</td>
                            <td>${chanceText(d.chance)}</td>
                            <td class="col-price" data-field="price">${d.coins ? '–' : d.value.sellPrice ? num(d.value.sellPrice) : '–'}</td>
                            <td class="col-use${d.value.use === 'alch' && !d.coins ? ' is-alch' : ''}" data-field="use">${useText(d)}</td>
                            <td class="col-profit" data-field="per-kill">${d.perKillGp >= 10 ? num(d.perKillGp) : d.perKillGp > 0 ? (Math.round(d.perKillGp * 10) / 10).toLocaleString('en-US') : '0'}</td>
                        </tr>`;
    }).join('\n');

    const untradeableRows = b.untradeable.map(d => `                    <li><span>${escapeHtml(d.item)}</span><span>${chanceText(d.chance)}</span></li>`).join('\n');

    const others = all.filter(o => o.slug !== b.slug).sort((x, y) => y.perHour - x.perHour);
    const related = others.map(o => `                    <li><a href="/bosses/${o.slug}">${escapeHtml(o.page)}</a><span>${shortGp(o.perHour)}/hr</span></li>`).join('\n');

    const faq = [
        [`How much is a ${name} kill worth?`, `At Grand Exchange prices on ${updated}, an average ${name} kill drops about ${gp(b.total)} of loot, counting each drop at its instant-sell price after the 2% GE tax, or its high alch value if that is higher.`],
        [`Is ${name} worth it?`, `At about ${b.kph} kills an hour, ${name} loot is worth around ${shortGp(b.perHour)} GP per hour before supplies. ${b.rareShare >= 0.5 ? `About ${Math.round(b.rareShare * 100)}% of that comes from rare drops, so expect long dry spells between big drops.` : b.rareShare >= 0.3 ? `About ${Math.round(b.rareShare * 100)}% of that comes from rare drops, so some hours earn well below the average.` : `Most of that comes from common drops, so your loot per hour stays close to the average.`}`],
        best ? [`What is ${name}'s most valuable drop?`, `${best.name} is ${name}'s most valuable tradeable drop, selling for about ${shortGp(best.value.sellPrice)} GP on ${updated}. ${everyText(best.chance)}`] : null,
        pets[0] ? [`What are the odds of the ${name} pet?`, `${pets[0].item}, the ${name} pet, has a ${chanceText(pets[0].chance)} chance to drop each kill.`] : null
    ].filter(Boolean);

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">${nameHtml} loot: GP per kill and is it worth it?</h1>
            <p class="page-lead">Every ${nameHtml} drop priced at today's Grand Exchange prices: the average loot per kill and per hour, what to sell, what to high alch, and how much comes from rare drops.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${updated}</time> and live below. Drop rates from the <a href="${b.data.source}" class="text-accent hover:underline">OSRS Wiki</a>.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">

            <div class="boss-intro">
                <img src="${icon(b.icon)}" alt="" width="36" height="32">
                <p>${escapeHtml(b.intro)}</p>
            </div>

            <dl class="facts">${facts}
            </dl>

            <h2 id="worth-it">Is ${nameHtml} worth it?</h2>
            <p>
                At <span data-boss="price-source">today's</span> prices an average ${nameHtml} kill is worth
                <strong data-boss="per-kill">${gp(b.total)}</strong>. The drops that add the most to each kill are
                ${listText(top.map(d => d.coins ? 'Coins' : d.name))}.
            </p>
            <p>${verdict}</p>
            <p>
                These are loot figures only. Food, potions, ammo and charges come out of your profit, so
                take your supply cost per hour off the number below.
            </p>

            <div class="loot-calc">
                <label for="kph">Kills per hour</label>
                <input id="kph" class="field" type="number" inputmode="numeric" min="1" max="200" step="1" value="${b.kph}">
                <p>Loot per hour: <strong data-boss="per-hour" class="text-profit">${gp(b.perHour)}</strong></p>
                <p class="table-note">${b.kph} is the rate in the <a href="${wikiUrl(b.guide)}">OSRS Wiki money making guide</a>. Change it to your own.</p>
            </div>

            <h2 id="drops">${nameHtml} drops and their value</h2>
            <p>
                Each drop is valued at its latest instant-sell price after the 2% GE tax, or its high alch
                value less a nature rune if that pays more. Per kill is the average GP that drop adds to each
                kill, so rare drops count by how often they appear. Chance is per kill. Rows in gold drop 1 in 100 kills or rarer.
            </p>
            <div class="table-wrap">
                <table class="market-table loot-table">
                    <thead>
                        <tr>
                            <th scope="col">Item</th>
                            <th scope="col">Quantity</th>
                            <th scope="col">Chance</th>
                            <th scope="col">Sell price</th>
                            <th scope="col">Best use</th>
                            <th scope="col">Per kill</th>
                        </tr>
                    </thead>
                    <tbody>
${rows}
                    </tbody>
                    <tfoot>
                        <tr>
                            <th scope="row" colspan="5">Average loot per kill</th>
                            <td class="col-profit" data-boss="per-kill-cell">${num(b.total)}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>${b.tradeable.length > TABLE_PREVIEW_ROWS ? `
            <div class="flex justify-center my-4">
                <button type="button" class="btn loot-more" data-loot-more hidden>Show all ${b.tradeable.length} drops</button>
            </div>` : ''}
            <p class="table-note" id="boss-price-status">Prices from the daily snapshot on ${updated}.</p>

            <h2 id="keep-or-alch">What to sell and what to alch</h2>
            ${alchList.length
                ? `<p>At today's prices these ${nameHtml} drops are worth more cast with High Level Alchemy than sold on the GE, once you pay for the nature rune:</p>
            <ul class="alch-list" data-boss="alch-list">
${alchList.map(d => `                <li><a href="/items/${nameToSlug(d.name)}">${escapeHtml(d.name)}</a>: high alchs for ${gp(d.value.alch)} after the nature rune, but sells for ${gp(d.value.ge)} after tax</li>`).join('\n')}
            </ul>
            <p>Sell everything else on the Grand Exchange. The Best use column above updates with live prices.</p>`
                : `<p>At today's prices every tradeable ${nameHtml} drop sells for more on the Grand Exchange than it alchs for, so sell it all. The Best use column above updates with live prices if that changes.</p>`}

            ${b.untradeable.length ? `<h2 id="untradeable">Drops you can't sell on the GE</h2>
            <p>These drops can't be sold on the Grand Exchange, so they aren't counted in the loot value. Clue scrolls and keys can still lead to valuable rewards. Chance is per kill.</p>
            <ul class="chance-list">
${untradeableRows}
            </ul>` : ''}

            <h2 id="faq">${nameHtml} loot FAQ</h2>
${faq.map(([q, a]) => `            <h3>${escapeHtml(q)}</h3>
            <p>${escapeHtml(a)}</p>`).join('\n')}

            <h2 id="other-bosses">Other bosses by loot per hour</h2>
            <ul class="chance-list boss-links">
${related}
            </ul>
            <p><a href="/bosses/">Compare every boss</a></p>

            <p class="guide-meta mt-8">
                Drop rates and quantities come from the <a href="${b.data.source}">${nameHtml} page on the OSRS Wiki</a>
                (CC BY-NC-SA 3.0), checked ${dateText(new Date(b.data.fetched))}. Prices come from the
                <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>

        </main>
`;

    const schema = [
        {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: `${name} loot: GP per kill and is it worth it?`,
            description,
            url: canonical,
            image: icon(b.icon),
            datePublished: '2026-12-18',
            dateModified: context.today,
            author: { '@type': 'Organization', name: 'osrs.lol', url: `${SITE}/` },
            publisher: { '@type': 'Organization', name: 'osrs.lol', url: `${SITE}/` },
            about: { '@type': 'VideoGame', name: 'Old School RuneScape' }
        },
        {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
        }
    ];

    return makePage({
        title, description, canonical, image: icon(b.icon), schema, body,
        breadcrumb: [{ name: 'Boss loot', url: `${SITE}/bosses/` }, { name, url: canonical }],
        data: { page: 'boss', boss: bossData(b) }
    });
}

function listText(items) {
    const safe = items.map(escapeHtml);
    if (safe.length <= 1) return safe.join('');
    return `${safe.slice(0, -1).join(', ')} and ${safe[safe.length - 1]}`;
}

// ---------- Hub page ----------

function hubPage(all, context) {
    const canonical = `${SITE}/bosses/`;
    const ranked = [...all].sort((a, b) => b.perHour - a.perHour);
    const updated = dateText(context.now);
    const rows = ranked.map(b => `                        <tr data-boss-row="${b.slug}">
                            <th scope="row"><a href="/bosses/${b.slug}"><img src="${icon(b.icon)}" alt="" width="27" height="24" loading="lazy">${escapeHtml(b.page)}</a></th>
                            <td class="col-profit" data-field="per-kill">${num(b.total)}</td>
                            <td>${b.kph}</td>
                            <td class="col-profit" data-field="per-hour">${shortGp(b.perHour)}</td>
                            <td class="col-margin" data-field="rare">${Math.round(b.rareShare * 100)}%</td>
                        </tr>`).join('\n');

    const description = 'OSRS boss loot ranked by GP per hour at live GE prices: Vorkath, Zulrah, Hydra, the DT2 bosses and God Wars, with what each kill is worth.';
    const title = 'OSRS Boss Loot Value: GP per Kill & per Hour (Live Prices)';

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">OSRS boss loot value</h1>
            <p class="page-lead">What a kill is worth at today's Grand Exchange prices, for ${all.length} popular bosses, ranked by loot per hour.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${updated}</time> and live below.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">

            <p>
                Every drop is valued at its latest instant-sell price after the 2% GE tax, or its high alch
                value if that pays more, then weighted by its drop rate from the OSRS Wiki. Kills per hour are
                the rates the Wiki's money making guides assume. Supplies aren't taken off, so the hour figure
                is loot, not profit.
            </p>

            <div class="table-wrap">
                <table class="market-table loot-table hub-table">
                    <thead>
                        <tr>
                            <th scope="col">Boss</th>
                            <th scope="col">Per kill</th>
                            <th scope="col">Kills/hr</th>
                            <th scope="col">Per hour</th>
                            <th scope="col">From rares</th>
                        </tr>
                    </thead>
                    <tbody>
${rows}
                    </tbody>
                </table>
            </div>
            <p class="table-note" id="boss-price-status">Prices from the daily snapshot on ${updated}.</p>

            <h2 id="how-to-read">How to read this table</h2>
            <p>
                <strong>From rares</strong> is the share of a boss's loot that comes from drops of 1 in 100
                kills or rarer. A high share means the average depends on uniques: most hours earn much less, and
                the occasional big drop makes up the rest. A low share means steady loot that pays close to the
                average every hour.
            </p>
            <p>
                Open a boss for its full drop table, what to sell and what to alch, the drops you can't sell, and
                a calculator for your own kills per hour.
            </p>

            <p class="guide-meta mt-8">
                Drop rates come from the <a href="https://oldschool.runescape.wiki/">OSRS Wiki</a> (CC BY-NC-SA 3.0).
                Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>

        </main>
`;

    const schema = [{
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'OSRS boss loot value',
        itemListElement: ranked.map((b, i) => ({ '@type': 'ListItem', position: i + 1, name: `${b.page} loot`, url: `${SITE}/bosses/${b.slug}` }))
    }];

    return makePage({
        title, description, canonical, image: icon(ranked[0].icon), schema, body,
        breadcrumb: [{ name: 'Boss loot', url: canonical }],
        data: { page: 'hub', bosses: ranked.map(bossData) }
    });
}

// ---------- Build ----------

let makePage;

// Called by build.js every day with the prices it already fetched. Returns, for item pages, a map of
// item id -> bosses that drop it.
function buildBossPages(mapping, latest, options = {}) {
    const dashboardTemplate = fs.readFileSync(path.join(__dirname, 'dev.html'), 'utf8');
    makePage = makeShell(dashboardTemplate);
    const now = options.now || new Date();
    const context = { now, today: now.toISOString().slice(0, 10) };
    const itemsByName = new Map(mapping.map(item => [item.name.toLowerCase(), item]));
    const all = BOSSES.map(boss => priceBoss(loadBoss(boss), itemsByName, latest));

    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUT_DIR, 'index.html'), hubPage(all, context));
    for (const b of all) fs.writeFileSync(path.join(OUT_DIR, `${b.slug}.html`), bossPage(b, all, context));
    console.log(`🐲 Built ${all.length} boss loot pages in /bosses/`);
    return bossDropIndex(all);
}

// item id -> [{ slug, name }] of bosses that drop it, rarest-first sources first
function bossDropIndex(all) {
    const index = new Map();
    for (const b of all) {
        for (const d of b.tradeable) {
            if (d.coins) continue;
            if (!index.has(d.id)) index.set(d.id, []);
            index.get(d.id).push({ slug: b.slug, name: b.page, perKill: d.perKill });
        }
    }
    for (const list of index.values()) list.sort((a, b) => b.perKill - a.perKill);
    return index;
}

// The URLs for sitemap.xml
function bossPagePaths() {
    return ['/bosses/', ...BOSSES.map(b => `/bosses/${b.slug}`)];
}

async function main() {
    if (process.argv.includes('--drops')) {
        await downloadDrops();
        return;
    }
    const [mapping, latest] = await Promise.all([
        fetchJSON(`${PRICES}/mapping`),
        fetchJSON(`${PRICES}/latest`).then(json => json.data)
    ]);
    buildBossPages(mapping, latest);
}

if (require.main === module) {
    main().catch(err => {
        console.error(`❌ ${err.message}`);
        process.exit(1);
    });
}

module.exports = { buildBossPages, bossPagePaths, BOSSES };
