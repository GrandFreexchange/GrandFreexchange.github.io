#!/usr/bin/env node
/* Weekly OSRS Grand Exchange market report: /market-report/ (archive) and one page per week at
   /market-report/<monday>, e.g. /market-report/2026-12-07 for Monday 7 to Sunday 13 December.

   Run by the "Weekly GE Market Report" workflow early every Monday (UTC):
     node build-market-report.js              build last week's report if it's missing, then re-render every page
     node build-market-report.js --weeks 6    also fill in any of the last 6 weeks that are missing
     node build-market-report.js --week 2026-12-07   rebuild that week's data even if it exists
     node build-market-report.js --render-only       only re-render the pages from data/market-report/*.json
                                                     (after a header/footer change, or after editing notes)

   Each week's numbers are saved to data/market-report/<monday>.json, so pages can be re-rendered
   without asking the Wiki again. Optional hand-written notes go in data/market-report/notes/<monday>.json:
     { "intro": "A paragraph shown at the top of the report.", "items": { "4151": "Why the whip moved." } }
   A hand note for an item is shown before the automatic notes.

   Data: the OSRS Wiki real-time prices API (one bulk request per day of data, plus one price history
   request per mover), and the OSRS Wiki's list of game updates for the week. */

const fs = require('fs');
const path = require('path');
const PRICE_WATCH = require('./price-watch-config.js');
const https = require('https');

const SITE = 'https://osrs.lol';
const API = 'https://prices.runescape.wiki/api/v1/osrs';
const WIKI_API = 'https://oldschool.runescape.wiki/api.php';
const USER_AGENT = 'osrs.lol weekly market report (GrandFreexchange.github.io) - Contact @DOPEY on Discord';
const MARKET_ASSET_VERSION = 1;
const DATA_DIR = path.join(__dirname, 'data', 'market-report');
const NOTES_DIR = path.join(DATA_DIR, 'notes');
const OUT_DIR = path.join(__dirname, 'market-report');
const DAY = 86400;
const NATURE_RUNE = 561;

// Which items count as "actively traded" for the risers and fallers. Both weeks need all of these,
// so a handful of odd trades on a quiet item can't put it at the top of the list.
const MIN_WEEK_VOLUME = 100;         // items traded in the week
const MIN_WEEK_VALUE = 100_000_000;  // GP traded in the week (average price x volume)
const MIN_DAYS_TRADED = 7;           // days of the week with real trading (see weekStats)
const MIN_PRICE = 20;                // GP
const LIST_SIZE = 10;
const EXTREME_UP = 3;        // +300% in a week
const EXTREME_DOWN = -0.75;  // −75% in a week

const args = process.argv.slice(2);
const argValue = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const FIXTURES = argValue('--fixtures');          // test mode: read API responses from files
const RENDER_ONLY = args.includes('--render-only');
const FORCE_WEEK = argValue('--week');
const WEEKS = Math.max(1, Number(argValue('--weeks')) || 1);

// ---------- Small helpers ----------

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

// Same as build.js, so links land on the right item page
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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toDate = t => new Date(t * 1000);
const isoDate = t => toDate(t).toISOString().slice(0, 10);
const fromIso = s => Math.floor(Date.parse(`${s}T00:00:00Z`) / 1000);
const dayMonth = t => `${toDate(t).getUTCDate()} ${MONTHS[toDate(t).getUTCMonth()]}`;
const fullDate = t => `${dayMonth(t)} ${toDate(t).getUTCFullYear()}`;
const monthYear = t => `${MONTHS[toDate(t).getUTCMonth()]} ${toDate(t).getUTCFullYear()}`;
const weekday = t => WEEKDAYS[toDate(t).getUTCDay()];

