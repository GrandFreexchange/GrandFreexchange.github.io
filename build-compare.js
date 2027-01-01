#!/usr/bin/env node
/* Item comparisons: /compare/ (every comparison, and the best upgrade for your GP) and
   /compare/<a>-vs-<b>. Copy comes from compare-config.js, stats from data/compare/stats.json.
   build.js rebuilds the pages every day. By hand:
     node build-compare.js           rebuild the pages at today's prices
     node build-compare.js --stats   pull the stats from the OSRS Wiki again, then rebuild */

const fs = require('fs');
const path = require('path');
const kit = require('./page-kit.js');
const { COMPARISONS, UPGRADES, PARTS } = require('./compare-config.js');
const gear = require('./gear-config.js');
const { SITE, escapeHtml, num, shortGp } = kit;

const STATS_FILE = path.join(__dirname, 'data', 'compare', 'stats.json');
const WIKI_API = 'https://oldschool.runescape.wiki/api.php';

// key, label, Wiki field, unit
const STATS = [
    ['str', 'Melee strength', 'strength_bonus'], ['rstr', 'Ranged strength', 'ranged_strength_bonus'], ['mdmg', 'Magic damage', 'magic_damage_bonus', '%'],
    ['aStab', 'Stab accuracy', 'stab_attack_bonus'], ['aSlash', 'Slash accuracy', 'slash_attack_bonus'], ['aCrush', 'Crush accuracy', 'crush_attack_bonus'],
    ['aMagic', 'Magic accuracy', 'magic_attack_bonus'], ['aRange', 'Ranged accuracy', 'range_attack_bonus'],
    ['dStab', 'Stab defence', 'stab_defence_bonus'], ['dSlash', 'Slash defence', 'slash_defence_bonus'], ['dCrush', 'Crush defence', 'crush_defence_bonus'],
    ['dMagic', 'Magic defence', 'magic_defence_bonus'], ['dRange', 'Ranged defence', 'range_defence_bonus'],
    ['pray', 'Prayer', 'prayer_bonus'], ['speed', 'Ticks per attack', 'weapon_attack_speed']
];
const METRICS = { str: 'melee strength', rstr: 'ranged strength', mdmg: 'magic damage' };
const point = key => key === 'mdmg' ? '+1% magic damage' : `+1 ${METRICS[key]}`;

// ---------- Stats from the Wiki ----------

const allItems = () => [...new Set([
    ...COMPARISONS.flatMap(c => [...c.a.items, ...c.b.items]),
    ...Object.values(UPGRADES).flat(2)
])];

async function pullStats() {
    const fields = ['page_name_sub', ...STATS.map(s => s[2])].map(f => `'${f}'`).join(',');
    const pull = async name => {
        const query = `bucket('infobox_bonuses').select(${fields}).where('page_name',${JSON.stringify(name)}).run()`;
        const json = await kit.fetchJSON(`${WIKI_API}?action=bucket&format=json&query=${encodeURIComponent(query)}`);
        const rows = json.bucket || [];
        // Pages with several versions: take the one you wear
        const version = row => (row.page_name_sub.split('#')[1] || '').toLowerCase();
        const row = ['charged', 'restored', 'undamaged', 'new', 'active', 'normal', ''].map(v => rows.find(r => version(r) === v)).find(Boolean) || rows[0];
        if (!row) throw new Error(`No Wiki stats for ${name}`);
        return [name, Object.fromEntries(STATS.map(([key, , field]) => [key, Number(row[field]) || 0]).filter(([, v]) => v))];
    };
    const names = allItems();
    const stats = {};
    for (let i = 0; i < names.length; i += 5) {
        Object.assign(stats, Object.fromEntries(await Promise.all(names.slice(i, i + 5).map(pull))));
    }
    fs.mkdirSync(path.dirname(STATS_FILE), { recursive: true });
    const body = Object.entries(stats).map(([name, s]) => `        ${JSON.stringify(name)}: ${JSON.stringify(s)}`).join(',\n');
    fs.writeFileSync(STATS_FILE, `{\n    "source": "https://oldschool.runescape.wiki/ (CC BY-NC-SA 3.0)",\n    "updated": "${new Date().toISOString().slice(0, 10)}",\n    "items": {\n${body}\n    }\n}\n`);
    console.log(`📋 Saved stats for ${Object.keys(stats).length} items`);
}

