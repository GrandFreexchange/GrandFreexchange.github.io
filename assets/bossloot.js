/* Boss loot pages (/bosses/): recalculates loot values from live Wiki prices and the kills per hour
   box. The page carries today's snapshot (#boss-data) built by build-boss-loot.js, so it works
   without this script; this only refreshes the numbers. */
(function () {
    'use strict';

    var GE_TAX_EXEMPT = [13190, 1755, 5325, 1785, 2347, 1733, 233, 5341, 8794, 5329, 5343, 1735, 952, 5331];
    var NATURE_RUNE = 561;
    var dataEl = document.getElementById('boss-data');
    if (!dataEl) return;
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (err) { return; }

    function tax(id, price) {
        if (!price || GE_TAX_EXEMPT.indexOf(id) !== -1) return 0;
        return Math.min(Math.floor(price * 0.02), 5000000);
    }
    function num(value) { return Math.round(value).toLocaleString('en-US'); }
    function gp(value) { return num(value) + ' GP'; }
    function shortGp(value) {
        var abs = Math.abs(value);
        function fmt(v, unit) {
            return v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 }) + unit;
        }
        if (abs >= 1e9) return fmt(value / 1e9, 'b');
        if (abs >= 1e6) return fmt(value / 1e6, 'm');
        if (abs >= 1e3) return fmt(value / 1e3, 'k');
        return num(value);
    }
    function perKillText(value) {
        if (value >= 10) return num(value);
        return value > 0 ? (Math.round(value * 10) / 10).toLocaleString('en-US') : '0';
    }

    // drop = [item id (0 = coins), expected number per kill, high alch value, rare flag]
    function priceDrop(drop, prices, naturePrice) {
        var id = drop[0];
        if (!id) return { price: 1, use: 'coins', each: 1, perKill: drop[1] };
        var p = prices[id] || {};
        var sell = p.low || p.high || 0;
        var ge = sell ? sell - tax(id, sell) : 0;
        var alch = drop[2] && naturePrice ? drop[2] - naturePrice : 0;
        var each = Math.max(ge, alch, 0);
        return { price: sell, use: alch > ge ? 'alch' : 'sell', each: each, perKill: drop[1] * each };
    }

    function priceBoss(boss, prices) {
        var naturePrice = (prices[NATURE_RUNE] || {}).high || 0;
        var total = 0;
        var rare = 0;
        var rows = boss.drops.map(function (drop) {
            var result = priceDrop(drop, prices, naturePrice);
            total += result.perKill;
            if (drop[3]) rare += result.perKill;
            return result;
        });
        return { rows: rows, total: total, rareShare: total ? rare / total : 0 };
    }

    function setAll(selector, text) {
        document.querySelectorAll(selector).forEach(function (el) { el.textContent = text; });
    }

    // ---------- One boss ----------
    function bossPage(boss) {
        var input = document.getElementById('kph');
        var kph = boss.kph;
        var current = { total: boss.total };

        function renderHour() {
            if (!current) return;
            setAll('[data-boss="per-hour"]', gp(current.total * kph));
            setAll('[data-boss="kph-label"]', String(kph));
        }

        function render(prices, live) {
            current = priceBoss(boss, prices);
            var rows = document.querySelectorAll('.loot-table tbody tr');
            current.rows.forEach(function (result, i) {
                var row = rows[i];
                if (!row || boss.drops[i][0] === 0) return;
                var price = row.querySelector('[data-field="price"]');
                var use = row.querySelector('[data-field="use"]');
                var perKill = row.querySelector('[data-field="per-kill"]');
                price.textContent = result.price ? num(result.price) : '–';
                use.textContent = !result.each ? 'No price' : result.use === 'alch' ? 'High alch' : 'Sell';
                use.className = 'col-use' + (result.use === 'alch' && result.each ? ' is-alch' : '');
                perKill.textContent = perKillText(result.perKill);
            });
            setAll('[data-boss="per-kill"]', gp(current.total));
            setAll('[data-boss="per-kill-cell"]', num(current.total));
            if (live) setAll('[data-boss="price-source"]', 'live');
            renderHour();
        }

        if (input) {
            input.addEventListener('input', function () {
                var value = Math.round(Number(input.value));
                if (!value || value < 1) return;
                kph = Math.min(value, 200);
                renderHour();
            });
            // Show the number actually used once the box loses focus (empty or 0 goes back to it)
            input.addEventListener('change', function () { input.value = kph; });
        }
        return render;
    }

    // ---------- All bosses ----------
    function hubPage(bosses) {
        return function render(prices) {
            bosses.forEach(function (boss) {
                var row = document.querySelector('[data-boss-row="' + boss.slug + '"]');
                if (!row) return;
                var result = priceBoss(boss, prices);
                row.querySelector('[data-field="per-kill"]').textContent = num(result.total);
                row.querySelector('[data-field="per-hour"]').textContent = shortGp(result.total * boss.kph);
                row.querySelector('[data-field="rare"]').textContent = Math.round(result.rareShare * 100) + '%';
            });
        };
    }

    // Long drop tables start with the most valuable rows; every row is in the HTML for search engines
    var moreBtn = document.querySelector('[data-loot-more]');
    var lootTable = document.querySelector('.loot-table');
    if (moreBtn && lootTable) {
        lootTable.classList.add('is-collapsed');
        moreBtn.hidden = false;
        moreBtn.addEventListener('click', function () {
            lootTable.classList.remove('is-collapsed');
            moreBtn.parentNode.hidden = true;
        });
    }

    var render = data.page === 'boss' ? bossPage(data.boss) : hubPage(data.bosses);

    // A plain GET with no custom headers, so Firefox doesn't send a CORS preflight the Wiki rejects
    fetch('https://prices.runescape.wiki/api/v1/osrs/latest')
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        })
        .then(function (json) {
            if (!json || !json.data) return;
            render(json.data, true);
            var status = document.getElementById('boss-price-status');
            if (status) status.innerHTML = 'Live prices from the <a href="https://prices.runescape.wiki/">OSRS Wiki</a>, updated just now.';
        })
        .catch(function () {
            // Keep today's snapshot on screen if live prices can't load
        });
})();