// "7–13 December 2026", "30 November – 6 December 2026", "29 December 2025 – 4 January 2026"
function weekRange(start) {
    const end = start + 6 * DAY;
    const a = toDate(start), b = toDate(end);
    if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${fullDate(start)} – ${fullDate(end)}`;
    if (a.getUTCMonth() !== b.getUTCMonth()) return `${dayMonth(start)} – ${fullDate(end)}`;
    return `${a.getUTCDate()}–${fullDate(end)}`;
}

function shortRange(start) {
    const end = start + 6 * DAY;
    const mon = t => MONTHS[toDate(t).getUTCMonth()].slice(0, 3);
    const a = toDate(start), b = toDate(end);
    if (a.getUTCMonth() !== b.getUTCMonth()) return `${a.getUTCDate()} ${mon(start)} – ${b.getUTCDate()} ${mon(end)} ${b.getUTCFullYear()}`;
    return `${a.getUTCDate()}–${b.getUTCDate()} ${mon(end)} ${b.getUTCFullYear()}`;
}

// 1,234 / 12.3k / 4.56m / 1.23b, like players write prices
function gp(value) {
    const v = Math.round(value);
    const abs = Math.abs(v);
    const fmt = (n, unit) => `${n >= 100 ? Math.round(n) : n >= 10 ? n.toFixed(1).replace(/\.0$/, '') : n.toFixed(2).replace(/\.?0+$/, '')}${unit}`;
    if (abs >= 1e12) return (v < 0 ? '-' : '') + fmt(abs / 1e12, 't');
    if (abs >= 1e9) return (v < 0 ? '-' : '') + fmt(abs / 1e9, 'b');
    if (abs >= 1e6) return (v < 0 ? '-' : '') + fmt(abs / 1e6, 'm');
    if (abs >= 1e5) return (v < 0 ? '-' : '') + fmt(abs / 1e3, 'k');
    return v.toLocaleString('en-US');
}

const fullGp = value => `${Math.round(value).toLocaleString('en-US')} GP`;
const count = value => Math.round(value).toLocaleString('en-US');

function pct(change, { sign = true } = {}) {
    const p = change * 100;
    const abs = Math.abs(p);
    const text = abs >= 100 ? Math.round(abs).toLocaleString('en-US') : abs >= 10 ? abs.toFixed(0) : abs.toFixed(1);
    if (!sign) return `${text}%`;
    return `${p > 0 ? '+' : p < 0 ? '−' : ''}${text}%`;
}

function ratio(value) {
    return value >= 10 ? `${Math.round(value)}×` : `${value.toFixed(1)}×`;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---------- Fetching ----------

function httpGet(url) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { headers: { 'User-Agent': USER_AGENT } }, res => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return resolve(httpGet(new URL(res.headers.location, url).toString()));
            }
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
            }
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        });
        req.setTimeout(60000, () => req.destroy(new Error(`Timed out: ${url}`)));
        req.on('error', reject);
    });
}

async function getText(url, tries = 3) {
    if (FIXTURES) return fixture(url);
    for (let attempt = 1; ; attempt++) {
        try {
            const text = await httpGet(url);
            await sleep(250); // be gentle with the Wiki
            return text;
        } catch (err) {
            if (attempt >= tries) throw err;
            await sleep(2000 * attempt);
        }
    }
}

async function getJSON(url) {
    return JSON.parse(await getText(url));
}

// Test mode: the same URLs, answered from saved files
function fixture(url) {
    const read = file => fs.readFileSync(path.join(FIXTURES, file), 'utf8');
    let m;
    if (url.startsWith(WIKI_API)) return read('updates.json');
    if (url.endsWith('/mapping')) return read('mapping.json');
    if ((m = url.match(/\/24h\?timestamp=(\d+)$/))) {
        const file = path.join(FIXTURES, `24h-${m[1]}.json`);
        return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : JSON.stringify({ data: {}, timestamp: Number(m[1]) });
    }
    if ((m = url.match(/\/timeseries\?id=(\d+)/))) {
        const file = path.join(FIXTURES, 'ts', `${m[1]}.json`);
        return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : JSON.stringify({ data: [] });
    }
    throw new Error(`No fixture for ${url}`);
}

// One day of trading for every item: { id: { avgHighPrice, highPriceVolume, avgLowPrice, lowPriceVolume } }.
// Uses the daily endpoint; if the API ever stops honouring its timestamp, adds up the 24 hourly ones.
const dayCache = new Map();
async function dayData(dayStart) {
    if (dayCache.has(dayStart)) return dayCache.get(dayStart);
    let data = null;
    try {
        const res = await getJSON(`${API}/24h?timestamp=${dayStart}`);
        if (res && res.timestamp === dayStart && res.data && Object.keys(res.data).length > 0) data = res.data;
        else if (!FIXTURES) console.warn(`⚠️ Daily data for ${isoDate(dayStart)} came back for ${res && res.timestamp}, adding up the hours instead`);
    } catch (err) {
        console.warn(`⚠️ Daily data for ${isoDate(dayStart)} failed (${err.message}), trying hourly`);
    }
    if (!data && !FIXTURES) {
        data = {};
        for (let h = 0; h < 24; h++) {
            const t = dayStart + h * 3600;
            const res = await getJSON(`${API}/1h?timestamp=${t}`);
            if (!res || res.timestamp !== t) throw new Error(`The Wiki API returned the wrong hour for ${t}`);
            for (const [id, x] of Object.entries(res.data || {})) {
                const d = data[id] || (data[id] = { highSum: 0, highPriceVolume: 0, lowSum: 0, lowPriceVolume: 0 });
                if (x.avgHighPrice && x.highPriceVolume) { d.highSum += x.avgHighPrice * x.highPriceVolume; d.highPriceVolume += x.highPriceVolume; }
                if (x.avgLowPrice && x.lowPriceVolume) { d.lowSum += x.avgLowPrice * x.lowPriceVolume; d.lowPriceVolume += x.lowPriceVolume; }
            }
        }
        for (const d of Object.values(data)) {
            d.avgHighPrice = d.highPriceVolume ? d.highSum / d.highPriceVolume : null;
            d.avgLowPrice = d.lowPriceVolume ? d.lowSum / d.lowPriceVolume : null;
            delete d.highSum; delete d.lowSum;
        }
    }
    if (!data || Object.keys(data).length < (FIXTURES ? 1 : 500)) throw new Error(`No price data for ${isoDate(dayStart)}`);
    dayCache.set(dayStart, data);
    return data;
}

// A day's volume-weighted average price, from whichever sides traded
function dayPoint(x) {
    if (!x) return { price: null, value: 0, volume: 0 };
    let value = 0, volume = 0;
    if (x.avgHighPrice && x.highPriceVolume) { value += x.avgHighPrice * x.highPriceVolume; volume += x.highPriceVolume; }
    if (x.avgLowPrice && x.lowPriceVolume) { value += x.avgLowPrice * x.lowPriceVolume; volume += x.lowPriceVolume; }
    let price = volume ? value / volume : null;
    if (price === null && (x.avgHighPrice || x.avgLowPrice)) price = ((x.avgHighPrice || x.avgLowPrice) + (x.avgLowPrice || x.avgHighPrice)) / 2;
    return { price, value, volume };
}

const median = list => {
    if (!list.length) return 0;
    const s = [...list].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

// Seven days of trading per item: average price over the week (weighted by trades), volume, GP traded,
// days with a trade, and each day's average price
async function weekStats(weekStart) {
    const days = [];
    for (let i = 0; i < 7; i++) days.push(await dayData(weekStart + i * DAY));
    const stats = new Map();
    days.forEach((data, i) => {
        for (const [id, x] of Object.entries(data)) {
            const p = dayPoint(x);
            let s = stats.get(id);
            if (!s) stats.set(id, s = { value: 0, volume: 0, daysTraded: 0, daily: Array(7).fill(null), dailyVolume: Array(7).fill(0) });
            s.value += p.value;
            s.volume += p.volume;
            if (p.volume) s.daysTraded++;
            s.daily[i] = p.price;
            s.dailyVolume[i] = p.volume;
        }
    });
    // The week's price is the median of its daily averages, so one day of odd trades can't drag it far.
    // Days with only a sliver of the week's trades don't count (a single odd sale on a quiet day).
    for (const s of stats.values()) {
        const floor = Math.max(1, s.volume * 0.03);
        s.daily = s.daily.map((price, i) => (price && s.dailyVolume[i] >= floor ? price : null));
        const days = s.daily.filter(Boolean);
        s.daysTraded = days.length;
        s.price = days.length ? median(days) : s.volume ? s.value / s.volume : null;
    }
    return stats;
}

// Up to a year of daily prices for one item
const historyCache = new Map();
async function history(id) {
    if (historyCache.has(id)) return historyCache.get(id);
    try {
        const res = await getJSON(`${API}/timeseries?id=${id}&timestep=24h`);
        const hist = (res.data || []).map(x => ({ t: x.timestamp, price: dayPoint(x).price })).filter(x => x.price);
        historyCache.set(id, hist);
        return hist;
    } catch (err) {
        console.warn(`⚠️ No price history for item ${id}: ${err.message}`);
        return [];
    }
}

// The week's game updates, from the OSRS Wiki's Category:Game updates (each official update post has a
// Wiki page; the category records when it was added, which is the day the update came out)
async function weekNews(weekStart) {
    const iso = t => new Date(t * 1000).toISOString().replace(/\.\d+Z$/, 'Z');
    const url = `${WIKI_API}?action=query&list=categorymembers&cmtitle=Category:Game_updates&cmprop=title|timestamp&cmsort=timestamp&cmdir=asc&cmstart=${iso(weekStart)}&cmend=${iso(weekStart + 7 * DAY - 1)}&cmlimit=50&format=json`;
    try {
        const res = await getJSON(url);
        return ((res.query && res.query.categorymembers) || [])
            .filter(m => /^Update:/.test(m.title))
            .map(m => ({
                title: m.title.replace(/^Update:/, ''),
                url: `https://oldschool.runescape.wiki/w/${encodeURIComponent(m.title.replace(/ /g, '_')).replace(/%3A/g, ':')}`,
                t: Math.floor(Date.parse(m.timestamp) / 1000)
            }))
            .filter(n => n.t >= weekStart && n.t < weekStart + 7 * DAY)
            // A page filed late (e.g. "Old School Roadmap (27 October 2026)") isn't this week's news
            .filter(n => {
                const m = n.title.match(/\((\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\)/);
                if (!m) return true;
                const t = Date.UTC(Number(m[3]), MONTHS.indexOf(m[2]), Number(m[1])) / 1000;
                return t >= weekStart - DAY && t < weekStart + 7 * DAY;
            });
    } catch (err) {
        console.warn(`⚠️ Couldn't read the week's game updates from the Wiki: ${err.message}`);
        return null;
    }
}

