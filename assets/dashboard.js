// The dashboard on the homepage and every item page: search, prices, chart, budget slider and Advanced table.
// Item pages set window.PRELOAD_ITEM_NAME first, so it opens on their item. build.js updates the ?v= on each
// page when this file changes.

// DOM Element References
const itemNameInput = document.getElementById('itemName');
const suggestionsDiv = document.getElementById('suggestions');
const searchBtn = document.getElementById('search-btn');
const errorDiv = document.getElementById('error');
const loader = document.getElementById('loader');
const resultsContainer = document.getElementById('results-container');
const profitCalculator = document.getElementById('profit-calculator');
const priceInfoDiv = document.getElementById('price-info');
const additionalInfoDiv = document.getElementById('additional-info');
const itemNameTitle = document.getElementById('item-name-title');
const itemIcon = document.getElementById('item-icon');
const timeframeControls = document.getElementById('timeframe-controls');
const suggestItemBtn = document.getElementById('suggest-item-btn');
const resetZoomBtn = document.getElementById('reset-zoom-btn');
// Advanced View References
const modeToggleBtn = document.getElementById('mode-toggle-btn');
const advancedContainer = document.getElementById('advanced-container');
const advancedCategory = document.getElementById('advanced-category');
const advancedSort = document.getElementById('advanced-sort');
const advancedLimit = document.getElementById('advanced-limit');
const advancedShowAllCheckbox = document.getElementById('advanced-show-all');
const advancedTableHeader = document.getElementById('advanced-table-header');
const advancedTableBody = document.getElementById('advanced-table-body');
// Profit Calculator References
const calcQuantityInput = document.getElementById('calc-quantity');
const calcBuyPriceInput = document.getElementById('calc-buy-price');
const calcSellPriceInput = document.getElementById('calc-sell-price');
const netProfitResult = document.getElementById('net-profit-result');
const calculatorHeader = document.getElementById('calculator-header');
const calculatorBody = document.getElementById('calculator-body');
const calculatorArrow = document.getElementById('calculator-arrow');
// Help icon and modal references
const calcHelpIcon = document.getElementById('calc-help-icon');
const formulaModal = document.getElementById('formula-modal');
const confidenceModal = document.getElementById('confidence-modal');
// Budget Slider references
const budgetSlider = document.getElementById('budget-slider');
const budgetValue = document.getElementById('budget-value');

// --- API Configuration ---
// Wiki API requests from the browser must be plain GETs with no custom headers. A custom header
// (Firefox sends a User-Agent set here) makes the browser ask the Wiki for CORS permission first,
// and the Wiki refuses, so the request fails. The build (build.js) sends our User-Agent instead.

let itemMapping = [];
let priceChart = null;
let fetchController;
let priceRetryTimer;
let timeSeriesEnd = 0; // Unix time the chart ranges count back from
// The chart files are deferred scripts, which have all run (or failed) by DOMContentLoaded
const chartScriptsReady = document.readyState === 'loading'
    ? new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
    : Promise.resolve();
let currentItem = null;
let lastSuggestedItem = null;
let timeSeriesData = {}; // Store all timeframe data here
let masterFlippableItems = []; // Holds the full sorted list of items
let latestPriceData = {}; // Holds the latest price for ALL items
let allVolumesData = {}; // Trades per item on the last full day, for ALL traded items
let highRollerItems = []; // Profitable items over 250m, for the slider's last step
let flippableItems = []; // Holds the current budget-filtered list
let homeItemName = null; // The homepage's random first item, shown again when Back returns to it
let marketLoadedAt = 0; // When the suggestion list was last built from live prices
let isApiThrottled = false; // Flag to prevent API spam
let isAdvancedMode = false; // Flag to track current view mode
let advancedSortState = { column: 'profit_volume', direction: 'desc' };

// Custom budget steps for the slider
const budgetSteps = [
    100000, 200000, 300000, 400000, 500000,
    1000000,
    5000000, 10000000, 15000000, 20000000, 25000000,
    30000000, 35000000, 40000000, 45000000, 50000000,
    100000000, 250000000,
    Number.MAX_SAFE_INTEGER // High Roller Tier
];

// Suggestions only use prices that are recent and agree with the last hour's average trades, so a
// stale high price on a falling item can't make a losing flip look profitable
const MAX_PRICE_AGE_SECONDS = 2 * 60 * 60; // Both the latest buy and sell must be this recent
const MIN_NET_MARGIN_PERCENT = 0.5; // After tax, as a share of the buy price
const MIN_DAILY_VOLUME = 24; // At least one trade an hour on average
// Items over 250m trade a few times a day on thin margins (the 2% tax caps at 5m), so the rules above
// would hide all of them. They only have to make a profit after tax and trade reasonably often
const HIGH_ROLLER_MIN_PRICE = 250000000;
const HIGH_ROLLER_MAX_PRICE_AGE_SECONDS = 4 * 60 * 60;
const HIGH_ROLLER_MIN_DAILY_VOLUME = 5;
const MARKET_REFRESH_MS = 5 * 60 * 1000; // Rebuild the list before suggesting if it's older than this

// GE tax: 2% of each item's sale price, rounded down and capped at 5m per item.
const GE_TAX_RATE = 0.02;
const GE_TAX_CAP_PER_ITEM = 5000000;

const OLD_SCHOOL_BOND_ID = 13190;

// Items with no GE tax: Old school bond and the low-level tools Jagex exempted.
const taxExemptIds = new Set([
    OLD_SCHOOL_BOND_ID,
    1755, 5325, 1785, 2347, 1733, 233, 5341, 8794, 5329, 5343, 1735, 952, 5331 // Chisel, Gardening trowel, Glassblowing pipe, Hammer, Needle, Pestle and mortar, Rake, Saw, Secateurs, Seed dibber, Shears, Spade, Watering can
]);

// GE tax paid when ONE item sells for sellPrice
function geTaxPerItem(itemId, sellPrice) {
    if (!sellPrice || taxExemptIds.has(itemId)) return 0;
    return Math.min(Math.floor(sellPrice * GE_TAX_RATE), GE_TAX_CAP_PER_ITEM);
}

// **FIX**: Definitive list of Ore and Bar IDs for accurate filtering
const oreAndBarIds = new Set([
    // Ores
    436, 438, 440, 442, 453, 444, 447, 449, 451, 21347, 13358, 24227, 1436, 7936, 12011, 13361, 21622, 6971, 6973, 6975, 6977, 6979, 6981, 6983, 3211, 668,
    // Bars
    2349, 2351, 2353, 2355, 2357, 2359, 2361, 2363, 9170, 23493, 13359, 2365
]);

// --- Theme ---
// /assets/theme.js switches the theme; the chart picks up the new colours here
document.addEventListener('themechange', () => updateChartColors());

// Chart colours come from the CSS custom properties in /assets/site.css
function chartColors() {
    const style = getComputedStyle(document.documentElement);
    const get = (name) => style.getPropertyValue(name).trim();
    return {
        text: get('--text-primary'),
        secondary: get('--text-secondary'),
        grid: get('--chart-grid-color'),
        background: get('--chart-bg'),
        green: get('--accent-green'),
        red: get('--chart-red'),
        blue: get('--chart-blue'),
        light: document.documentElement.getAttribute('data-theme') === 'light'
    };
}

// "#22c55e" -> "rgba(34, 197, 94, 0.5)"
function withAlpha(hex, alpha) {
    const value = hex.replace('#', '');
    const n = parseInt(value.length === 3 ? value.split('').map(c => c + c).join('') : value, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// Fill under a price line, fading towards the bottom of the chart (dark mode keeps the original strength)
function areaFill(ctx, hex, light) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, withAlpha(hex, light ? 0.14 : 0.5));
    gradient.addColorStop(1, withAlpha(hex, 0));
    return gradient;
}

