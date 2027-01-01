#!/usr/bin/env node
/* Cost to 99 pages: /cost-to-99/ (every buyable skill) and /cost-to-99/<skill> (the cheapest, best
   value and fastest routes at today's GE prices, and every method compared).

   Actions come from skill-data.js (the skill calculators), speeds and copy from cost-to-99-config.js.
   build.js rebuilds them every day; `node build-cost-to-99.js` rebuilds them on their own. The route
   sums live in assets/tools.js, which also redoes them in the browser with live prices. */

const kit = require('./page-kit.js');
const SKILLS = require('./skill-data.js');
const CONFIG = require('./cost-to-99-config.js');
const { trainingRoute, actionNet, XP_TABLE } = require('./assets/tools.js');
const { SITE, escapeHtml, num, shortGp, nameToSlug } = kit;

const HOUR_VALUE = 5;   // default "an hour of your time is worth", in millions
const CHAOS_UNNOTE = 50;

const signed = gp => gp >= 0 ? `+${shortGp(gp)}` : `−${shortGp(-gp)}`;
const costWords = gp => gp >= 0 ? `makes about ${shortGp(gp)} GP` : `costs about ${shortGp(-gp)} GP`;
const hoursText = h => h >= 10 ? num(h) : (Math.round(h * 10) / 10).toLocaleString('en-US');
const moneyClass = gp => gp >= 0 ? 'text-profit' : 'text-loss';

// Turns a skill's calculator data into the actions the route finder uses
function actionsFor(config, skill, m) {
    const slugOf = id => nameToSlug(m.item(id).name);
    if (config.bones) {
        return config.bones.flatMap(name => {
            const b = skill.actions.find(a => a.name === name);
            if (!b) throw new Error(`Cost to 99: no bone "${name}"`);
            const base = { lvl: b.level, xp: b.xp * 3.5, out: [], icon: b.id, slug: slugOf(b.id) };
            return [
                { ...base, name: `${name} on a Gilded altar`, per: 2550, in: [[b.id, 1]] },
                // Half the bones are kept on average, and each bone used is un-noted for 50 gp
                { ...base, name: `${name} at the Chaos altar`, per: 2000, in: [[b.id, 0.5]], fee: CHAOS_UNNOTE / 2, wild: true }
            ];
        });
    }
    const method = config.method ? skill.methods.find(x => x.id === config.method) : {};
    const free = new Set(method.free || []);
    for (const name of Object.keys(config.per || {})) {
        if (!skill.actions.some(a => a.name === name)) throw new Error(`Cost to 99: no ${skill.name} action "${name}"`);
    }
    return skill.actions.map(a => {
        const per = config.per && a.name in config.per ? config.per[a.name] : config.perAll;
        if (!per) return null;
        const action = {
            name: a.name, lvl: a.level, xp: a.xp, per,
            in: a.inputs.filter(([id]) => !free.has(id)), out: a.outputs || [],
            icon: a.link || a.id, slug: slugOf(a.link || a.id)
        };
        if (a.fee) action.fee = a.fee;
        if (config.hourFee && config.hourFee.test.test(a.name)) action.hourFee = config.hourFee.gp;
        return action;
    }).filter(Boolean);
}

function routesFor(s, m, extra = {}) {
    const opts = { buy: m.buy, sell: m.sellNet, share: s.share, hourValue: HOUR_VALUE * 1e6, ...extra };
    return Object.fromEntries(['cheap', 'value', 'fast'].map(mode => [mode, trainingRoute(s.actions, 1, 99, mode, opts)]));
}

// "Dragon bones at the Chaos altar, then Superior dragon bones at the Chaos altar"
const mainStep = route => route.steps.filter(s => s.pick).sort((a, b) => b.xp - a.xp)[0].pick.a.name;

const pricesFor = (actions, m) => {
    const ids = new Set(actions.flatMap(a => [...a.in, ...a.out].map(([id]) => id)));
    return Object.fromEntries([...ids].map(id => [id, { high: m.buy(id), low: m.sell(id) }]));
};