// ---------- Building one week's data ----------

function eligible(s) {
    return s && s.price >= MIN_PRICE && s.volume >= MIN_WEEK_VOLUME && s.value >= MIN_WEEK_VALUE && s.daysTraded >= MIN_DAYS_TRADED;
}

// Weekly prices (median of daily prices) for the weeks before weekStart, newest first: [last week, the week before, ...]
function weeklyHistory(hist, weekStart, weeks) {
    const out = [];
    for (let k = 1; k <= weeks; k++) {
        const from = weekStart - k * 7 * DAY;
        const days = hist.filter(x => x.t >= from && x.t < from + 7 * DAY).map(x => x.price);
        out.push(days.length >= 4 ? median(days) : null);
    }
    return out;
}

// Risers and fallers are checked against each item's last three months, so a move only counts if it is
// unusual for that item. Left out: items that normally swing this much from week to week (thin, noisy
// markets), items that were already far off their usual price last week (this week is just the spike
// unwinding), and items with less than six weeks of history.
async function pickMovers(candidates, weekStart) {
    const picked = [];
    for (const r of candidates.slice(0, 60)) {
        if (picked.length >= LIST_SIZE) break;
        const weekly = weeklyHistory(await history(r.id), weekStart, 13);
        const known = weekly.filter(Boolean);
        if (known.length < 6) { console.log(`   skip ${r.name}: under 6 weeks of history`); continue; }
        const moves = [];
        for (let k = 1; k < weekly.length - 1; k++) {
            if (weekly[k] && weekly[k + 1]) moves.push(Math.abs(Math.log(weekly[k] / weekly[k + 1])));
        }
        const typical = median(moves);
        const baseline = median(weekly.slice(1).filter(Boolean));
        const move = Math.abs(Math.log(1 + r.change));
        if (move < Math.max(3 * typical, 0.05)) { console.log(`   skip ${r.name}: ${pct(r.change)} is normal for it (typical week ${pct(Math.exp(typical) - 1, { sign: false })})`); continue; }
        if (baseline && Math.abs(Math.log(r.prevPrice / baseline)) > Math.log(1.4) && Math.sign(Math.log(r.price / r.prevPrice)) !== Math.sign(Math.log(r.prevPrice / baseline))) {
            console.log(`   skip ${r.name}: last week was ${pct(r.prevPrice / baseline - 1)} off its usual price, this week undoes it`);
            continue;
        }
        picked.push(r);
    }
    return picked;
}

// Plain-English notes from the numbers: how unusual the price is, when the move happened, volume,
// the High Alchemy floor and last week's move. These describe what happened, not why.
function autoNotes(row, ctx) {
    const notes = [];
    const up = row.change > 0;
    const past = ctx.history.filter(x => x.t < ctx.weekStart);

    // How long since the price was this high (or low)
    if (past.length >= 30) {
        const beyond = past.filter(x => (up ? x.price >= row.price : x.price <= row.price));
        const last = beyond.length ? beyond[beyond.length - 1].t : null;
        const covered = ctx.weekStart - past[0].t;
        if (!last && covered >= 330 * DAY) notes.push(`${up ? 'Highest' : 'Lowest'} price in at least a year.`);
        else if (!last && covered >= 60 * DAY) notes.push(`${up ? 'Highest' : 'Lowest'} price since the Wiki's records for it began in ${monthYear(past[0].t)}.`);
        else if (last && ctx.weekStart - last >= 60 * DAY) notes.push(`${up ? 'Highest' : 'Lowest'} price since ${monthYear(last)}.`);
    }

    // Was it one big day or a steady slide?
    const series = [row.prevLastDay, ...row.daily];
    const steps = [];
    for (let i = 1; i < series.length; i++) {
        if (series[i] && series[i - 1]) steps.push({ day: ctx.weekStart + (i - 1) * DAY, change: series[i] / series[i - 1] - 1 });
    }
    const total = steps.reduce((sum, s) => sum + Math.log(1 + s.change), 0);
    const biggest = steps.reduce((best, s) => (!best || Math.abs(s.change) > Math.abs(best.change) ? s : best), null);
    const oneDay = biggest && Math.abs(Math.log(1 + biggest.change));
    if (biggest && Math.abs(biggest.change) >= 0.05 && Math.sign(biggest.change) === Math.sign(row.change)
        && oneDay >= 0.6 * Math.abs(total) && oneDay >= 0.5 * Math.abs(Math.log(1 + row.change))) {
        const news = (ctx.news || []).filter(n => n.t >= biggest.day && n.t < biggest.day + DAY);
        let text = `Most of the move came on ${weekday(biggest.day)} ${dayMonth(biggest.day)} (${pct(biggest.change)} that day)`;
        if (news.length) text += `, the day of the “${news[0].title}” game update`;
        notes.push(`${text}.`);
    } else if (steps.length >= 5) {
        const same = steps.filter(s => Math.sign(s.change) === Math.sign(row.change)).length;
        if (same >= steps.length - 1) notes.push(`${up ? 'Rose' : 'Fell'} on ${same} of ${steps.length} days rather than in one jump.`);
    }

    // Volume
    if (row.prevVolume) {
        const v = row.volume / row.prevVolume;
        if (v >= 2) notes.push(`${ratio(v)} as many traded as the week before.`);
        else if (v <= 0.5) notes.push(`Trading volume fell ${pct(1 - v, { sign: false })}, so fewer trades set the price.`);
    }

    // High Alchemy floor
    if (!up && ctx.item.highalch && ctx.naturePrice) {
        const floor = ctx.item.highalch - ctx.naturePrice;
        if (floor > 0 && row.price < floor * 0.92) notes.push(`Now trades below its High Alchemy value: an alch returns about ${gp(floor)} after the nature rune, more than it costs to buy.`);
        else if (floor > 0 && row.price <= floor * 1.08) notes.push(`Now close to its High Alchemy floor: an alch returns about ${gp(floor)} after the nature rune, which tends to stop the fall there.`);
    }

    // Undoing last week's move
    if (row.prev2Price && row.prevPrice) {
        const lastWeek = row.prevPrice / row.prev2Price - 1;
        if (Math.abs(lastWeek) >= 0.1 && Math.sign(lastWeek) !== Math.sign(row.change)) {
            notes.push(`${up ? 'Recovered' : 'Gave back'} ${up ? 'from' : 'part of'} the week before's ${pct(lastWeek)} ${up ? 'drop' : 'jump'}.`);
        }
    }
    return notes.slice(0, 3);
}