function updateChartColors() {
    if (!priceChart) return;
    const colors = chartColors();
    const ctx = priceChart.ctx;

    priceChart.options.plugins.legend.labels.color = colors.text;
    priceChart.options.plugins.title.color = colors.text;
    priceChart.options.scales.x.ticks.color = colors.secondary;
    priceChart.options.scales.y.ticks.color = colors.secondary;
    priceChart.options.scales.y1.ticks.color = colors.secondary;
    priceChart.options.scales.x.grid.color = colors.grid;
    priceChart.options.scales.y.grid.color = colors.grid;

    const [high, low, volume] = priceChart.data.datasets;
    high.borderColor = colors.green;
    high.backgroundColor = areaFill(ctx, colors.green, colors.light);
    low.borderColor = colors.red;
    low.backgroundColor = areaFill(ctx, colors.red, colors.light);
    volume.backgroundColor = withAlpha(colors.blue, 0.3);
    volume.borderColor = withAlpha(colors.blue, 0.5);

    priceChart.update();
}

// --- Core Functions ---

const PRICES_UNAVAILABLE = 'Live prices are unavailable right now. Retrying…';

// Runs a loader that returns true on success, waiting longer after each failure (5s, 10s, ... up to 60s)
async function retryUntilLoaded(load) {
    for (let delay = 5000; !(await load()); delay = Math.min(delay * 2, 60000)) {
        showError(PRICES_UNAVAILABLE);
        await new Promise(resolve => setTimeout(resolve, delay));
    }
}

async function loadItemMapping() {
    try {
        const response = await fetch('https://prices.runescape.wiki/api/v1/osrs/mapping');
        if (!response.ok) throw new Error('Network response was not ok');

        // The mapping only lists items tradeable on the main-game Grand Exchange, so use all of it
        itemMapping = await response.json();
        return true;
    } catch (error) {
        console.error('Could not load item data:', error);
        return false;
    }
}

// Updates the search bar placeholder with random items
function updatePlaceholder() {
    if (flippableItems.length < 3) {
        itemNameInput.placeholder = 'e.g. Abyssal whip, Dragon bones...';
        return;
    };

    const shuffled = [...flippableItems].sort(() => 0.5 - Math.random());
    const selectedItems = shuffled.slice(0, 3);

    if (selectedItems.length === 3) {
        const placeholderText = `e.g. ${selectedItems[0].itemInfo.name}, ${selectedItems[1].itemInfo.name}, ${selectedItems[2].itemInfo.name}`;
        itemNameInput.placeholder = placeholderText;
    }
}

// Trades per item on the last full day (UTC), as { id: count }. The Wiki's /volumes is much lower than its own
// trade data (often 10 times) and changes during the day. Yesterday's data can be missing just after midnight
// or when the visitor's clock is wrong, so fall back to the newest full day the Wiki has
async function fetchDailyTrades() {
    const dayUrl = 'https://prices.runescape.wiki/api/v1/osrs/24h';
    const yesterday = (Math.floor(Date.now() / 86400000) - 1) * 86400;
    const load = async url => {
        const res = await fetch(url);
        return res.ok ? (await res.json()).data || {} : {};
    };
    let data = await load(`${dayUrl}?timestamp=${yesterday}`).catch(() => ({}));
    if (Object.keys(data).length < 1000) data = await load(dayUrl);

    const trades = {};
    for (const [id, day] of Object.entries(data)) {
        const count = (day.highPriceVolume || 0) + (day.lowPriceVolume || 0);
        if (count) trades[id] = count;
    }
    if (Object.keys(trades).length === 0) throw new Error('No daily trade data.');
    return trades;
}

// Fetches high volume items and ranks them by a new flip score. Returns false if prices couldn't be loaded
async function loadFlippableItems() {
    suggestItemBtn.disabled = true;
    suggestItemBtn.textContent = 'Loading market…';

    try {
        const [dailyTrades, latestRes, hourRes] = await Promise.all([
            fetchDailyTrades(),
            fetch('https://prices.runescape.wiki/api/v1/osrs/latest'),
            fetch('https://prices.runescape.wiki/api/v1/osrs/1h').catch(() => null) // Optional extra check
        ]);
        if (!latestRes.ok) throw new Error('Failed to fetch market data.');

        const latestData = await latestRes.json();
        const hourData = hourRes && hourRes.ok ? (await hourRes.json().catch(() => ({}))).data || {} : {};
        latestPriceData = latestData.data;
        allVolumesData = dailyTrades;

        // Measure price age against the newest trade in the data rather than the user's clock
        const newestTrade = Math.max(0, ...Object.values(latestPriceData).map(p => Math.max(p.highTime || 0, p.lowTime || 0)));
        const now = newestTrade || Math.floor(Date.now() / 1000);

        const allTradedItems = Object.keys(allVolumesData);

        const highRollers = [];
        const scoredItems = allTradedItems.map(id => {
            const itemInfo = itemMapping.find(i => i.id == id);
            const priceInfo = latestPriceData[id];
            const dailyVolume = allVolumesData[id];

            if (!itemInfo || !priceInfo || !priceInfo.high || !priceInfo.low || !dailyVolume || priceInfo.low === 0) {
                return null;
            }

            const netProfit = (priceInfo.high - priceInfo.low) - geTaxPerItem(itemInfo.id, priceInfo.high);
            if (netProfit <= 0) return null;

            // A bond bought on the GE can't be sold again without paying to make it tradeable
            if (itemInfo.id === OLD_SCHOOL_BOND_ID) return null;

            // Skip items whose latest buy or sell is old: comparing a fresh price with a stale one
            // shows a margin that isn't really there
            if (!priceInfo.highTime || !priceInfo.lowTime) return null;
            const priceAge = now - Math.min(priceInfo.highTime, priceInfo.lowTime);

            // The last hour's average prices must show a profit after tax too
            const hour = hourData[id];
            if (hour && hour.avgHighPrice && hour.avgLowPrice &&
                (hour.avgHighPrice - hour.avgLowPrice) - geTaxPerItem(itemInfo.id, hour.avgHighPrice) <= 0) {
                return null;
            }

            // NEW FORMULA: Prioritizes total profit potential
            const flipScore = netProfit * dailyVolume;
            const scored = { itemInfo, priceInfo, flipScore };

            if (priceInfo.low > HIGH_ROLLER_MIN_PRICE &&
                priceAge <= HIGH_ROLLER_MAX_PRICE_AGE_SECONDS && dailyVolume >= HIGH_ROLLER_MIN_DAILY_VOLUME) {
                highRollers.push(scored);
            }

            if (priceAge > MAX_PRICE_AGE_SECONDS || dailyVolume < MIN_DAILY_VOLUME) return null;
            if ((netProfit / priceInfo.low) * 100 < MIN_NET_MARGIN_PERCENT) return null;

            return scored;
        }).filter(Boolean);

        scoredItems.sort((a, b) => b.flipScore - a.flipScore);

        masterFlippableItems = scoredItems;
        highRollerItems = highRollers.sort((a, b) => b.flipScore - a.flipScore);
        marketLoadedAt = Date.now();
        return true;
    } catch (error) {
        console.error("Could not load flippable items:", error);
        return false;
    } finally {
        suggestItemBtn.disabled = false;
        suggestItemBtn.textContent = 'Suggest Item';
    }
}

// Filters the master list based on the budget slider
function filterItemsByBudget() {
    const sliderIndex = parseInt(budgetSlider.value);
    const budget = budgetSteps[sliderIndex];

    if (budget === Number.MAX_SAFE_INTEGER) {
        flippableItems = highRollerItems; // High Roller: items over 250m
    } else {
        flippableItems = masterFlippableItems
            .filter(item => {
                const price = item.priceInfo.low;
                const minPrice = budget > 1000000 ? budget * 0.01 : 1; // Only show items >1% of budget if budget is >1m
                return price <= budget && price >= minPrice;
            });
    }

    if (flippableItems.length === 0 && masterFlippableItems.length > 0) {
        showError(noItemsMessage());
    } else {
        hideError();
    }
}

