#!/usr/bin/env node
/* Price watch: /price-watch/ (every update we track) and /price-watch/<update>. Updates and copy come
   from price-watch-config.js. Daily prices around each update are kept in data/price-watch/<slug>.json,
   because the Wiki only serves the last year. build.js adds each new day and rebuilds the pages.
   By hand:
     node build-price-watch.js            rebuild the pages at today's prices
     node build-price-watch.js --series   fetch the price history again (needed after adding an update) */

const fs = require('fs');
const path = require('path');
const kit = require('./page-kit.js');
const UPDATES = require('./price-watch-config.js');
const { SITE, escapeHtml, shortGp, nameToSlug } = kit;

const SERIES_DIR = path.join(__dirname, 'data', 'price-watch');
const DAY = 86400000;
const BEFORE_DAYS = 30;     // history kept before the update
const WINDOW_DAYS = 90;     // and after it, unless the update sets its own window

const iso = time => new Date(time).toISOString().slice(0, 10);
const time = date => Date.parse(`${date}T00:00:00Z`);
const median = values => {
    const v = values.filter(x => x > 0).sort((a, b) => a - b);
    return v.length ? (v[Math.floor((v.length - 1) / 2)] + v[Math.ceil((v.length - 1) / 2)]) / 2 : 0;
};
// One average price for a day, weighted by how many traded at each side
const dayPrice = (high, low, highVol, lowVol) => {
    if (!high || !low) return high || low || 0;
    return highVol + lowVol ? (high * highVol + low * lowVol) / (highVol + lowVol) : (high + low) / 2;
};
const itemNames = u => [...new Set([...u.groups.flatMap(g => g[1].map(r => r[0])), ...(u.fresh || [])])];

// ---------- Stored prices: { start, prices: { id: [price for each day from start, 0 if none] } } ----------

const seriesFile = u => path.join(SERIES_DIR, `${u.slug}.json`);
const readSeries = u => fs.existsSync(seriesFile(u)) ? JSON.parse(fs.readFileSync(seriesFile(u), 'utf8')) : null;
function writeSeries(u, series) {
    fs.mkdirSync(SERIES_DIR, { recursive: true });
    const rows = Object.entries(series.prices).map(([id, prices]) => `        "${id}": ${JSON.stringify(prices)}`).join(',\n');
    fs.writeFileSync(seriesFile(u), `{\n    "start": "${series.start}",\n    "prices": {\n${rows}\n    }\n}\n`);
}
const windowStart = u => time(u.date) - BEFORE_DAYS * DAY;
const windowDays = u => BEFORE_DAYS + (u.window || WINDOW_DAYS);

async function pullSeries(m, now = new Date()) {
    const cache = new Map();
    for (const u of UPDATES) {
        const ids = itemNames(u).map(name => m.item(name).id);
        for (let i = 0; i < ids.length; i += 5) {
            await Promise.all(ids.slice(i, i + 5).filter(id => !cache.has(id)).map(async id => {
                cache.set(id, (await kit.fetchJSON(`${kit.PRICES}/timeseries?id=${id}&timestep=24h`)).data || []);
            }));
        }
        const start = windowStart(u);
        const today = time(iso(now));
        const length = Math.min(windowDays(u), Math.round((today - start) / DAY));
        const prices = {};
        for (const id of ids) {
            const row = new Array(length).fill(0);
            for (const p of cache.get(id)) {
                const index = Math.round((p.timestamp * 1000 - start) / DAY);
                if (index >= 0 && index < length) row[index] = Math.round(dayPrice(p.avgHighPrice, p.avgLowPrice, p.highPriceVolume || 0, p.lowPriceVolume || 0));
            }
            prices[id] = row;
        }
        const old = readSeries(u);
        // Keep days the Wiki no longer serves
        if (old && old.start === iso(start)) for (const id of ids) (old.prices[id] || []).forEach((p, i) => { if (p && i < length && !prices[id][i]) prices[id][i] = p; });
        writeSeries(u, { start: iso(start), prices });
        console.log(`📋 ${u.name}: ${length} days for ${ids.length} items`);
    }
}

// Add the days the daily build has loaded. history = { days: [date], byId: Map(id -> [{high, low, ...}]) }
function extendSeries(history) {
    for (const u of UPDATES) {
        const series = readSeries(u);
        if (!series) continue;
        const start = time(series.start);
        let changed = false;
        history.days.forEach((date, d) => {
            const index = Math.round((time(date) - start) / DAY);
            if (index < 0 || index >= windowDays(u)) return;
            for (const [id, row] of Object.entries(series.prices)) {
                if (row[index]) continue;
                const day = (history.byId.get(Number(id)) || [])[d];
                const price = day ? Math.round(dayPrice(day.high, day.low, day.highVol, day.lowVol)) : 0;
                if (index < row.length && !price) continue;
                while (row.length < index) row.push(0);
                row[index] = price;
                changed = true;
            }
        });
        if (changed) writeSeries(u, series);
    }
}