// The last 13 weeks of daily prices, thinned to one point a day, for the small chart beside each mover
function sparkline(hist, weekStart, daily) {
    const from = weekStart - 84 * DAY;
    const pts = hist.filter(x => x.t >= from && x.t < weekStart).map(x => [x.t, x.price]);
    daily.forEach((p, i) => { if (p) pts.push([weekStart + i * DAY, p]); });
    return pts.length >= 10 ? pts.map(([t, p]) => [Math.round((t - from) / DAY), Math.round(p * 100) / 100]) : null;
}

async function buildWeek(weekStart) {
    console.log(`📈 Building the market report for ${weekRange(weekStart)}`);
    const mapping = await getJSON(`${API}/mapping`);
    if (!Array.isArray(mapping) || mapping.length < (FIXTURES ? 100 : 1000)) throw new Error('Item mapping looks incomplete');
    const items = new Map(mapping.map(item => [String(item.id), item]));

    const weeks = [];
    for (let w = 0; w < 4; w++) weeks.push(await weekStats(weekStart - w * 7 * DAY));
    const [thisWeek, lastWeek, weekBefore, threeAgo] = weeks;
    const news = await weekNews(weekStart);
    const naturePrice = thisWeek.get(String(NATURE_RUNE)) ? thisWeek.get(String(NATURE_RUNE)).price : 0;

    const row = id => {
        const s = thisWeek.get(id), p = lastWeek.get(id), p2 = weekBefore.get(id);
        const item = items.get(id);
        return {
            id: Number(id),
            name: item.name,
            slug: nameToSlug(item.name),
            price: s.price,
            prevPrice: p ? p.price : null,
            prev2Price: p2 ? p2.price : null,
            change: p && p.price ? s.price / p.price - 1 : null,
            volume: s.volume,
            prevVolume: p ? p.volume : 0,
            value: s.value,
            daily: s.daily,
            prevLastDay: p ? p.daily[6] : null
        };
    };

    const ids = [...thisWeek.keys()].filter(id => items.has(id));
    const traded = ids.filter(id => eligible(thisWeek.get(id)) && eligible(lastWeek.get(id))).map(row);
    // Moves of +300% or −75% in a week are nearly always a small group buying up a cheap item's supply,
    // or the price falling back afterwards. They get their own list so they don't crowd out real moves.
    const isExtreme = r => r.change >= EXTREME_UP || r.change <= EXTREME_DOWN;
    const active = traded.filter(r => !isExtreme(r));
    const extremes = traded.filter(isExtreme).sort((a, b) => Math.abs(Math.log(1 + b.change)) - Math.abs(Math.log(1 + a.change))).slice(0, 8);
    const byChange = [...active].sort((a, b) => b.change - a.change);
    const risers = await pickMovers(byChange.filter(r => r.change > 0), weekStart);
    const fallers = await pickMovers(byChange.filter(r => r.change < 0).reverse(), weekStart);
    const bigTicket = active.filter(r => r.price >= 100_000_000).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 8);
    const surges = active.filter(r => r.prevVolume && r.volume / r.prevVolume >= 2.5 && r.value >= 50_000_000)
        .sort((a, b) => b.volume / b.prevVolume - a.volume / a.prevVolume).slice(0, 8);
    const mostTraded = ids.filter(id => thisWeek.get(id).value > 0).map(row).sort((a, b) => b.value - a.value).slice(0, LIST_SIZE);
    // New to the GE: traded at least 20 times this week after three weeks with no trades at all, and
    // numbered like a new item (new items get the highest item IDs; this skips old items that just woke up)
    let newestOldId = 0;
    for (const w of [lastWeek, weekBefore, threeAgo]) {
        for (const [id, s] of w) if (s.volume && Number(id) > newestOldId) newestOldId = Number(id);
    }
    const newItems = ids.filter(id => {
        const s = thisWeek.get(id);
        return Number(id) > newestOldId - 100 && s.volume >= 20 && s.price && [lastWeek, weekBefore, threeAgo].every(w => !w.get(id) || !w.get(id).volume);
    }).map(row).sort((a, b) => b.value - a.value).slice(0, 12);

    // Notes and small charts for the movers
    const movers = new Map();
    for (const r of [...risers, ...fallers, ...bigTicket, ...surges]) movers.set(r.id, r);
    for (const r of movers.values()) {
        const hist = await history(r.id);
        r.notes = autoNotes(r, { history: hist, weekStart, news, naturePrice, item: items.get(String(r.id)) });
        r.spark = sparkline(hist, weekStart, r.daily);
    }

    const changes = traded.map(r => r.change);
    const totalValue = sum => [...sum.values()].reduce((t, s) => t + s.value, 0);
    const slim = r => {
        const out = { id: r.id, name: r.name, slug: r.slug, price: Math.round(r.price), prevPrice: r.prevPrice ? Math.round(r.prevPrice) : null, change: r.change, volume: r.volume, prevVolume: r.prevVolume, value: Math.round(r.value) };
        if (r.notes) out.notes = r.notes;
        if (r.spark) out.spark = r.spark;
        return out;
    };
    return {
        week: isoDate(weekStart),
        generated: new Date().toISOString(),
        stats: {
            active: traded.length,
            medianChange: median(changes),
            up5: changes.filter(c => c >= 0.05).length,
            down5: changes.filter(c => c <= -0.05).length,
            tradeValue: Math.round(totalValue(thisWeek)),
            prevTradeValue: Math.round(totalValue(lastWeek))
        },
        risers: risers.map(slim),
        fallers: fallers.map(slim),
        bigTicket: bigTicket.map(slim),
        surges: surges.map(slim),
        extremes: extremes.map(slim),
        mostTraded: mostTraded.map(slim),
        newItems: newItems.map(r => ({ id: r.id, name: r.name, slug: r.slug, price: Math.round(r.price), volume: r.volume, value: Math.round(r.value) })),
        news: news ? news.map(n => ({ title: n.title, url: n.url, date: isoDate(n.t - n.t % DAY) })) : []
    };
}