// ---------- Sides, prices and stats ----------

function partsOf(name, m) {
    const recipe = PARTS[name] || gear.PARTS[name];
    return (recipe ? recipe.parts : [[name, 1]]).map(([part, n]) => [m.item(part).id, n]);
}

function resolveSide(side, m, stats) {
    const parts = side.items.flatMap(name => partsOf(name, m));
    const totals = {};
    for (const name of side.statsFrom || side.items) {
        for (const [key, value] of Object.entries(stats.items[name])) totals[key] = (totals[key] || 0) + value;
    }
    const buy = parts.reduce((sum, [id, n]) => sum + m.buy(id) * n, 0);
    if (!buy) throw new Error(`Compare: no price for ${side.name}`);
    return { ...side, parts, stats: totals, buy, sell: parts.reduce((sum, [id, n]) => sum + m.sellNet(id) * n, 0), icon: kit.icon(parts[0][0]) };
}

function resolveUpgrades(m, stats) {
    return Object.entries(UPGRADES).map(([metric, pairs]) => ({
        metric,
        rows: pairs.map(([from, to]) => {
            const gain = (stats.items[to][metric] || 0) - (stats.items[from][metric] || 0);
            if (gain <= 0) throw new Error(`Compare: ${from} to ${to} gives no ${METRICS[metric]}`);
            const row = { from, to, gain, old: partsOf(from, m), next: partsOf(to, m) };
            row.cost = row.next.reduce((s, [id, n]) => s + m.buy(id) * n, 0) - row.old.reduce((s, [id, n]) => s + m.sellNet(id) * n, 0);
            return row;
        }).sort((x, y) => x.cost / x.gain - y.cost / y.gain)
    }));
}

const pricesFor = (ids, m) => Object.fromEntries([...new Set(ids)].map(id => [id, { high: m.buy(id), low: m.sell(id) }]));
const pageTitle = c => c.title || `${c.a.name} vs ${c.b.name}`;
const signed = (value, unit = '') => value === 0 ? '0' : `${value > 0 ? '+' : '−'}${Math.abs(value)}${unit}`;

function itemLinks(side, m) {
    return [...new Map(side.parts.map(([id, n]) => [id, n]))].map(([id]) => {
        const item = m.item(id);
        return `<li>${kit.itemLink(item)}</li>`;
    }).join('\n                    ');
}

// ---------- One comparison ----------

