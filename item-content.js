// Extra content for item pages, so each page carries facts and numbers that are its own rather than
// the shared dashboard text: 30 days of daily prices, a market ranking, equipment stats and
// requirements, other versions of the item (doses, charged, poisoned...) with their prices, and a
// short Q&A. Used by build.js.
const fs = require('fs');
const path = require('path');

const DAY = 86400;
const HISTORY_DAYS = 30;

// ---------- data loading ----------

// Release date, weight, slot, bonuses and requirements (see tools/extract-item-info.js)
function loadItemInfo() {
    const file = path.join(__dirname, 'data', 'item-info.json');
    if (!fs.existsSync(file)) return { bonusOrder: [], items: {} };
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// RuneLite's item_variations.json groups every version of an item ("prayer potion": its 4 doses...).
// The live copy is fetched so new items get grouped; the copy in data/ is the fallback.
const VARIATIONS_URL = 'https://raw.githubusercontent.com/runelite/runelite/master/runelite-client/src/main/resources/item_variations.json';
async function loadVariationGroups(fetchJSON) {
    let groups = null;
    try {
        groups = await fetchJSON(VARIATIONS_URL);
        if (!groups || typeof groups !== 'object' || Object.keys(groups).length < 500) groups = null;
    } catch (err) {
        console.warn(`⚠️ Could not fetch RuneLite item variations (${err.message}); using data/item-variations.json`);
    }
    if (!groups) groups = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'item-variations.json'), 'utf8'));
    return groups;
}

// Group lists keyed by item id, keeping only items that are on the GE
function variationIndex(groups, itemsById, nameToSlug) {
    const byId = new Map();
    for (const ids of Object.values(groups)) {
        const members = [...new Set(ids)].map(id => itemsById.get(id)).filter(Boolean)
            .map(item => ({ id: item.id, name: item.name, slug: nameToSlug(item.name) }));
        if (members.length < 2) continue;
        members.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
        for (const member of members) byId.set(member.id, members);
    }
    return byId;
}

// Daily average prices for the last 30 full days: one bulk /24h request per day (all items at once).
// Returns { days: ['2026-12-17', ...] oldest first, byId: Map(id -> [{high, low, highVol, lowVol}|null per day]) }.
// A day that fails to load is left out; the pages just show fewer days.
async function fetchDailyHistory(fetchJSON, now = new Date(), pauseMs = 150) {
    const todayStart = Math.floor(now.getTime() / 1000 / DAY) * DAY;
    const loaded = [];
    for (let back = HISTORY_DAYS; back >= 1; back--) {
        const timestamp = todayStart - back * DAY;
        try {
            const response = await fetchJSON(`https://prices.runescape.wiki/api/v1/osrs/24h?timestamp=${timestamp}`);
            if (response && response.data && Object.keys(response.data).length > 100) {
                loaded.push({ date: new Date(timestamp * 1000).toISOString().slice(0, 10), data: response.data });
            }
        } catch (err) {
            console.warn(`⚠️ Daily prices for ${new Date(timestamp * 1000).toISOString().slice(0, 10)} failed: ${err.message}`);
        }
        if (pauseMs) await new Promise(resolve => setTimeout(resolve, pauseMs));
    }
    const byId = new Map();
    loaded.forEach((day, index) => {
        for (const [id, row] of Object.entries(day.data)) {
            if (!row || (!row.avgHighPrice && !row.avgLowPrice)) continue;
            if (!byId.has(Number(id))) byId.set(Number(id), new Array(loaded.length).fill(null));
            byId.get(Number(id))[index] = {
                high: row.avgHighPrice || null,
                low: row.avgLowPrice || null,
                highVol: row.highPriceVolume || 0,
                lowVol: row.lowPriceVolume || 0
            };
        }
    });
    console.log(`📈 Loaded ${loaded.length} of ${HISTORY_DAYS} days of daily prices`);
    return { days: loaded.map(day => day.date), byId };
}

// Trades per item on the last full day in the history: { date, volumes: { id: count }, values: { id: GP } }.
// Used for every daily volume on the site instead of the Wiki's /volumes, whose counts are much lower than
// its own trade data (often 10 times) and change during the day.
function lastFullDay(history) {
    const index = history.days.length - 1;
    const volumes = {}, values = {};
    for (const [id, rows] of history.byId) {
        const day = rows[index];
        if (!day || !(day.highVol + day.lowVol)) continue;
        volumes[id] = day.highVol + day.lowVol;
        values[id] = (day.high || 0) * day.highVol + (day.low || 0) * day.lowVol;
    }
    return { date: index >= 0 ? history.days[index] : null, volumes, values };
}

