#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { buildBossPages, bossPagePaths } = require('./build-boss-loot.js');
const { buildDryPage } = require('./build-dry.js');
const { buildCostPages, costPagePaths } = require('./build-cost-to-99.js');
const { buildGearPages, gearPagePaths } = require('./build-gear.js');
const { buildComparePages, comparePagePaths } = require('./build-compare.js');
const { buildPriceWatchPages, priceWatchPaths } = require('./build-price-watch.js');
const itemContent = require('./item-content');

// The dashboard's styles and script, shared by the homepage and every item page. Each page links them with
// a ?v= taken from the file's contents, so a changed file is always downloaded again and never served
// from an old browser cache. dev.html links them without one.
function versionDashboardAssets(html) {
    for (const file of ['dashboard.css', 'dashboard.js']) {
        const contents = fs.readFileSync(path.join(__dirname, 'assets', file));
        const version = crypto.createHash('sha256').update(contents).digest('hex').slice(0, 8);
        const link = new RegExp(`/assets/${file.replace('.', '\\.')}(\\?v=\\w+)?"`);
        if (!link.test(html)) throw new Error(`Page doesn't link /assets/${file}`);
        html = html.replace(link, `/assets/${file}?v=${version}"`);
    }
    return html;
}

// Read the dashboard template
const dashboardTemplatePath = path.join(__dirname, 'dev.html');
const dashboardTemplate = versionDashboardAssets(fs.readFileSync(dashboardTemplatePath, 'utf8'));

// Configuration
const OUTPUT_DIR = path.join(__dirname, 'items');
const API_HEADERS = { 'User-Agent': 'osrs.lol bot (GrandFreexchange.github.io) - Contact @DOPEY on Discord' };
const BATCH_SIZE = 50;
const RATE_LIMIT_MS = 100;

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Utility to fetch from API
function fetchJSON(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: API_HEADERS }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (err) {
                    reject(new Error(`JSON parse error for ${url}: ${err.message}`));
                }
            });
        }).on('error', reject);
    });
}

// Convert item name to URL slug - handles unique variations (p++ etc)
function nameToSlug(name) {
    return name
        .toLowerCase()
        .trim()
        .replace(/\+/g, '-plus') // Convert + to "plus"
        .replace(/[^\w\s-]/g, ' ') // Convert everything else (like brackets) to spaces
        .replace(/\s+/g, '-') // Convert all spaces to dashes
        .replace(/-+/g, '-') // Collapse multiple dashes
        .replace(/^-+|-+$/g, ''); // Trim leading/trailing dashes
}

// Escape text for use in HTML text and attribute values
function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// JSON for an inline <script> block (can't close the tag early)
function inlineJSON(value) {
    return JSON.stringify(value).replace(/</g, '\\u003c');
}

function formatGp(value) {
    return `${Math.round(value).toLocaleString('en-US')} GP`;
}

// Same GE tax rules as the dashboard (assets/dashboard.js): 2% per item, rounded down, capped at 5m per item
const GE_TAX_EXEMPT_IDS = new Set([13190, 1755, 5325, 1785, 2347, 1733, 233, 5341, 8794, 5329, 5343, 1735, 952, 5331]);
function geTaxPerItem(itemId, sellPrice) {
    if (!sellPrice || GE_TAX_EXEMPT_IDS.has(itemId)) return 0;
    return Math.min(Math.floor(sellPrice * 0.02), 5000000);
}

// Replace exactly one match, failing the build if the dashboard template changed underneath us
function replaceOnce(html, search, replacement, label) {
    const found = typeof search === 'string' ? html.includes(search) : search.test(html);
    if (!found) throw new Error(`Template is missing ${label}`);
    return html.replace(search, typeof replacement === 'string' ? () => replacement : replacement);
}

// A piece of the dashboard template (shared header, footer, <head> assets) reused on other generated pages
function sharedTemplatePart(pattern, label) {
    const match = dashboardTemplate.match(pattern);
    if (!match) throw new Error(`Template is missing ${label}`);
    return match[0];
}

// Words used to find related items: "Torva platebody (damaged)" -> ["torva", "platebody"]
function nameWords(name) {
    return name.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
}

// The `count` items alphabetically closest to `item` within a sorted group that contains it
function closestInGroup(group, item, count) {
    const index = group.indexOf(item);
    const picked = [];
    for (let offset = 1; picked.length < count && (index - offset >= 0 || index + offset < group.length); offset++) {
        if (index - offset >= 0) picked.push(group[index - offset]);
        if (picked.length < count && index + offset < group.length) picked.push(group[index + offset]);
    }
    return picked;
}

// Index of all items for related-item links and previous/next navigation
function buildItemIndex(mapping) {
    const sorted = [...mapping].sort((a, b) => a.name.localeCompare(b.name));
    const byFirstWord = new Map();
    const byLastWord = new Map();
    for (const item of sorted) {
        const words = nameWords(item.name);
        if (words.length === 0) continue;
        const first = words[0];
        const last = words[words.length - 1];
        if (!byFirstWord.has(first)) byFirstWord.set(first, []);
        byFirstWord.get(first).push(item);
        if (!byLastWord.has(last)) byLastWord.set(last, []);
        byLastWord.get(last).push(item);
    }
    return { sorted, byFirstWord, byLastWord };
}

// Up to 10 related items: same first word ("Torva ..."), then same last word ("... platebody")
function relatedItems(item, index) {
    const words = nameWords(item.name);
    if (words.length === 0) return [];
    const related = new Map();
    const add = (items) => items.forEach(other => { if (other !== item && related.size < 10) related.set(other.id, other); });
    add(closestInGroup(index.byFirstWord.get(words[0]), item, 6));
    if (words.length > 1) add(closestInGroup(index.byLastWord.get(words[words.length - 1]), item, 10));
    return [...related.values()];
}

// Icons used by displayItemInfo() in assets/dashboard.js
const ICONS = {
    volume: '<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm4 2a1 1 0 00-1 1v10a1 1 0 102 0V6a1 1 0 00-1-1zm4-2a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm4 2a1 1 0 00-1 1v10a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" /></svg>',
    limit: '<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.414-1.415L11 9.586V6z" clip-rule="evenodd" /></svg>',
    alch: '<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path d="M8.433 7.418c.158-.103.346-.195.574-.277a6.213 6.213 0 014.228 0c.228.082.416.174.574.277a1 1 0 01.348 1.311l-.348.347a1 1 0 01-1.414 0L11 8.414V14a1 1 0 11-2 0V8.414l-.879.879a1 1 0 01-1.414 0l-.348-.347a1 1 0 01.073-1.403z" /><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-2 0c0 .993-.241 1.929-.668 2.754l-1.524-1.525a3.998 3.998 0 00-5.656 0L6.92 12.754A7.963 7.963 0 016 10c0-4.418 3.582-8 8-8s8 3.582 8 8z" clip-rule="evenodd" /></svg>'
};