// ---------- Page parts ----------

const dashboardTemplate = fs.readFileSync(path.join(__dirname, 'dev.html'), 'utf8');
function templatePart(pattern, label) {
    const match = dashboardTemplate.match(pattern);
    if (!match) throw new Error(`dev.html is missing ${label}`);
    return match[0];
}
const siteHead = templatePart(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">[\s\S]*?<script src="\/assets\/theme\.js"><\/script>/, 'shared <head> assets');
const tailwindLink = templatePart(/<link rel="stylesheet" href="\/assets\/tailwind\.css\?v=\d+">/, 'tailwind.css link');
const siteHeader = templatePart(/<header class="site-header">[\s\S]*?<\/header>/, 'site header')
    .replace(/<h1 class="site-title">(.*?)<\/h1>/, '<p class="site-title">$1</p>');
const siteFooter = templatePart(/<footer class="site-footer">[\s\S]*?<\/footer>/, 'site footer');

const icon = id => `https://static.runelite.net/cache/item/icon/${id}.png`;

function page({ title, description, canonical, breadcrumb, body, schema = [], extraHead = '' }) {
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
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:type" content="article">
    <link rel="icon" type="image/png" href="https://oldschool.runescape.wiki/images/Coins_10000.png">${extraHead}
    ${siteHead}
    <link rel="stylesheet" href="/assets/market.css?v=${MARKET_ASSET_VERSION}">
    ${tailwindLink}
    <script type="application/ld+json">${inlineJSON(breadcrumbSchema)}</script>${schema.map(s => `
    <script type="application/ld+json">${inlineJSON(s)}</script>`).join('')}
</head>

<body>

    <div class="container mx-auto max-w-4xl p-4 md:p-8">

        ${siteHeader}

        <nav aria-label="Breadcrumb" class="text-sm text-secondary mt-5 mb-4">
            <ol class="flex flex-wrap items-center gap-2">
                ${crumbHtml}
            </ol>
        </nav>
${body}
        ${siteFooter}
    </div>
</body>

</html>
`;
}

// Small inline chart: the last 13 weeks, with the report's week shaded
function sparkSvg(points, up) {
    if (!points) return '';
    const W = 132, H = 40, pad = 2;
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const x0 = 0, x1 = 90;
    const lo = Math.min(...ys), hi = Math.max(...ys);
    const x = d => pad + ((d - x0) / (x1 - x0)) * (W - 2 * pad);
    const y = v => (hi === lo ? H / 2 : pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad));
    const line = points.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    const last = points[points.length - 1];
    return `<svg class="spark ${up ? 'spark-up' : 'spark-down'}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Price over the last 13 weeks">
                            <rect class="spark-week" x="${x(84).toFixed(1)}" y="0" width="${(x(91) - x(84)).toFixed(1)}" height="${H}"/>
                            <polyline points="${line}"/>
                            <circle cx="${x(last[0]).toFixed(1)}" cy="${y(last[1]).toFixed(1)}" r="2.5"/>
                        </svg>`;
}

// Updates with their own price watch page link to it
function priceWatchLink(title) {
    const watch = PRICE_WATCH.find(u => u.news === title);
    return watch ? ` (<a href="/price-watch/${watch.slug}" class="link">price watch</a>)` : '';
}

function itemLink(r, cls = '') {
    return `<a href="/items/${r.slug}"${cls ? ` class="${cls}"` : ''}>${escapeHtml(r.name)}</a>`;
}

function itemIcon(r) {
    return `<img src="${icon(r.id)}" alt="" width="36" height="32" loading="lazy" class="mover-icon">`;
}

function moverList(rows, up, notes) {
    return `
                <ol class="movers">
${rows.map((r, i) => {
        const hand = notes.items && notes.items[String(r.id)];
        const lines = [...(hand ? [hand] : []), ...(r.notes || [])];
        return `                    <li class="mover">
                        <span class="mover-rank">${i + 1}</span>
                        ${itemIcon(r)}
                        <div class="mover-body">
                            <h3 class="mover-name">${itemLink(r)}</h3>
                            <p class="mover-prices">${gp(r.prevPrice)} → <strong>${gp(r.price)}</strong> <span class="${up ? 'text-profit' : 'text-loss'} mover-change">${pct(r.change)}</span></p>
                            ${lines.length ? `<p class="mover-note">${lines.map(escapeHtml).join(' ')}</p>` : ''}
                            <p class="mover-volume">${count(r.volume)} traded (${count(r.prevVolume)} the week before)</p>
                        </div>
                        ${sparkSvg(r.spark, up)}
                    </li>`;
    }).join('\n')}
                </ol>`;
}

function table(rows, columns) {
    return `
                <div class="table-wrap">
                    <table class="report-table">
                        <thead>
                            <tr>
                                <th scope="col">Item</th>
${columns.map(c => `                                <th scope="col">${c.label}</th>`).join('\n')}
                            </tr>
                        </thead>
                        <tbody>
${rows.map(r => `                            <tr>
                                <th scope="row">${itemLink(r)}</th>
${columns.map(c => `                                <td${c.cls ? ` class="${typeof c.cls === 'function' ? c.cls(r) : c.cls}"` : ''}>${c.value(r)}</td>`).join('\n')}
                            </tr>`).join('\n')}
                        </tbody>
                    </table>
                </div>`;
}

const changeCell = { label: 'Change', cls: r => (r.change > 0 ? 'col-profit' : r.change < 0 ? 'col-loss' : ''), value: r => (r.change === null ? '–' : pct(r.change)) };

function loadNotes(week) {
    const file = path.join(NOTES_DIR, `${week}.json`);
    if (!fs.existsSync(file)) return { intro: '', items: {} };
    const notes = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { intro: notes.intro || '', items: notes.items || {} };
}

// Two or three sentences that sum up the week, used as the page's lead and in the archive
function summary(r) {
    const s = r.stats;
    const parts = [];
    const top = r.risers[0], bottom = r.fallers[0];
    if (top && bottom) parts.push(`${top.name} led the risers (${pct(top.change)}) and ${bottom.name} fell furthest (${pct(bottom.change)}).`);
    else if (top) parts.push(`${top.name} led the risers (${pct(top.change)}).`);
    else if (bottom) parts.push(`${bottom.name} fell furthest (${pct(bottom.change)}).`);
    if (s.active) {
        const mood = Math.abs(s.medianChange) < 0.005 ? 'barely moved' : s.medianChange > 0 ? `rose ${pct(s.medianChange, { sign: false })}` : `fell ${pct(-s.medianChange, { sign: false })}`;
        parts.push(`Across ${count(s.active)} actively traded items the typical price ${mood}, with ${count(s.up5)} up and ${count(s.down5)} down by 5% or more.`);
    }
    return parts.join(' ');
}

function reportTitle(r) {
    return `OSRS GE market report: ${weekRange(fromIso(r.week))}`;
}

function reportPage(r, prevWeek, nextWeek) {
    const start = fromIso(r.week);
    const canonical = `${SITE}/market-report/${r.week}`;
    const published = isoDate(start + 7 * DAY);
    const notes = loadNotes(r.week);
    const s = r.stats;
    const lead = summary(r);
    const valueChange = s.prevTradeValue ? s.tradeValue / s.prevTradeValue - 1 : null;

    let description = `Biggest OSRS Grand Exchange risers and fallers for ${shortRange(start)}`;
    if (r.risers[0] && r.fallers[0]) description += `: ${r.risers[0].name} ${pct(r.risers[0].change)}, ${r.fallers[0].name} ${pct(r.fallers[0].change)}`;
    description += ', plus volume spikes and new items.';
    if (description.length > 160) description = `The biggest OSRS Grand Exchange risers, fallers, volume spikes and new items for the week of ${shortRange(start)}.`;

    const weekNav = `
            <nav aria-label="Other weeks" class="report-weeks">
                ${prevWeek ? `<a href="/market-report/${prevWeek}" rel="prev" class="text-accent hover:underline">← ${escapeHtml(shortRange(fromIso(prevWeek)))}</a>` : '<span></span>'}
                <a href="/market-report/" class="text-accent hover:underline">All reports</a>
                ${nextWeek ? `<a href="/market-report/${nextWeek}" rel="next" class="text-accent hover:underline">${escapeHtml(shortRange(fromIso(nextWeek)))} →</a>` : '<span></span>'}
            </nav>`;

    const sections = [];
    sections.push(`
            <section class="card report-section" aria-labelledby="risers">
                <h2 id="risers" class="report-h2">Biggest risers</h2>
                <p class="report-intro">The items whose average price rose the most compared with the week before. Only items that traded steadily both weeks are counted.</p>${r.risers.length ? moverList(r.risers, true, notes) : '<p class="text-muted">No actively traded item rose this week.</p>'}
            </section>`);
    sections.push(`
            <section class="card report-section" aria-labelledby="fallers">
                <h2 id="fallers" class="report-h2">Biggest fallers</h2>
                <p class="report-intro">The items whose average price dropped the most.</p>${r.fallers.length ? moverList(r.fallers, false, notes) : '<p class="text-muted">No actively traded item fell this week.</p>'}
            </section>`);
    if (r.extremes && r.extremes.length) sections.push(`
            <section class="card report-section" aria-labelledby="extreme">
                <h2 id="extreme" class="report-h2">Extreme swings</h2>
                <p class="report-intro">Moves of ${pct(EXTREME_UP)} or ${pct(EXTREME_DOWN)} in a week. On cheap items these usually mean a few players bought up the supply, or that a price pushed up that way is falling back, so they're kept out of the lists above. Treat these prices with care.</p>${table(r.extremes, [
        { label: 'Last week', value: r => gp(r.prevPrice) },
        { label: 'This week', value: r => gp(r.price) },
        changeCell,
        { label: 'Traded', cls: 'col-volume', value: r => count(r.volume) }
    ])}
            </section>`);
    if (r.bigTicket.length) sections.push(`
            <section class="card report-section" aria-labelledby="big-ticket">
                <h2 id="big-ticket" class="report-h2">Big-ticket items</h2>
                <p class="report-intro">How the most expensive actively traded items moved: everything averaging 100m or more, largest moves first.</p>${table(r.bigTicket, [
        { label: 'Last week', value: r => gp(r.prevPrice) },
        { label: 'This week', value: r => gp(r.price) },
        changeCell,
        { label: 'Traded', cls: 'col-volume', value: r => count(r.volume) }
    ])}
            </section>`);
    if (r.surges.length) sections.push(`
            <section class="card report-section" aria-labelledby="volume">
                <h2 id="volume" class="report-h2">Volume spikes</h2>
                <p class="report-intro">Items that traded at least two and a half times as often as the week before. A spike often comes before or with a big price move.</p>${table(r.surges, [
        { label: 'Traded', cls: 'col-volume', value: r => count(r.volume) },
        { label: 'Week before', value: r => count(r.prevVolume) },
        { label: 'Volume', value: r => ratio(r.volume / r.prevVolume) },
        changeCell
    ])}
            </section>`);
    sections.push(`
            <section class="card report-section" aria-labelledby="most-traded">
                <h2 id="most-traded" class="report-h2">Most traded by value</h2>
                <p class="report-intro">Where the most GP changed hands: average price times the number traded.</p>${table(r.mostTraded, [
        { label: 'GP traded', cls: 'col-margin', value: r => gp(r.value) },
        { label: 'Avg price', value: r => gp(r.price) },
        changeCell
    ])}
            </section>`);
    if (r.newItems.length) sections.push(`
            <section class="card report-section" aria-labelledby="new-items">
                <h2 id="new-items" class="report-h2">New on the Grand Exchange</h2>
                <p class="report-intro">Items that started trading this week after no trades in the three weeks before, usually from a game update.</p>${table(r.newItems, [
        { label: 'Avg price', value: r => gp(r.price) },
        { label: 'Traded', cls: 'col-volume', value: r => count(r.volume) }
    ])}
            </section>`);
    if (r.news.length) sections.push(`
            <section class="card report-section" aria-labelledby="news">
                <h2 id="news" class="report-h2">Game updates this week</h2>
                <p class="report-intro">New content and changes are the most common reason for a big price move. Each link goes to the update's page on the OSRS Wiki.</p>
                <ul class="report-news">