// ---------- One skill ----------

function skillPage(s, all, m, context) {
    const { skill, routes } = s;
    const name = skill.name;
    const canonical = `${SITE}/cost-to-99/${skill.slug}`;
    const { cheap, value, fast } = routes;
    const wild = s.actions.some(a => a.wild);
    const safeCheap = wild ? routesFor(s, m, { safe: true }).cheap : null;
    const extraGp = cheap.gp - fast.gp;
    const saved = cheap.hours - fast.hours;

    const card = (mode, label, route, note) => `
                    <div class="route-card" data-route-card="${mode}">
                        <h3>${label}</h3>
                        <p class="route-gp"><span data-f="gp" class="${moneyClass(route.gp)}">${signed(route.gp)} GP</span></p>
                        <p class="route-hours"><span data-f="hours">${hoursText(route.hours)} hours</span></p>
                        <p class="table-note">${note}</p>
                    </div>`;

    const stepRows = cheap.steps.map(step => `                            <tr>
                                <th scope="row">${step.from}–${step.to}<small>${step.pick ? `<a href="/items/${step.pick.a.slug}">${escapeHtml(step.pick.a.name)}</a>` : 'Quests or starter training'}</small></th>
                                <td>${step.pick ? num(step.count) : '–'}</td>
                                <td${step.pick ? ` class="${step.gp >= 0 ? 'col-profit' : 'col-loss'}"` : ''}>${step.pick ? signed(step.gp) : '–'}</td>
                                <td>${step.pick ? hoursText(step.hours) : '–'}</td>
                            </tr>`).join('\n');

    const methods = s.actions.map((a, i) => ({ a, i, net: actionNet(a, m.buy, m.sellNet) })).filter(x => x.net !== null);
    const methodRows = [...methods].sort((x, y) => y.net / y.a.xp - x.net / x.a.xp).map(({ a, i, net }) => {
        const full = (XP_TABLE[99] - XP_TABLE[Math.min(a.lvl, 98)]) / a.xp * net;
        return `                        <tr data-method-row="${i}">
                            <th scope="row"><a href="/items/${a.slug}">${escapeHtml(a.name)}</a></th>
                            <td>${a.lvl}</td>
                            <td class="col-margin">${num(a.xp * a.per / 1000)}k</td>
                            <td data-f="gpxp" class="${net >= 0 ? 'col-profit' : 'col-loss'}">${net < 0 ? '−' : '+'}${Math.abs(net / a.xp).toFixed(2)}</td>
                            <td data-f="full" class="${full >= 0 ? 'col-profit' : 'col-loss'}">${a.lvl < 99 ? signed(full) : '–'}</td>
                        </tr>`;
    }).join('\n');

    const today = context.updated;
    const faq = [
        [`How much does 99 ${name} cost in OSRS?`, `On ${today} the cheapest route from level 1 to 99 ${name} ${costWords(cheap.gp)} and takes about ${hoursText(cheap.hours)} hours. The fastest route ${costWords(fast.gp)} and takes about ${hoursText(fast.hours)} hours.`],
        [`What is the cheapest way to 99 ${name}?`, `Most of the XP on today's cheapest route comes from ${escapeHtml(mainStep(cheap))}.${safeCheap ? ` Without going into the Wilderness, the cheapest route ${costWords(safeCheap.gp)}.` : ''} Prices move daily, so the answer on this page changes with them.`],
        [`What is the fastest way to 99 ${name}?`, `${escapeHtml(mainStep(fast))} for most of the XP. ${s.fast}`]
    ];

    // The number first, so the search result answers the question
    const title = `Cost to 99 ${name} in OSRS: Cheapest & Fastest (Live)`;
    const description = `99 ${name} ${cheap.gp >= 0 ? 'makes' : 'costs'} about ${shortGp(Math.abs(cheap.gp))} GP on the cheapest route today, or ${fast.gp >= 0 ? 'makes' : 'costs'} ${shortGp(Math.abs(fast.gp))} on the fastest. Every level priced from the live GE.`;
    const others = all.filter(x => x !== s);

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">Cost to 99 ${name}</h1>
            <p class="page-lead">What 99 ${name} costs at today's Grand Exchange prices, on the cheapest, best value and fastest routes.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${today}</time> and live below.</p>
        </div>

        <main>
            <section class="card p-4 md:p-6 mb-6" aria-label="99 ${name} cost calculator">
                <div class="tool-form tool-form-three">
                    <div class="tool-field">
                        <label for="cost-from">Current level</label>
                        <input id="cost-from" class="field" type="number" inputmode="numeric" min="1" max="98" value="1">
                    </div>
                    <div class="tool-field">
                        <label for="cost-to">Target level</label>
                        <input id="cost-to" class="field" type="number" inputmode="numeric" min="2" max="99" value="99">
                    </div>
                    <div class="tool-field">
                        <label for="cost-hour">Your hour is worth (m GP)</label>
                        <input id="cost-hour" class="field" type="number" inputmode="decimal" min="0" step="any" value="${HOUR_VALUE}">
                    </div>
                </div>${wild ? `
                <label class="tool-check"><input id="cost-safe" type="checkbox" class="field"> Skip Wilderness methods</label>` : ''}

                <div class="route-cards">${card('cheap', 'Cheapest', cheap, 'Lowest cost at a reasonable speed')}${card('value', 'Best value', value, 'Weighs GP against your time')}${card('fast', 'Fastest', fast, 'Most XP an hour')}
                </div>
                <p class="tool-result" id="cost-compare" aria-live="polite">${saved > 0.05 && extraGp > 0 ? `The fastest route costs <strong>${shortGp(extraGp)} GP</strong> more than the cheapest and saves about <strong>${hoursText(saved)} hours</strong>, so each hour saved costs ${shortGp(extraGp / saved)} GP.` : 'The cheapest and fastest routes are the same at these prices.'}</p>

                <div class="method-pick">
                    <span>Show the route</span>
                    <div class="segmented" role="group" aria-label="Route">
                        <button type="button" data-route-btn="cheap" aria-pressed="true">Cheapest</button>
                        <button type="button" data-route-btn="value" aria-pressed="false">Best value</button>
                        <button type="button" data-route-btn="fast" aria-pressed="false">Fastest</button>
                    </div>
                </div>
                <div class="table-wrap">
                    <table class="market-table route-table">
                        <thead>
                            <tr>
                                <th scope="col">Levels</th>
                                <th scope="col">Amount</th>
                                <th scope="col">GP</th>
                                <th scope="col">Hours</th>
                            </tr>
                        </thead>
                        <tbody id="cost-body">
${stepRows}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th scope="row" colspan="2">Total</th>
                                <td id="cost-total" class="${cheap.gp >= 0 ? 'col-profit' : 'col-loss'}">${signed(cheap.gp)}</td>
                                <td id="cost-hours">${hoursText(cheap.hours)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
                ${kit.priceStatus(today)}
            </section>

            <section class="card p-6 md:p-10 prose-site">
                <h2 id="overview">Is 99 ${name} expensive?</h2>
                <p>${s.intro}</p>
                <p>
                    At prices on ${today}, level 1 to 99 ${name} ${costWords(cheap.gp)} on the cheapest route and ${costWords(fast.gp)} on the
                    fastest. Both count selling what you make at the instant-sell price after the 2% GE tax.
                </p>

                <h2 id="cheapest">Cheapest route to 99 ${name}</h2>
                <p>${s.cheap}</p>

                <h2 id="fastest">Fastest route to 99 ${name}</h2>
                <p>${s.fast}</p>

                <h2 id="methods">Every ${name} method compared</h2>
                <p>GP/XP is what each XP costs or earns after selling. The last column is doing nothing else from its level to 99.</p>
                <div class="table-wrap">
                    <table class="market-table methods-table">
                        <thead>
                            <tr>
                                <th scope="col">Method</th>
                                <th scope="col">Level</th>
                                <th scope="col">XP/hr</th>
                                <th scope="col">GP/XP</th>
                                <th scope="col">To 99</th>
                            </tr>
                        </thead>
                        <tbody>
${methodRows}
                        </tbody>
                    </table>
                </div>

                <h2 id="before-you-start">Before you buy</h2>
                <ul>
${[...s.notes, s.limits].map(n => `                    <li>${n}</li>`).join('\n')}
                </ul>
                <p>Need an exact number of items for one method? Use the <a href="/calculators/${skill.slug}">${name} calculator</a>.</p>

                <h2 id="faq">99 ${name} cost FAQ</h2>
${kit.faqHtml(faq)}

                <h2 id="other-skills">Cost to 99 in other skills</h2>
                <ul class="chance-list boss-links">
${others.map(o => `                    <li><a href="/cost-to-99/${o.skill.slug}">${o.skill.name}</a><span>${signed(o.routes.cheap.gp)}</span></li>`).join('\n')}
                </ul>
                <p><a href="/cost-to-99/">Compare every skill</a></p>

                <p class="guide-meta mt-8">
                    Training speeds come from the <a href="https://oldschool.runescape.wiki/w/Skill_training_guides">OSRS Wiki training guides</a>
                    (CC BY-NC-SA 3.0) and assume good focus. Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
                </p>
            </section>
        </main>
`;

    return context.page({
        title, description, canonical, image: skill.icon, body,
        schema: [
            kit.articleSchema({ headline: `Cost to 99 ${name}`, description, url: canonical, image: skill.icon, published: '2027-01-01', modified: context.today }),
            kit.faqSchema(faq)
        ],
        breadcrumb: [{ name: 'Cost to 99', url: `${SITE}/cost-to-99/` }, { name, url: canonical }],
        data: { page: 'cost', share: s.share, actions: s.actions, prices: pricesFor(s.actions, m) }
    });
}

// ---------- Every skill ----------

function hubPage(all, m, context) {
    const canonical = `${SITE}/cost-to-99/`;
    const ranked = [...all].sort((a, b) => b.routes.cheap.gp - a.routes.cheap.gp);
    const cell = (mode, route) => `<td data-f="${mode}"><span class="${moneyClass(route.gp)}">${signed(route.gp)}</span><small>${hoursText(route.hours)} hours</small></td>`;
    const rows = ranked.map(s => `                        <tr data-skill-row="${s.skill.slug}">
                            <th scope="row"><a href="/cost-to-99/${s.skill.slug}"><img src="${s.skill.icon}" alt="" width="24" height="24"><span>${s.skill.name}</span></a></th>
                            ${cell('cheap', s.routes.cheap)}
                            ${cell('fast', s.routes.fast)}
                        </tr>`).join('\n');
    const dearest = ranked[ranked.length - 1];
    const fastest = [...all].sort((a, b) => a.routes.fast.hours - b.routes.fast.hours)[0];
    const faq = [
        ['What is the cheapest 99 in OSRS?', `Of the buyable skills here, ${ranked[0].skill.name} is the cheapest on ${context.updated}: its cheapest route ${costWords(ranked[0].routes.cheap.gp)}. Gathering skills such as Fishing and Woodcutting cost nothing but take far longer.`],
        ['What is the most expensive 99 in OSRS?', `${dearest.skill.name}, which ${costWords(dearest.routes.cheap.gp)} even on its cheapest route at prices on ${context.updated}.`],
        ['What is the fastest buyable 99 in OSRS?', `${fastest.skill.name}, at about ${hoursText(fastest.routes.fast.hours)} hours from level 1 on the fastest route, which ${costWords(fastest.routes.fast.gp)}.`],
        ['Do these prices include selling what I make?', 'Yes. Products are sold at the instant-sell price after the 2% GE tax. You still need the gold up front to buy supplies.']
    ];
    const title = 'Cost to 99 in OSRS: Every Buyable Skill (Live GE Prices)';
    const description = `What 99 costs today in ${all.length} OSRS skills, on the cheapest and the fastest route: Prayer, Construction, Herblore, Smithing, Crafting, Magic and more.`;

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">Cost to 99 in OSRS</h1>
            <p class="page-lead">What it costs to train each buyable skill from level 1 to 99 at today's Grand Exchange prices, and how long it takes.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time> and live below.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">
            <div class="table-wrap">
                <table class="market-table skills-table">
                    <thead>
                        <tr>
                            <th scope="col">Skill</th>
                            <th scope="col">Cheapest route</th>
                            <th scope="col">Fastest route</th>
                        </tr>
                    </thead>
                    <tbody>
${rows}
                    </tbody>
                </table>
            </div>
            ${kit.priceStatus(context.updated)}

            <h2 id="how-it-works">How the routes work</h2>
            <p>
                <strong>Cheapest</strong> picks the method with the lowest cost per XP at every level, as long as it isn't painfully slow
                (at least a fifth of the fastest speed, or a tenth for Fletching). <strong>Fastest</strong> picks the most XP an hour and ignores the price. Both are worked out
                again from live prices each time you open the page, so the best method can change from one week to the next.
            </p>
            <p>
                Open a skill to start from your own level, see each step of the route, and find the best value route for what an hour of
                your time is worth.
            </p>
            <p>A minus sign is what you spend after selling everything you made. Green means the training makes money.</p>

            <h2 id="faq">Cost to 99 FAQ</h2>
${kit.faqHtml(faq)}

            <h2 id="more">More tools</h2>
            <p>The <a href="/calculators/">skill calculators</a> count the exact items for one method, and <a href="/bosses/">boss loot</a> shows how to earn the GP back.</p>

            <p class="guide-meta mt-8">
                Training speeds come from the <a href="https://oldschool.runescape.wiki/w/Skill_training_guides">OSRS Wiki training guides</a>
                (CC BY-NC-SA 3.0). Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
            </p>
        </main>
`;
    return context.page({
        title, description, canonical, image: 'https://oldschool.runescape.wiki/images/Stats_icon.png', body,
        schema: [kit.listSchema('Cost to 99 in OSRS', ranked.map(s => [`Cost to 99 ${s.skill.name}`, `${SITE}/cost-to-99/${s.skill.slug}`])), kit.faqSchema(faq)],
        breadcrumb: [{ name: 'Cost to 99', url: canonical }],
        data: {
            page: 'cost-hub',
            skills: all.map(s => ({ slug: s.skill.slug, share: s.share, actions: s.actions.map(({ name, icon, slug, ...a }) => a) })),
            prices: pricesFor(all.flatMap(s => s.actions), m)
        }
    });
}

function buildCostPages(mapping, latest, options = {}) {
    const m = kit.market(mapping, latest);
    const now = options.now || new Date();
    const context = { now, today: now.toISOString().slice(0, 10), updated: kit.dateText(now), page: kit.toolShell() };
    const all = CONFIG.map(config => {
        const skill = SKILLS.find(x => x.slug === config.slug);
        const s = { ...config, skill, actions: actionsFor(config, skill, m) };
        return { ...s, routes: routesFor(s, m) };
    });
    const pages = { 'index.html': hubPage(all, m, context) };
    for (const s of all) pages[`${s.skill.slug}.html`] = skillPage(s, all, m, context);
    kit.writeSection('cost-to-99', pages);
    console.log(`📚 Built ${all.length} cost to 99 pages in /cost-to-99/`);
    return all;
}

const costPagePaths = () => ['/cost-to-99/', ...CONFIG.map(c => `/cost-to-99/${c.slug}`)];

if (require.main === module) kit.runAlone(buildCostPages);

module.exports = { buildCostPages, costPagePaths };