function noItemsMessage() {
    return budgetSteps[parseInt(budgetSlider.value)] === Number.MAX_SAFE_INTEGER
        ? 'No items over 250m make a profit after tax right now. Try a lower budget.'
        : 'No profitable items found for this budget right now. Try a different one.';
}

// Now uses the dynamic flippableItems list
function loadInitialItem() {
    const pool = flippableItems.length > 0 ? flippableItems : masterFlippableItems;
    const item = pool[Math.floor(Math.random() * pool.length)];
    if (item) {
        homeItemName = item.itemInfo.name;
        fetchAllData(item.itemInfo.name, { initialLoad: true });
    }
}

// options.initialLoad: the homepage's random first item, which shouldn't change the URL or page title
// options.fromHistory: Back/Forward already changed the URL, so don't add another history entry
// options.retry: trying the same item again after a failure, so keep what is on screen
async function fetchAllData(itemName, options = {}) {
    if (fetchController) {
        fetchController.abort();
    }
    fetchController = new AbortController();
    const { signal } = fetchController;
    clearTimeout(priceRetryTimer);

    calcQuantityInput.value = '1';
    calcBuyPriceInput.value = '';
    calcSellPriceInput.value = '';
    calculateNetProfit();

    hideError();
    resultsContainer.classList.remove('hidden'); // Ensure it starts visible
    resultsContainer.classList.add('is-loading');

    // Item pages ship with this item's daily snapshot already rendered; keep it on screen while live data loads
    const showingSnapshot = resultsContainer.dataset.prerendered === itemName;
    delete resultsContainer.dataset.prerendered;

    if (!showingSnapshot && !options.retry) {
        // Show skeleton placeholders instead of clearing (keeps height)
        itemNameTitle.innerHTML = '<span class="skeleton h-8 w-48 block"></span>';
        priceInfoDiv.innerHTML = `
            <div class="skeleton h-6 w-full mb-2"></div>
            <div class="skeleton h-6 w-3/4 mb-2"></div>
            <div class="skeleton h-6 w-1/2"></div>
        `;
        additionalInfoDiv.innerHTML = '<div class="skeleton h-24 w-full"></div>';
    }

    profitCalculator.classList.add('hidden');
    loader.classList.remove('hidden');

    const item = itemMapping.find(i => i.name.toLowerCase() === itemName.toLowerCase());
    if (!item) {
        showError('Item not found. Please select an item from the list.');
        loader.classList.add('hidden');
        resultsContainer.classList.remove('is-loading'); // Don't leave whatever is shown faded out
        return;
    }

    // Item pages keep their static title and description; the homepage only retitles when the user picks an item
    if (!window.PRELOAD_ITEM_NAME && !options.initialLoad) {
        document.title = `${item.name} - OSRS Price & Flipping | GrandFreexchange`;
        const metaDescription = document.querySelector('meta[name="description"]');
        if (metaDescription) {
            metaDescription.setAttribute('content', `Live Grand Exchange price, 24h volume, and profit margin for ${item.name}. Analyze trends and flip OSRS items for profit.`);
        }
    }

    // SMART URL MANAGEMENT
    try {
        // IMPORTANT: Slug logic must match build.js nameToSlug()
        const slug = item.name.toLowerCase().trim()
            .replace(/\+/g, '-plus')
            .replace(/[^\w\s-]/g, ' ')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-+|-+$/g, '');

        const url = new URL(window.location);

        // If we are on a static page and searching for a DIFFERENT item, navigate to its clean URL
        if (window.PRELOAD_ITEM_NAME && window.PRELOAD_ITEM_NAME !== item.name) {
            url.pathname = `/items/${slug}`;
            window.location.href = url.toString();
            return; // Stop fetching on current page
        }

        // If we are on a static page for THIS item, clear any redundant query params (but keep view state)
        if (window.PRELOAD_ITEM_NAME === item.name) {
            if (url.searchParams.has('item')) {
                url.searchParams.delete('item');
                history.replaceState({}, '', url);
            }
        } else if (!options.initialLoad && !options.fromHistory) {
            // On homepage: Update URL for sharing/SPA behavior (not for the random first item)
            const trackingSlug = `${item.id}-${item.name.replace(/ /g, '_').replace(/'/g, '')}`;
            url.searchParams.set('item', trackingSlug);
            if (url.href !== window.location.href) history.pushState({}, '', url);
        }
    } catch (e) {
        console.warn("Could not handle URL update:", e);
    }



    currentItem = item;

    const latestUrl = 'https://prices.runescape.wiki/api/v1/osrs/latest';
    const oneHourUrl = `https://prices.runescape.wiki/api/v1/osrs/timeseries?timestep=1h&id=${item.id}`;
    const sixHourUrl = `https://prices.runescape.wiki/api/v1/osrs/timeseries?timestep=6h&id=${item.id}`;

    try {
        const fetchOptions = { signal };
        const [latestRes, oneHourRes, sixHourRes] = await Promise.all([
            fetch(latestUrl, fetchOptions),
            fetch(oneHourUrl, fetchOptions),
            fetch(sixHourUrl, fetchOptions)
        ]);

        if (!latestRes.ok || !oneHourRes.ok || !sixHourRes.ok) throw new Error('Failed to fetch price data.');

        const latestData = await latestRes.json();
        const oneHourData = await oneHourRes.json();
        const sixHourData = await sixHourRes.json();

        // The API leaves out hours with no trades, so cut each range by date. Counting points instead would
        // reach back weeks on items that rarely trade. The newest trade of any item stands in for "now",
        // in case the visitor's clock is wrong
        timeSeriesEnd = Math.max(0, ...Object.values(latestData.data).map(p => Math.max(p.highTime || 0, p.lowTime || 0))) || Math.floor(Date.now() / 1000);
        const since = (data, days) => data.filter(p => p.timestamp >= timeSeriesEnd - days * 86400);
        timeSeriesData['1d'] = since(oneHourData.data, 1);
        timeSeriesData['5d'] = since(sixHourData.data, 5);
        timeSeriesData['30d'] = since(sixHourData.data, 30);

        const dailyVolume = timeSeriesData['1d'].reduce((acc, p) => acc + (p.highPriceVolume || 0) + (p.lowPriceVolume || 0), 0);

        displayItemInfo(item, latestData.data[item.id], dailyVolume);
        calculateAndDisplayTrend(timeSeriesData['1d'], dailyVolume);
    } catch (error) {
        if (error.name !== 'AbortError') {
            console.error('Could not load prices:', error);
            showError(PRICES_UNAVAILABLE);
            resultsContainer.classList.remove('is-loading'); // Item pages keep showing their snapshot
            priceRetryTimer = setTimeout(() => fetchAllData(itemName, { ...options, retry: true }), 15000);
        }
        return;
    } finally {
        // A newer request may have replaced this one; its spinner stays until it finishes
        if (fetchController.signal === signal) loader.classList.add('hidden');
    }

    // The chart files load separately from the prices, so a problem with them is reported as its own
    try {
        await chartScriptsReady;
        if (signal.aborted) return;
        updateDynamicContent(timeframeControls.querySelector('.active').dataset.timeframe);
    } catch (error) {
        console.error('Could not draw the chart:', error);
        showError("The price chart couldn't load, but the prices shown are live. Refresh the page to try again.");
    }
}

// Track recent suggestions to prevent repeating. Kept for the browser tab's session, because
// suggesting from an item page opens the suggested item's own page.
const SUGGEST_HISTORY_KEY = 'suggestHistory';
const suggestHistory = (() => {
    try {
        const saved = JSON.parse(sessionStorage.getItem(SUGGEST_HISTORY_KEY));
        return Array.isArray(saved) ? saved.slice(-10) : [];
    } catch (e) {
        return [];
    }
})();