${r.news.map(n => `                    <li><time datetime="${n.date}">${escapeHtml(weekday(fromIso(n.date)))} ${escapeHtml(dayMonth(fromIso(n.date)))}</time> <a href="${escapeHtml(n.url)}" class="link" rel="noopener" target="_blank">${escapeHtml(n.title)}</a>${priceWatchLink(n.title)}</li>`).join('\n')}
                </ul>
            </section>`);
    sections.push(`
            <section class="card report-section" aria-labelledby="method">
                <h2 id="method" class="report-h2">How this report works</h2>
                <div class="report-method">
                    <p>Prices come from the <a href="https://prices.runescape.wiki/" class="link">OSRS Wiki</a>'s real-time Grand Exchange data, Monday 00:00 to Sunday 23:59 UTC. Each item's price for the week is the middle (median) of its seven daily average prices, so one odd sale or one strange day can't put it at the top of the list.</p>
                    <p>An item only counts for the risers and fallers if, in both weeks, it traded every day, at least ${MIN_WEEK_VOLUME} times, and for at least ${gp(MIN_WEEK_VALUE)} GP in total. Each move is also checked against the item's last three months: an item that often swings this much, or whose price last week was already far off its usual level, is left out. The notes under each item are worked out from its price history: how long since the price was this high or low, which day the move happened, and how volume changed. They describe what happened, not why.</p>
                    <p>Volumes count the trades the Wiki records, which are a large sample of the Grand Exchange rather than every trade. To see how gear prices moved around one big update, use the <a href="/price-watch/" class="link">price watch</a>. For live prices and charts, open any item, or use the <a href="/" class="link">flipping tool</a>.</p>
                </div>
            </section>`);

    const body = `
        <div class="mb-6">
            <h1 class="page-title">${escapeHtml(reportTitle(r))}</h1>
            <p class="page-lead">${escapeHtml(lead)}</p>
            <p class="report-meta">Published <time datetime="${published}">${fullDate(fromIso(published))}</time> · Prices from the OSRS Wiki</p>
        </div>

        <main>
            <dl class="report-facts">
                <div>
                    <dt>Typical price change</dt>
                    <dd class="${s.medianChange > 0.0005 ? 'text-profit' : s.medianChange < -0.0005 ? 'text-loss' : ''}">${pct(s.medianChange)}</dd>
                </div>
                <div>
                    <dt>Up 5% or more</dt>
                    <dd>${count(s.up5)} items</dd>
                </div>
                <div>
                    <dt>Down 5% or more</dt>
                    <dd>${count(s.down5)} items</dd>
                </div>
                <div>
                    <dt>GP traded</dt>
                    <dd>${gp(s.tradeValue)}${valueChange !== null ? ` <span class="report-facts-sub">${pct(valueChange)}</span>` : ''}</dd>
                </div>
            </dl>