// Rank every traded item by GP traded on the last full day
function marketRanks(mapping, lastDay) {
    const traded = mapping.filter(item => lastDay.values[item.id]).map(item => ({ id: item.id, value: lastDay.values[item.id] }));
    const byValue = [...traded].sort((a, b) => b.value - a.value);
    const ranks = new Map();
    byValue.forEach((entry, index) => ranks.set(entry.id, { valueRank: index + 1, value: entry.value }));
    return { ranks, total: traded.length };
}

// ---------- formatting helpers ----------

function escapeHtml(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function midPrice(high, low) {
    if (high && low) return (high + low) / 2;
    return high || low || 0;
}

function gp(value) {
    return `${Math.round(value).toLocaleString('en-US')} GP`;
}

function num(value) {
    return Math.round(value).toLocaleString('en-US');
}

function pct(value) {
    const rounded = Math.abs(value) < 10 ? value.toFixed(1) : value.toFixed(0);
    return `${value > 0 ? '+' : ''}${rounded}%`;
}

// "2026-12-17" -> "17 Dec"
function shortDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// "2005-02-15" -> "15 February 2005"
function longDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function listJoin(parts) {
    if (parts.length <= 1) return parts.join('');
    return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function capitalise(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
}

const SLOT_NAMES = {
    head: 'head', cape: 'cape', neck: 'neck', ammo: 'ammunition', weapon: 'weapon', body: 'body',
    shield: 'shield', legs: 'legs', hands: 'hands', feet: 'feet', ring: 'ring', '2h': 'two-handed weapon'
};

function requirementText(requires) {
    if (!requires) return '';
    return listJoin(Object.entries(requires).map(([skill, level]) => skill === 'combat' ? `combat level ${level}` : `${level} ${capitalise(skill)}`));
}

// ---------- price history ----------

function historyStats(rows, days) {
    if (!rows) return null;
    const recent = rows.slice(-days).filter(Boolean);
    if (recent.length < Math.min(3, days)) return null;
    const mids = recent.map(row => midPrice(row.high, row.low)).filter(Boolean);
    if (mids.length < 2) return null;
    const lows = recent.map(row => row.low || row.high).filter(Boolean);
    const highs = recent.map(row => row.high || row.low).filter(Boolean);
    const volume = recent.reduce((sum, row) => sum + row.highVol + row.lowVol, 0);
    return {
        days: recent.length,
        first: mids[0],
        last: mids[mids.length - 1],
        average: mids.reduce((a, b) => a + b, 0) / mids.length,
        min: Math.min(...lows),
        max: Math.max(...highs),
        change: (mids[mids.length - 1] - mids[0]) / mids[0] * 100,
        dailyVolume: volume / recent.length
    };
}

function trendWords(change) {
    const size = Math.abs(change);
    if (size < 2) return 'held steady';
    const direction = change > 0 ? 'rose' : 'fell';
    if (size < 8) return `${direction} slightly`;
    if (size < 25) return direction;
    return `${direction} sharply`;
}

function renderPriceHistory(item, history) {
    const rows = history.byId.get(item.id);
    const month = historyStats(rows, HISTORY_DAYS);
    if (!month) return { html: '', month: null };
    const week = historyStats(rows, 7);
    const name = escapeHtml(item.name);

    let text = `Over the last ${month.days} days ${name} ${trendWords(month.change)} (${pct(month.change)}), from about ${gp(month.first)} to ${gp(month.last)}, `;
    text += `trading between ${gp(month.min)} and ${gp(month.max)} with a 30-day average of ${gp(month.average)}.`;
    if (week) text += ` In the past week it ${trendWords(week.change)} (${pct(week.change)}).`;
    if (month.dailyVolume >= 1) {
        text += ` The Wiki's price data logged about ${num(month.dailyVolume)} traded a day.`;
    } else {
        text += ' It trades rarely, so a single sale can move these averages a lot.';
    }
    const range = month.max > 0 ? (month.max - month.min) / month.max * 100 : 0;
    if (month.days >= 7 && range >= 40) text += ` The price has swung by ${range.toFixed(0)}% this month, so check the live margin before buying in bulk.`;

    // The last 7 days as a small table, newest first
    const tableRows = [];
    for (let i = history.days.length - 1; i >= 0 && tableRows.length < 7; i--) {
        const row = rows[i];
        if (!row) continue;
        tableRows.push(`                    <tr>
                        <th scope="row">${shortDate(history.days[i])}</th>
                        <td class="col-low">${row.low ? num(row.low) : '–'}</td>
                        <td class="col-high">${row.high ? num(row.high) : '–'}</td>
                        <td class="col-volume">${num(row.highVol + row.lowVol)}</td>
                    </tr>`);
    }

    const html = `
            <h3 class="text-lg font-bold section-title mt-8 mb-3">${name} price history</h3>
            <p class="mb-4">${text}</p>
            <div class="overflow-x-auto">
                <table class="w-full text-sm market-table item-table">
                    <caption class="sr-only">Daily average Grand Exchange prices for ${name}</caption>
                    <thead>
                        <tr>
                            <th scope="col">Day (UTC)</th>
                            <th scope="col">Avg low</th>
                            <th scope="col">Avg high</th>
                            <th scope="col">Traded</th>
                        </tr>
                    </thead>
                    <tbody>
${tableRows.join('\n')}
                    </tbody>
                </table>
            </div>
            <p class="text-sm text-secondary mt-2">Daily averages of instant sells (low) and instant buys (high), from the OSRS Wiki's real-time price data. The 24h volume above covers the last 24 hours, so it can differ from the full days here.</p>`;
    return { html, month };
}

// ---------- equipment ----------

function describeItem(item, info) {
    const name = escapeHtml(item.name);
    const parts = [];
    if (info && info.slot) {
        const slot = SLOT_NAMES[info.slot] || info.slot;
        let kind = info.slot === 'weapon' ? 'one-handed weapon' : info.slot === '2h' ? 'two-handed weapon' : `${slot}-slot item`;
        if (info.weaponType && !['unarmed'].includes(info.weaponType)) kind += ` (${info.weaponType.replace(/_/g, ' ')})`;
        let sentence = `${name} is a ${item.members ? 'members-only' : 'free-to-play'} ${kind}`;
        const needs = requirementText(info.requires);
        sentence += needs ? ` that needs ${needs} to equip.` : ' with no level requirement to equip.';
        parts.push(sentence);
    } else {
        parts.push(`${name} is a ${item.members ? 'members-only' : 'free-to-play'} item that can be bought and sold on the Grand Exchange.`);
    }
    const extra = [];
    if (info && info.released) extra.push(`was added to the game on ${longDate(info.released)}`);
    if (info && typeof info.weight === 'number' && info.weight !== 0) extra.push(`weighs ${info.weight} kg`);
    if (extra.length) parts.push(`It ${listJoin(extra)}.`);
    if (info && info.quest) parts.push('It is also used in a quest.');
    return parts.join(' ');
}

const BONUS_LABELS = {
    attack_stab: 'Stab', attack_slash: 'Slash', attack_crush: 'Crush', attack_magic: 'Magic', attack_ranged: 'Ranged',
    defence_stab: 'Stab', defence_slash: 'Slash', defence_crush: 'Crush', defence_magic: 'Magic', defence_ranged: 'Ranged',
    melee_strength: 'Melee strength', ranged_strength: 'Ranged strength', magic_damage: 'Magic damage', prayer: 'Prayer'
};

function renderEquipment(item, info, bonusOrder) {
    if (!info || !info.bonuses) return '';
    const bonus = Object.fromEntries(bonusOrder.map((key, i) => [key, info.bonuses[i]]));
    const signed = (key) => {
        const value = bonus[key] || 0;
        const text = `${value > 0 ? '+' : ''}${value}${key === 'magic_damage' ? '%' : ''}`;
        return `<span class="${value > 0 ? 'text-profit' : value < 0 ? 'text-loss' : 'text-secondary'}">${text}</span>`;
    };
    const group = (title, keys) => `
                <div>
                    <h4 class="text-sm text-secondary mb-2">${title}</h4>
                    <dl class="item-stats">${keys.map(key => `
                        <div><dt>${BONUS_LABELS[key]}</dt><dd>${signed(key)}</dd></div>`).join('')}
                    </dl>
                </div>`;
    const any = info.bonuses.some(value => value !== 0);
    const notes = [];
    if (info.speed) notes.push(`Attack speed: ${info.speed} ticks (${(info.speed * 0.6).toFixed(1)} seconds per hit).`);
    const needs = requirementText(info.requires);
    notes.push(needs ? `Requirements: ${needs}.` : 'No level requirements.');
    return `
            <h3 class="text-lg font-bold section-title mt-8 mb-3">Equipment stats</h3>
            ${any ? `<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">${group('Attack bonuses', ['attack_stab', 'attack_slash', 'attack_crush', 'attack_magic', 'attack_ranged'])}${group('Defence bonuses', ['defence_stab', 'defence_slash', 'defence_crush', 'defence_magic', 'defence_ranged'])}${group('Other bonuses', ['melee_strength', 'ranged_strength', 'magic_damage', 'prayer'])}
            </div>` : `<p>${escapeHtml(item.name)} gives no combat bonuses.</p>`}
            <p class="text-sm text-secondary mt-3">${notes.join(' ')}</p>`;
}

// ---------- other versions ----------

const DOSE_PATTERN = /\((\d)\)$/;

function renderVersions(item, members, latest, volumes) {
    if (!members || members.length < 2) return '';
    const name = escapeHtml(item.name);
    const doses = members.every(member => DOSE_PATTERN.test(member.name));
    const rows = members.map(member => {
        const price = latest[member.id] || {};
        const dose = doses ? Number(member.name.match(DOSE_PATTERN)[1]) : 0;
        const perDose = dose && price.low ? price.low / dose : 0;
        const label = member.id === item.id
            ? `<span class="text-primary font-bold">${escapeHtml(member.name)}</span> <span class="text-secondary">(this item)</span>`
            : `<a href="/items/${member.slug}" class="text-accent hover:underline">${escapeHtml(member.name)}</a>`;
        return { member, price, perDose, html: `                    <tr>
                        <th scope="row">${label}</th>
                        <td class="col-low">${price.low ? num(price.low) : '–'}</td>
                        <td class="col-high">${price.high ? num(price.high) : '–'}</td>
                        ${doses ? `<td class="col-margin">${perDose ? num(perDose) : '–'}</td>` : ''}
                        <td class="col-volume">${volumes[member.id] ? num(volumes[member.id]) : '–'}</td>
                    </tr>` };
    });

    let text = `${name} comes in ${members.length} versions that trade separately on the GE.`;
    if (doses) {
        const priced = rows.filter(row => row.perDose);
        if (priced.length >= 2) {
            priced.sort((a, b) => a.perDose - b.perDose);
            const cheapest = priced[0];
            const dearest = priced[priced.length - 1];
            text = `${name} is sold in ${members.length} dose sizes. At today's low prices the cheapest per dose is ${escapeHtml(cheapest.member.name)} at ${gp(cheapest.perDose)} a dose`;
            text += dearest.perDose > cheapest.perDose
                ? `, against ${gp(dearest.perDose)} for ${escapeHtml(dearest.member.name)}. Decanting the cheap doses into the dearer size is how decant flippers profit.`
                : '.';
        }
    } else {
        const priced = rows.filter(row => row.price.low && row.member.id !== item.id);
        const own = rows.find(row => row.member.id === item.id);
        if (own && own.price.low && priced.length) {
            const cheaper = priced.filter(row => row.price.low < own.price.low).length;
            text += cheaper === 0
                ? ' This one is currently the cheapest of them.'
                : cheaper === priced.length ? ' This one is currently the most expensive of them.' : ` ${cheaper} of the others ${cheaper === 1 ? 'is' : 'are'} cheaper right now.`;
        }
    }

    return `
            <h3 class="text-lg font-bold section-title mt-8 mb-3">${doses ? 'Doses and prices' : 'Other versions'}</h3>
            <p class="mb-4">${text}</p>
            <div class="overflow-x-auto">
                <table class="w-full text-sm market-table item-table">
                    <caption class="sr-only">Versions of ${name} and their prices</caption>
                    <thead>
                        <tr>
                            <th scope="col">Item</th>
                            <th scope="col">Low</th>
                            <th scope="col">High</th>
                            ${doses ? '<th scope="col">Per dose</th>' : ''}
                            <th scope="col">Daily volume</th>
                        </tr>
                    </thead>
                    <tbody>
${rows.map(row => row.html).join('\n')}
                    </tbody>
                </table>
            </div>`;
}

// ---------- market rank and Q&A ----------

function rankSentence(item, rank, total, date) {
    if (!rank) return '';
    const position = rank.valueRank;
    let band = '';
    if (position <= 100) band = ', one of the most heavily traded items in the game';
    else if (position <= total * 0.25) band = ', in the busiest quarter of the market';
    else if (position > total * 0.75) band = ', in the quietest quarter of the market';
    return `By GP traded on ${longDate(date)} (about ${gp(rank.value)}), ${escapeHtml(item.name)} ranks #${position.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} traded items${band}.`;
}

function buildFaq(item, latestPrice, month, info, natureRunePrice) {
    const faq = [];
    const name = item.name;
    if (latestPrice.high || latestPrice.low) {
        let answer = `${name} last traded at ${gp(latestPrice.high || latestPrice.low)}${latestPrice.high && latestPrice.low ? ` (instant buy) and ${gp(latestPrice.low)} (instant sell)` : ''}.`;
        if (month) answer += ` Its average over the last ${month.days} days was ${gp(month.average)}.`;
        faq.push([`How much is ${name} worth in OSRS?`, answer]);
    }
    if (item.limit) {
        let answer = `You can buy ${item.limit.toLocaleString('en-US')} ${name} every 4 hours on the Grand Exchange.`;
        if (latestPrice.low) answer += ` Filling the whole limit at the current low price costs about ${gp(latestPrice.low * item.limit)}.`;
        faq.push([`What is the GE buy limit for ${name}?`, answer]);
    }
    if (item.highalch && latestPrice.high && natureRunePrice) {
        const profit = item.highalch - latestPrice.high - natureRunePrice;
        const breakEven = item.highalch - natureRunePrice;
        faq.push([`Is ${name} worth high alching?`, profit >= 0
            ? `Yes, right now. High Level Alchemy gives ${gp(item.highalch)}, so buying at ${gp(latestPrice.high)} and paying ${gp(natureRunePrice)} for a nature rune leaves ${gp(profit)} profit per cast.`
            : `Not at the moment. High Level Alchemy gives ${gp(item.highalch)}, but buying one costs ${gp(latestPrice.high)} plus ${gp(natureRunePrice)} for a nature rune, a loss of ${gp(-profit)}. ${breakEven > 0 ? `It becomes worth alching below ${gp(breakEven)}.` : 'Its alch value is less than a nature rune, so it never pays to alch.'}`]);
    }
    if (info && info.slot && info.requires) {
        faq.push([`What do you need to wear ${name}?`, `${name} needs ${requirementText(info.requires)} to equip${item.members ? ', and a members account' : ''}.`]);
    }
    return faq;
}

function renderFaq(faq) {
    if (!faq.length) return '';
    return `
            <h3 class="text-lg font-bold section-title mt-8 mb-3">Questions</h3>
            <div class="space-y-4">${faq.map(([q, a]) => `
                <div>
                    <h4 class="font-bold text-primary">${escapeHtml(q)}</h4>
                    <p class="text-secondary">${escapeHtml(a)}</p>
                </div>`).join('')}
            </div>`;
}

function faqSchema(faq) {
    if (!faq.length) return null;
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
    };
}

// Everything for one item page
function itemExtras(item, latestPrice, context) {
    const info = context.itemInfo.items[item.id];
    const history = renderPriceHistory(item, context.history);
    const faq = buildFaq(item, latestPrice, history.month, info, context.natureRunePrice);
    return {
        intro: describeItem(item, info),
        rank: rankSentence(item, context.ranks.ranks.get(item.id), context.ranks.total, context.lastDay.date),
        facts: [
            info && info.released ? ['Released', longDate(info.released)] : null,
            info && typeof info.weight === 'number' ? ['Weight', `${info.weight} kg`] : null
        ].filter(Boolean),
        sections: history.html + renderEquipment(item, info, context.itemInfo.bonusOrder) + renderVersions(item, context.variations.get(item.id), context.latest, context.volumes) + renderFaq(faq),
        faqSchema: faqSchema(faq)
    };
}

module.exports = { loadItemInfo, loadVariationGroups, variationIndex, fetchDailyHistory, lastFullDay, marketRanks, itemExtras, longDate, HISTORY_DAYS };
