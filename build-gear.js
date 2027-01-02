#!/usr/bin/env node
/* Budget gear setups: /gear/ (every raid and boss) and /gear/<boss> (100m, 250m and 500m setups at
   today's GE prices). Setups and copy come from gear-config.js. build.js rebuilds them every day;
   `node build-gear.js` rebuilds them on their own. The browser reprices them live (assets/tools.js). */

const kit = require('./page-kit.js');
const { SETUPS, PARTS, EARNED } = require('./gear-config.js');
const { bossPagePaths } = require('./build-boss-loot.js');
const { DRY_BOSSES: DRY } = require('./dry-config.js');
const { SITE, escapeHtml, num, shortGp, nameToSlug } = kit;

const TIERS = [100, 250, 500];
const list = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const wikiUrl = page => `https://oldschool.runescape.wiki/w/${encodeURIComponent(page.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':')}`;

// Each row keeps the GE parts it is priced from: [[id, quantity], ...], or none for an earned item.
// An item that several styles share is listed once.
function resolveTier(tier, m) {
    const seen = new Set();
    const groups = tier.groups.map(([name, rows]) => ({
        name,
        rows: rows.filter(([, item]) => !seen.has(item) && seen.add(item)).map(([slot, item, qty = 1]) => {
            if (EARNED[item]) return { slot, name: item, qty, parts: [], from: EARNED[item] };
            const recipe = PARTS[item] || { parts: [[item, 1]] };
            const parts = recipe.parts.map(([part, n]) => [m.item(part).id, n * qty]);
            return { slot, name: item, qty, parts, note: recipe.note, icon: parts[0][0], link: m.item(parts[0][0]) };
        })
    })).filter(group => group.rows.length);
    const rows = groups.flatMap(g => g.rows);
    const cost = row => row.parts.reduce((sum, [id, n]) => sum + m.buy(id) * n, 0);
    for (const row of rows) {
        row.cost = cost(row);
        if (row.parts.length && !row.cost) throw new Error(`Gear: no price for ${row.name}`);
    }
    return { ...tier, groups, rows, total: rows.reduce((sum, r) => sum + r.cost, 0) };
}

const leftText = (budget, total) => {
    const left = budget * 1e6 - total;
    return left >= 0 ? shortGp(left) : `${shortGp(-left)} over`;
};

function tierSection(boss, tier, index) {
    const earned = tier.rows.filter(r => r.from);
    const row = r => `                            <tr data-gear-row="${escapeHtml(r.name)}">
                                <td class="own-cell"><input type="checkbox" class="field"${r.from ? ' disabled' : ''} aria-label="I own ${escapeHtml(r.name)}"></td>
                                <th scope="row"><span class="gear-item">${r.icon ? kit.itemImg(r.icon) : '<span class="gear-blank"></span>'}<span>${r.link ? kit.itemLink(r.link, r.name) : escapeHtml(r.name)}${r.qty > 1 ? ` × ${num(r.qty)}` : ''}<small>${r.slot}${r.note ? `, ${r.note}` : ''}</small></span></span></th>
                                <td class="${r.from ? 'gear-earned' : 'col-loss'}" data-f="cost">${r.from ? `Earned<small>${escapeHtml(r.from)}</small>` : shortGp(r.cost)}</td>
                            </tr>`;
    return `
                <section data-gear-tier="${index}" id="${tier.budget}m"${index ? ' hidden' : ''}>
                    <h2 class="gear-heading">${tier.budget}m ${boss.short || boss.name} setup</h2>
                    <p class="gear-why">${tier.why}</p>
                    <dl class="facts facts-three">
                        <div><dt>Setup cost</dt><dd class="text-gold" data-f="total">${shortGp(tier.total)}</dd></div>
                        <div><dt>Left from ${tier.budget}m</dt><dd data-f="left">${leftText(tier.budget, tier.total)}</dd></div>
                        <div><dt>Untradeable items</dt><dd>${earned.length}</dd></div>
                    </dl>
                    <div class="table-wrap">
                        <table class="market-table gear-table">
                            <thead>
                                <tr>
                                    <th scope="col">Own</th>
                                    <th scope="col">Item</th>
                                    <th scope="col">Price</th>
                                </tr>
                            </thead>
${tier.groups.map(g => `                            <tbody>
                            <tr class="gear-group"><th scope="rowgroup" colspan="3">${g.name}</th></tr>
${g.rows.map(row).join('\n')}
                            </tbody>`).join('\n')}
                        </table>
                    </div>
                    <p class="gear-next"><strong>Next upgrade:</strong> ${tier.next}</p>
                </section>`;
}

const pricesFor = (setups, m) => {
    const ids = new Set(setups.flatMap(b => b.tiers.flatMap(t => t.rows.flatMap(r => r.parts.map(([id]) => id)))));
    return Object.fromEntries([...ids].map(id => [id, { high: m.buy(id), low: m.sell(id) }]));
};