${notes.intro ? `
            <section class="card report-section report-editor">
${notes.intro.split(/\n\s*\n/).map(p => `                <p>${escapeHtml(p.trim())}</p>`).join('\n')}
            </section>
` : ''}
            <nav aria-label="On this page" class="report-toc">
                <a href="#risers">Risers</a>
                <a href="#fallers">Fallers</a>${r.extremes && r.extremes.length ? '\n                <a href="#extreme">Extreme swings</a>' : ''}${r.bigTicket.length ? '\n                <a href="#big-ticket">Big-ticket</a>' : ''}${r.surges.length ? '\n                <a href="#volume">Volume spikes</a>' : ''}
                <a href="#most-traded">Most traded</a>${r.newItems.length ? '\n                <a href="#new-items">New items</a>' : ''}${r.news.length ? '\n                <a href="#news">Game updates</a>' : ''}
            </nav>
${sections.join('\n')}
${weekNav}
        </main>
`;

    const schema = [{
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: reportTitle(r),
        description,
        url: canonical,
        image: r.risers[0] ? icon(r.risers[0].id) : undefined,
        datePublished: published,
        dateModified: r.generated.slice(0, 10) > published ? r.generated.slice(0, 10) : published,
        author: { '@type': 'Organization', name: 'osrs.lol', url: `${SITE}/` },
        publisher: { '@type': 'Organization', name: 'osrs.lol', url: `${SITE}/` },
        about: { '@type': 'VideoGame', name: 'Old School RuneScape' },
        isPartOf: { '@type': 'CollectionPage', name: 'OSRS GE market reports', url: `${SITE}/market-report/` }
    }];

    return page({
        title: `OSRS GE Market Report ${shortRange(start)}: Risers & Fallers | osrs.lol`,
        description,
        canonical,
        breadcrumb: [
            { name: 'Market reports', url: `${SITE}/market-report/` },
            { name: shortRange(start), url: canonical }
        ],
        body,
        schema
    });
}

const FAQ = [
    ['What is the OSRS GE market report?', 'A weekly round-up of the Old School RuneScape Grand Exchange: the items whose prices rose and fell the most, the most expensive items, volume spikes, the most traded items and anything new on the GE. A new report comes out every Monday for the week before.'],
    ['Where do the prices come from?', 'From the OSRS Wiki\'s real-time prices, which record Grand Exchange trades made by players using RuneLite. Each week runs Monday to Sunday UTC, and an item\'s weekly price is the median of its daily average prices.'],
    ['Why isn\'t an item that crashed on the list?', 'Only items that traded steadily in both weeks are ranked, so rarely traded items with one or two odd sales are left out. Check the item\'s own page for its full price chart.'],
    ['Do the notes explain why an item moved?', 'The automatic notes describe what happened: which day the move came, how unusual the new price is and how volume changed. Where we know the reason, such as a game update, it is written in by hand.']
];

function hubPage(reports) {
    const canonical = `${SITE}/market-report/`;
    const latest = reports[0];
    const latestStart = latest ? fromIso(latest.week) : null;
    const byMonth = new Map();
    for (const r of reports) {
        const key = monthYear(fromIso(r.week));
        if (!byMonth.has(key)) byMonth.set(key, []);
        byMonth.get(key).push(r);
    }
    const headline = r => [r.risers[0] && `${r.risers[0].name} ${pct(r.risers[0].change)}`, r.fallers[0] && `${r.fallers[0].name} ${pct(r.fallers[0].change)}`].filter(Boolean).join(', ');

    const latestCard = latest ? `
            <section class="card report-section" aria-labelledby="latest">
                <h2 id="latest" class="report-h2">Latest: <a href="/market-report/${latest.week}" class="text-accent hover:underline">${escapeHtml(weekRange(latestStart))}</a></h2>
                <p>${escapeHtml(summary(latest))}</p>
                <div class="report-split">
                    <div>
                        <h3 class="report-h3">Top risers</h3>
                        <ul class="report-mini">