// Server-rendered copy of what displayItemInfo() in assets/dashboard.js shows, so the page has real content
// before any JavaScript runs; the dashboard swaps in live prices once they load
function renderPriceSnapshot(item, latestPrice, volume) {
    let priceInfo = '<p class="text-secondary">No live price data available.</p>';
    if (latestPrice.high && latestPrice.low) {
        const netMargin = (latestPrice.high - latestPrice.low) - geTaxPerItem(item.id, latestPrice.high);
        const netMarginPercent = (netMargin / latestPrice.low) * 100;
        priceInfo = `
                    <p><strong>High Price:</strong> <span class="text-profit clickable-price" data-price="${latestPrice.high}" data-target="sell">${formatGp(latestPrice.high)}</span></p>
                    <p><strong>Low Price:</strong> <span class="text-loss clickable-price" data-price="${latestPrice.low}" data-target="buy">${formatGp(latestPrice.low)}</span></p>
                    <hr class="my-3 border-custom">
                    <p><strong>Net Margin:</strong> <span class="text-accent">${formatGp(netMargin)} (${netMarginPercent.toFixed(2)}%)</span></p>
                    <p><strong>Profit/Flip:</strong> <span class="${netMargin > 0 ? 'text-profit' : 'text-loss'} font-bold">${formatGp(netMargin)}</span></p>
                `;
    } else if (latestPrice.high || latestPrice.low) {
        // Only one side has traded recently, so there is no margin to show
        const side = (price, target, colour) => price
            ? `<span class="${colour} clickable-price" data-price="${price}" data-target="${target}">${formatGp(price)}</span>`
            : '<span class="text-secondary">No recent trades</span>';
        priceInfo = `
                    <p><strong>High Price:</strong> ${side(latestPrice.high, 'sell', 'text-profit')}</p>
                    <p><strong>Low Price:</strong> ${side(latestPrice.low, 'buy', 'text-loss')}</p>
                `;
    }
    const row = (icon, label, valueHtml) => `
                <div class="flex items-center justify-between">
                    <span class="flex items-center text-secondary">
                        ${icon}
                        ${label}
                    </span>
                    ${valueHtml}
                </div>`;
    const additionalInfo = [
        row(ICONS.volume, '24h Volume', `<span class="font-bold text-primary">${volume ? volume.toLocaleString('en-US') : 'N/A'}</span>`),
        row(ICONS.limit, 'Buy Limit', `<span class="font-bold text-primary clickable-limit" data-limit="${item.limit}">${item.limit ? item.limit.toLocaleString('en-US') : 'N/A'}</span>`),
        row(ICONS.alch, 'High Alch', `<span class="font-bold text-primary">${item.highalch ? formatGp(item.highalch) : 'N/A'}</span>`)
    ].join('') + '\n                <div id="trend-analysis"></div>';
    return { priceInfo, additionalInfo };
}

// Guide pages under /guides/ with a table of live prices. Each build rewrites the table between the
// guide-prices markers with the same daily snapshot the item pages get; the page's own script then
// updates it live. Item pages listed in a guide link back to it.
const GUIDES_DIR = path.join(__dirname, 'guides');
const GUIDES = [
    {
        file: 'fractured-archive-raid-4-items.html',
        url: '/guides/fractured-archive-raid-4-items',
        linkText: 'Fractured Archive (Raids 4) items and prices',
        // Obligator, Zorya's tome, Ascension crossbows, Rondache, Horn of Bran, Ascension shards and bolts
        tableIds: [34717, 34727, 34681, 34719, 34679, 34669, 34684, 34702, 34708, 34690, 34696],
        // Onyx and diamond bolt tips, for the bolt-making calculator
        extraIds: [9194, 9192]
    }
];

function guideForItem(itemId) {
    return GUIDES.find(guide => guide.tableIds.includes(itemId));
}

function renderGuidePriceRows(guide, itemsById, latest, volumes) {
    return guide.tableIds.map(id => {
        const item = itemsById.get(id);
        if (!item) return '';
        const price = latest[id] || {};
        const volume = volumes[id] || 0;
        // Plain numbers, like the dashboard's market table, so the five columns fit on a phone
        const cell = value => value ? Math.round(value).toLocaleString('en-US') : '–';
        let margin = '<td class="col-margin" data-field="margin">–</td>';
        if (price.high && price.low) {
            const net = (price.high - price.low) - geTaxPerItem(id, price.high);
            margin = `<td class="${net < 0 ? 'col-loss' : 'col-margin'}" data-field="margin">${net.toLocaleString('en-US')}</td>`;
        }
        return `                        <tr data-id="${id}">
                            <th scope="row"><a href="/items/${nameToSlug(item.name)}">${escapeHtml(item.name)}</a></th>
                            <td class="col-low" data-field="low">${cell(price.low)}</td>
                            <td class="col-high" data-field="high">${cell(price.high)}</td>
                            ${margin}
                            <td class="col-volume" data-field="volume">${volume ? volume.toLocaleString('en-US') : '–'}</td>
                        </tr>`;
    }).filter(Boolean).join('\n');
}