function comparePage(c, all, upgrades, m, context) {
    const canonical = `${SITE}/compare/${c.slug}`;
    const { a, b } = c;
    const heading = pageTitle(c);
    const gap = a.buy - b.buy;
    const cost = a.buy - b.sell;
    const gain = c.metric ? (a.stats[c.metric] || 0) - (b.stats[c.metric] || 0) : 0;
    // Google cuts titles off around 60 characters
    const title = [`${heading} in OSRS: Worth It? (Live Prices)`, `${heading}: Worth It? (OSRS)`].find((t, i) => i || t.length <= 62);
    const description = [
        `${heading} compared for OSRS: stats side by side, when each one wins and today's price gap of ${shortGp(Math.abs(gap))} GP from the live GE.`,
        `${heading} in OSRS: stats side by side, when each one wins and today's ${shortGp(Math.abs(gap))} GP price gap.`
    ].find(d => d.length <= 160);
    const rows = STATS.filter(([key]) => (a.stats[key] || 0) !== 0 || (b.stats[key] || 0) !== 0).map(([key, label, , unit = '']) => {
        const x = a.stats[key] || 0;
        const y = b.stats[key] || 0;
        const diff = x - y;
        const better = key === 'speed' ? diff < 0 : diff > 0;
        return `                            <tr>
                                <th scope="row">${label}</th>
                                <td>${key === 'speed' ? x : signed(x, unit)}</td>
                                <td>${key === 'speed' ? y : signed(y, unit)}</td>
                                <td${diff ? ` class="${better ? 'col-profit' : 'col-loss'}"` : ''}>${signed(diff, unit)}</td>
                            </tr>`;
    }).join('\n');
    const faq = [
        [`Is ${a.label === a.name ? a.name : a.name} worth it over ${b.name}?`, c.verdict],
        [`How much does it cost to upgrade from ${b.name} to ${a.name}?`, `On ${context.updated}, about ${shortGp(cost)} GP if you sell your ${b.name} first. ${a.name} ${a.items.length > 1 ? 'cost' : 'costs'} ${shortGp(a.buy)} GP and you get back ${shortGp(b.sell)} GP after the 2% GE tax.`]
    ];
    const related = all.filter(o => o !== c);
    const list = points => points.map(p => `                    <li>${p}</li>`).join('\n');

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">${heading}</h1>
            <p class="page-lead">${c.verdict}</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time> and live below.</p>
        </div>

        <main>
            <section class="card p-4 md:p-6 mb-6" aria-label="Price and stats">
                <dl class="facts">
                    <div><dt>${a.label}</dt><dd data-f="a">${shortGp(a.buy)}</dd></div>
                    <div><dt>${b.label}</dt><dd data-f="b">${shortGp(b.buy)}</dd></div>
                    <div><dt>Upgrade cost after selling</dt><dd class="text-gold" data-f="cost">${shortGp(cost)}</dd></div>
                    ${gain > 0
        ? `<div><dt>Each ${point(c.metric)}</dt><dd data-f="per">${shortGp(cost / gain)}</dd></div>`
        : `<div><dt>Price difference</dt><dd data-f="ratio">${ratioText(a.buy / b.buy)}</dd></div>`}
                </dl>
                <div class="compare-earn">
                    <label for="compare-hour">If you earn (m GP an hour)</label>
                    <input id="compare-hour" class="field" type="number" inputmode="decimal" min="0.1" step="any" value="5">
                    <p>the upgrade takes <strong data-f="hours">${hoursText(cost / 5e6)}</strong>.</p>
                </div>
                <div class="table-wrap">
                    <table class="market-table compare-table">
                        <thead>
                            <tr>
                                <th scope="col">Stat</th>
                                <th scope="col">${a.label}</th>
                                <th scope="col">${b.label}</th>
                                <th scope="col">Difference</th>
                            </tr>
                        </thead>
                        <tbody>
${rows}
                        </tbody>
                    </table>
                </div>
                ${c.note ? `<p class="table-note">${c.note}</p>\n                ` : ''}${kit.priceStatus(context.updated)}
            </section>

            <section class="card p-6 md:p-10 prose-site">
                <h2 id="difference">What the difference means</h2>
                <p>${c.why}</p>

                <h2 id="buy-a">Buy ${a.label} if</h2>
                <ul>
${list(c.pickA)}
                </ul>

                <h2 id="buy-b">Buy ${b.label} if</h2>
                <ul>
${list(c.pickB)}
                </ul>

                <h2 id="prices">Price charts</h2>
                <ul>
                    ${itemLinks(a, m)}
                    ${itemLinks(b, m)}
                </ul>

                <h2 id="faq">${heading} FAQ</h2>
${kit.faqHtml(faq)}

                <h2 id="more">More comparisons</h2>
                <ul class="chance-list boss-links">
${related.map(o => `                    <li><a href="/compare/${o.slug}">${pageTitle(o)}</a><span>${shortGp(o.a.buy - o.b.sell)}</span></li>`).join('\n')}
                </ul>
                <p>See the <a href="/compare/#best-upgrades">best upgrades for your GP</a> or full <a href="/gear/">gear setups by budget</a>.</p>

                <p class="guide-meta mt-8">
                    Stats and effects come from the <a href="https://oldschool.runescape.wiki/">OSRS Wiki</a> (CC BY-NC-SA 3.0), checked ${kit.dateText(new Date(context.stats.updated))}.
                    Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
                </p>
            </section>
        </main>
`;
    return context.page({
        title, description, canonical, image: a.icon, body,
        schema: [
            kit.articleSchema({ headline: `${heading} in OSRS`, description, url: canonical, image: a.icon, published: '2027-01-01', modified: context.today }),
            kit.faqSchema(faq)
        ],
        breadcrumb: [{ name: 'Compare items', url: `${SITE}/compare/` }, { name: heading, url: canonical }],
        data: { page: 'compare', a: a.parts, b: b.parts, gain, prices: pricesFor([...a.parts, ...b.parts].map(p => p[0]), m) }
    });
}

const ratioText = r => `${r >= 10 ? num(r) : (Math.round(r * 10) / 10)}x the price`;
const hoursText = h => h < 1 ? 'under an hour' : `${h >= 10 ? num(h) : Math.round(h * 10) / 10} hours`;

// ---------- Every comparison ----------

function hubPage(all, upgrades, m, context) {
    const canonical = `${SITE}/compare/`;
    const best = upgrades.map(u => u.rows[0]);
    const rows = all.map((c, i) => `                        <tr data-compare-row="${i}">
                            <th scope="row"><a href="/compare/${c.slug}"><img src="${c.a.icon}" alt="" width="27" height="24"><span>${pageTitle(c)}</span></a></th>
                            <td data-f="a">${shortGp(c.a.buy)}</td>
                            <td data-f="b">${shortGp(c.b.buy)}</td>
                            <td data-f="cost" class="col-margin">${shortGp(c.a.buy - c.b.sell)}</td>
                        </tr>`).join('\n');
    const table = (u, t) => `
            <h3 id="best-${u.metric}">${{ str: 'Melee', rstr: 'Ranged', mdmg: 'Magic' }[u.metric]}</h3>
            <div class="table-wrap">
                <table class="market-table upgrade-table">
                    <thead>
                        <tr>
                            <th scope="col">Upgrade</th>
                            <th scope="col">Gain</th>
                            <th scope="col">Cost</th>
                            <th scope="col">Per ${u.metric === 'mdmg' ? '+1%' : '+1'}</th>
                        </tr>
                    </thead>
                    <tbody data-upgrades="${t}">
${u.rows.map((r, i) => `                        <tr data-upgrade="${i}">
                            <th scope="row">${kit.itemLink(m.item(r.next[0][0]), r.to)}<small>from ${escapeHtml(r.from)}</small></th>
                            <td>+${r.gain}${u.metric === 'mdmg' ? '%' : ''}</td>
                            <td data-f="cost">${shortGp(r.cost)}</td>
                            <td data-f="per" class="col-margin">${shortGp(r.cost / r.gain)}</td>
                        </tr>`).join('\n')}
                    </tbody>
                </table>
            </div>`;
    const faq = [
        ['What is the best gear upgrade for GP in OSRS?', `At prices on ${context.updated}, the cheapest damage per GP is the ${best[0].to} for melee, the ${best[1].to} for ranged and the ${best[2].to} for magic. The tables above rank every step.`],
        ['Should I upgrade my weapon or my armour first?', 'Your weapon, nearly always. After that, work through the tables above from the top: amulets, gloves and rings tend to beat body and leg pieces.'],
        ['Why is the upgrade cost lower than the price difference?', 'It isn\'t always. We take off what you get for selling your old item, at the instant-sell price after the 2% GE tax. Untradeable items have nothing to sell back.']
    ];
    const title = 'OSRS Item Comparisons: Is the Upgrade Worth It? (Live)';
    const description = 'Compare OSRS gear with live GE prices: Shadow vs Sang, Torva vs Bandos, Tbow vs Bowfa and more, plus the best upgrades ranked by GP per point.';
    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">OSRS Item Comparisons</h1>
            <p class="page-lead">Is the better item worth the extra GP? Pick a pair for the stats, a short verdict and today's price gap.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time> and live below.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">
            <div class="table-wrap">
                <table class="market-table compare-hub-table">
                    <thead>
                        <tr>
                            <th scope="col">Comparison</th>
                            <th scope="col">First</th>
                            <th scope="col">Second</th>
                            <th scope="col">Upgrade cost</th>
                        </tr>
                    </thead>
                    <tbody>
${rows}
                    </tbody>
                </table>
            </div>
            <p class="table-note">Upgrade cost is the first item's price, less what you get for selling the second.</p>
            ${kit.priceStatus(context.updated)}

            <h2 id="best-upgrades">Best upgrades for your GP</h2>
            <p>
                Single-slot upgrades, ranked by what each extra point of strength or magic damage costs after selling the old item. Accuracy and
                defence aren't counted, so treat this as a buying order, not the whole story.
            </p>
${upgrades.map(table).join('\n')}

            <h2 id="faq">Upgrade FAQ</h2>
${kit.faqHtml(faq)}

            <h2 id="more">Full setups</h2>
            <p>See <a href="/gear/">budget gear setups</a> for complete 100m, 250m and 500m sets at raids and bosses.</p>

            <p class="guide-meta mt-8">
                Stats come from the <a href="https://oldschool.runescape.wiki/">OSRS Wiki</a> (CC BY-NC-SA 3.0), checked ${kit.dateText(new Date(context.stats.updated))}.
                Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>
        </main>
`;
    const ids = [...all.flatMap(c => [...c.a.parts, ...c.b.parts]), ...upgrades.flatMap(u => u.rows.flatMap(r => [...r.old, ...r.next]))].map(p => p[0]);
    return context.page({
        title, description, canonical, image: all[0].a.icon, body,
        schema: [kit.listSchema('OSRS item comparisons', all.map(c => [pageTitle(c), `${SITE}/compare/${c.slug}`])), kit.faqSchema(faq)],
        breadcrumb: [{ name: 'Compare items', url: canonical }],
        data: {
            page: 'compare-hub',
            pairs: all.map(c => ({ a: c.a.parts, b: c.b.parts })),
            upgrades: upgrades.map(u => u.rows.map(r => ({ old: r.old, next: r.next, gain: r.gain }))),
            prices: pricesFor(ids, m)
        }
    });
}

function buildComparePages(mapping, latest, options = {}) {
    const m = kit.market(mapping, latest);
    const now = options.now || new Date();
    const stats = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    const context = { now, today: now.toISOString().slice(0, 10), updated: kit.dateText(now), page: kit.toolShell(), stats };
    const all = COMPARISONS.map(c => ({ ...c, a: resolveSide(c.a, m, stats), b: resolveSide(c.b, m, stats) }));
    const upgrades = resolveUpgrades(m, stats);
    const pages = { 'index.html': hubPage(all, upgrades, m, context) };
    for (const c of all) pages[`${c.slug}.html`] = comparePage(c, all, upgrades, m, context);
    kit.writeSection('compare', pages);
    console.log(`⚖️ Built ${all.length} item comparisons in /compare/`);
    return { all, upgrades };
}

const comparePagePaths = () => ['/compare/', ...COMPARISONS.map(c => `/compare/${c.slug}`)];

if (require.main === module) {
    (async () => {
        if (process.argv.includes('--stats')) await pullStats();
        await kit.runAlone(buildComparePages);
    })().catch(err => { console.error(`❌ ${err.message}`); process.exit(1); });
}

module.exports = { buildComparePages, comparePagePaths };