// ---------- Moves ----------

const mid = (m, id) => (m.buy(id) + m.sell(id)) / 2;
const change = (now, then) => now && then ? now / then - 1 : null;
const pct = c => c === null ? '–' : Math.abs(c) < 0.005 ? '0%' : `${c > 0 ? '+' : '−'}${Math.abs(c * 100).toFixed(0)}%`;
const pctClass = c => c === null || Math.abs(c) < 0.005 ? '' : c > 0 ? 'col-profit' : 'col-loss';

function resolveUpdate(u, m) {
    const series = readSeries(u);
    if (!series) throw new Error(`Price watch: no price history for ${u.slug}. Run node build-price-watch.js --series`);
    const day = BEFORE_DAYS;
    const row = (name, changed) => {
        const item = m.item(name);
        const prices = series.prices[item.id];
        if (!prices) throw new Error(`Price watch: no price history for ${name}. Run node build-price-watch.js --series`);
        const before = median(prices.slice(day - 7, day));
        const week = median(prices.slice(day + 1, day + 8));
        return { item, name: name.replace(/ \((uncharged|inactive)\)$/, ''), changed, prices, before, week, now: mid(m, item.id), first: median(prices.slice(day, day + 7)) };
    };
    const groups = u.groups.map(([title, rows]) => ({ title, rows: rows.map(([name, changed]) => row(name, changed)) }));
    const fresh = (u.fresh || []).map(name => row(name));
    const rows = groups.flatMap(g => g.rows).filter(r => r.before && r.week);
    const ranked = [...rows].sort((a, b) => change(b.week, b.before) - change(a.week, a.before));
    return { ...u, groups, fresh, rows, up: ranked[0], down: ranked[ranked.length - 1], days: series.prices[groups[0].rows[0].item.id].length };
}

function spark(u, prices, name) {
    const W = 120, H = 34, pad = 2;
    const points = prices.map((p, i) => [i, p]).filter(([, p]) => p > 0);
    if (points.length < 5) return '';
    const values = points.map(p => p[1]);
    const lo = Math.min(...values), hi = Math.max(...values);
    const x = i => pad + i / Math.max(prices.length - 1, 1) * (W - 2 * pad);
    const y = v => hi === lo ? H / 2 : pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad);
    const mark = x(BEFORE_DAYS).toFixed(1);
    return `<svg class="watch-chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeHtml(name)} daily price around the update"><line x1="${mark}" x2="${mark}" y1="0" y2="${H}"/><polyline points="${points.map(([i, p]) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(' ')}"/></svg>`;
}

// ---------- One update ----------