// Now uses the dynamic flippableItems list
async function suggestItem() {
    // Prices move quickly, so rebuild the list from fresh prices if the page has been open a while
    if (Date.now() - marketLoadedAt > MARKET_REFRESH_MS) {
        await loadFlippableItems();
        filterItemsByBudget();
    }

    if (flippableItems.length === 0) {
        showError(masterFlippableItems.length === 0 ? PRICES_UNAVAILABLE.replace(' Retrying…', ' Try again in a moment.') : noItemsMessage());
        return;
    }

    // Increase the pool significantly (top 50) rather than top 20
    // This prevents repeating the same 1 or 2 items if the rest of the pool goes stale
    const topTierSize = 50;
    const suggestionPool = flippableItems.slice(0, topTierSize);

    // Filter out any items we have suggested recently (up to 10)
    let potentialSuggestions = suggestionPool.filter(item => !suggestHistory.includes(item.itemInfo.id));

    // If the filter is too aggressive and we removed everything, fall back to the full pool
    if (potentialSuggestions.length === 0) {
        potentialSuggestions = suggestionPool;
    }

    // Shuffle the suggestions
    const shuffled = [...potentialSuggestions].sort(() => 0.5 - Math.random());

    // Instantly select the first randomized item from the historically profitable pool
    let selectedItem = shuffled[0];

    if (selectedItem) {
        // Add to history and keep history strictly to the last 10 items
        suggestHistory.push(selectedItem.itemInfo.id);
        if (suggestHistory.length > 10) suggestHistory.shift();
        try {
            sessionStorage.setItem(SUGGEST_HISTORY_KEY, JSON.stringify(suggestHistory));
        } catch (e) { }

        lastSuggestedItem = selectedItem; // Remember the full item object
        itemNameInput.value = selectedItem.itemInfo.name;
        fetchAllData(selectedItem.itemInfo.name);
    }
}

function calculateNetProfit() {
    const quantity = parseInt(calcQuantityInput.value) || 0;
    const buyPrice = parseInt(calcBuyPriceInput.value) || 0;
    const sellPrice = parseInt(calcSellPriceInput.value) || 0;

    if (quantity <= 0 || buyPrice <= 0 || sellPrice <= 0 || !currentItem) {
        netProfitResult.textContent = '0 GP';
        netProfitResult.className = 'text-2xl font-bold';
        return;
    }

    const totalBuyCost = quantity * buyPrice;
    const totalSellRevenue = quantity * sellPrice;

    // Tax is charged on each item sold, so the 5m cap applies per item, not to the whole stack
    const geTax = geTaxPerItem(currentItem.id, sellPrice) * quantity;
    const netProfit = totalSellRevenue - totalBuyCost - geTax;

    netProfitResult.textContent = `${netProfit.toLocaleString()} GP`;
    netProfitResult.className = `text-2xl font-bold ${netProfit > 0 ? 'text-profit' : 'text-loss'}`;
}