function refreshGuidePages(mapping, latest, volumes, context) {
    const itemsById = new Map(mapping.map(item => [item.id, item]));
    for (const guide of GUIDES) {
        const filePath = path.join(GUIDES_DIR, guide.file);
        if (!fs.existsSync(filePath)) continue;
        let html = fs.readFileSync(filePath, 'utf8');
        const rows = renderGuidePriceRows(guide, itemsById, latest, volumes);
        html = html.replace(/(<!-- guide-prices:start -->)[\s\S]*?(\s*<!-- guide-prices:end -->)/, (m, start, end) => `${start}\n${rows}${end}`);
        html = html.replace(/(<time data-guide-snapshot datetime=")[^"]*(">)[^<]*(<\/time>)/, `$1${context.snapshotTime.replace(' ', 'T')}Z$2${context.snapshotTime} UTC$3`);
        const snapshot = {};
        for (const id of [...guide.tableIds, ...guide.extraIds]) {
            const price = latest[id] || {};
            snapshot[id] = { high: price.high || null, low: price.low || null };
        }
        html = html.replace(/(<script type="application\/json" id="guide-snapshot">)[\s\S]*?(<\/script>)/, `$1${inlineJSON(snapshot)}$2`);
        fs.writeFileSync(filePath, html, 'utf8');
        console.log(`📰 Refreshed prices in guides/${guide.file}`);
    }
}

// "Most traded items" on the homepage: the items with the most GP traded on the last full day, as plain
// links in the HTML so crawlers reach the item pages most likely to rank. Each build rewrites the block
// between the most-traded markers in index.html (dev.html keeps the markers empty, so item pages,
// which are built from dev.html, don't get the list). See lastFullDay in item-content.js.
const MOST_TRADED_COUNT = 20;
function renderMostTraded(mapping, latest, context) {
    const { date, volumes, values } = context.lastDay;
    if (!date) return null;
    const traded = [];
    for (const item of mapping) {
        const price = latest[item.id] || {};
        const mid = price.high && price.low ? Math.round((price.high + price.low) / 2) : (price.high || price.low || 0);
        const value = values[item.id];
        if (mid && value) traded.push({ item, mid, volume: volumes[item.id], value });
    }
    traded.sort((a, b) => b.value - a.value);
    const top = traded.slice(0, MOST_TRADED_COUNT);
    if (top.length < MOST_TRADED_COUNT) return null;
    const short = n => n >= 1e9 ? `${(n / 1e9).toFixed(2)}b` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : n.toLocaleString('en-US');
    const dayLabel = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const rows = top.map(({ item, mid, volume, value }) => `
                        <tr>
                            <th scope="row"><a href="/items/${nameToSlug(item.name)}" class="most-traded-link"><img src="https://static.runelite.net/cache/item/icon/${item.id}.png" alt="" width="24" height="24" loading="lazy">${escapeHtml(item.name)}</a></th>
                            <td class="col-high"><span class="most-traded-full">${mid.toLocaleString('en-US')}</span><span class="most-traded-short">${short(mid)}</span></td>
                            <td class="col-volume most-traded-volume">${volume.toLocaleString('en-US')}</td>
                            <td class="col-margin">${short(value)}</td>
                        </tr>`).join('');
    return `
        <section id="most-traded" class="mt-8 card p-4 sm:p-6">
            <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
                <h2 class="text-2xl font-bold section-title">Most traded items</h2>
                <p class="text-sm text-secondary">By GP traded on <time datetime="${date}">${dayLabel}</time></p>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-sm market-table item-table">
                    <thead>
                        <tr class="border-b border-custom">
                            <th scope="col">Item</th>
                            <th scope="col">Price</th>
                            <th scope="col" class="most-traded-volume">Volume</th>
                            <th scope="col">GP traded</th>
                        </tr>
                    </thead>
                    <tbody>${rows}
                    </tbody>
                </table>
            </div>
            <p class="mt-3 text-sm"><a href="/items/" class="text-accent hover:underline">Browse all ${mapping.length.toLocaleString('en-US')} items →</a></p>
        </section>`;
}

function refreshHomepageMostTraded(mapping, latest, context) {
    const filePath = path.join(__dirname, 'index.html');
    const block = renderMostTraded(mapping, latest, context);
    if (!block) {
        console.warn('⚠️ Most traded list not refreshed: daily prices missing or too few items traded');
        return;
    }
    const html = fs.readFileSync(filePath, 'utf8');
    const updated = html.replace(/(<!-- most-traded:start -->)[\s\S]*?(<!-- most-traded:end -->)/, (m, start, end) => `${start}${block}\n        ${end}`);
    if (updated === html && !html.includes('<!-- most-traded:start -->')) {
        console.warn('⚠️ index.html has no most-traded markers');
        return;
    }
    fs.writeFileSync(filePath, updated, 'utf8');
    console.log('🏆 Refreshed the most traded list on the homepage');
}

// Point the homepage at the current dashboard styles and script
function refreshHomepageAssetVersions() {
    const filePath = path.join(__dirname, 'index.html');
    const html = fs.readFileSync(filePath, 'utf8');
    const updated = versionDashboardAssets(html);
    if (updated !== html) fs.writeFileSync(filePath, updated, 'utf8');
}

// The newest weekly market report (build-market-report.js), so item pages it covers can link to it:
// { week, items: Map(id -> link text) }
function latestMarketReport() {
    const dir = path.join(__dirname, 'data', 'market-report');
    if (!fs.existsSync(dir)) return null;
    const file = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().pop();
    if (!file) return null;
    try {
        const report = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
        const start = new Date(`${report.week}T00:00:00Z`);
        const end = new Date(start.getTime() + 6 * 86400000);
        const month = d => d.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
        const range = start.getUTCMonth() === end.getUTCMonth()
            ? `${start.getUTCDate()}–${end.getUTCDate()} ${month(end)}`
            : `${start.getUTCDate()} ${month(start)} – ${end.getUTCDate()} ${month(end)}`;
        const pct = change => `${Math.abs(change * 100) >= 10 ? Math.abs(change * 100).toFixed(0) : Math.abs(change * 100).toFixed(1)}%`;
        const items = new Map();
        for (const r of report.risers || []) items.set(r.id, `up ${pct(r.change)} in the week of ${range}, one of the week's biggest risers`);
        for (const r of report.fallers || []) items.set(r.id, `down ${pct(r.change)} in the week of ${range}, one of the week's biggest fallers`);
        for (const list of [report.bigTicket, report.surges, report.mostTraded, report.newItems]) {
            for (const r of list || []) if (!items.has(r.id)) items.set(r.id, `in the GE market report for ${range}`);
        }
        return { week: report.week, items };
    } catch (err) {
        console.warn(`⚠️ Couldn't read the market report data: ${err.message}`);
        return null;
    }
}

// Visible "About" section: the item's facts, a dated price summary and links to related items
function renderItemDetails(item, latestPrice, volume, context) {
    const name = escapeHtml(item.name);

    let summary;
    if (latestPrice.high && latestPrice.low) {
        const netMargin = (latestPrice.high - latestPrice.low) - geTaxPerItem(item.id, latestPrice.high);
        summary = `On ${context.snapshotTime} UTC, ${name} was trading on the Grand Exchange at ${formatGp(latestPrice.high)} (high) and ${formatGp(latestPrice.low)} (low)`;
        summary += volume ? `, with ${volume.toLocaleString('en-US')} traded on ${itemContent.longDate(context.lastDay.date)}. ` : '. ';
        if (netMargin > 0) {
            summary += `After the 2% GE tax, buying at the low price and selling at the high price made about ${formatGp(netMargin)} per item`;
            summary += item.limit ? `, or ${formatGp(netMargin * item.limit)} for a full buy limit of ${item.limit.toLocaleString('en-US')}.` : '.';
        } else {
            summary += 'At those prices the margin did not cover the 2% GE tax, so it was not a profitable flip.';
        }
        if (item.highalch && context.natureRunePrice) {
            const alchProfit = item.highalch - latestPrice.high - context.natureRunePrice;
            summary += ` Buying one at the high price and casting High Level Alchemy on it ${alchProfit >= 0 ? 'made' : 'lost'} ${formatGp(Math.abs(alchProfit))} after paying for the nature rune.`;
        }
    } else if (latestPrice.high || latestPrice.low) {
        const side = latestPrice.high ? 'high' : 'low';
        summary = `On ${context.snapshotTime} UTC, the latest Grand Exchange trade for ${name} was at ${formatGp(latestPrice.high || latestPrice.low)} (${side}). There was no recent trade on the other side, so there is no current margin.`;
    } else {
        summary = `The OSRS Wiki has no recent Grand Exchange trades recorded for ${name}, so there is no current margin. The tool above shows any trades as soon as they happen.`;
    }

    const extras = itemContent.itemExtras(item, latestPrice, context);

    const facts = [
        ['Buy limit', item.limit ? `${item.limit.toLocaleString('en-US')} every 4 hours` : 'Unknown'],
        ['High alch', item.highalch ? formatGp(item.highalch) : 'N/A'],
        ['Low alch', item.lowalch ? formatGp(item.lowalch) : 'N/A'],
        ['Store value', item.value ? formatGp(item.value) : 'N/A'],
        ['Members', item.members ? 'Yes' : 'No'],
        ...extras.facts,
        ['Item ID', item.id]
    ].map(([label, value]) => `
                <div>
                    <dt class="text-sm text-secondary">${label}</dt>
                    <dd class="font-bold text-primary">${value}</dd>
                </div>`).join('');

    const guide = guideForItem(item.id);
    const guideLink = guide ? `
            <p class="mt-6">Guide: <a href="${guide.url}" class="text-accent hover:underline">${guide.linkText}</a></p>` : '';

    // Boss loot pages that list this item as a drop (the bosses that drop the most of it first)
    const bosses = (context.bossDrops && context.bossDrops.get(item.id)) || [];
    const bossLinks = bosses.length ? `
            <p class="mt-6">Dropped by: ${bosses.slice(0, 4).map(boss => `<a href="/bosses/${boss.slug}" class="text-accent hover:underline">${escapeHtml(boss.name)}</a>`).join(', ')}. See what each kill is worth.</p>` : '';
    const mention = context.marketReport && context.marketReport.items.get(item.id);
    const reportLink = mention ? `
            <p class="${guide || bosses.length ? 'mt-2' : 'mt-6'}">Market report: <a href="/market-report/${context.marketReport.week}" class="text-accent hover:underline">${escapeHtml(mention)}</a></p>` : '';

    const tools = context.toolLinks && context.toolLinks.get(item.id);
    const toolLinks = tools ? [['Gear setups', tools.gear], ['Compare', tools.compare], ['Price watch', tools.watch]].filter(([, pages]) => pages.size).map(([label, pages], i) => `
            <p class="${i || guide || bosses.length || mention ? 'mt-2' : 'mt-6'}">${label}: ${[...pages].slice(0, 4).map(([url, text]) => `<a href="${url}" class="text-accent hover:underline">${escapeHtml(text)}</a>`).join(', ')}</p>`).join('') : '';

    const related = relatedItems(item, context.index);
    const relatedList = related.length === 0 ? '' : `
            <h3 class="text-lg font-bold section-title mt-8 mb-3">Related items</h3>
            <ul class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
${related.map(other => `                <li><a href="/items/${nameToSlug(other.name)}" class="text-accent hover:underline">${escapeHtml(other.name)}</a></li>`).join('\n')}
            </ul>`;

    const position = context.index.sorted.indexOf(item);
    const previous = context.index.sorted[position - 1];
    const next = context.index.sorted[position + 1];
    const browse = `
            <nav aria-label="Browse items" class="flex flex-wrap justify-between gap-2 mt-6 text-sm">
                ${previous ? `<a href="/items/${nameToSlug(previous.name)}" rel="prev" class="text-accent hover:underline">← ${escapeHtml(previous.name)}</a>` : '<span></span>'}
                <a href="/items/" class="text-accent hover:underline">All items</a>
                ${next ? `<a href="/items/${nameToSlug(next.name)}" rel="next" class="text-accent hover:underline">${escapeHtml(next.name)} →</a>` : '<span></span>'}
            </nav>`;

    return { faqSchema: extras.faqSchema, html: `
        <section id="item-details" class="mt-8 card p-6">
            <h2 class="text-2xl font-bold section-title mb-3">About ${name}</h2>
            ${item.examine ? `<p class="text-secondary italic mb-4">“${escapeHtml(item.examine)}”</p>` : ''}
            <p class="mb-4">${extras.intro}</p>
            <p class="mb-4">${summary}${extras.rank ? ` ${extras.rank}` : ''}</p>
            <dl class="grid grid-cols-2 md:grid-cols-3 gap-4">${facts}
            </dl>${extras.sections}${guideLink}${bossLinks}${reportLink}${toolLinks}${relatedList}${browse}
        </section>
` };
}

// Generate HTML template for item page
// Items the Wiki has never seen trade (no latest high or low price and no daily history) have a page
// with no prices on it. Search Console lists these as "Crawled - currently not indexed", and hundreds of
// empty pages make the rest of the site look thin, so they get noindex and stay out of the sitemap.
// They are still built and linked (follow), so visitors and the directory still reach them.
function isNeverTraded(item, latestPrice, context) {
    if (!context.latestComplete) return false;
    if (latestPrice.high || latestPrice.low) return false;
    const rows = context.history && context.history.byId && context.history.byId.get(item.id);
    return !(rows && rows.length);
}

function generateItemHTML(item, latestPrice, volume, context) {
    const slug = nameToSlug(item.name);
    const pageUrl = `https://osrs.lol/items/${slug}`;
    const titleName = item.name.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    const iconUrl = `https://static.runelite.net/cache/item/icon/${item.id}.png`;

    // Kept to 160 characters or less: Bing flags longer meta descriptions as an SEO error
    let description = `${item.name} OSRS GE price: live high and low prices, margin after tax, buy limit${item.limit ? ` (${item.limit.toLocaleString('en-US')})` : ''} and high alch value.`;
    if (item.examine && (description + ' ' + item.examine).length <= 160) description += ` ${item.examine}`;

    // Use the dashboard from dev.html as our base template
    let html = dashboardTemplate;

    // Old /?item= links only ever land on the homepage, so item pages don't need its redirect
    html = replaceOnce(html, /    <!-- Redirect \/\?item= URLs[\s\S]*?<\/script>\n\n/, '', '/?item= redirect');

    // 1. Item-specific title, meta description and canonical URL
    html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(titleName)} OSRS Price & Trends | Grand Exchange</title>`, '<title>');
    html = replaceOnce(html, /<meta name="description"[\s\S]*?>/, `<meta name="description" content="${escapeHtml(description)}">`, 'meta description');
    html = replaceOnce(html, '<link rel="canonical" href="https://osrs.lol/">', `<link rel="canonical" href="${pageUrl}">`, 'canonical link');
    if (isNeverTraded(item, latestPrice, context)) {
        html = html.replace(`<link rel="canonical" href="${pageUrl}">`, `<link rel="canonical" href="${pageUrl}">\n    <meta name="robots" content="noindex, follow">`);
    }

    // 2. Social cards (Open Graph & Twitter) for this item instead of the homepage's
    html = html.replace(/\s*<meta property="(og|twitter):[^"]+"[^>]*>/g, '').replace(/\s*<!-- Twitter -->/, '');
    const socialTags = `
    <meta property="og:type" content="website">
    <meta property="og:url" content="${pageUrl}">
    <meta property="og:title" content="${escapeHtml(titleName)} OSRS Price & Trends">
    <meta property="og:description" content="Track ${escapeHtml(titleName)} prices, volume, and market trends in Old School RuneScape.">
    <meta property="og:image" content="${iconUrl}">

    <!-- Twitter -->
    <meta property="twitter:card" content="summary">
    <meta property="twitter:url" content="${pageUrl}">
    <meta property="twitter:title" content="${escapeHtml(titleName)} OSRS Price & Trends">
    <meta property="twitter:description" content="Track ${escapeHtml(titleName)} prices, volume, and market trends in Old School RuneScape.">
    <meta property="twitter:image" content="${iconUrl}">
`;
    html = replaceOnce(html, '<!-- Open Graph / Facebook -->', `<!-- Open Graph / Facebook -->${socialTags}`, 'Open Graph comment');

    // 3. Structured data (JSON-LD); the breadcrumb matches the visible one below
    const breadcrumbsSchema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://osrs.lol/" },
            { "@type": "ListItem", "position": 2, "name": "All Items", "item": "https://osrs.lol/items/" },
            { "@type": "ListItem", "position": 3, "name": item.name, "item": pageUrl }
        ]
    };
    const webPageSchema = {
        "@context": "https://schema.org/",
        "@type": "WebPage",
        "name": `${titleName} OSRS Price & Trends`,
        "url": pageUrl,
        "description": description,
        "dateModified": context.today,
        "primaryImageOfPage": iconUrl,
        "isPartOf": {
            "@type": "WebSite",
            "name": "osrs.lol",
            "url": "https://osrs.lol/"
        },
        "about": {
            "@type": "VideoGame",
            "name": "Old School RuneScape"
        }
    };

    // Script to boot up the dashboard with this specific item already loaded
    const headScripts = `
    <script>
        window.PRELOAD_ITEM_NAME = ${inlineJSON(item.name)};
    </script>
    <script type="application/ld+json">${inlineJSON(breadcrumbsSchema)}</script>
    <script type="application/ld+json">${inlineJSON(webPageSchema)}</script>
    `;
    html = replaceOnce(html, '</head>', `${headScripts}</head>`, '</head>');

    // 4. One H1 per page: the item name. The site banner becomes a plain paragraph on item pages
    html = replaceOnce(html, '<h1 class="site-title">Quick and FREE OSRS GE Flipping Tool</h1>', '<p class="site-title">Quick and FREE OSRS GE Flipping Tool</p>', 'site banner <h1>');
    html = replaceOnce(html, '<h2 id="item-name-title" class="text-2xl font-bold text-primary"></h2>', `<h1 id="item-name-title" class="text-2xl font-bold text-primary">${escapeHtml(item.name)}</h1>`, 'item title');

    // 5. Visible breadcrumb under the header
    const breadcrumb = `<nav aria-label="Breadcrumb" class="text-sm text-secondary mt-5 mb-4">
            <ol class="flex flex-wrap items-center gap-2">
                <li><a href="/" class="text-accent hover:underline">Home</a></li>
                <li aria-hidden="true">›</li>
                <li><a href="/items/" class="text-accent hover:underline">All Items</a></li>
                <li aria-hidden="true">›</li>
                <li aria-current="page">${escapeHtml(item.name)}</li>
            </ol>
        </nav>`;
    html = replaceOnce(html, '<!-- item-page:breadcrumb -->', breadcrumb, 'breadcrumb marker');

    // 6. Render today's price snapshot into the dashboard panel (live data replaces it once loaded)
    const snapshot = renderPriceSnapshot(item, latestPrice, volume);
    html = replaceOnce(html, '<div id="results-container" class="grid grid-cols-1 lg:grid-cols-3 gap-6 hidden mt-8">', `<div id="results-container" class="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8" data-prerendered="${escapeHtml(item.name)}">`, 'results container');
    html = replaceOnce(html, '<img id="item-icon" src="" alt="Item Icon"', `<img id="item-icon" src="https://static.runelite.net/cache/item/icon/${item.id}.png" alt="${escapeHtml(item.name)}"`, 'item icon');
    html = replaceOnce(html, '<div id="price-info" class="space-y-3 text-lg"></div>', `<div id="price-info" class="space-y-3 text-lg">${snapshot.priceInfo}</div>`, 'price info');
    html = replaceOnce(html, '<div id="additional-info" class="space-y-3 text-base pt-3 border-t border-custom"></div>', `<div id="additional-info" class="space-y-3 text-base pt-3 border-t border-custom">${snapshot.additionalInfo}\n            </div>`, 'additional info');

    // 7. Visible item facts, related items and previous/next links below the dashboard
    const details = renderItemDetails(item, latestPrice, volume, context);
    html = replaceOnce(html, '<!-- item-page:details -->', details.html, 'details marker');
    if (details.faqSchema) html = replaceOnce(html, '</head>', `    <script type="application/ld+json">${inlineJSON(details.faqSchema)}</script>\n</head>`, '</head>');

    return html;
}

// Page left at a URL that moved. GitHub Pages can't send a 301, so it uses an instant meta
// refresh (which Google treats as a permanent redirect) plus a canonical to the new URL
function generateMovedPageHTML(newPath, title) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${escapeHtml(title)}</title>
    <link rel="canonical" href="https://osrs.lol${newPath}">
    <meta http-equiv="refresh" content="0; url=${newPath}">
    <script>window.location.replace('${newPath}' + window.location.search);</script>
</head>
<body>
    <p>This page has moved to <a href="${newPath}">${escapeHtml(title)}</a>.</p>
</body>
</html>
`;
}

// Page left at a renamed item's old URL. GitHub Pages can't send a 301, so it uses an instant
// meta refresh (which Google treats as a permanent redirect) plus a canonical to the new URL
function generateRedirectHTML(item) {
    const slug = nameToSlug(item.name);
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <!-- osrs-item-id: ${item.id} -->
    <title>${escapeHtml(item.name)} OSRS Price & Trends | Grand Exchange</title>
    <link rel="canonical" href="https://osrs.lol/items/${slug}">
    <meta http-equiv="refresh" content="0; url=/items/${slug}">
    <script>window.location.replace('/items/${slug}' + window.location.search);</script>
</head>
<body>
    <p>This item has been renamed. See <a href="/items/${slug}">${escapeHtml(item.name)}</a>.</p>
</body>
</html>
`;
}

// Main build function
async function build() {
    console.log('🏗️ Starting OSRS item page generation...');
    
    try {
        // Fetch item mapping
        console.log('📥 Fetching item data from RuneScape Wiki API...');
        const mapping = await fetchJSON('https://prices.runescape.wiki/api/v1/osrs/mapping');
        console.log(`✅ Found ${mapping.length} items`);
        // Stale pages are deleted below, so never build from an empty or partial mapping
        if (!Array.isArray(mapping) || mapping.length < 1000) {
            throw new Error(`Item mapping looks incomplete (${Array.isArray(mapping) ? mapping.length : typeof mapping} items)`);
        }

        // Fetch latest prices
        console.log('💰 Fetching latest prices...');
        const latestResponse = await fetchJSON('https://prices.runescape.wiki/api/v1/osrs/latest');
        const latest = latestResponse.data;

        // Extra per-item content: 30 days of daily prices (one bulk request per day), item facts and versions
        console.log('📈 Fetching 30 days of daily prices...');
        const history = await itemContent.fetchDailyHistory(fetchJSON);
        const lastDay = itemContent.lastFullDay(history);
        const volumes = lastDay.volumes;
        if (lastDay.date) console.log(`📊 Daily volumes are from ${lastDay.date}`);
        else console.warn('⚠️ No daily price data, so volumes will show as N/A');
        const variationGroups = await itemContent.loadVariationGroups(fetchJSON);

        const now = new Date();
        const context = {
            today: now.toISOString().split('T')[0],
            snapshotTime: now.toISOString().replace('T', ' ').slice(0, 16),
            natureRunePrice: latest[561] ? latest[561].high : 0,
            index: buildItemIndex(mapping),
            marketReport: latestMarketReport(),
            latest,
            // Only trust "never traded" when the latest-prices download looks whole
            latestComplete: !!latest && Object.keys(latest).length >= 1000,
            volumes,
            lastDay,
            history,
            itemInfo: itemContent.loadItemInfo(),
            variations: itemContent.variationIndex(variationGroups, new Map(mapping.map(item => [item.id, item])), nameToSlug),
            ranks: itemContent.marketRanks(mapping, lastDay)
        };

        // Boss loot pages under /bosses/, priced with the same snapshot. Item pages link to them.
        try {
            context.bossDrops = buildBossPages(mapping, latest, { now });
        } catch (err) {
            console.warn(`⚠️ Boss loot pages not rebuilt: ${err.message}`);
            context.bossDrops = new Map();
        }

        // Player tools: dry calculator, cost to 99, gear setups, comparisons and price watch
        context.toolLinks = buildToolPages(mapping, latest, { now, history });

        // Generate pages in batches
        let processed = 0;
        const errors = [];
        
        for (let i = 0; i < mapping.length; i += BATCH_SIZE) {
            const batch = mapping.slice(i, i + BATCH_SIZE);
            
            for (const item of batch) {
                try {
                    const itemLatest = latest[item.id] || { high: 0, low: 0 };
                    const itemVolume = volumes[item.id] || 0;
                    
                    // Generate page for all items (will show placeholder if no price data)
                    const html = generateItemHTML(item, itemLatest, itemVolume, context);
                    const slug = nameToSlug(item.name);
                    const filePath = path.join(OUTPUT_DIR, `${slug}.html`);
                    
                    fs.writeFileSync(filePath, html, 'utf8');
                    processed++;
                    
                    if (processed % 100 === 0) {
                        console.log(`⏳ Processed ${processed} items...`);
                    }
                } catch (err) {
                    errors.push(`${item.name}: ${err.message}`);
                }
            }
            
            // Rate limiting
            if (i + BATCH_SIZE < mapping.length) {
                await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_MS));
            }
        }

        console.log(`\n✨ Successfully generated ${processed} item pages in /items/`);

        // Pages left over from renamed items redirect to the new name; pages for items removed
        // from the GE are deleted so they return 404 instead of a dashboard that can't find its item
        const expectedFiles = new Set(mapping.map(item => `${nameToSlug(item.name)}.html`));
        const itemsById = new Map(mapping.map(item => [item.id, item]));
        const staleFiles = fs.readdirSync(OUTPUT_DIR).filter(file => file.endsWith('.html') && file !== 'index.html' && !expectedFiles.has(file));
        for (const file of staleFiles) {
            const filePath = path.join(OUTPUT_DIR, file);
            const oldHtml = fs.readFileSync(filePath, 'utf8');
            const idMatch = oldHtml.match(/osrs-item-id: (\d+)|\/osrs\/items\/(\d+)\.png/);
            const renamedTo = idMatch && itemsById.get(Number(idMatch[1] || idMatch[2]));
            if (renamedTo) {
                const redirectHtml = generateRedirectHTML(renamedTo);
                if (redirectHtml !== oldHtml) {
                    fs.writeFileSync(filePath, redirectHtml, 'utf8');
                    console.log(`↪️ ${file} now redirects to /items/${nameToSlug(renamedTo.name)}`);
                }
            } else {
                fs.unlinkSync(filePath);
                console.log(`🧹 Removed ${file} (item no longer on the GE)`);
            }
        }
        
        if (errors.length > 0) {
            console.warn(`⚠️ Encountered ${errors.length} errors:`);
            errors.slice(0, 10).forEach(err => console.warn(`  - ${err}`));
            if (errors.length > 10) console.warn(`  ... and ${errors.length - 10} more`);
        }

        // Generate the item directory at /items/ (and the redirect left at its old /all_items URL)
        console.log('📑 Generating items/index.html directory...');
        generateAllItemsPage(mapping);

        // Refresh the price tables in guide pages
        refreshGuidePages(mapping, latest, volumes, context);

        // Refresh the homepage's most traded list
        refreshHomepageMostTraded(mapping, latest, context);
        refreshHomepageAssetVersions();

        // Generate updated sitemap
        console.log('🗺️ Generating sitemap...');
        const listedItems = mapping.filter(item => !isNeverTraded(item, latest[item.id] || {}, context));
        generateSitemap(listedItems, lastDay);
        generateBestPagesSitemap(listedItems, lastDay);
        
        console.log('✅ Build complete!');
    } catch (err) {
        console.error('❌ Build failed:', err.message);
        process.exit(1);
    }
}

// Each section builds on its own, so a problem in one leaves yesterday's pages up and the rest still update.
// Returns the gear, comparison and price watch pages that feature each item: Map(id -> { gear, compare, watch }).
function buildToolPages(mapping, latest, options) {
    const links = new Map();
    const add = (id, kind, url, name) => {
        if (!links.has(id)) links.set(id, { gear: new Map(), compare: new Map(), watch: new Map() });
        links.get(id)[kind].set(url, name);
    };
    const sections = {
        'Dry calculator': () => buildDryPage(mapping, latest, options),
        'Cost to 99 pages': () => buildCostPages(mapping, latest, options),
        'Gear setup pages': () => {
            for (const boss of buildGearPages(mapping, latest, options)) {
                for (const row of boss.tiers.flatMap(tier => tier.rows)) {
                    for (const [id] of row.parts) add(id, 'gear', `/gear/${boss.slug}`, boss.name);
                }
            }
        },
        'Comparison pages': () => {
            for (const pair of buildComparePages(mapping, latest, options).all) {
                for (const [id] of [...pair.a.parts, ...pair.b.parts]) add(id, 'compare', `/compare/${pair.slug}`, pair.title || `${pair.a.name} vs ${pair.b.name}`);
            }
        },
        'Price watch pages': () => {
            for (const update of buildPriceWatchPages(mapping, latest, options)) {
                for (const row of [...update.groups.flatMap(group => group.rows), ...update.fresh]) add(row.item.id, 'watch', `/price-watch/${update.slug}`, update.name);
            }
        }
    };
    for (const [name, build] of Object.entries(sections)) {
        try {
            build();
        } catch (err) {
            console.warn(`⚠️ ${name} not rebuilt: ${err.message}`);
        }
    }
    return links;
}

// Generate sitemap with all item pages (now including images and core pages)
function generateSitemap(items, lastDay) {
    const baseUrl = 'https://osrs.lol';
    const today = new Date().toISOString().split('T')[0];

    let sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
    <!-- Core Pages -->
    <url>
        <loc>${baseUrl}/</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>1.0</priority>
    </url>
    <url>
        <loc>${baseUrl}/items/</loc>
        <lastmod>${today}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>0.9</priority>
    </url>
    <url>
        <loc>${baseUrl}/merchanting</loc>
        <lastmod>${today}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>0.8</priority>
    </url>
    <url>
        <loc>${baseUrl}/hardcore/</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
    </url>
    <url>
        <loc>${baseUrl}/guides/</loc>
        <lastmod>${today}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>0.8</priority>
    </url>
${GUIDES.map(guide => `    <url>
        <loc>${baseUrl}${guide.url}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
    </url>
`).join('')}    <url>
        <loc>${baseUrl}/acknowledgements</loc>
        <lastmod>${today}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>0.5</priority>
    </url>
`;

    // Skill calculators (built by build-calculators.js): the hub first, then one page per skill
    const calculatorDir = path.join(__dirname, 'calculators');
    const calculatorPages = fs.existsSync(calculatorDir)
        ? fs.readdirSync(calculatorDir).filter(f => f.endsWith('.html') && !fs.readFileSync(path.join(calculatorDir, f), 'utf8').includes('http-equiv="refresh"')).sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)))
        : [];
    for (const file of calculatorPages) {
        sitemap += `    <url>
        <loc>${baseUrl}/calculators/${file === 'index.html' ? '' : file.replace(/\.html$/, '')}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>${file === 'index.html' ? '0.9' : '0.8'}</priority>
    </url>
`;
    }

    // Boss loot pages (build-boss-loot.js, rebuilt daily above): the list first, then one per boss
    for (const pagePath of bossPagePaths()) {
        sitemap += `    <url>
        <loc>${baseUrl}${pagePath}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>${pagePath === '/bosses/' ? '0.9' : '0.8'}</priority>
    </url>
`;
    }

    // Player tools rebuilt daily above (the dry calculator is listed with the skill calculators)
    for (const pagePath of [...gearPagePaths(), ...comparePagePaths(), ...costPagePaths(), ...priceWatchPaths()]) {
        if (!fs.existsSync(path.join(__dirname, pagePath.endsWith('/') ? `${pagePath}index.html` : `${pagePath}.html`))) continue;
        sitemap += `    <url>
        <loc>${baseUrl}${pagePath}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>${pagePath.endsWith('/') ? '0.9' : '0.8'}</priority>
    </url>
`;
    }

    // Tile markers (built by build-tile-markers.js): the list first, then one page per pack
    const tileDir = path.join(__dirname, 'tile-markers');
    const tilePages = fs.existsSync(tileDir)
        ? fs.readdirSync(tileDir).filter(f => f.endsWith('.html')).sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)))
        : [];
    for (const file of tilePages) {
        sitemap += `    <url>
        <loc>${baseUrl}/tile-markers/${file === 'index.html' ? '' : file.replace(/\.html$/, '')}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>${file === 'index.html' ? '0.9' : '0.7'}</priority>
    </url>
`;
    }

    // Weekly GE market reports (built by build-market-report.js): the archive, then one page per week
    const reportDir = path.join(__dirname, 'market-report');
    const reportWeeks = fs.existsSync(reportDir)
        ? fs.readdirSync(reportDir).filter(f => /^\d{4}-\d{2}-\d{2}\.html$/.test(f)).map(f => f.slice(0, 10)).sort().reverse()
        : [];
    if (fs.existsSync(path.join(reportDir, 'index.html'))) {
        sitemap += `    <url>
        <loc>${baseUrl}/market-report/</loc>
        <lastmod>${today}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>0.8</priority>
    </url>
`;
    }
    for (const week of reportWeeks) {
        const published = new Date(Date.parse(`${week}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
        sitemap += `    <url>
        <loc>${baseUrl}/market-report/${week}</loc>
        <lastmod>${published}</lastmod>
        <changefreq>yearly</changefreq>
        <priority>0.6</priority>
    </url>
`;
    }

    for (const item of items) {
        const slug = nameToSlug(item.name);
        const iconUrl = `https://static.runelite.net/cache/item/icon/${item.id}.png`;

        sitemap += `    <url>
        <loc>${baseUrl}/items/${slug}</loc>
        <lastmod>${today}</lastmod>
        <changefreq>daily</changefreq>
        <priority>0.8</priority>
        <image:image>
            <image:loc>${iconUrl}</image:loc>
            <image:title>${item.name.replace(/&/g, '&amp;')} OSRS Price &amp; Trends</image:title>
        </image:image>
    </url>\n`;
    }

    sitemap += `</urlset>`;
    fs.writeFileSync(path.join(__dirname, 'sitemap.xml'), keepTrueDates(sitemap, items, lastDay), 'utf8');

    if (fs.existsSync(path.join(__dirname, 'removed_sitemap_entries.txt'))) {
        fs.unlinkSync(path.join(__dirname, 'removed_sitemap_entries.txt'));
    }
}

// Google only trusts <lastmod> when it is consistently true, and ignores it for the whole site otherwise.
// So a page keeps a date only if its content really changed then: pages this build rewrites with new
// prices, items that traded on the last full day, and dated market reports. Every other page gets none.
function keepTrueDates(sitemap, items, lastDay) {
    const baseUrl = 'https://osrs.lol';
    const today = new Date().toISOString().split('T')[0];
    const pricedToday = new Set(['/', ...GUIDES.map(guide => guide.url), ...bossPagePaths()]);
    items.filter(item => lastDay.volumes[item.id]).forEach(item => pricedToday.add(`/items/${nameToSlug(item.name)}`));
    const newestReport = (sitemap.match(/\/market-report\/\d[^<]*<\/loc>\s*<lastmod>([^<]+)/) || [])[1];

    return sitemap.replace(/<loc>([^<]+)<\/loc>(\s*)<lastmod>([^<]+)<\/lastmod>/g, (entry, url, space, date) => {
        const pagePath = url.slice(baseUrl.length);
        const trueDate = pricedToday.has(pagePath) ? today
            : pagePath === '/market-report/' ? newestReport
            : pagePath.startsWith('/market-report/') ? date
            : null;
        return `<loc>${url}</loc>${trueDate ? `${space}<lastmod>${trueDate}</lastmod>` : ''}`;
    });
}

// A short second sitemap with the pages most worth indexing: every page in sitemap.xml that isn't an item
// page, plus the most traded items. sitemap.xml still lists everything. Google reads and reports on each
// sitemap separately, so Search Console can show how well these pages do on their own.
const BEST_ITEMS_COUNT = 200;
function generateBestPagesSitemap(items, lastDay) {
    const baseUrl = 'https://osrs.lol';
    const full = fs.readFileSync(path.join(__dirname, 'sitemap.xml'), 'utf8');

    // Same dates as sitemap.xml (see keepTrueDates)
    const dates = new Map();
    for (const [, url, lastmod] of full.matchAll(/<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)) dates.set(url, lastmod);
    const isItem = url => url.startsWith(`${baseUrl}/items/`) && url !== `${baseUrl}/items/`;
    const best = items.filter(item => lastDay.values[item.id])
        .sort((a, b) => lastDay.values[b.id] - lastDay.values[a.id])
        .slice(0, BEST_ITEMS_COUNT)
        .map(item => `${baseUrl}/items/${nameToSlug(item.name)}`);
    const entries = [...[...dates.keys()].filter(url => !isItem(url)), ...best].map(url => ({ url, lastmod: dates.get(url) }));

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(({ url, lastmod }) => `    <url><loc>${url}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
    fs.writeFileSync(path.join(__dirname, 'sitemap-best.xml'), xml, 'utf8');
    console.log(`⭐ Best pages sitemap: ${entries.length} URLs`);
}

// Automatically regenerate the item directory. It lives at items/index.html so it is served at
// /items/ (GitHub Pages redirects /items to /items/); all_items.html redirects there
// How many items the All Items page shows at a time (3 columns x 20 rows on desktop)
const ITEMS_PER_PAGE = 60;

function generateAllItemsPage(items) {
    const itemsList = items
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(item => `                <li><a href="/items/${nameToSlug(item.name)}">${escapeHtml(item.name)}</a></li>`)
        .join('\n');

    // Same fonts, stylesheet, theme script, header and footer as the dashboard, so the directory
    // looks like the rest of the site and keeps the visitor's light/dark choice
    // Prebuilt Tailwind stylesheet (see tailwind.config.js). It goes last in <head>, after the page's own styles
    const tailwindLink = sharedTemplatePart(/<link rel="stylesheet" href="\/assets\/tailwind\.css\?v=\d+">/, 'tailwind.css link');
    const siteHead = sharedTemplatePart(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">[\s\S]*?<script src="\/assets\/theme\.js"><\/script>/, 'shared <head> assets');
    const siteHeader = sharedTemplatePart(/<header class="site-header">[\s\S]*?<\/header>/, 'site header')
        .replace('<h1 class="site-title">Quick and FREE OSRS GE Flipping Tool</h1>', '<p class="site-title">Quick and FREE OSRS GE Flipping Tool</p>');
    const siteFooter = sharedTemplatePart(/<footer class="site-footer">[\s\S]*?<\/footer>/, 'site footer');

    const html = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>All OSRS Grand Exchange Items - osrs.lol</title>
    <meta name="description" content="A comprehensive list of all Old School RuneScape Grand Exchange items with links to their live price analysis.">
    <link rel="canonical" href="https://osrs.lol/items/">
    <link rel="icon" type="image/png" href="https://oldschool.runescape.wiki/images/Coins_10000.png">
    ${siteHead}
    <style>
        .item-directory a {
            display: block;
            padding: 6px 8px;
            border-radius: 6px;
            color: var(--text-primary);
            text-decoration: none;
        }
        .item-directory a:hover {
            background-color: var(--bg-contrast);
            color: var(--accent-gold);
        }
        /* Page arrows: the site's original dark button with a soft gold ring that turns gold on hover */
        .pager {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
        }
        html .pager-btn {
            --glow: 245, 158, 11;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 36px;
            border-radius: 8px;
            border: 1px solid var(--border-color);
            background-color: var(--bg-main);
            color: var(--text-secondary);
            box-shadow: 0 0 0 2px rgba(var(--glow), 0.2);
            transition: box-shadow 0.3s, border-color 0.3s, color 0.15s;
        }
        html[data-theme="light"] .pager-btn {
            --glow: 138, 93, 0;
        }
        html .pager-btn:hover:not(:disabled) {
            border-color: var(--accent-gold);
            color: var(--accent-gold);
            box-shadow: 0 0 0 2px rgba(var(--glow), 0.4);
        }
        html .pager-btn:disabled {
            cursor: not-allowed;
            opacity: 0.4;
            box-shadow: none;
        }
        .pager-btn svg {
            width: 20px;
            height: 20px;
        }
        .pager-status {
            min-width: 8.5rem;
            text-align: center;
            color: var(--text-secondary);
            font-size: 0.9375rem;
            font-variant-numeric: tabular-nums;
        }
    </style>
    ${tailwindLink}
</head>
<body>
    <div class="container mx-auto max-w-6xl p-4 md:p-8">
        ${siteHeader}

        <div class="mt-7 mb-6">
            <h1 class="page-title">All OSRS Grand Exchange items</h1>
            <p class="page-lead">Every tradeable item, A to Z. Each one links to its live price, margin after tax and price history.</p>
        </div>

        <main class="card p-4 sm:p-6">
            <div class="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
                <label for="item-filter" class="sr-only">Filter items</label>
                <input type="search" id="item-filter" class="field sm:max-w-sm" placeholder="Filter ${items.length.toLocaleString('en-US')} items" autocomplete="off">
                <p id="item-filter-count" class="text-sm text-secondary" aria-live="polite"></p>
            </div>
            <nav class="pager mb-4" data-pager="top" aria-label="Item pages" hidden>
                <button type="button" class="pager-btn" data-step="-1" aria-label="Previous page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
                <span class="pager-status"></span>
                <button type="button" class="pager-btn" data-step="1" aria-label="Next page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
            </nav>
            <ul id="item-directory" class="item-directory grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1">
${itemsList}
            </ul>
            <nav class="pager mt-5" data-pager="bottom" aria-label="Item pages" hidden>
                <button type="button" class="pager-btn" data-step="-1" aria-label="Previous page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
                <span class="pager-status"></span>
                <button type="button" class="pager-btn" data-step="1" aria-label="Next page"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
            </nav>
        </main>

        ${siteFooter}
    </div>
    <script>
        // Every item link stays in the HTML so crawlers find them all; the browser just shows them
        // ${ITEMS_PER_PAGE} at a time. The filter box searches the whole list, and the page number is
        // kept in the URL hash (#page-3) so back/forward and shared links work.
        (function () {
            var PER_PAGE = ${ITEMS_PER_PAGE};
            var input = document.getElementById('item-filter');
            var count = document.getElementById('item-filter-count');
            var list = document.getElementById('item-directory');
            var rows = Array.prototype.slice.call(list.querySelectorAll('li'));
            var names = rows.map(function (row) { return row.textContent.toLowerCase(); });
            var pagers = Array.prototype.slice.call(document.querySelectorAll('[data-pager]'));
            var matches = rows;
            var page = 1;

            function pageCount() { return Math.max(1, Math.ceil(matches.length / PER_PAGE)); }

            function pageFromHash() {
                var m = /^#page-(\\d+)$/.exec(location.hash);
                return m ? parseInt(m[1], 10) : 1;
            }

            function render() {
                var pages = pageCount();
                page = Math.min(Math.max(page, 1), pages);
                var start = (page - 1) * PER_PAGE;
                var visible = {};
                matches.slice(start, start + PER_PAGE).forEach(function (row) { visible[rows.indexOf(row)] = true; });
                rows.forEach(function (row, i) { row.hidden = !visible[i]; });
                pagers.forEach(function (pager) {
                    pager.hidden = pages < 2;
                    pager.querySelector('.pager-status').textContent = 'Page ' + page + ' of ' + pages;
                    pager.querySelector('[data-step="-1"]').disabled = page <= 1;
                    pager.querySelector('[data-step="1"]').disabled = page >= pages;
                });
            }

            function goTo(next, fromBottom) {
                page = next;
                render();
                var hash = page > 1 ? '#page-' + page : '';
                if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
                if (fromBottom) list.scrollIntoView({ block: 'start' });
            }

            pagers.forEach(function (pager) {
                pager.addEventListener('click', function (e) {
                    var btn = e.target.closest('[data-step]');
                    if (btn && !btn.disabled) goTo(page + parseInt(btn.getAttribute('data-step'), 10), pager.getAttribute('data-pager') === 'bottom');
                });
            });

            input.addEventListener('input', function () {
                var query = input.value.trim().toLowerCase();
                matches = query ? rows.filter(function (row, i) { return names[i].indexOf(query) !== -1; }) : rows;
                count.textContent = query ? matches.length.toLocaleString('en-US') + (matches.length === 1 ? ' item' : ' items') : '';
                goTo(1, false);
            });

            window.addEventListener('hashchange', function () { page = pageFromHash(); render(); });

            page = pageFromHash();
            render();
        })();
    </script>
</body>
</html>
`;

    fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), html, 'utf8');
    fs.writeFileSync(path.join(__dirname, 'all_items.html'), generateMovedPageHTML('/items/', 'All OSRS Grand Exchange Items'), 'utf8');
}


// Run build
if (require.main === module) {
    build();
}

module.exports = { refreshGuidePages, refreshHomepageAssetVersions };