function gearPage(b, all, m, context) {
    const canonical = `${SITE}/gear/${b.slug}`;
    const image = kit.icon(m.item(b.icon).id);
    const [low, mid, high] = b.tiers;
    const biggest = tier => [...tier.rows].sort((x, y) => y.cost - x.cost)[0];
    const title = b.title || `OSRS ${b.name} Gear: 100m, 250m & 500m Setups`;
    const description = `${b.name} gear setups for 100m, 250m and 500m GP, priced from the live GE. The full list of items, what to buy first and the next upgrade.`;
    const earnedNames = [...new Set(b.tiers.flatMap(t => t.rows.filter(r => r.from).map(r => r.name)))];
    const faq = [
        [`How much does a ${b.name} setup cost in OSRS?`, `A good starter setup costs about ${shortGp(low.total)} GP on ${context.updated}. The 250m setup on this page comes to ${shortGp(mid.total)} GP and the 500m one to ${shortGp(high.total)} GP. Untradeable items aren't in those totals.`],
        [`What should I buy first for ${b.name}?`, `On a 100m budget the most expensive item is ${kit.itemLink(biggest(low).link, biggest(low).name)} at ${shortGp(biggest(low).cost)} GP. Weapons usually come before armour. ${low.next}`],
        [`What untradeable gear do I need for ${b.name}?`, `These setups use ${list(earnedNames.map(n => `${escapeHtml(n)} (${escapeHtml(EARNED[n])})`))}.`]
    ];
    const links = [
        b.related && `<a href="${b.related[0]}">${b.related[1]}</a>`,
        bossPagePaths().includes(`/bosses/${b.slug}`) && `<a href="/bosses/${b.slug}">${b.name} loot and profit an hour</a>`,
        DRY.some(d => d.slug === b.slug) && `<a href="/calculators/dry#${b.slug}">${b.name} dry calculator</a>`
    ].filter(Boolean);

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">${b.name} Gear Setups</h1>
            <p class="page-lead">What to wear at ${b.short ? `${b.name} (${b.short})` : b.name} for 100m, 250m and 500m GP, at today's Grand Exchange prices.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time> and live below.</p>
        </div>

        <main>
            <section class="card p-4 md:p-6 mb-6" aria-label="${b.name} gear setups">
                <div class="method-pick">
                    <span>Your budget</span>
                    <div class="segmented" role="group" aria-label="Budget">
${b.tiers.map((t, i) => `                        <button type="button" data-tier-btn="${i}" aria-pressed="${!i}">${t.budget}m</button>`).join('\n')}
                    </div>
                </div>
${b.tiers.map((t, i) => tierSection(b, t, i)).join('\n')}
                <p class="table-note">Tick what you already own to take it off the total. Your ticks are saved in this browser and used on every gear page.</p>
                ${kit.priceStatus(context.updated)}
            </section>

            <section class="card p-6 md:p-10 prose-site">
                <h2 id="overview">Choosing ${b.name} gear</h2>
                <p>${b.intro}</p>
                <p>
                    Every item comes from the equipment tables on the <a href="${wikiUrl(b.wiki)}">OSRS Wiki strategy page</a>. The choice of what fits
                    each budget is ours. Items you can't trade once charged are priced by the part you buy, and charges cost extra.
                </p>

                <h2 id="faq">${b.name} gear FAQ</h2>
${kit.faqHtml(faq)}

                <h2 id="more">${b.name} tools</h2>
                <ul>
${links.map(l => `                    <li>${l}</li>`).join('\n')}
                    <li><a href="/compare/">Compare two upgrades</a></li>
                </ul>

                <h2 id="other-setups">Other gear setups</h2>
                <ul class="chance-list boss-links">
${all.filter(o => o !== b).map(o => `                    <li><a href="/gear/${o.slug}">${o.name}</a><span>from ${shortGp(o.tiers[0].total)}</span></li>`).join('\n')}
                </ul>

                <p class="guide-meta mt-8">
                    Equipment options come from the <a href="${wikiUrl(b.wiki)}">OSRS Wiki</a> (CC BY-NC-SA 3.0). Prices come from the
                    <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>, at the instant-buy price.
                </p>
            </section>
        </main>
`;
    return context.page({
        title, description, canonical, image, body,
        schema: [
            kit.articleSchema({ headline: `${b.name} gear setups`, description, url: canonical, image, published: '2027-01-01', modified: context.today }),
            kit.faqSchema(faq)
        ],
        breadcrumb: [{ name: 'Gear setups', url: `${SITE}/gear/` }, { name: b.name, url: canonical }],
        data: {
            page: 'gear',
            tiers: b.tiers.map(t => ({ budget: t.budget, items: Object.fromEntries(t.rows.filter(r => r.parts.length).map(r => [r.name, r.parts])) })),
            prices: pricesFor([b], m)
        }
    });
}

function hubPage(all, m, context) {
    const canonical = `${SITE}/gear/`;
    const rows = all.map(b => `                        <tr data-gear-boss="${b.slug}">
                            <th scope="row"><a href="/gear/${b.slug}"><img src="${kit.icon(m.item(b.icon).id)}" alt="" width="27" height="24"><span>${b.name}</span></a></th>
${b.tiers.map((t, i) => `                            <td data-f="t${i}" class="col-margin">${shortGp(t.total)}</td>`).join('\n')}
                        </tr>`).join('\n');
    const cheapest = [...all].sort((a, b) => a.tiers[0].total - b.tiers[0].total)[0];
    const faq = [
        ['What is the best budget gear in OSRS?', `It depends on the boss, but a few items fit almost every setup here: ${list(['Necklace of anguish', 'Amulet of torture', 'Occult necklace', 'Lightbearer'].map(n => kit.itemLink(m.item(n))))}. All of them work at every raid, so they are safe first buys.`],
        ['Which boss is cheapest to gear for?', `Of the ones here, ${cheapest.name}: its starter setup costs about ${shortGp(cheapest.tiers[0].total)} GP on ${context.updated}.`],
        ['Do these totals include untradeable items?', 'No. Items such as the Fire cape, Barrows gloves and void are listed in each setup with where to get them, but they cost time, not GP.']
    ];
    const title = 'OSRS Budget Gear Setups: 100m, 250m & 500m (Live Prices)';
    const description = 'Budget OSRS gear for Raids 4, CoX, ToB, ToA, Vorkath, Zulrah, Nex and Hydra at 100m, 250m and 500m GP. Totals update with live GE prices.';
    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">OSRS Budget Gear Setups</h1>
            <p class="page-lead">Gear for raids and bosses on a 100m, 250m or 500m budget. Every total is today's Grand Exchange price.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time> and live below.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">
            <div class="table-wrap">
                <table class="market-table gear-hub-table">
                    <thead>
                        <tr>
                            <th scope="col">Raid or boss</th>
${TIERS.map(t => `                            <th scope="col">${t}m setup</th>`).join('\n')}
                        </tr>
                    </thead>
                    <tbody>
${rows}
                    </tbody>
                </table>
            </div>
            ${kit.priceStatus(context.updated)}

            <h2 id="how-it-works">How we pick the gear</h2>
            <p>
                Each setup starts from the equipment tables on the OSRS Wiki, then spends the budget where it does the most: weapons and amulets
                first, armour last. Each one leaves a little room so a price rise doesn't push it over.
            </p>
            <p>
                Open a setup and tick what you already own. The total drops to what you still need to buy, and your ticks carry over to the
                other bosses.
            </p>

            <h2 id="faq">Budget gear FAQ</h2>
${kit.faqHtml(faq)}

            <h2 id="more">Plan your next upgrade</h2>
            <p><a href="/compare/">Compare two items</a> to see whether the better one is worth the price gap, or look at <a href="/bosses/">boss loot</a> to see what each kill earns.</p>

            <p class="guide-meta mt-8">
                Equipment options come from the <a href="https://oldschool.runescape.wiki/">OSRS Wiki</a> (CC BY-NC-SA 3.0). Prices come from the
                <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>
        </main>
`;
    return context.page({
        title, description, canonical, image: kit.icon(m.item('Bandos chestplate').id), body,
        schema: [kit.listSchema('OSRS budget gear setups', all.map(b => [`${b.name} gear setups`, `${SITE}/gear/${b.slug}`])), kit.faqSchema(faq)],
        breadcrumb: [{ name: 'Gear setups', url: canonical }],
        data: {
            page: 'gear-hub',
            bosses: all.map(b => ({ slug: b.slug, tiers: b.tiers.map(t => t.rows.flatMap(r => r.parts)) })),
            prices: pricesFor(all, m)
        }
    });
}

function buildGearPages(mapping, latest, options = {}) {
    const m = kit.market(mapping, latest);
    const now = options.now || new Date();
    const context = { now, today: now.toISOString().slice(0, 10), updated: kit.dateText(now), page: kit.toolShell() };
    const all = SETUPS.map(b => ({ ...b, tiers: b.tiers.map(t => resolveTier(t, m)) }));
    for (const b of all) for (const t of b.tiers) {
        if (t.total > t.budget * 1e6) console.log(`   ⚠️ ${b.name}: the ${t.budget}m setup costs ${shortGp(t.total)} today`);
    }
    const pages = { 'index.html': hubPage(all, m, context) };
    for (const b of all) pages[`${b.slug}.html`] = gearPage(b, all, m, context);
    kit.writeSection('gear', pages);
    console.log(`🛡️ Built ${all.length} gear setup pages in /gear/`);
    return all;
}

const gearPagePaths = () => ['/gear/', ...SETUPS.map(b => `/gear/${b.slug}`)];

if (require.main === module) kit.runAlone(buildGearPages);

module.exports = { buildGearPages, gearPagePaths };
