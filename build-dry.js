#!/usr/bin/env node
/* The drop "dry" calculator: /calculators/dry. Kill count in, how dry or lucky you are and the kills
   left for a 90% chance out, with what the missing drops are worth at today's GE prices.

   Rates come from data/boss-loot (the OSRS Wiki drop tables behind the boss pages) and dry-config.js.
   build.js rebuilds the page every day; `node build-dry.js` rebuilds it on its own.
   assets/tools.js does the sums in the browser. */

const fs = require('fs');
const path = require('path');
const kit = require('./page-kit.js');
const { killsFor } = require('./assets/tools.js');
const { DRY_BOSSES, THREE_HIT_DROPS, MAKES } = require('./dry-config.js');
const { SITE, escapeHtml, num, icon } = kit;

const FILE = path.join(__dirname, 'calculators', 'dry.html');
const CANONICAL = `${SITE}/calculators/dry`;

// The drops in the "kills needed" table: [boss slug, drop]
const POPULAR = [
    ['vorkath', 'Vorki'], ['zulrah', 'Tanzanite fang'], ['cerberus', 'Primordial crystal'], ['alchemical-hydra', 'Hydra\'s claw'],
    ['araxxor', 'Araxyte fang'], ['corrupted-gauntlet', 'Enhanced crystal weapon seed'], ['vardorvis', 'Ultor vestige'],
    ['the-whisperer', 'Bellator vestige'], ['yama', 'Oathplate chest'], ['maggot-king', 'Elder venator fang'],
    ['doom-of-mokhaiotl', 'Avernic treads'], ['general-graardor', 'Bandos chestplate'], ['commander-zilyana', 'Armadyl crossbow'],
    ['corporeal-beast', 'Elysian sigil'], ['chambers-of-xeric', 'Twisted bow'], ['theatre-of-blood', 'Scythe of Vitur (uncharged)'],
    ['tombs-of-amascut', 'Tumeken\'s shadow (uncharged)'], ['the-fractured-archive', 'Obligator (uncharged)'],
    ['phosanis-nightmare', 'Inquisitor\'s mace'], ['callisto', 'Callisto cub']
];

// ---------- Data ----------

function loadBosses(m) {
    const { BOSSES } = kit;
    return DRY_BOSSES.map(config => {
        const dataSlug = config.data || config.slug;
        const file = path.join(kit.DATA_DIR, `${dataSlug}.json`);
        const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
        const onSite = BOSSES.find(b => b.slug === dataSlug);

        const chanceOf = name => {
            if (config.method !== undefined) {
                const out = data.methods[config.method].outputs.find(o => o.name === name);
                if (!out || out.perHour) throw new Error(`${config.slug}: no per-run rate for "${name}"`);
                return out.qty;
            }
            const lines = data.drops.filter(d => d.item === name);
            if (!lines.length) throw new Error(`${config.slug}: "${name}" isn't in its drop table`);
            return 1 - lines.reduce((miss, d) => miss * Math.pow(1 - d.rate, d.rolls), 1);
        };
        const choice = config.choice ? { selected: 0, ...config.choice } : null;
        const drops = [...config.drops.map(d => typeof d === 'string' ? { name: d, p: chanceOf(d) } : d), ...(config.extra || [])];
        return {
            slug: config.slug,
            name: config.name || (onSite && onSite.name),
            group: config.group || 'Bosses',
            unit: config.unit || (onSite && onSite.unit) || 'kill',
            page: onSite ? `/bosses/${dataSlug}` : null,
            note: config.note || '',
            any: config.any || null,
            choice,
            drops: drops.map(d => {
                const item = m.has(d.name) ? m.item(d.name) : null;
                const makes = !item && MAKES[d.name];
                return {
                    name: d.name,
                    p: d.p,
                    need: THREE_HIT_DROPS.has(d.name) ? 3 : 1,
                    id: item ? item.id : 0,
                    makes: makes ? { id: m.item(makes[0]).id, name: makes[0], share: makes[1], parts: makes[2].map(([n, q]) => [m.item(n).id, q]) } : null
                };
            })
        };
    });
}

// What a drop is worth after tax. Untradeable parts count as their share of what they make
function dropValue(d, m) {
    if (d.id) return m.sellNet(d.id);
    if (!d.makes) return 0;
    const parts = d.makes.parts.reduce((sum, [id, qty]) => sum + m.buy(id) * qty, 0);
    return Math.max((m.sellNet(d.makes.id) - parts) / d.makes.share, 0);
}

const rateText = p => `1 in ${1 / p >= 100 ? num(1 / p) : (Math.round(10 / p) / 10).toLocaleString('en-US')}`;
const scale = b => b.choice ? b.choice.options[b.choice.selected][1] : 1;

// ---------- Page ----------