${latest.risers.slice(0, 5).map(r => `                            <li>${itemIcon(r)}${itemLink(r)} <span class="text-profit">${pct(r.change)}</span></li>`).join('\n')}
                        </ul>
                    </div>
                    <div>
                        <h3 class="report-h3">Top fallers</h3>
                        <ul class="report-mini">
${latest.fallers.slice(0, 5).map(r => `                            <li>${itemIcon(r)}${itemLink(r)} <span class="text-loss">${pct(r.change)}</span></li>`).join('\n')}
                        </ul>
                    </div>
                </div>
                <p class="mt-3"><a href="/market-report/${latest.week}" class="link">Read the full report</a></p>
            </section>` : `
            <section class="card report-section">
                <p>The first report is on its way.</p>
            </section>`;

    const archive = reports.length ? `
            <section class="card report-section" aria-labelledby="archive">
                <h2 id="archive" class="report-h2">Every weekly report</h2>
${[...byMonth.entries()].map(([month, list]) => `                <h3 class="report-h3">${escapeHtml(month)}</h3>
                <ul class="report-archive">
${list.map(r => `                    <li><a href="/market-report/${r.week}" class="text-accent hover:underline">${escapeHtml(weekRange(fromIso(r.week)))}</a> <span class="text-muted">${escapeHtml(headline(r))}</span></li>`).join('\n')}
                </ul>`).join('\n')}
            </section>` : '';

    const body = `
        <div class="mb-6">
            <h1 class="page-title">OSRS Grand Exchange market reports</h1>
            <p class="page-lead">Every Monday: the week's biggest price risers and fallers on the Grand Exchange, big-ticket items, volume spikes and new items, worked out from real trade data.</p>
        </div>

        <main>
${latestCard}
${archive}
            <section class="card report-section" aria-labelledby="faq">
                <h2 id="faq" class="report-h2">Questions</h2>
                <div class="report-method">
${FAQ.map(([q, a]) => `                    <h3 class="report-h3">${escapeHtml(q)}</h3>
                    <p>${escapeHtml(a)}</p>`).join('\n')}
                </div>
            </section>
        </main>
`;

    const schema = [
        {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: 'OSRS Grand Exchange market reports',
            url: canonical,
            hasPart: reports.slice(0, 50).map(r => ({ '@type': 'Article', headline: reportTitle(r), url: `${SITE}/market-report/${r.week}`, datePublished: isoDate(fromIso(r.week) + 7 * DAY) }))
        },
        {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
        }
    ];

    return page({
        title: 'OSRS GE Market Report: Weekly Price Risers & Fallers | osrs.lol',
        description: 'A weekly OSRS Grand Exchange market report: the biggest price risers and fallers, big-ticket items, volume spikes and new items, with every past week.',
        canonical,
        breadcrumb: [{ name: 'Market reports', url: canonical }],
        body,
        schema
    });
}

// ---------- Sitemap ----------

// Keeps sitemap.xml's market report entries in step, so a new report can be submitted to IndexNow
// straight away (build.js writes the same entries when it rebuilds the sitemap every day)
function updateSitemap(weeks) {
    const file = path.join(__dirname, 'sitemap.xml');
    if (!fs.existsSync(file)) return;
    let xml = fs.readFileSync(file, 'utf8');
    xml = xml.replace(/    <url>\s*<loc>https:\/\/osrs\.lol\/market-report\/[^<]*<\/loc>[\s\S]*?<\/url>\n/g, '');
    const today = new Date().toISOString().slice(0, 10);
    const entries = [`    <url>
        <loc>${SITE}/market-report/</loc>
        <lastmod>${today}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>0.8</priority>
    </url>
`, ...weeks.map(w => `    <url>
        <loc>${SITE}/market-report/${w}</loc>
        <lastmod>${isoDate(fromIso(w) + 7 * DAY)}</lastmod>
        <changefreq>yearly</changefreq>
        <priority>0.6</priority>
    </url>
`)].join('');
    const anchor = xml.search(/    <url>\s*<loc>https:\/\/osrs\.lol\/items\/[^<]/);
    xml = anchor >= 0 ? xml.slice(0, anchor) + entries + xml.slice(anchor) : xml.replace('</urlset>', `${entries}</urlset>`);
    fs.writeFileSync(file, xml, 'utf8');
}

// ---------- Main ----------

// The Monday that starts the most recent complete week (UTC)
function lastCompleteWeek() {
    const now = Math.floor(Date.now() / 1000);
    const today = now - (now % DAY);
    const dow = (toDate(today).getUTCDay() + 6) % 7; // Monday = 0
    return today - dow * DAY - 7 * DAY;
}

async function main() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(OUT_DIR, { recursive: true });

    if (!RENDER_ONLY) {
        const wanted = [];
        if (FORCE_WEEK) {
            const t = fromIso(FORCE_WEEK);
            if (!Number.isFinite(t) || toDate(t).getUTCDay() !== 1) throw new Error(`--week must be a Monday (YYYY-MM-DD), got ${FORCE_WEEK}`);
            wanted.push(t);
        } else {
            const last = lastCompleteWeek();
            for (let i = WEEKS - 1; i >= 0; i--) {
                const t = last - i * 7 * DAY;
                if (!fs.existsSync(path.join(DATA_DIR, `${isoDate(t)}.json`))) wanted.push(t);
            }
        }
        for (const t of wanted) {
            const report = await buildWeek(t);
            fs.writeFileSync(path.join(DATA_DIR, `${report.week}.json`), `${JSON.stringify(report)}\n`, 'utf8');
            console.log(`✅ Saved data/market-report/${report.week}.json (${report.stats.active} active items)`);
        }
        if (!wanted.length) console.log('Nothing new to fetch; re-rendering pages');
    }

    const reports = fs.readdirSync(DATA_DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse()
        .map(f => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')));
    const weeks = reports.map(r => r.week);
    // Reports whose data was deleted lose their page too
    for (const f of fs.readdirSync(OUT_DIR)) {
        if (f !== 'index.html' && f.endsWith('.html') && !weeks.includes(f.replace(/\.html$/, ''))) fs.unlinkSync(path.join(OUT_DIR, f));
    }
    reports.forEach((r, i) => {
        fs.writeFileSync(path.join(OUT_DIR, `${r.week}.html`), reportPage(r, weeks[i + 1], weeks[i - 1]), 'utf8');
    });
    fs.writeFileSync(path.join(OUT_DIR, 'index.html'), hubPage(reports), 'utf8');
    updateSitemap(weeks);
    console.log(`📰 Rendered ${reports.length} market report page(s) and /market-report/`);
}

main().catch(err => {
    console.error(`❌ Market report failed: ${err.message}`);
    process.exit(1);
});
