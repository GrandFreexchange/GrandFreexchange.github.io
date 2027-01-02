#!/usr/bin/env node
/* Boss and raid money making pages: /bosses/ (everything ranked by profit per hour) and
   /bosses/<slug> (loot and supplies per kill at today's GE prices, profit per hour, what to sell
   and what to alch, the drops you can't sell, requirements).

   Two steps:
   - `node build-boss-loot.js --drops` downloads, for every boss in boss-loot-config.js, the OSRS
     Wiki money making guides (supplies, expected loot and kills per hour, as the Wiki stores them
     in its money_making_guide bucket) and, where the boss has a Wiki page, its drop table and
     combat level. They go to data/boss-loot/<slug>.json, which is committed, so the daily build
     never depends on the Wiki's page data. Rerun it to pick up changes to the guides.
   - The pages are rebuilt every day by build.js (buildBossPages) with that day's prices, and
     `node build-boss-loot.js` rebuilds them on their own with fresh prices.
   In the browser, assets/bossloot.js swaps in live prices from the Wiki's /latest endpoint and
   drives the method picker and the kills per hour box. */

const fs = require('fs');
const path = require('path');
const https = require('https');
const BOSSES = require('./boss-loot-config.js');
const DRY_SLUGS = new Set(require('./dry-config.js').DRY_BOSSES.map(b => b.slug));
const GEAR_SLUGS = new Set(require('./gear-config.js').SETUPS.map(b => b.slug));

const BOSS_ASSET_VERSION = 3;
const SITE = 'https://osrs.lol';
const OUT_DIR = path.join(__dirname, 'bosses');
const DATA_DIR = path.join(__dirname, 'data', 'boss-loot');
const WIKI = 'https://oldschool.runescape.wiki';
const PRICES = 'https://prices.runescape.wiki/api/v1/osrs';
const API_HEADERS = { 'User-Agent': 'osrs.lol bot (GrandFreexchange.github.io) - Contact @DOPEY on Discord' };
const NATURE_RUNE = 561;
// A drop of 1 in 100 kills or rarer counts as "rare" (the margin keeps an exact 1/100 drop in)
const RARE_PER_KILL = 1 / 99;
// Loot tables show this many rows until "Show all" is pressed (every row stays in the HTML)
const TABLE_PREVIEW_ROWS = 25;
// Quest items and one-off rewards that the Wiki lists as drops
const SKIP_DROPS = new Set(['Temple key (Desert Treasure II)', 'Ancient blood ornament kit']);
const UNIT_PLURAL = { kill: 'kills', raid: 'raids', run: 'runs' };

// Same GE tax rules as the dashboard (assets/dashboard.js) and build.js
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
const signedGp = value => value < 0 ? `−${gp(-value)}` : gp(value);

// 1,234,567 -> "1.23m", 45,600 -> "45.6k"
function shortGp(value) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '−' : '';
    const fmt = (v, unit) => `${sign}${v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 })}${unit}`;
    if (abs >= 1e9) return fmt(abs / 1e9, 'b');
    if (abs >= 1e6) return fmt(abs / 1e6, 'm');
    if (abs >= 1e3) return fmt(abs / 1e3, 'k');
    return sign + num(abs);
}

// Average number per kill: "552.7", "2", or "1 in 5,000" when it's less than one
function perKillQty(q) {
    if (q >= 1) return (Math.round(q * 10) / 10).toLocaleString('en-US');
    if (q <= 0) return '0';
    const n = 1 / q;
    return `1 in ${n >= 100 ? num(n) : (Math.round(n * 10) / 10).toLocaleString('en-US')}`;
}

function chanceText(chance) {
    if (chance >= 0.999) return 'Always';
    const n = 1 / chance;
    return `1 in ${n >= 100 ? num(n) : (Math.round(n * 10) / 10).toLocaleString('en-US')}`;
}

function gpCell(value) {
    if (Math.abs(value) >= 10) return num(value);
    return value ? (Math.round(value * 10) / 10).toLocaleString('en-US') : '0';
}

