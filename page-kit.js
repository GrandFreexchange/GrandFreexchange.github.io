/* Shared by the daily-built player tools: the dry calculator (build-dry.js), cost to 99 pages
   (build-cost-to-99.js), gear setups (build-gear.js), item comparisons (build-compare.js) and the
   update price watch (build-price-watch.js). The page shell and text helpers come from
   build-boss-loot.js, so every section keeps the dashboard's header, footer and look.
   All of them use assets/tools.css and assets/tools.js: bump TOOLS_ASSET_VERSION after changing either. */

const fs = require('fs');
const path = require('path');
const boss = require('./build-boss-loot.js');

const TOOLS_ASSET_VERSION = 1;
const { SITE, escapeHtml, nameToSlug } = boss;

const icon = id => `https://static.runelite.net/cache/item/icon/${id}.png`;

// Items and prices from the day's snapshot. Names are looked up exactly, so a typo or an item the
// GE dropped fails the build of that section (and leaves yesterday's pages up) instead of
// publishing a wrong price.
function market(mapping, latest) {
    const byName = new Map(mapping.map(item => [item.name.toLowerCase(), item]));
    const byId = new Map(mapping.map(item => [item.id, item]));
    const item = key => {
        const found = typeof key === 'number' ? byId.get(key) : byName.get(key.toLowerCase());
        if (!found) throw new Error(`No GE item "${key}"`);
        return found;
    };
    const price = id => latest[id] || {};
    return {
        item,
        has: key => typeof key === 'number' ? byId.has(key) : byName.has(key.toLowerCase()),
        // Instant-buy price, and what an instant sell leaves after the GE tax
        buy: id => price(id).high || price(id).low || 0,
        sell: id => price(id).low || price(id).high || 0,
        sellNet: id => {
            const sell = price(id).low || price(id).high || 0;
            return sell - boss.geTaxPerItem(id, sell);
        }
    };
}

function toolShell() {
    const template = fs.readFileSync(path.join(__dirname, 'dev.html'), 'utf8');
    const page = boss.makeShell(template, {
        styles: [...boss.BOSS_ASSETS.styles, `tools.css?v=${TOOLS_ASSET_VERSION}`],
        script: `tools.js?v=${TOOLS_ASSET_VERSION}`,
        dataId: 'tool-data'
    });
    return options => {
        // Google cuts descriptions off around 160 characters
        if (options.description.length > 160) throw new Error(`Description too long (${options.description.length}) for ${options.canonical}`);
        return page(options);
    };
}

// Write a section's folder and remove pages that are no longer built
function writeSection(folder, pages) {
    const dir = path.join(__dirname, folder);
    fs.mkdirSync(dir, { recursive: true });
    for (const file of fs.readdirSync(dir)) {
        if (file.endsWith('.html') && !(file in pages)) fs.unlinkSync(path.join(dir, file));
    }
    for (const [file, html] of Object.entries(pages)) fs.writeFileSync(path.join(dir, file), html);
}

const itemLink = (item, text) => `<a href="/items/${nameToSlug(item.name)}">${escapeHtml(text || item.name)}</a>`;
const itemImg = id => `<img src="${icon(id)}" alt="" width="27" height="24" loading="lazy">`;

// Names are plain text here; answers may hold links, so they are written as HTML and stripped for the schema
const stripTags = html => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, '\'').replace(/&quot;/g, '"');
const faqHtml = faq => faq.map(([q, a]) => `            <h3>${escapeHtml(q)}</h3>
            <p>${a}</p>`).join('\n');
const faqSchema = faq => ({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: stripTags(a) } }))
});
const articleSchema = ({ headline, description, url, image, published, modified }) => ({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline, description, url, image,
    datePublished: published,
    dateModified: modified,
    author: { '@type': 'Organization', name: 'osrs.lol', url: `${SITE}/` },
    publisher: { '@type': 'Organization', name: 'osrs.lol', url: `${SITE}/` },
    about: { '@type': 'VideoGame', name: 'Old School RuneScape' }
});
const listSchema = (name, entries) => ({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    itemListElement: entries.map(([label, url], i) => ({ '@type': 'ListItem', position: i + 1, name: label, url }))
});

const priceStatus = updated => `<p class="table-note" data-price-status>Prices from the daily snapshot on ${updated}.</p>`;

// For running one section by hand: `node build-x.js`
async function runAlone(build) {
    try {
        const [mapping, latest] = await Promise.all([
            boss.fetchJSON(`${boss.PRICES}/mapping`),
            boss.fetchJSON(`${boss.PRICES}/latest`).then(json => json.data)
        ]);
        await build(mapping, latest, {});
    } catch (err) {
        console.error(`❌ ${err.message}`);
        process.exit(1);
    }
}

module.exports = {
    ...boss,
    icon, market, toolShell, writeSection, itemLink, itemImg,
    faqHtml, faqSchema, articleSchema, listSchema, priceStatus, runAlone
};