function watchPage(u, all, m, context) {
    const canonical = `${SITE}/price-watch/${u.slug}`;
    const image = kit.icon(m.item(u.icon).id);
    const dateText = kit.dateText(new Date(time(u.date)));
    const eventWord = u.upcoming ? 'announcement' : 'update';
    const title = u.upcoming ? `${u.name}: OSRS Price Watch (Live)` : `${u.name}: OSRS Price Changes (Live)`;
    const fit = [
        `How ${u.rows.length} item prices moved after ${u.name} (${dateText}): before, one week later and live today. ${u.up.name} ${pct(change(u.up.week, u.up.before))}, ${u.down.name} ${pct(change(u.down.week, u.down.before))}.`,
        `How item prices moved after ${u.name} (${dateText}): the week before, one week later and today's live GE price.`
    ];
    const description = fit.find(d => d.length <= 160);
    const cell = (label, c, price, field) => `<td class="${pctClass(c)}"${field ? ` data-f="${field}"` : ''}>${pct(c)}<small>${price ? shortGp(price) : ''}</small></td>`;
    const table = (rows, isNew) => `                <div class="table-wrap">
                    <table class="market-table watch-table">
                        <thead>
                            <tr>
                                <th scope="col">Item</th>
                                <th scope="col">${isNew ? 'First week' : 'Week before'}</th>
${isNew ? '' : '                                <th scope="col">Week after</th>\n'}                                <th scope="col">Now</th>
                                <th scope="col">Daily price</th>
                            </tr>
                        </thead>
                        <tbody>
${rows.map(r => `                            <tr data-watch="${r.item.id}" data-base="${Math.round(isNew ? r.first : r.before)}">
                                <th scope="row"><span class="gear-item">${kit.itemImg(r.item.id)}<span>${kit.itemLink(r.item, r.name)}${r.changed ? `<small>${r.changed}</small>` : ''}</span></span></th>
                                <td>${shortGp(isNew ? r.first : r.before)}</td>
${isNew ? '' : `                                ${cell('week', change(r.week, r.before), r.week)}\n`}                                ${cell('now', change(r.now, isNew ? r.first : r.before), r.now, 'now')}
                                <td>${spark(u, r.prices, r.name)}</td>
                            </tr>`).join('\n')}
                        </tbody>
                    </table>
                </div>`;
    const faq = [
        [u.upcoming ? `Which items moved most after the ${u.name} news?` : `Which items moved most after ${u.name}?`,
            `In the first week, ${kit.itemLink(u.up.item, u.up.name)} ${change(u.up.week, u.up.before) > 0 ? 'rose the most' : 'held up best'} at ${pct(change(u.up.week, u.up.before))}, from ${shortGp(u.up.before)} to ${shortGp(u.up.week)} GP. ${kit.itemLink(u.down.item, u.down.name)} was the weakest at ${pct(change(u.down.week, u.down.before))}, from ${shortGp(u.down.before)} to ${shortGp(u.down.week)} GP.`],
        ...u.faq
    ];

    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">${u.name} Price Watch</h1>
            <p class="page-lead">${u.lead}</p>
            <p class="guide-meta mt-3">${u.upcoming ? 'Announced' : 'Released'} <time datetime="${u.date}">${dateText}</time> · Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time></p>
        </div>

        <main>
            <section class="card p-4 md:p-6 mb-6" aria-label="Price moves">
                <dl class="facts facts-three">
                    <div><dt>${u.upcoming ? 'Next step' : 'Update day'}</dt><dd>${u.upcoming ? u.when : dateText}</dd></div>
                    <div><dt>Strongest after a week</dt><dd>${u.up.name} <span class="${pctClass(change(u.up.week, u.up.before)) === 'col-profit' ? 'text-profit' : 'text-loss'}">${pct(change(u.up.week, u.up.before))}</span></dd></div>
                    <div><dt>Weakest after a week</dt><dd>${u.down.name} <span class="${pctClass(change(u.down.week, u.down.before)) === 'col-profit' ? 'text-profit' : 'text-loss'}">${pct(change(u.down.week, u.down.before))}</span></dd></div>
                </dl>
${u.groups.map(g => `                <h2 class="gear-heading">${g.title}</h2>\n${table(g.rows)}`).join('\n')}
${u.fresh.length ? `                <h2 class="gear-heading">New items</h2>
                <p class="gear-why">These didn't exist before the update, so the first week is the starting point. First-week prices swing a lot because so few are for sale.</p>\n${table(u.fresh, true)}\n` : ''}                <p class="table-note">The dashed line on each chart is the day of the ${eventWord}.</p>
                ${kit.priceStatus(context.updated)}
            </section>

            <section class="card p-6 md:p-10 prose-site">
                <h2 id="what-changed">${u.upcoming ? 'What we know so far' : 'What changed'}</h2>
${u.about.map(p => `                <p>${p}</p>`).join('\n')}
                <p>Source: <a href="${u.source[1]}">${escapeHtml(u.source[0])}</a> on the Old School RuneScape site.</p>

                <h2 id="reading-this">How to read the numbers</h2>
                <p>
                    "Week before" is the middle daily price of the seven days before the ${eventWord}. "Week after" is the same for the seven days after
                    it, and "now" is the live price. A price can move for many reasons, so a change after the ${eventWord} isn't proof that the
                    ${eventWord} caused it. None of this is a tip to buy or sell.
                </p>

                <h2 id="faq">${u.name} FAQ</h2>
${kit.faqHtml(faq)}

                <h2 id="more">More price watches</h2>
                <ul>
${all.filter(o => o !== u).map(o => `                    <li><a href="/price-watch/${o.slug}">${o.name}</a> (${kit.dateText(new Date(time(o.date)))})</li>`).join('\n')}
                </ul>
                <p>For the whole market week by week, read the <a href="/market-report/">market report</a>.</p>

                <p class="guide-meta mt-8">
                    Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>.
                </p>
            </section>
        </main>
`;
    const ids = [...u.groups.flatMap(g => g.rows), ...u.fresh].map(r => r.item.id);
    return context.page({
        title, description, canonical, image, body,
        schema: [
            kit.articleSchema({ headline: `${u.name}: how prices moved`, description, url: canonical, image, published: '2027-01-01', modified: context.today }),
            kit.faqSchema(faq)
        ],
        breadcrumb: [{ name: 'Price watch', url: `${SITE}/price-watch/` }, { name: u.name, url: canonical }],
        data: { page: 'watch', prices: Object.fromEntries(ids.map(id => [id, { high: m.buy(id), low: m.sell(id) }])) }
    });
}

function hubPage(all, m, context) {
    const canonical = `${SITE}/price-watch/`;
    const moved = r => `<span>${r.name}</span> <small class="${pctClass(change(r.week, r.before)) === 'col-profit' ? 'text-profit' : 'text-loss'}">${pct(change(r.week, r.before))}</small>`;
    const faq = [
        ['Do prices go up after an OSRS update?', 'Not reliably. Buffed items often rise when the change is announced and fall on the day it goes live, because people who bought early start selling. The Summer Sweep-Up page shows several examples.'],
        ['How long does it take for prices to settle?', 'It varies. New items usually keep falling for weeks as more of them drop, while changes to older gear mostly show within the first week.'],
        ['Where can I see smaller moves?', 'The <a href="/market-report/">weekly market report</a> lists every big riser and faller, including items that no update touched.']
    ];
    const title = 'OSRS Price Watch: How Updates Move GE Prices (Live)';
    const description = 'See how OSRS item prices moved before and after big game updates, from The Fractured Archive to the Summer Sweep-Up, next to today\'s live GE price.';
    const body = `
        <div class="mt-5 mb-6">
            <h1 class="page-title">OSRS Price Watch</h1>
            <p class="page-lead">How Grand Exchange prices moved around the big game updates: the week before, the week after and today.</p>
            <p class="guide-meta mt-3">Prices updated <time datetime="${context.now.toISOString()}">${context.updated}</time>.</p>
        </div>

        <main class="card p-6 md:p-10 prose-site">
            <div class="table-wrap">
                <table class="market-table watch-hub-table">
                    <thead>
                        <tr>
                            <th scope="col">Update</th>
                            <th scope="col">Strongest item</th>
                            <th scope="col">Weakest item</th>
                        </tr>
                    </thead>
                    <tbody>
${all.map(u => `                        <tr>
                            <th scope="row"><a href="/price-watch/${u.slug}">${u.name}</a><small>${u.upcoming ? 'Announced ' : ''}${kit.dateText(new Date(time(u.date)))}</small></th>
                            <td>${moved(u.up)}</td>
                            <td>${moved(u.down)}</td>
                        </tr>`).join('\n')}
                    </tbody>
                </table>
            </div>
            <p class="table-note">Moves compare the week after each update with the week before it.</p>

            <h2 id="how-it-works">How a price watch works</h2>
            <p>
                When an update changes gear, we list the items it touched and track their daily prices from 30 days before. Each page has the change
                in plain words, a small chart and the live price, so you can see whether a jump lasted.
            </p>
            <p>Prices move for many reasons at once. We show what happened and when, and say so when the cause isn't clear.</p>

            <h2 id="faq">Price watch FAQ</h2>
${kit.faqHtml(faq)}

            <p class="guide-meta mt-8">
                Prices come from the <a href="https://prices.runescape.wiki/">OSRS Wiki real-time prices</a>. Update notes come from the
                <a href="https://oldschool.runescape.com/">Old School RuneScape site</a>.
            </p>
        </main>
`;
    return context.page({
        title, description, canonical, image: kit.icon(m.item(all[0].icon).id), body,
        schema: [kit.listSchema('OSRS price watch', all.map(u => [u.name, `${SITE}/price-watch/${u.slug}`])), kit.faqSchema(faq)],
        breadcrumb: [{ name: 'Price watch', url: canonical }],
        data: { page: 'watch-hub' }
    });
}

function buildPriceWatchPages(mapping, latest, options = {}) {
    const m = kit.market(mapping, latest);
    const now = options.now || new Date();
    if (options.history) extendSeries(options.history);
    const context = { now, today: now.toISOString().slice(0, 10), updated: kit.dateText(now), page: kit.toolShell() };
    const all = UPDATES.map(u => resolveUpdate(u, m));
    const pages = { 'index.html': hubPage(all, m, context) };
    for (const u of all) pages[`${u.slug}.html`] = watchPage(u, all, m, context);
    kit.writeSection('price-watch', pages);
    console.log(`🔎 Built ${all.length} price watch pages in /price-watch/`);
    return all;
}

const priceWatchPaths = () => ['/price-watch/', ...UPDATES.map(u => `/price-watch/${u.slug}`)];

if (require.main === module) {
    kit.runAlone(async (mapping, latest) => {
        if (process.argv.includes('--series')) await pullSeries(kit.market(mapping, latest));
        buildPriceWatchPages(mapping, latest);
    });
}

module.exports = { buildPriceWatchPages, priceWatchPaths, extendSeries };