function dateText(date) {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function listText(items) {
    const safe = items.map(escapeHtml);
    if (safe.length <= 1) return safe.join('');
    return `${safe.slice(0, -1).join(', ')} and ${safe[safe.length - 1]}`;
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

const wikiUrl = page => `${WIKI}/w/${encodeURIComponent(page.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%27/g, '\'').replace(/%28/g, '(').replace(/%29/g, ')')}`;
const guidePage = guide => `Money making guide/${guide}`;

// ---------- Step 1: download guides and drop tables (by hand, --drops) ----------

// "5/150" -> 0.0333, "Always" -> 1. Anything else ("Rare", "Varies") can't be used.
function parseRarity(text) {
    if (/^always$/i.test(text)) return 1;
    const m = String(text).replace(/,/g, '').match(/^~?\s*([\d.]+)\s*\/\s*([\d.]+)$/);
    return m ? Number(m[1]) / Number(m[2]) : null;
}

// Wiki markup to plain text: [[Page|text]] -> text, tags dropped
function plainText(text) {
    return String(text || '')
        .replace(/\[\[File:[^\]]*\]\]/g, '')
        .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/'''?/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function parseQuests(text) {
    return String(text || '')
        .split(/\n|<br\s*\/?>/i)
        .map(line => plainText(line.replace(/^\s*\*+\s*/, '')).replace(/^link=Quest points\|alt=Quest points\s*/i, ''))
        .filter(line => line && !/^none$/i.test(line));
}

function parseSkills(html) {
    const skills = [];
    const re = /data-skill="([^"]+)" data-level="([^"]+)"/g;
    let m;
    while ((m = re.exec(String(html || '')))) {
        if (!skills.some(s => s.skill === m[1])) skills.push({ skill: m[1], level: m[2] });
    }
    return skills;
}

async function downloadDrops() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    for (const boss of BOSSES) {
        const methods = [];
        for (const [label, guide] of boss.methods) {
            const rows = await bucket(`bucket('money_making_guide').select('page_name','value','json').where('page_name',${JSON.stringify(guidePage(guide))}).run()`);
            if (!rows.length) throw new Error(`No Wiki money making guide "${guide}" for ${boss.name}`);
            const j = JSON.parse(rows[0].json);
            const clean = list => list.map(e => ({
                name: plainText(e.name),
                qty: Number(e.qty) || 0,
                perHour: !!e.isph,
                ge: e.pricetype === 'gemw',
                value: Number(e.value) || 0
            })).filter(e => e.name && e.qty);
            methods.push({
                label, guide,
                kph: Number(j.prices.default_kph) || 1,
                perKill: j.isperkill !== false,
                wikiProfitPerHour: Math.round(Number(rows[0].value) || 0),
                intensity: j.intensity || null,
                skills: parseSkills(j.skill),
                quests: parseQuests(j.quest),
                inputs: clean(j.inputs || []),
                outputs: clean(j.outputs || [])
            });
        }

        let drops = [];
        let stats = {};
        if (boss.page) {
            const page = JSON.stringify(boss.page);
            const accept = new Set([boss.page, `${boss.page}#Normal`, `${boss.page}#Post-quest`, ...(boss.from || [])]);
            const rows = await bucket(`bucket('dropsline').select('page_name','item_name','drop_json').where('page_name',${page}).limit(1000).run()`);
            for (const row of rows) {
                const d = JSON.parse(row.drop_json);
                if (!accept.has(d['Dropped from']) || SKIP_DROPS.has(d['Dropped item'])) continue;
                const rate = parseRarity(d.Rarity);
                if (rate === null) continue;
                drops.push({ item: d['Dropped item'], rate, rolls: Number(d.Rolls) || 1 });
            }
            const info = await bucket(`bucket('infobox_monster').select('page_name','page_name_sub','combat_level').where('page_name',${page}).limit(20).run()`);
            const variants = info.filter(i => i.combat_level).sort((a, b) => b.combat_level - a.combat_level);
            stats = variants.find(i => /#(Post-quest|Normal)\b/.test(i.page_name_sub || '')) || variants[0] || {};
        }

        const out = {
            name: boss.name,
            page: boss.page || null,
            fetched: new Date().toISOString().slice(0, 10),
            combat: stats.combat_level || null,
            methods,
            drops
        };
        fs.writeFileSync(path.join(DATA_DIR, `${boss.slug}.json`), JSON.stringify(out, null, 1) + '\n');
        console.log(`🐉 ${boss.name}: ${methods.map(m => `${m.label} (${m.outputs.length} loot, ${m.inputs.length} supplies, ${m.kph}/hr)`).join('; ')}${drops.length ? `, ${drops.length} drop lines` : ''}`);
    }
    // Remove data for bosses no longer in the config
    const slugs = new Set(BOSSES.map(b => `${b.slug}.json`));
    for (const file of fs.readdirSync(DATA_DIR)) {
        if (file.endsWith('.json') && !slugs.has(file)) fs.unlinkSync(path.join(DATA_DIR, file));
    }
}

// ---------- Step 2: price everything ----------

function loadBoss(boss) {
    const file = path.join(DATA_DIR, `${boss.slug}.json`);
    if (!fs.existsSync(file)) throw new Error(`Missing ${file}; run node build-boss-loot.js --drops`);
    return { ...boss, unit: boss.unit || 'kill', data: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

// Price of one item: sell it to the GE at the instant-sell price after tax, or high alch it
// (less a nature rune), whichever pays more. Items the GE doesn't price keep the Wiki's value.
function lootValue(entry, item, latest, naturePrice) {
    const price = item ? latest[item.id] || {} : {};
    const sellPrice = price.low || price.high || 0;
    if (!entry.ge || !item || !sellPrice) {
        return { sellPrice: 0, each: entry.value, use: entry.name === 'Coins' ? 'coins' : 'wiki' };
    }
    const ge = sellPrice - geTaxPerItem(item.id, sellPrice);
    const alch = item.highalch && naturePrice ? item.highalch - naturePrice : 0;
    return alch > ge ? { sellPrice, ge, alch, each: alch, use: 'alch' } : { sellPrice, ge, alch, each: Math.max(ge, 0), use: 'sell' };
}

// Cost of one supply: the instant-buy price, or the Wiki's value for things the GE doesn't sell
// (spell casts, weapon charges)
function supplyCost(entry, item, latest) {
    const price = item ? latest[item.id] || {} : {};
    const buyPrice = price.high || price.low || 0;
    if (!entry.ge || !item || !buyPrice) return { buyPrice: 0, each: entry.value, source: 'wiki' };
    return { buyPrice, each: buyPrice, source: 'ge' };
}

function priceMethod(method, itemsByName, latest) {
    const naturePrice = (latest[NATURE_RUNE] || {}).high || 0;
    const perKill = e => (e.perHour || !method.perKill) ? e.qty / method.kph : e.qty;
    // A guide can list the same item twice (Yama's contract gives one Oathplate piece and can drop
    // another): add them into one row
    const merge = list => {
        const byName = new Map();
        for (const e of list) {
            const q = perKill(e);
            const seen = byName.get(e.name);
            if (seen) seen.q += q;
            else byName.set(e.name, { ...e, q });
        }
        return [...byName.values()];
    };
    const loot = merge(method.outputs).map(o => {
        const item = itemsByName.get(o.name.toLowerCase()) || null;
        const value = lootValue(o, item, latest, naturePrice);
        const q = o.q;
        return { name: o.name, item, q, value, gp: q * value.each, wikiValue: o.value, ge: o.ge, rare: q < RARE_PER_KILL };
    }).sort((a, b) => b.gp - a.gp);
    const supplies = merge(method.inputs).map(i => {
        const item = itemsByName.get(i.name.toLowerCase()) || null;
        const cost = supplyCost(i, item, latest);
        const q = i.q;
        return { name: i.name, item, q, cost, gp: q * cost.each, wikiValue: i.value, ge: i.ge };
    }).sort((a, b) => b.gp - a.gp);
    const lootTotal = loot.reduce((s, d) => s + d.gp, 0);
    const supplyTotal = supplies.reduce((s, d) => s + d.gp, 0);
    const rareGp = loot.filter(d => d.rare).reduce((s, d) => s + d.gp, 0);
    return {
        ...method, loot, supplies, lootTotal, supplyTotal,
        profitPerKill: lootTotal - supplyTotal,
        profitPerHour: (lootTotal - supplyTotal) * method.kph,
        rareShare: lootTotal > 0 ? rareGp / lootTotal : 0,
        steadyPerHour: (lootTotal - rareGp - supplyTotal) * method.kph
    };
}

// Drops you can't sell on the GE, from the boss's Wiki drop table
function untradeableDrops(boss, itemsByName, valuedNames) {
    const byItem = new Map();
    for (const line of boss.data.drops) {
        if (itemsByName.has(line.item.toLowerCase()) || valuedNames.has(line.item) || line.item === 'Coins') continue;
        const miss = byItem.has(line.item) ? byItem.get(line.item) : 1;
        byItem.set(line.item, miss * Math.pow(1 - Math.min(line.rate, 1), line.rolls));
    }
    return [...byItem.entries()].map(([item, miss]) => ({ item, chance: 1 - miss })).sort((a, b) => b.chance - a.chance);
}

function priceBoss(boss, itemsByName, latest) {
    const methods = boss.data.methods.map(m => priceMethod(m, itemsByName, latest));
    const main = methods[0];
    const valuedNames = new Set(methods.flatMap(m => m.loot.map(d => d.name)));
    // The page's picture is the most valuable item that drops
    const showcase = methods.flatMap(m => m.loot).filter(d => d.item).sort((a, b) => (b.value.sellPrice || 0) - (a.value.sellPrice || 0))[0];
    return {
        ...boss, methods, main,
        icon: showcase ? showcase.item.id : 995,
        untradeable: untradeableDrops(boss, itemsByName, valuedNames)
    };
}

// ---------- Page shell (header, footer and head assets copied from dev.html) ----------

// Other sections (page-kit.js) use the same shell with their own stylesheets, script and data block
const BOSS_ASSETS = {
    styles: [`bossloot.css?v=${BOSS_ASSET_VERSION}`],
    script: `bossloot.js?v=${BOSS_ASSET_VERSION}`,
    dataId: 'boss-data'
};

function makeShell(dashboardTemplate, assets = BOSS_ASSETS) {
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
    ${assets.styles.map(file => `<link rel="stylesheet" href="/assets/${file}">`).join('\n    ')}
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

    <!-- Today's snapshot from the daily build; ${assets.script.split('?')[0]} swaps in live prices -->
    <script type="application/json" id="${assets.dataId}">${inlineJSON(data)}</script>
    <script src="/assets/${assets.script}"></script>
</body>

</html>
`;
    };
}


// ---------- Boss page ----------

const icon = id => `https://static.runelite.net/cache/item/icon/${id}.png`;
const round5 = n => Math.round(n * 1e5) / 1e5;
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);

function itemLink(d) {
    return d.item ? `<a href="/items/${nameToSlug(d.item.name)}">${escapeHtml(d.item.name)}</a>` : escapeHtml(d.name);
}

function useCell(d) {
    if (d.value.use === 'coins') return '<td class="col-use" data-field="use">–</td>';
    if (d.value.use === 'wiki') return '<td class="col-use" data-field="use" title="No GE price: valued as the Wiki guide does, for example as the item you make from it">Wiki value</td>';
    if (!d.value.each) return '<td class="col-use" data-field="use">No price</td>';
    return d.value.use === 'alch'
        ? '<td class="col-use is-alch" data-field="use">High alch</td>'
        : '<td class="col-use" data-field="use">Sell</td>';
}

// What bossloot.js needs to reprice a method: rows in the order they are drawn.
// loot: [GE item id or 0, number per kill, high alch value, Wiki value]; supplies: [id or 0, number, Wiki value]
function methodData(m) {
    return {
        kph: m.kph,
        loot: m.loot.map(d => [d.ge && d.item ? d.item.id : 0, round5(d.q), d.item && d.item.highalch || 0, Math.round(d.wikiValue), d.rare ? 1 : 0]),
        supplies: m.supplies.map(d => [d.ge && d.item ? d.item.id : 0, round5(d.q), Math.round(d.wikiValue)]),
        lootTotal: Math.round(m.lootTotal),
        supplyTotal: Math.round(m.supplyTotal)
    };
}

function verdictText(b, m) {
    const units = UNIT_PLURAL[b.unit];
    const pct = Math.round(m.rareShare * 100);
    const rareNames = m.loot.filter(d => d.rare && d.gp > 0).slice(0, 3).map(d => d.item ? d.item.name : d.name);
    const mainly = rareNames.length ? `, mainly ${listText(rareNames)}` : '';
    const steady = m.steadyPerHour >= 0 ? `makes about ${shortGp(m.steadyPerHour)} GP` : `loses about ${shortGp(-m.steadyPerHour)} GP`;
    if (m.rareShare >= 0.5) return `${pct}% of the loot comes from drops of 1 in 100 ${units} or rarer${mainly}. So the average holds over hundreds of ${units}, but a normal hour without them ${steady}, and one unique can make your week.`;
    if (m.rareShare >= 0.3) return `About ${pct}% of the loot comes from drops of 1 in 100 ${units} or rarer${mainly}. A normal hour without them ${steady}, and the rare drops make up the rest over time.`;
    return `Only ${pct}% of the loot comes from drops of 1 in 100 ${units} or rarer, so ${escapeHtml(b.name)} pays out steadily: most hours land close to the average.`;
}

function methodSection(b, m, i, context) {
    const name = escapeHtml(b.name);
    const unit = b.unit;
    const units = UNIT_PLURAL[unit];
    const id = suffix => `${suffix}${i ? `-${i + 1}` : ''}`;
    const many = b.methods.length > 1;
    const facts = [
        [`Profit per hour at <span data-f="kph-label">${m.kph}</span> ${units}`, `<span data-f="profit-hour" class="${m.profitPerHour < 0 ? 'text-loss' : 'text-profit'}">${signedGp(m.profitPerHour)}</span>`],
        [`Loot per ${unit}`, `<span data-f="loot-kill">${gp(m.lootTotal)}</span>`],
        [`Supplies per ${unit}`, `<span data-f="supplies-kill">${gp(m.supplyTotal)}</span>`],
        b.data.combat ? ['Combat level', num(b.data.combat)] : [`${cap(units)} per hour`, String(m.kph)]
    ].map(([dt, dd]) => `
                    <div>
                        <dt>${dt}</dt>
                        <dd>${dd}</dd>
                    </div>`).join('');

    const lootRows = m.loot.map((d, r) => {
        const classes = [d.rare ? 'is-rare' : '', r >= TABLE_PREVIEW_ROWS ? 'is-more' : ''].filter(Boolean);
        return `                            <tr${classes.length ? ` class="${classes.join(' ')}"` : ''}>
                                <th scope="row">${itemLink(d)}</th>
                                <td>${perKillQty(d.q)}</td>
                                <td class="col-price" data-field="price">${d.value.sellPrice ? num(d.value.sellPrice) : '–'}</td>
                                ${useCell(d)}
                                <td class="col-profit" data-field="gp">${gpCell(d.gp)}</td>
                            </tr>`;
    }).join('\n');

    const supplyRows = m.supplies.map(d => `                            <tr>
                                <th scope="row">${itemLink(d)}</th>
                                <td>${perKillQty(d.q)}</td>
                                <td class="col-price" data-field="price">${d.cost.buyPrice ? num(d.cost.buyPrice) : '–'}</td>
                                <td class="col-loss" data-field="gp">${gpCell(d.gp)}</td>
                            </tr>`).join('\n');

    const skills = m.skills.length ? `<p><strong>Recommended stats:</strong> ${m.skills.map(s => `${escapeHtml(s.skill)} ${escapeHtml(s.level)}`).join(', ')}</p>` : '';
    const quests = m.quests.length ? `<p><strong>Quests and unlocks:</strong></p>
                <ul class="alch-list">
${m.quests.map(q => `                    <li>${escapeHtml(q)}</li>`).join('\n')}
                </ul>` : '';

    return `
            <section class="boss-method" data-method="${i}"${i ? ' hidden' : ''}>
                <dl class="facts">${facts}
                </dl>

                <h2 id="${id('worth-it')}">${i === 0 ? `Is ${name} worth it?` : `${name} with ${escapeHtml(m.label.toLowerCase())}: is it worth it?`}</h2>
                <p>
                    At <span data-f="price-source">today's</span> prices an average ${name} ${unit}${many ? ` (${escapeHtml(m.label.toLowerCase())})` : ''} drops
                    <strong data-f="loot-kill">${gp(m.lootTotal)}</strong> of loot and uses about <span data-f="supplies-kill">${gp(m.supplyTotal)}</span>
                    of supplies, so it makes <strong data-f="profit-kill">${signedGp(m.profitPerKill)}</strong> per ${unit}. At <span data-f="kph-label">${m.kph}</span> ${units} an hour
                    that is <strong data-f="profit-hour">${signedGp(m.profitPerHour)}</strong> an hour.
                </p>
                <p>${verdictText(b, m)}</p>
                <p>
                    The OSRS Wiki's own guide puts it at ${shortGp(m.wikiProfitPerHour)} GP an hour. The figures here use live prices
                    and count each drop at what it sells for after the 2% GE tax, so they can differ a little.
                </p>

                <div class="loot-calc">
                    <label for="${id('kph')}">${cap(units)} per hour</label>
                    <input id="${id('kph')}" class="field" type="number" inputmode="decimal" min="0.1" max="500" step="any" value="${m.kph}" data-f="kph">
                    <p>Profit per hour: <strong data-f="profit-hour" class="${m.profitPerHour < 0 ? 'text-loss' : 'text-profit'}">${signedGp(m.profitPerHour)}</strong></p>
                    <p class="table-note">Loot <span data-f="loot-hour">${gp(m.lootTotal * m.kph)}</span> minus supplies <span data-f="supplies-hour">${gp(m.supplyTotal * m.kph)}</span> an hour. ${m.kph} is the rate in the <a href="${wikiUrl(guidePage(m.guide))}">OSRS Wiki money making guide</a>; change it to your own.</p>
                </div>

                <h2 id="${id('loot')}">Loot per ${unit}${many ? `: ${escapeHtml(m.label.toLowerCase())}` : ''}</h2>
                <p>
                    Per ${unit} is how many of each item an average ${unit} gives, so rare drops show as "1 in" a number.
                    GP per ${unit} is what that adds to each ${unit}. Rows in gold drop 1 in 100 ${units} or rarer.
                </p>
                <div class="table-wrap">
                    <table class="market-table loot-table">
                        <thead>
                            <tr>
                                <th scope="col">Item</th>
                                <th scope="col">Per ${unit}</th>
                                <th scope="col">Sell price</th>
                                <th scope="col">Best use</th>
                                <th scope="col">GP per ${unit}</th>
                            </tr>
                        </thead>
                        <tbody>
${lootRows}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th scope="row" colspan="4">Loot per ${unit}</th>
                                <td class="col-profit" data-f="loot-cell">${num(m.lootTotal)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>${m.loot.length > TABLE_PREVIEW_ROWS ? `
                <div class="flex justify-center my-4">
                    <button type="button" class="btn loot-more" data-loot-more hidden>Show all ${m.loot.length} items</button>
                </div>` : ''}

                <h2 id="${id('supplies')}">Supplies per ${unit}</h2>
                <p>What the Wiki guide uses per ${unit}, priced at the instant-buy price. Things without a GE price, such as spell casts and weapon charges, use the guide's own value.</p>
                <div class="table-wrap">
                    <table class="market-table supply-table">
                        <thead>
                            <tr>
                                <th scope="col">Item</th>
                                <th scope="col">Per ${unit}</th>
                                <th scope="col">Buy price</th>
                                <th scope="col">Cost per ${unit}</th>
                            </tr>
                        </thead>
                        <tbody>
${supplyRows || '                            <tr><td colspan="4">No supplies listed.</td></tr>'}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th scope="row" colspan="3">Supplies per ${unit}</th>
                                <td class="col-loss" data-f="supplies-cell">${num(m.supplyTotal)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>

                <h2 id="${id('requirements')}">Requirements${many ? `: ${escapeHtml(m.label.toLowerCase())}` : ''}</h2>
                ${skills}
                ${quests}
                <p class="table-note">From the <a href="${wikiUrl(guidePage(m.guide))}">${escapeHtml(guidePage(m.guide))}</a> page on the OSRS Wiki${m.intensity ? `, which rates it ${escapeHtml(m.intensity.toLowerCase())} intensity` : ''}.</p>
            </section>`;
}

// The gear setups and dry calculator for this boss, when it has them
function planLinks(b, nameHtml) {
    const links = [
        GEAR_SLUGS.has(b.slug) && `<a href="/gear/${b.slug}">${nameHtml} gear setups</a> for 100m, 250m and 500m`,
        DRY_SLUGS.has(b.slug) && `<a href="/calculators/dry#${b.slug}">${nameHtml} dry calculator</a> for your drop luck`
    ].filter(Boolean);
    return links.length ? `            <h2 id="plan">Plan your kills</h2>
            <ul>
${links.map(link => `                <li>${link}</li>`).join('\n')}
            </ul>

` : '';
}

function bossPage(b, all, context) {
    const canonical = `${SITE}/bosses/${b.slug}`;
    const name = b.name;
    const nameHtml = escapeHtml(name);
    const updated = dateText(context.now);
    const m = b.main;
    const unit = b.unit;
    const units = UNIT_PLURAL[unit];
    const many = b.methods.length > 1;

    const alchItems = new Map();
    for (const method of b.methods) for (const d of method.loot) if (d.value.use === 'alch' && d.gp > 0) alchItems.set(d.item.id, d);
    const alchList = [...alchItems.values()];
    const best = b.methods.flatMap(x => x.loot).filter(d => d.item && d.value.sellPrice).sort((a, x) => x.value.sellPrice - a.value.sellPrice)[0];
    const bestQ = best ? Math.max(...b.methods.flatMap(x => x.loot).filter(d => d.item && d.item.id === best.item.id && d.q > 0).map(d => d.q)) : 0;
    const pet = b.untradeable.find(d => /^(pet |vorki|baby mole|hellpup|ikkle hydra|butch|baron|lil'viathan|wisp|muphin|nexling|little nightmare|scorpia's offspring|venenatis spiderling|vet'ion jr|callisto cub|prince black dragon|kalphite princess|pet dagannoth|noon|smol heredit|olmlet|lil' zik|tumeken's guardian|scurry|huberte|moxi|yami|dom|nid|abyssal orphan|sraracha|kraken|pet smoke devil|youngllef|bran)/i.test(d.item));

    const title = `${name} Profit per Hour & GP per ${cap(unit)} (OSRS)`;
    const description = `${name} makes about ${shortGp(m.profitPerHour)} GP an hour after supplies at today's GE prices${many ? ` (${m.label.toLowerCase()})` : ''}. Every drop priced, what to sell or alch, and supply costs.`.slice(0, 160);

    const picker = many ? `
            <div class="method-pick">
                <span id="method-label">Method</span>
                <div class="segmented" role="group" aria-labelledby="method-label">
${b.methods.map((x, i) => `                    <button type="button" data-method-btn="${i}" aria-pressed="${i === 0}">${escapeHtml(x.label)}</button>`).join('\n')}
                </div>
            </div>` : '';

    const others = all.filter(o => o.slug !== b.slug).sort((x, y) => y.main.profitPerHour - x.main.profitPerHour);
    const faq = [
        [`How much does ${name} make per hour?`, `At Grand Exchange prices on ${updated}, ${name}${many ? ` (${m.label.toLowerCase()})` : ''} makes about ${shortGp(m.profitPerHour)} GP an hour at ${m.kph} ${units} an hour: ${shortGp(m.lootTotal * m.kph)} of loot minus ${shortGp(m.supplyTotal * m.kph)} of supplies.`],
        [`How much is a ${name} ${unit} worth?`, `An average ${name} ${unit} drops about ${gp(m.lootTotal)} of loot on ${updated}, counting each drop at its instant-sell price after the 2% GE tax, or its high alch value if that is higher.`],
        best ? [`What is ${name}'s most valuable drop?`, `${best.item.name} is the most valuable drop on this page, selling for about ${shortGp(best.value.sellPrice)} GP on ${updated}. ${bestQ ? `It comes about ${perKillQty(bestQ).toLowerCase()} ${units}.` : ''}`.trim()] : null,
        pet ? [`What are the odds of the ${name} pet?`, `${pet.item} has a ${chanceText(pet.chance)} chance to drop each ${unit}.`] : null
    ].filter(Boolean);

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">${nameHtml} profit per hour and loot per ${unit}</h1>
            <p class="page-lead">Every ${nameHtml} drop and supply priced at today's Grand Exchange prices: profit per hour after supplies, what to sell, what to high alch, and how much comes from rare drops.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${updated}</time> and live below. Loot, supplies and kill rates from the OSRS Wiki's money making guides.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">

            <div class="boss-intro">
                <img src="${icon(b.icon)}" alt="" width="36" height="32">
                <p>${escapeHtml(b.intro)}</p>
            </div>
${picker}
${b.methods.map((x, i) => methodSection(b, x, i, context)).join('\n')}

            <h2 id="keep-or-alch">What to sell and what to alch</h2>
            ${alchList.length
                ? `<p>At today's prices these ${nameHtml} drops are worth more cast with High Level Alchemy than sold on the GE, once you pay for the nature rune:</p>
            <ul class="alch-list">
${alchList.map(d => `                <li><a href="/items/${nameToSlug(d.item.name)}">${escapeHtml(d.item.name)}</a>: high alchs for ${gp(d.value.alch)} after the nature rune, but sells for ${gp(d.value.ge)} after tax</li>`).join('\n')}
            </ul>
            <p>Sell everything else on the Grand Exchange. The Best use column updates with live prices.</p>`
                : `<p>At today's prices every ${nameHtml} drop with a GE price sells for more than it alchs for, so sell it all. The Best use column updates with live prices if that changes.</p>`}
${b.untradeable.length ? `
            <h2 id="untradeable">Drops you can't sell on the GE</h2>
            <p>These ${nameHtml} drops can't be sold on the Grand Exchange, so the loot value leaves them out unless the Wiki guide values them. Clue scrolls and keys can still lead to good rewards. Chance is per ${unit}.</p>
            <ul class="chance-list">
${b.untradeable.map(d => `                <li><span>${escapeHtml(d.item)}</span><span>${chanceText(d.chance)}</span></li>`).join('\n')}
            </ul>` : ''}

            <h2 id="faq">${nameHtml} FAQ</h2>
${faq.map(([q, a]) => `            <h3>${escapeHtml(q)}</h3>
            <p>${escapeHtml(a)}</p>`).join('\n')}

${planLinks(b, nameHtml)}            <h2 id="other-bosses">Other bosses by profit per hour</h2>
            <ul class="chance-list boss-links">
${others.map(o => `                <li><a href="/bosses/${o.slug}">${escapeHtml(o.name)}</a><span>${shortGp(o.main.profitPerHour)}/hr</span></li>`).join('\n')}
            </ul>
            <p><a href="/bosses/">Compare every boss and raid</a></p>

            <p class="guide-meta mt-8">
                Loot, supplies and kills per hour come from the OSRS Wiki's money making guides${b.data.page ? `, and the drops you can't sell from the <a href="${wikiUrl(b.data.page)}">${escapeHtml(b.data.page)} page</a>` : ''}
                (CC BY-NC-SA 3.0), checked ${dateText(new Date(b.data.fetched))}. Prices come from the
                <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>

        </main>
`;

    const schema = [
        {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: `${name} profit per hour and loot per ${unit}`,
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
        data: { page: 'boss', methods: b.methods.map(methodData) }
    });
}

// ---------- Hub page ----------

function hubPage(all, context) {
    const canonical = `${SITE}/bosses/`;
    const ranked = [...all].sort((a, b) => b.main.profitPerHour - a.main.profitPerHour);
    const updated = dateText(context.now);
    const rows = ranked.map(b => `                        <tr data-boss-row="${b.slug}">
                            <th scope="row"><a href="/bosses/${b.slug}"><img src="${icon(b.icon)}" alt="" width="27" height="24" loading="lazy"><span>${escapeHtml(b.name)}${b.methods.length > 1 ? `<small>${escapeHtml(b.main.label)}</small>` : ''}</span></a></th>
                            <td class="${b.main.profitPerHour < 0 ? 'col-loss' : 'col-profit'}" data-field="profit-hour">${shortGp(b.main.profitPerHour)}</td>
                            <td data-field="loot-kill">${num(b.main.lootTotal)}</td>
                            <td class="col-loss" data-field="supplies-kill">${num(b.main.supplyTotal)}</td>
                            <td>${b.main.kph}</td>
                            <td class="col-margin" data-field="rare">${Math.round(b.main.rareShare * 100)}%</td>
                        </tr>`).join('\n');

    const title = 'OSRS Boss Money Making: Profit per Hour for Every Boss (Live)';
    const description = `${all.length} OSRS bosses and raids ranked by profit per hour after supplies at live GE prices: Vorkath, Zulrah, DT2, Nex, CoX, ToB, ToA and more.`;

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">OSRS boss loot and profit per hour</h1>
            <p class="page-lead">${all.length} bosses and raids ranked by profit per hour after supplies, at today's Grand Exchange prices.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${updated}</time> and live below.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">

            <p>
                Loot, supplies and kills per hour come from the OSRS Wiki's money making guides. Every drop is
                valued at its latest instant-sell price after the 2% GE tax, or its high alch value if that pays
                more, and every supply at its instant-buy price. For raids, the Colosseum and the Gauntlet, "per kill"
                means per raid or run.
            </p>

            <div class="table-wrap">
                <table class="market-table hub-table">
                    <thead>
                        <tr>
                            <th scope="col">Boss</th>
                            <th scope="col">Profit/hr</th>
                            <th scope="col">Loot per kill</th>
                            <th scope="col">Supplies per kill</th>
                            <th scope="col">Kills/hr</th>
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
                <strong>Profit/hr</strong> is loot minus supplies at the kills per hour in the Wiki guide, using the
                first method on each boss's page. Bosses with several methods, such as Vorkath with a lance or a
                crossbow, show the others on their own page.
            </p>
            <p>
                <strong>From rares</strong> is the share of the loot that comes from drops of 1 in 100 kills or
                rarer. A high share means the average depends on uniques: most hours earn much less, and the
                occasional big drop makes up the rest. A low share means steady loot that pays close to the
                average every hour.
            </p>
            <p>
                Open a boss for its full loot and supply tables, what to sell and what to alch, the drops you can't
                sell, requirements, and a calculator for your own kills per hour.
            </p>

            <p class="guide-meta mt-8">
                Data from the <a href="https://oldschool.runescape.wiki/w/Money_making_guide">OSRS Wiki money making guides</a> (CC BY-NC-SA 3.0).
                Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>

        </main>
`;

    const schema = [{
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'OSRS bosses by profit per hour',
        itemListElement: ranked.map((b, i) => ({ '@type': 'ListItem', position: i + 1, name: `${b.name} profit per hour`, url: `${SITE}/bosses/${b.slug}` }))
    }];

    return makePage({
        title, description, canonical, image: icon(ranked[0].icon), schema, body,
        breadcrumb: [{ name: 'Boss loot', url: canonical }],
        data: { page: 'hub', bosses: ranked.map(b => ({ slug: b.slug, ...methodData(b.main) })) }
    });
}

// ---------- Build ----------

let makePage;

// Called by build.js every day with the prices it already fetched. Returns, for item pages, a map
// of item id -> bosses that drop it.
function buildBossPages(mapping, latest, options = {}) {
    const dashboardTemplate = fs.readFileSync(path.join(__dirname, 'dev.html'), 'utf8');
    makePage = makeShell(dashboardTemplate);
    const now = options.now || new Date();
    const context = { now, today: now.toISOString().slice(0, 10) };
    const itemsByName = new Map(mapping.map(item => [item.name.toLowerCase(), item]));
    const all = BOSSES.map(boss => priceBoss(loadBoss(boss), itemsByName, latest));

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const expected = new Set(['index.html', ...all.map(b => `${b.slug}.html`)]);
    for (const file of fs.readdirSync(OUT_DIR)) {
        if (file.endsWith('.html') && !expected.has(file)) fs.unlinkSync(path.join(OUT_DIR, file));
    }
    fs.writeFileSync(path.join(OUT_DIR, 'index.html'), hubPage(all, context));
    for (const b of all) fs.writeFileSync(path.join(OUT_DIR, `${b.slug}.html`), bossPage(b, all, context));
    console.log(`🐲 Built ${all.length} boss loot pages in /bosses/`);
    return bossDropIndex(all);
}

// item id -> [{ slug, name }] of bosses that drop it, the ones that drop the most of it first
function bossDropIndex(all) {
    const index = new Map();
    for (const b of all) {
        const most = new Map();
        for (const m of b.methods) for (const d of m.loot) if (d.item && d.ge) most.set(d.item.id, Math.max(most.get(d.item.id) || 0, d.q));
        for (const [id, q] of most) {
            if (!index.has(id)) index.set(id, []);
            index.get(id).push({ slug: b.slug, name: b.name, perKill: q });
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

module.exports = {
    buildBossPages, bossPagePaths, BOSSES,
    // Shared with the other generated sections through page-kit.js
    makeShell, BOSS_ASSETS, SITE, DATA_DIR, PRICES,
    escapeHtml, inlineJSON, nameToSlug, num, gp, signedGp, shortGp, chanceText, dateText, listText,
    fetchJSON, geTaxPerItem
};