function buildDryPage(mapping, latest, options = {}) {
    const m = kit.market(mapping, latest);
    const now = options.now || new Date();
    const updated = kit.dateText(now);
    const bosses = loadBosses(m);
    const first = bosses.find(b => b.slug === 'vorkath');

    const groups = [...new Set(bosses.map(b => b.group))];
    const select = groups.map(group => `                            <optgroup label="${group}">
${bosses.filter(b => b.group === group).map(b => `                                <option value="${b.slug}"${b === first ? ' selected' : ''}>${escapeHtml(b.name)}</option>`).join('\n')}
                            </optgroup>`).join('\n');

    const dropRow = (d, p) => `                            <tr>
                                <th scope="row">${d.id ? kit.itemLink(m.item(d.id)) : escapeHtml(d.name)}<small>${rateText(p)}</small></th>
                                <td><input class="field" type="number" value="0" min="0" aria-label="${escapeHtml(d.name)} drops received" disabled></td>
                                <td>–</td>
                                <td>–</td>
                                <td>${num(killsFor(0.9, p, d.need))}</td>
                                <td class="col-profit">${d.id ? num(dropValue(d, m)) : '–'}</td>
                            </tr>`;

    const popular = POPULAR.map(([slug, name]) => {
        const b = bosses.find(x => x.slug === slug);
        const d = b.drops.find(x => x.name === name);
        if (!d) throw new Error(`Dry calculator: no ${name} at ${slug}`);
        const p = d.p * scale(b);
        const setup = b.choice ? ` (${b.choice.options[b.choice.selected][0].toLowerCase()}${/points/.test(b.choice.label) ? ' points' : ''})` : '';
        return `                        <tr>
                            <th scope="row">${d.id ? kit.itemLink(m.item(d.id), d.name.replace(' (uncharged)', '')) : escapeHtml(d.name)}<small>${b.page ? `<a href="${b.page}">${escapeHtml(b.name)}</a>` : escapeHtml(b.name)}${escapeHtml(setup)}</small></th>
                            <td>${rateText(p)}</td>
                            <td>${num(killsFor(0.5, p, d.need))}</td>
                            <td class="col-margin">${num(killsFor(0.9, p, d.need))}</td>
                            <td>${num(killsFor(0.99, p, d.need))}</td>
                        </tr>`;
    }).join('\n');

    const corp = 1 / 4095;
    const faq = [
        ['What does going dry mean in OSRS?', 'Going dry means passing the drop rate without getting the drop. A 1 in 500 drop isn\'t guaranteed at 500 kills: about 37% of players are still waiting at that point, 13.5% at 1,000 kills and 5% at 1,500.'],
        ['Does being dry make the next kill more likely to drop?', 'No, not for normal drops. Every kill is a fresh roll, so the kills for a 90% chance stay the same however dry you are. The four Desert Treasure II vestiges are the exception, because they count three hidden hits before they drop.'],
        ['How many kills do I need for a 90% chance?', 'About 2.3 times the drop rate. A 1 in 100 drop takes 230 kills for a 90% chance, a 1 in 500 drop takes 1,151 and a 1 in 5,000 pet takes 11,512.'],
        ['How dry can you go?', `There is no limit. One player in 100 goes 4.6 times the drop rate without the drop. For the Elysian sigil (1 in 4,095) that is ${num(killsFor(0.99, corp, 1))} Corporeal Beast kills.`]
    ];

    const title = 'OSRS Dry Calculator: Drop Chance, Luck and Kills Needed';
    const description = `OSRS dry calculator for ${bosses.length - 1} bosses and raids. Enter your kill count to see how dry you are, kills left for a 90% chance, and the GP you're missing.`;

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">OSRS dry calculator</h1>
            <p class="page-lead">How dry or lucky you are on any boss or raid, how many more kills give you a 90% chance, and what your missing drops are worth today.</p>
        </div>

        <main>
            <section class="card p-4 md:p-6 mb-6" aria-label="Dry calculator">
                <div class="tool-form">
                    <div class="tool-field tool-field-wide">
                        <label for="dry-boss">Boss or raid</label>
                        <select id="dry-boss" class="field">
${select}
                        </select>
                    </div>
                    <div class="tool-field">
                        <label for="dry-kc" id="dry-kc-label">Your kill count</label>
                        <input id="dry-kc" class="field" type="number" inputmode="numeric" min="0" max="1000000" value="1000">
                    </div>
                    <div class="tool-field" id="dry-choice-field" hidden>
                        <label for="dry-choice" id="dry-choice-label">Team size</label>
                        <select id="dry-choice" class="field"></select>
                    </div>
                </div>

                <p class="tool-result" id="dry-result" aria-live="polite">Enter your kill count, then how many of each drop you have.</p>

                <div class="table-wrap">
                    <table class="market-table dry-table">
                        <thead>
                            <tr>
                                <th scope="col">Drop</th>
                                <th scope="col">You have</th>
                                <th scope="col">Expected</th>
                                <th scope="col">Your luck</th>
                                <th scope="col">Kills for 90%</th>
                                <th scope="col">Worth each</th>
                            </tr>
                        </thead>
                        <tbody id="dry-body">
${first.drops.map(d => dropRow(d, d.p)).join('\n')}
                        </tbody>
                    </table>
                </div>
                <p class="table-note" id="dry-note"></p>

                <dl class="facts facts-three" id="dry-gp">
                    <div><dt>Expected from these drops</dt><dd data-f="expected">–</dd></div>
                    <div><dt>What you got</dt><dd data-f="got">–</dd></div>
                    <div><dt data-f="gap-label">Difference</dt><dd data-f="gap">–</dd></div>
                </dl>
                ${kit.priceStatus(updated)}

                <details class="tool-more">
                    <summary>Use your own drop rate</summary>
                    <div class="tool-form">
                        <div class="tool-field">
                            <label for="own-rate">Drop rate: 1 in</label>
                            <input id="own-rate" class="field" type="number" inputmode="decimal" min="1" step="any" value="128">
                        </div>
                        <div class="tool-field">
                            <label for="own-kc">Kills</label>
                            <input id="own-kc" class="field" type="number" inputmode="numeric" min="0" value="256">
                        </div>
                        <div class="tool-field">
                            <label for="own-got">Drops you have</label>
                            <input id="own-got" class="field" type="number" inputmode="numeric" min="0" value="0">
                        </div>
                    </div>
                    <p class="tool-result" id="own-result" aria-live="polite"></p>
                </details>
            </section>

            <section class="card p-6 md:p-10 prose-site">
                <h2 id="how-it-works">How to read your result</h2>
                <p>
                    <strong>Expected</strong> is your kill count times the drop rate: what an average player would have by now.
                    <strong>Your luck</strong> compares you with everyone else at the same kill count. "Drier than 90%" means nine in
                    ten players would have more of that drop than you.
                </p>
                <p>
                    <strong>Kills for 90%</strong> is how many more kills give you a 90% chance of the next one, starting from now.
                    It doesn't shrink as you go dry, because each kill is a fresh roll.
                </p>
                <p>
                    <strong>Worth each</strong> is today's instant-sell price after the 2% GE tax. Parts you can't sell count as their
                    share of the item they make, less the other parts you need to buy: an Ultor vestige is the Ultor ring minus a
                    Berserker ring, three chromium ingots and the blood runes. Pets and other drops with no GP value show a dash.
                </p>

                <h2 id="vestiges">Why vestiges work differently</h2>
                <p>
                    The Ultor, Magus, Venator and Bellator vestiges don't drop on a single roll. The boss makes a hidden roll that
                    is three times as common as the listed rate, and the vestige drops on the third success. The average is the same,
                    but results bunch closer to it, so a long dry streak is rarer than the listed rate suggests. This calculator counts
                    that, which is why a vestige needs fewer kills for a 90% chance than a normal drop with the same rate.
                </p>

                <h2 id="kills-needed">Kills needed for popular drops</h2>
                <p>How many kills or runs it takes to have a 50%, 90% or 99% chance of at least one.</p>
                <div class="table-wrap">
                    <table class="market-table odds-table">
                        <thead>
                            <tr>
                                <th scope="col">Drop</th>
                                <th scope="col">Rate</th>
                                <th scope="col">50%</th>
                                <th scope="col">90%</th>
                                <th scope="col">99%</th>
                            </tr>
                        </thead>
                        <tbody>
${popular}
                        </tbody>
                    </table>
                </div>

                <h2 id="faq">Going dry: questions and answers</h2>
${kit.faqHtml(faq)}

                <h2 id="more">More tools</h2>
                <p>See <a href="/bosses/">what every boss makes per hour</a>, work out <a href="/gear/">gear for a raid on a budget</a>, or open the <a href="/calculators/">skill calculators</a>.</p>

                <p class="guide-meta mt-8">
                    Drop rates come from the <a href="https://oldschool.runescape.wiki/">OSRS Wiki</a> (CC BY-NC-SA 3.0) and prices from the
                    <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
                </p>
            </section>
        </main>
`;

    const ids = new Set();
    for (const b of bosses) for (const d of b.drops) {
        if (d.id) ids.add(d.id);
        if (d.makes) { ids.add(d.makes.id); d.makes.parts.forEach(([id]) => ids.add(id)); }
    }
    const html = kit.toolShell()({
        title, description, canonical: CANONICAL, image: icon(20997),
        schema: [
            {
                '@context': 'https://schema.org', '@type': 'WebApplication', name: 'OSRS dry calculator', url: CANONICAL, description,
                applicationCategory: 'GameApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
            },
            kit.faqSchema(faq)
        ],
        body,
        breadcrumb: [{ name: 'Skill calculators', url: `${SITE}/calculators/` }, { name: 'Dry calculator', url: CANONICAL }],
        data: {
            page: 'dry',
            first: first.slug,
            bosses: bosses.map(({ slug, name, unit, page, note, any, choice, drops }) => ({
                slug, name, unit, page, note, any, choice,
                drops: drops.map(d => ({ name: d.name, p: d.p, need: d.need, id: d.id, slug: d.id ? kit.nameToSlug(m.item(d.id).name) : '', makes: d.makes }))
            })),
            prices: Object.fromEntries([...ids].map(id => [id, { high: m.buy(id), low: m.sell(id) }]))
        }
    });
    fs.writeFileSync(FILE, html);
    console.log(`🎲 Built the dry calculator (${bosses.length} bosses and raids)`);
}

if (require.main === module) kit.runAlone(buildDryPage);

module.exports = { buildDryPage };