// --- UI Update Functions ---
function displayItemInfo(item, prices, dailyVolume) {
    itemNameTitle.textContent = item.name;
    itemIcon.src = `https://static.runelite.net/cache/item/icon/${item.id}.png`;
    itemIcon.onerror = () => {
        itemIcon.onerror = null; // Don't retry forever if the placeholder fails too
        itemIcon.src = 'https://placehold.co/48x48/2a2725/a8a29e?text=?';
    };
    itemIcon.alt = item.name;

    if (prices && prices.high && prices.low) {
        const highPrice = prices.high;
        const lowPrice = prices.low;

        const tax = geTaxPerItem(item.id, highPrice);

        // Net margin is the raw margin minus the tax
        const netMargin = (highPrice - lowPrice) - tax;
        const netMarginPercent = lowPrice > 0 ? (netMargin / lowPrice) * 100 : 0;

        priceInfoDiv.innerHTML = `
            <p><strong>High Price:</strong> <span class="text-profit clickable-price" data-price="${highPrice}" data-target="sell">${highPrice.toLocaleString()} GP</span></p>
            <p><strong>Low Price:</strong> <span class="text-loss clickable-price" data-price="${lowPrice}" data-target="buy">${lowPrice.toLocaleString()} GP</span></p>
            <hr class="my-3 border-custom">
            <p><strong>Net Margin:</strong> <span class="text-accent">${netMargin.toLocaleString()} GP (${netMarginPercent.toFixed(2)}%)</span></p>
            <p><strong>Profit/Flip:</strong> <span class="${netMargin > 0 ? 'text-profit' : 'text-loss'} font-bold">${netMargin.toLocaleString()} GP</span></p>
        `;
    } else if (prices && (prices.high || prices.low)) {
        // Only one side has traded recently, so there is no margin to show
        priceInfoDiv.innerHTML = `
            <p><strong>High Price:</strong> ${prices.high ? `<span class="text-profit clickable-price" data-price="${prices.high}" data-target="sell">${prices.high.toLocaleString()} GP</span>` : '<span class="text-secondary">No recent trades</span>'}</p>
            <p><strong>Low Price:</strong> ${prices.low ? `<span class="text-loss clickable-price" data-price="${prices.low}" data-target="buy">${prices.low.toLocaleString()} GP</span>` : '<span class="text-secondary">No recent trades</span>'}</p>
        `;
    } else {
        priceInfoDiv.innerHTML = `<p class="text-secondary">No live price data available.</p>`;
    }

    additionalInfoDiv.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="flex items-center text-secondary">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm4 2a1 1 0 00-1 1v10a1 1 0 102 0V6a1 1 0 00-1-1zm4-2a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm4 2a1 1 0 00-1 1v10a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" /></svg>
                24h Volume
            </span>
            <span class="font-bold text-primary">${dailyVolume.toLocaleString()}</span>
        </div>
        <div class="flex items-center justify-between">
            <span class="flex items-center text-secondary">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.414-1.415L11 9.586V6z" clip-rule="evenodd" /></svg>
                Buy Limit
            </span>
            <span class="font-bold text-primary clickable-limit" data-limit="${item.limit}">${item.limit ? item.limit.toLocaleString() : 'N/A'}</span>
        </div>
        <div class="flex items-center justify-between">
            <span class="flex items-center text-secondary">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path d="M8.433 7.418c.158-.103.346-.195.574-.277a6.213 6.213 0 014.228 0c.228.082.416.174.574.277a1 1 0 01.348 1.311l-.348.347a1 1 0 01-1.414 0L11 8.414V14a1 1 0 11-2 0V8.414l-.879.879a1 1 0 01-1.414 0l-.348-.347a1 1 0 01.073-1.403z" /><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-2 0c0 .993-.241 1.929-.668 2.754l-1.524-1.525a3.998 3.998 0 00-5.656 0L6.92 12.754A7.963 7.963 0 016 10c0-4.418 3.582-8 8-8s8 3.582 8 8z" clip-rule="evenodd" /></svg>
                High Alch
            </span>
            <span class="font-bold text-primary">${item.highalch ? item.highalch.toLocaleString() + ' GP' : 'N/A'}</span>
        </div>
        <!-- Trend Analysis section will be populated by JS -->
        <div id="trend-analysis"></div>
    `;

    resultsContainer.classList.remove('is-loading');
    resultsContainer.classList.remove('hidden');
    profitCalculator.classList.remove('hidden');
}

function calculateAndDisplayTrend(dailyData, dailyVolume) {
    const trendDiv = document.getElementById('trend-analysis');
    if (!dailyData || dailyData.length < 2) {
        trendDiv.innerHTML = '';
        return;
    }

    // 1. Prepare data for linear regression (hours where only one side traded use that side's price,
    // hours with no trades are skipped, and each point keeps its hour so gaps don't distort the slope)
    const points = dailyData
        .map(p => ({ x: (p.timestamp - dailyData[0].timestamp) / 3600, y: (p.avgHighPrice && p.avgLowPrice) ? (p.avgHighPrice + p.avgLowPrice) / 2 : (p.avgHighPrice || p.avgLowPrice) }))
        .filter(p => p.y);
    const n = points.length;
    if (n < 2) {
        trendDiv.innerHTML = '';
        return;
    }

    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (const { x, y } of points) {
        sumX += x;
        sumY += y;
        sumXY += x * y;
        sumX2 += x * x;
    }

    // 2. Calculate the slope of the trend line
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const avgPrice = sumY / n;

    // The slope is now per 1-hour interval due to the optimized daily view.
    const hourlySlopeEquivalent = slope; // No need to multiply
    const relativeSlope = (hourlySlopeEquivalent / avgPrice) * 100; // Trend as a percentage change per hour (equivalent)

    // 3. Determine trend text and color with a tolerance for "Stable"
    let trendText, trendColor;
    const trendThreshold = 0.05; // 0.05% change per hour
    if (relativeSlope > trendThreshold) {
        trendText = 'Rising';
        trendColor = 'text-profit';
    } else if (relativeSlope < -trendThreshold) {
        trendText = 'Falling';
        trendColor = 'text-loss';
    } else {
        trendText = 'Stable';
        trendColor = 'text-secondary';
    }

    // 4. Determine confidence based on volume with more tiers
    let confidence;
    if (dailyVolume > 100000) {
        confidence = 'Very High';
    } else if (dailyVolume > 50000 || (currentItem && dailyVolume > currentItem.limit * 5)) {
        confidence = 'High';
    } else if (dailyVolume > 10000 || (currentItem && dailyVolume > currentItem.limit)) {
        confidence = 'Medium';
    } else {
        confidence = 'Low';
    }

    // 5. Display the results
    trendDiv.innerHTML = `
        <div class="flex items-center justify-between">
            <span class="flex items-center text-secondary">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mr-2"><line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/></svg>
                24h Trend
            </span>
            <span class="font-bold ${trendColor}">${trendText}</span>
        </div>
        <div class="flex items-center justify-between mt-3">
            <span class="flex items-center text-secondary">
                <button type="button" id="confidence-help-icon" class="icon-btn -ml-1 mr-1" aria-label="What confidence means" aria-controls="confidence-modal"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg></button>
                Confidence
            </span>
            <span class="font-bold text-primary">${confidence}</span>
        </div>
    `;
}


function updateDynamicContent(timeframe) {
    const timeseries = timeSeriesData[timeframe];
    if (!timeseries) return;
    updateChart(currentItem.name, timeseries, timeframe);
}

// step is the gap between axis ticks: labels get enough decimals to tell neighbouring
// ticks apart (1.21m, 1.22m rather than 1.2m, 1.2m), up to 3
function formatAxisLabel(value, step) {
    const units = [[1000000000, 'b'], [1000000, 'm'], [1000, 'k']];
    for (const [size, suffix] of units) {
        if (value >= size) {
            const decimals = step ? Math.min(3, Math.max(1, Math.ceil(-Math.log10(step / size)))) : 1;
            return (value / size).toFixed(decimals).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + suffix;
        }
    }
    return value.toLocaleString();
}

function tickStep(ticks) {
    return ticks.length > 1 ? Math.abs(ticks[1].value - ticks[0].value) : 0;
}

function updateChart(itemName, dataPoints, timeframe) {
    if (priceChart) priceChart.destroy();

    const colors = chartColors();
    const textColor = colors.text;
    const secondaryTextColor = colors.secondary;
    const gridColor = colors.grid;

    const ctx = document.getElementById('priceChart').getContext('2d');
    const greenGradient = areaFill(ctx, colors.green, colors.light);
    const redGradient = areaFill(ctx, colors.red, colors.light);

    const labels = dataPoints.map(p => new Date(p.timestamp * 1000));
    const highPrices = dataPoints.map(p => p.avgHighPrice);
    const lowPrices = dataPoints.map(p => p.avgLowPrice);
    const volumes = dataPoints.map(p => (p.highPriceVolume || 0) + (p.lowPriceVolume || 0));

    // The axis runs from the first point to the last, but still covers the whole range when an item
    // didn't trade near the start or end of it
    const days = { '1d': 1, '5d': 5, '30d': 30 }[timeframe];
    const stepMs = (timeframe === '1d' ? 1 : 6) * 3600000;
    const rangeEnd = timeSeriesEnd * 1000;
    const rangeStart = rangeEnd - days * 86400000;
    const firstDate = labels.length > 0 ? labels[0].getTime() : Infinity;
    const lastDate = labels.length > 0 ? labels[labels.length - 1].getTime() : -Infinity;
    const minDate = firstDate - rangeStart <= stepMs ? firstDate : rangeStart;
    const maxDate = rangeEnd - lastDate <= 2 * stepMs ? lastDate : rangeEnd;
    const rangeText = days === 1 ? '24 hours' : `${days} days`;
    const chartTitle = labels.length > 0 ? `${itemName} price history` : `${itemName}: no trades in the last ${rangeText}`;
    // Lines need two points, so mark the trades themselves when there are only a few
    const pointRadius = labels.length < 5 ? 3 : 0;

    const timeUnit = (timeframe === '1d') ? 'hour' : 'day';

    // Custom plugin to paint a darker background on the chart canvas
    const chartBgPlugin = {
        id: 'chartBackground',
        beforeDraw: (chart) => {
            const { ctx: c, chartArea } = chart;
            if (!chartArea) return;
            c.save();
            c.fillStyle = chartColors().background;
            const r = 6;
            const x = chartArea.left;
            const y = chartArea.top;
            const w = chartArea.right - chartArea.left;
            const h = chartArea.bottom - chartArea.top;
            c.beginPath();
            c.moveTo(x + r, y);
            c.lineTo(x + w - r, y);
            c.quadraticCurveTo(x + w, y, x + w, y + r);
            c.lineTo(x + w, y + h - r);
            c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            c.lineTo(x + r, y + h);
            c.quadraticCurveTo(x, y + h, x, y + h - r);
            c.lineTo(x, y + r);
            c.quadraticCurveTo(x, y, x + r, y);
            c.closePath();
            c.fill();
            c.restore();
        }
    };

    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    // Axis labels are measured when the chart is built; re-measure once the web fonts have loaded
    if (document.fonts && document.fonts.status !== 'loaded') {
        document.fonts.ready.then(() => { if (priceChart) priceChart.update('none'); });
    }
    priceChart = new Chart(ctx, {
        type: 'bar',
        plugins: [chartBgPlugin],
        data: {
            labels: labels,
            datasets: [
                {
                    type: 'line',
                    label: 'Avg High Price',
                    data: highPrices,
                    borderColor: colors.green,
                    backgroundColor: greenGradient,
                    fill: true,
                    tension: 0,
                    borderWidth: 2.5,
                    pointRadius: pointRadius,
                    pointHoverRadius: 5,
                    yAxisID: 'y',
                    order: 1,
                    spanGaps: true // Connects lines over missing data points
                },
                {
                    type: 'line',
                    label: 'Avg Low Price',
                    data: lowPrices,
                    borderColor: colors.red,
                    backgroundColor: redGradient,
                    fill: true,
                    tension: 0,
                    borderWidth: 2.5,
                    pointRadius: pointRadius,
                    pointHoverRadius: 5,
                    yAxisID: 'y',
                    order: 1,
                    spanGaps: true // Connects lines over missing data points
                },
                {
                    type: 'bar',
                    label: 'Volume',
                    data: volumes,
                    backgroundColor: withAlpha(colors.blue, 0.3),
                    borderColor: withAlpha(colors.blue, 0.5),
                    borderWidth: 1,
                    yAxisID: 'y1',
                    order: 2,
                    hidden: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            stacked: false,
            plugins: {
                legend: {
                    labels: {
                        color: textColor,
                        boxWidth: 14,
                        boxHeight: 14,
                        // Chart.js strikes through hidden series, which reads like an error.
                        // Show the hidden volume series as a faded "Show volume" toggle instead
                        generateLabels: (chart) => Chart.defaults.plugins.legend.labels.generateLabels(chart).map(label => {
                            if (!label.hidden) return label;
                            const faded = withAlpha(chartColors().secondary, 0.9);
                            return { ...label, hidden: false, text: `Show ${label.text.toLowerCase()}`, fontColor: faded, fillStyle: 'transparent', strokeStyle: faded };
                        })
                    }
                },
                title: { display: true, text: chartTitle, color: textColor, font: { size: 15, weight: '600' }, padding: { bottom: 8 } },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            let label = context.dataset.label || '';
                            if (label) label += ': ';
                            if (context.parsed.y !== null) {
                                label += context.parsed.y.toLocaleString();
                                if (context.dataset.type === 'line') label += ' GP';
                            }
                            return label;
                        }
                    }
                },
                zoom: {
                    pan: {
                        enabled: true,
                        mode: 'x',
                    },
                    zoom: {
                        wheel: { enabled: true },
                        pinch: { enabled: true },
                        mode: 'x',
                        onZoomComplete: () => resetZoomBtn.classList.remove('hidden'),
                    },
                    limits: {
                        x: { min: minDate, max: maxDate, minRange: 3600000 } // minRange of 1 hour
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    min: minDate,
                    max: maxDate,
                    offset: false,
                    time: {
                        unit: timeUnit,
                        tooltipFormat: 'MMM d, h:mm a'
                    },
                    grid: { color: gridColor },
                    ticks: { color: secondaryTextColor, maxRotation: 0, autoSkipPadding: 12 }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    beginAtZero: false,
                    grace: '10%',
                    grid: { color: gridColor },
                    ticks: {
                        color: secondaryTextColor,
                        // Narrow charts drop the " GP" suffix so the labels fit the axis width
                        callback: function (value, index, ticks) { return formatAxisLabel(value, tickStep(ticks)) + (this.chart.width < 360 ? '' : ' GP'); }
                    }
                },
                y1: {
                    type: 'linear',
                    display: 'auto', // only while the volume bars are shown
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    ticks: {
                        color: secondaryTextColor,
                        callback: function (value, index, ticks) { return formatAxisLabel(value, tickStep(ticks)); }
                    }
                },
            }
        }
    });
}

function showError(message) {
    errorDiv.textContent = message;
    errorDiv.classList.remove('hidden');
}

function hideError() {
    errorDiv.classList.add('hidden');
}

// --- Advanced View Functions ---
function setAdvancedMode(on) {
    isAdvancedMode = on;
    modeToggleBtn.textContent = on ? 'Simple' : 'Advanced';
    advancedContainer.classList.toggle('hidden', !on);
    if (on) populateAdvancedTable();
}

function scrollToElement(element) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
}

function toggleViewMode() {
    setAdvancedMode(!isAdvancedMode);
    if (isAdvancedMode) scrollToElement(advancedContainer); // The table opens below the chart, often off screen

    const url = new URL(window.location);
    if (isAdvancedMode) url.searchParams.set('view', 'advanced');
    else url.searchParams.delete('view');
    try {
        history.pushState({}, '', url);
    } catch (e) {
        console.warn("Could not update URL:", e);
    }
}

const categoryKeywords = {
    armour: [' helm', ' body', ' legs', ' skirt', ' shield', ' boots', ' gloves', ' vambraces', ' coif', ' chaps', ' platebody', ' platelegs', ' plateskirt', ' full helm', ' kiteshield', ' dragonfire ward', ' defender'],
    weapons: ['scimitar', 'longsword', 'dagger', 'warhammer', 'battleaxe', 'mace', '2h sword', 'halberd', ' cbow', ' xbow', ' bow', ' staff', ' spear', ' whip', ' abyssal bludgeon', ' godsword', ' tentacle'],
    food: ['shark', 'manta ray', 'anglerfish', 'karambwan', 'sea turtle'],
    herbs: ['ranarr weed', 'toadflax', 'irit leaf', 'avantoe', 'kwuarm', 'snapdragon', 'cadantine', 'lantadyme', 'dwarf weed', 'torstol'],
    logs: [' logs'],
    potions: ['potion(', ' antifire(', ' super', ' restore(', ' ranging(', 'antidote++'],
    runes: [' rune'],
    seeds: [' seed']
};

function filterByCategory(items, category) {
    if (category === 'all') return items;

    // Handle ores and bars by ID for 100% accuracy
    if (category === 'ores') {
        return items.filter(item => oreAndBarIds.has(item.itemInfo.id));
    }

    const keywords = categoryKeywords[category] || [];

    return items.filter(item => {
        const name = item.itemInfo.name.toLowerCase();

        // Special handling for herbs to exclude seeds
        if (category === 'herbs' && name.includes('seed')) {
            return false;
        }

        // Lures, supply crates and raw fish aren't food, and crystal seeds aren't planted
        if (category === 'food' && /\blure\b|\bcrate\b|^raw /.test(name)) return false;
        if (category === 'seeds' && name.includes('crystal')) return false;

        // Match runes and logs on the last word, so rune armour sets are left out and plain "Logs" is kept
        if (category === 'runes') return name.endsWith(' rune');
        if (category === 'logs') return name === 'logs' || name.endsWith(' logs');

        return keywords.some(keyword => name.includes(keyword));
    });
}

function populateAdvancedTable() {
    const showAll = advancedShowAllCheckbox.checked;

    if (Object.keys(latestPriceData).length === 0) {
        advancedTableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-secondary">Loading market data... Please wait.</td></tr>';
        return;
    }

    if (!showAll && masterFlippableItems.length === 0) {
        advancedTableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-secondary">No profitable items found right now. Tick "Show All Items" to see the rest.</td></tr>';
        return;
    }

    const category = advancedCategory.value;
    const limit = parseInt(advancedLimit.value);

    let sourceItems;
    if (showAll) {
        // Use the complete item map, enriched with the latest price data
        sourceItems = itemMapping.map(item => {
            const priceInfo = latestPriceData[item.id];
            return {
                itemInfo: item,
                priceInfo: priceInfo || { high: 0, low: 0 },
                flipScore: 0
            };
        });
    } else {
        // Use the pre-filtered list of profitable items
        sourceItems = masterFlippableItems;
    }

    // 1. Filter by category first
    let filteredItems = filterByCategory(sourceItems, category);

    // 2. Sort the filtered items
    const getProfit = item => {
        if (!item.priceInfo || !item.priceInfo.high || !item.priceInfo.low) return -Infinity;
        return (item.priceInfo.high - item.priceInfo.low) - geTaxPerItem(item.itemInfo.id, item.priceInfo.high);
    };

    const getVolume = item => allVolumesData[item.itemInfo.id] || 0;

    // Worked out here rather than read from flipScore, which only the profitable items have
    const getProfitVolume = item => {
        const profit = getProfit(item);
        return isFinite(profit) ? profit * getVolume(item) : -Infinity;
    };

    const getMargin = item => {
        if (!item.priceInfo || !item.priceInfo.low) return -Infinity;
        const netMargin = getProfit(item);
        return item.priceInfo.low > 0 ? (netMargin / item.priceInfo.low) * 100 : 0;
    };

    filteredItems.sort((a, b) => {
        let valA, valB;
        switch (advancedSortState.column) {
            case 'profit_volume': valA = getProfitVolume(a); valB = getProfitVolume(b); break;
            case 'profit': valA = getProfit(a); valB = getProfit(b); break;
            case 'volume':
                valA = getVolume(a);
                valB = getVolume(b);
                break;
            case 'margin': valA = getMargin(a); valB = getMargin(b); break;
            case 'low': valA = a.priceInfo.low || 0; valB = b.priceInfo.low || 0; break;
            case 'high': valA = a.priceInfo.high || 0; valB = b.priceInfo.high || 0; break;
            case 'limit': valA = a.itemInfo.limit || 0; valB = b.itemInfo.limit || 0; break;
            default: return 0;
        }

        if (valA === valB) return 0; // Items without a price are both -Infinity, which can't be subtracted
        return advancedSortState.direction === 'desc' ? valB - valA : valA - valB;
    });

    // Apply margin-specific filters when sorting by margin to prevent junk outliers
    if (advancedSortState.column === 'margin') {
        const MAX_MARGIN_PERCENT = 15; // Only show realistic flips (max 15%)
        const MIN_VOLUME_THRESHOLD = 50; // Require minimum volume for tradeable items

        filteredItems = filteredItems.filter(item => {
            const margin = getMargin(item);
            const volume = getVolume(item);
            // Filter out high-margin low-volume junk and excessive margins
            return margin <= MAX_MARGIN_PERCENT && volume >= MIN_VOLUME_THRESHOLD;
        });
    }

    // 3. Limit results
    const finalItems = filteredItems.slice(0, limit);

    // 4. Populate table
    advancedTableBody.innerHTML = '';
    if (finalItems.length === 0) {
        advancedTableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-secondary">No items found for the selected category.</td></tr>';
    } else {
        finalItems.forEach(item => {
            const profit = getProfit(item);
            const netMarginPercent = getMargin(item);
            const volume = getVolume(item);
            const row = document.createElement('tr');
            row.tabIndex = 0;
            row.innerHTML = `
                <td class="py-3 px-2">
                    <div class="flex items-center">
                        <img src="https://static.runelite.net/cache/item/icon/${item.itemInfo.id}.png"
                             class="w-6 h-6 mr-2" alt="" loading="lazy"
                             onerror="this.style.display='none'">
                        <span class="text-primary font-medium">${item.itemInfo.name}</span>
                    </div>
                </td>
                <td class="text-right py-3 px-2 col-low">${item.priceInfo.low ? item.priceInfo.low.toLocaleString() : 'N/A'}</td>
                <td class="text-right py-3 px-2 col-high">${item.priceInfo.high ? item.priceInfo.high.toLocaleString() : 'N/A'}</td>
                <td class="text-right py-3 px-2 col-margin">${isFinite(netMarginPercent) ? netMarginPercent.toFixed(2) + '%' : 'N/A'}</td>
                <td class="text-right py-3 px-2 ${profit > 0 ? 'col-profit' : 'col-loss'}">${isFinite(profit) ? profit.toLocaleString() : 'N/A'}</td>
                <td class="text-right py-3 px-2 col-volume">${typeof volume === 'number' ? volume.toLocaleString() : 'N/A'}</td>
                <td class="text-right py-3 px-2 text-secondary">${item.itemInfo.limit ? item.itemInfo.limit.toLocaleString() : 'N/A'}</td>
            `;
            row.addEventListener('click', () => {
                itemNameInput.value = item.itemInfo.name;
                // Keep advanced mode active if it's already active
                resultsContainer.classList.remove('hidden');
                throttleApiCall(() => {
                    // The chart is above the table. Scroll before loading, while the spinner isn't pushing it down
                    scrollToElement(resultsContainer);
                    fetchAllData(item.itemInfo.name);
                });
            });
            row.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    row.click();
                }
            });
            advancedTableBody.appendChild(row);
        });
    }

    // 5. Update header sort indicators
    advancedTableHeader.querySelectorAll('th[data-sort]').forEach(th => {
        // Clear existing icons
        const existingIcon = th.querySelector('.sort-icon');
        if (existingIcon) existingIcon.remove();
        th.removeAttribute('aria-sort');

        if (th.dataset.sort === advancedSortState.column) {
            const icon = document.createElement('span');
            icon.className = 'sort-icon';
            icon.innerHTML = advancedSortState.direction === 'desc' ? '&#9660;' : '&#9650;'; // ▼ or ▲
            icon.setAttribute('aria-hidden', 'true');
            th.appendChild(icon);
            th.setAttribute('aria-sort', advancedSortState.direction === 'desc' ? 'descending' : 'ascending');
        }
    });
}

// --- Event Listeners ---

// Items whose name contains the query: exact name first, then names starting with it,
// then names with a word starting with it, shortest names first within each group
function findItemsByName(query) {
    const q = query.toLowerCase().trim();
    const rank = (name) => name === q ? 0 : name.startsWith(q) ? 1 : name.includes(' ' + q) ? 2 : 3;
    return itemMapping
        .filter(item => item.name.toLowerCase().includes(q) && !item.name.includes('(item)'))
        .map(item => ({ item, rank: rank(item.name.toLowerCase()) }))
        .sort((a, b) => a.rank - b.rank || a.item.name.length - b.item.name.length || a.item.name.localeCompare(b.item.name))
        .map(match => match.item);
}

// Runs inside throttleApiCall (Enter key / search button), so it loads the item directly
function handleSearch() {
    const query = itemNameInput.value.toLowerCase();
    if (query.length < 2) return;
    const filteredItems = findItemsByName(query);
    if (filteredItems.length > 0) {
        const bestMatch = filteredItems[0];
        itemNameInput.value = bestMatch.name;
        suggestionsDiv.classList.add('hidden');
        fetchAllData(bestMatch.name);
    } else {
        suggestionsDiv.classList.add('hidden');
        showError(itemMapping.length === 0 ? PRICES_UNAVAILABLE : `No item called "${itemNameInput.value.trim()}". Check the spelling or try part of the name.`);
    }
}

function throttleApiCall(callback) {
    if (isApiThrottled) return;
    isApiThrottled = true;
    searchBtn.disabled = true; suggestItemBtn.disabled = true;
    callback();
    setTimeout(() => {
        isApiThrottled = false;
        searchBtn.disabled = false; suggestItemBtn.disabled = false;
        suggestItemBtn.textContent = 'Suggest Item';
    }, 500);
}

itemNameInput.addEventListener('input', () => {
    const query = itemNameInput.value.toLowerCase();
    if (query.length < 2) {
        suggestionsDiv.classList.add('hidden');
        return;
    }
    const filteredItems = findItemsByName(query).slice(0, 50);
    suggestionsDiv.innerHTML = '';
    if (filteredItems.length > 0) {
        filteredItems.forEach(item => {
            const div = document.createElement('button');
            div.type = 'button';
            div.className = 'suggestion';
            div.innerHTML = `<img src="https://static.runelite.net/cache/item/icon/${item.id}.png" class="w-6 h-6 mr-3" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
                             <span>${item.name}</span>`;
            div.addEventListener('click', () => {
                itemNameInput.value = item.name;
                suggestionsDiv.classList.add('hidden');
                throttleApiCall(() => fetchAllData(item.name));
            });
            suggestionsDiv.appendChild(div);
        });
        suggestionsDiv.classList.remove('hidden');
    } else {
        suggestionsDiv.classList.add('hidden');
    }
});

itemNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        throttleApiCall(handleSearch);
    }
});

searchBtn.addEventListener('click', () => throttleApiCall(handleSearch));
suggestItemBtn.addEventListener('click', () => throttleApiCall(suggestItem));

// --- Advanced View Event Listeners ---
modeToggleBtn.addEventListener('click', toggleViewMode);
advancedLimit.addEventListener('change', populateAdvancedTable);
advancedCategory.addEventListener('change', populateAdvancedTable);
advancedShowAllCheckbox.addEventListener('change', populateAdvancedTable);

advancedSort.addEventListener('change', () => {
    const column = advancedSort.value;
    advancedSortState.column = column;
    // Set default direction based on selection. 'low' is ascending, others descending.
    advancedSortState.direction = (column === 'low') ? 'asc' : 'desc';
    populateAdvancedTable();
});

advancedTableHeader.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('th[data-sort]')) {
        e.preventDefault();
        e.target.closest('th').click();
    }
});

advancedTableHeader.addEventListener('click', (e) => {
    const header = e.target.closest('th');
    if (!header || !header.dataset.sort || header.dataset.sort === 'name') return; // Ignore clicks on non-sortable headers

    const column = header.dataset.sort;
    if (advancedSortState.column === column) {
        advancedSortState.direction = advancedSortState.direction === 'desc' ? 'asc' : 'desc';
    } else {
        advancedSortState.column = column;
        advancedSortState.direction = 'desc';
    }
    populateAdvancedTable();
});

timeframeControls.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON') {
        const selectedTimeframe = e.target.dataset.timeframe;
        if (!currentItem || e.target.classList.contains('active')) return;
        const previous = timeframeControls.querySelector('.active');
        previous.classList.remove('active');
        previous.setAttribute('aria-pressed', 'false');
        e.target.classList.add('active');
        e.target.setAttribute('aria-pressed', 'true');
        updateDynamicContent(selectedTimeframe);
    }
});

document.addEventListener('click', (e) => {
    if (!itemNameInput.contains(e.target) && !suggestionsDiv.contains(e.target)) {
        suggestionsDiv.classList.add('hidden');
    }
    if (!formulaModal.classList.contains('hidden') && !formulaModal.contains(e.target) && !calcHelpIcon.contains(e.target)) {
        formulaModal.classList.add('hidden');
        calcHelpIcon.setAttribute('aria-expanded', 'false');
    }
    if (!confidenceModal.classList.contains('hidden') && !confidenceModal.contains(e.target) && !e.target.closest('#confidence-help-icon')) {
        confidenceModal.classList.add('hidden');
    }
});

resetZoomBtn.addEventListener('click', () => {
    if (priceChart) {
        priceChart.resetZoom();
        resetZoomBtn.classList.add('hidden');
    }
});

[calcQuantityInput, calcBuyPriceInput, calcSellPriceInput].forEach(input => {
    input.addEventListener('input', calculateNetProfit);
});

function setCalculatorOpen(open) {
    calculatorBody.classList.toggle('collapsed', !open);
    calculatorHeader.setAttribute('aria-expanded', String(open));
}

calculatorHeader.addEventListener('click', () => {
    setCalculatorOpen(calculatorBody.classList.contains('collapsed'));
});

calcHelpIcon.addEventListener('click', (e) => {
    e.stopPropagation();
    formulaModal.classList.toggle('hidden');
    calcHelpIcon.setAttribute('aria-expanded', String(!formulaModal.classList.contains('hidden')));
});

additionalInfoDiv.addEventListener('click', (e) => {
    const helpIcon = e.target.closest('#confidence-help-icon');
    if (helpIcon) {
        e.stopPropagation();
        confidenceModal.classList.toggle('hidden');
    }

    const limitEl = e.target.closest('.clickable-limit');
    if (limitEl && limitEl.dataset.limit) {
        calcQuantityInput.value = limitEl.dataset.limit;
        calculateNetProfit();
        setCalculatorOpen(true);
        calcQuantityInput.focus();
    }
});

priceInfoDiv.addEventListener('click', (e) => {
    const priceEl = e.target.closest('.clickable-price');
    if (priceEl && priceEl.dataset.price) {
        const targetInput = priceEl.dataset.target === 'buy' ? calcBuyPriceInput : calcSellPriceInput;
        targetInput.value = priceEl.dataset.price;
        calculateNetProfit();
        setCalculatorOpen(true);
        targetInput.focus();
    }
});

// The budget is remembered for the browser tab's session, so suggesting from an item page (which
// opens the suggested item's own page) or going Back keeps the user's choice
const BUDGET_STORAGE_KEY = 'budgetIndex';
const DEFAULT_BUDGET_INDEX = 7; // 10m

function getSavedBudgetIndex() {
    try {
        const saved = parseInt(sessionStorage.getItem(BUDGET_STORAGE_KEY), 10);
        if (saved >= 0 && saved < budgetSteps.length) return saved;
    } catch (e) { }
    return DEFAULT_BUDGET_INDEX;
}

// Syncs the budget label and the suggestion pool with the slider, and remembers the choice
function applyBudget() {
    const index = parseInt(budgetSlider.value);
    const value = budgetSteps[index];

    try {
        sessionStorage.setItem(BUDGET_STORAGE_KEY, String(index));
    } catch (e) { }

    if (value === Number.MAX_SAFE_INTEGER) {
        budgetValue.innerHTML = `<span class="text-accent">High roller</span> (no limit)`;
    } else {
        budgetValue.style.color = ''; // Reset color
        let number = '';
        let unit = '';
        if (value >= 1000000000) {
            number = (value / 1000000000).toFixed(1).replace(/\.0$/, '');
            unit = 'b';
        } else if (value >= 1000000) {
            number = (value / 1000000).toFixed(1).replace(/\.0$/, '');
            unit = 'm';
        } else {
            number = (value / 1000).toFixed(0);
            unit = 'k';
        }

        // 10m and up shows the number green, like the game's green cash stack; the unit stays white
        if (value >= 10000000) {
            budgetValue.innerHTML = `<span class="text-profit">${number}</span>${unit} <span class="text-accent">GP</span>`;
        } else {
            budgetValue.innerHTML = `${number}${unit} <span class="text-accent">GP</span>`;
        }
    }
    filterItemsByBudget();
    updatePlaceholder();
}

budgetSlider.addEventListener('input', () => {
    itemNameInput.value = ''; // Clear search bar on slider change
    applyBudget();
});

// --- Initial Load ---

async function onAppReady() {
    const urlParams = new URLSearchParams(window.location.search);
    const slugFromUrl = urlParams.get('item');
    const viewFromUrl = urlParams.get('view');

    if (viewFromUrl === 'advanced') {
        const categoryFromUrl = urlParams.get('category');
        if (categoryFromUrl) {
            const advancedCategory = document.getElementById('advanced-category');
            if (advancedCategory) advancedCategory.value = categoryFromUrl;
        }
        setAdvancedMode(true);
    }

    // Priority: 1. Preloaded Item (for SEO pages) 2. URL slug
    const itemName = window.PRELOAD_ITEM_NAME || (slugFromUrl ? null : null); // Placeholder for logic

    if (window.PRELOAD_ITEM_NAME) {
        itemNameInput.value = window.PRELOAD_ITEM_NAME;
        await fetchAllData(window.PRELOAD_ITEM_NAME);
        return;
    }

    if (slugFromUrl) {
        const itemId = slugFromUrl.split('-')[0];
        const item = itemMapping.find(i => i.id == itemId);

        if (item) {
            itemNameInput.value = item.name;
            await fetchAllData(item.name);
        } else {
            console.error("Item ID from URL not found, loading a random item.");
            loadInitialItem();
        }
    } else {
        loadInitialItem();
    }
}

async function initialize() {
    // Restore the budget chosen earlier in this tab (10m on a new visit). pageshow re-applies it after
    // browser form restoration and when Back/Forward brings the page out of the cache
    budgetSlider.value = getSavedBudgetIndex();
    applyBudget();
    window.addEventListener('pageshow', function () {
        const savedIndex = getSavedBudgetIndex();
        if (parseInt(budgetSlider.value) === savedIndex) return;
        budgetSlider.value = savedIndex;
        applyBudget();
    });

    await retryUntilLoaded(loadItemMapping);

    const marketLoaded = await loadFlippableItems(); // Needs the mapping
    filterItemsByBudget();
    updatePlaceholder();

    onAppReady();

    if (!marketLoaded) {
        // An item can still load without the market list; the homepage's first item can't
        await retryUntilLoaded(loadFlippableItems);
        filterItemsByBudget();
        updatePlaceholder();
        if (isAdvancedMode) populateAdvancedTable();
        if (!currentItem) loadInitialItem();
    }
}

// Back and Forward: show the item and view that belong to the address. The homepage without an item goes
// back to the item it first opened with
const homeTitle = document.title;
window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const wantsAdvanced = params.get('view') === 'advanced';
    if (wantsAdvanced !== isAdvancedMode) setAdvancedMode(wantsAdvanced);
    if (window.PRELOAD_ITEM_NAME) return; // Item pages only ever show their own item

    const itemId = (params.get('item') || '').split('-')[0];
    const item = itemId && itemMapping.find(i => i.id == itemId);
    const name = item ? item.name : homeItemName;
    if (!item) document.title = homeTitle;
    itemNameInput.value = item ? item.name : '';
    if (name && (!currentItem || currentItem.name !== name)) {
        fetchAllData(name, item ? { fromHistory: true } : { initialLoad: true });
    }
});

initialize();
