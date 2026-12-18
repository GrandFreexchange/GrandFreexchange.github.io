/* Boss loot pages (/bosses/): reprices loot and supplies from live Wiki prices and drives the
   method picker and the kills per hour box. The page carries today's snapshot (#boss-data) built by
   build-boss-loot.js, so it works without this script; this only refreshes the numbers. */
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
    function signedGp(value) { return value < 0 ? '\u2212' + gp(-value) : gp(value); }
    function shortGp(value) {
        var abs = Math.abs(value);
        var sign = value < 0 ? '\u2212' : '';
        function fmt(v, unit) {
            return sign + v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 }) + unit;
        }
        if (abs >= 1e9) return fmt(abs / 1e9, 'b');
        if (abs >= 1e6) return fmt(abs / 1e6, 'm');
        if (abs >= 1e3) return fmt(abs / 1e3, 'k');
        return sign + num(abs);
    }
    function gpCell(value) {
        if (Math.abs(value) >= 10) return num(value);
        return value ? (Math.round(value * 10) / 10).toLocaleString('en-US') : '0';
    }

    // loot row = [GE item id (0 = not on the GE), number per kill, high alch value, Wiki value, rare flag]
    function priceLoot(row, prices, naturePrice) {
        var id = row[0];
        var p = id ? prices[id] || {} : {};
        var sell = p.low || p.high || 0;
        if (!id || !sell) return { price: 0, use: id ? 'wiki' : '', each: row[3], gp: row[1] * row[3] };
        var ge = sell - tax(id, sell);
        var alch = row[2] && naturePrice ? row[2] - naturePrice : 0;
        var each = alch > ge ? alch : Math.max(ge, 0);
        return { price: sell, use: alch > ge ? 'alch' : 'sell', each: each, gp: row[1] * each };
    }
    // supply row = [GE item id or 0, number per kill, Wiki value]
    function priceSupply(row, prices) {
        var p = row[0] ? prices[row[0]] || {} : {};
        var buy = p.high || p.low || 0;
        var each = buy || row[2];
        return { price: buy, each: each, gp: row[1] * each };
    }

    function priceMethod(method, prices) {
        var naturePrice = (prices[NATURE_RUNE] || {}).high || 0;
        var lootTotal = 0;
        var supplyTotal = 0;
        var rare = 0;
        var loot = method.loot.map(function (row) {
            var r = priceLoot(row, prices, naturePrice);
            lootTotal += r.gp;
            if (row[4]) rare += r.gp;
            return r;
        });
        var supplies = method.supplies.map(function (row) {
            var r = priceSupply(row, prices);
            supplyTotal += r.gp;
            return r;
        });
        return {
            loot: loot, supplies: supplies, lootTotal: lootTotal, supplyTotal: supplyTotal,
            rareShare: lootTotal > 0 ? rare / lootTotal : 0
        };
    }

    function setAll(root, field, text) {
        root.querySelectorAll('[data-f="' + field + '"]').forEach(function (el) { el.textContent = text; });
    }
    function setProfitClass(root, profit) {
        root.querySelectorAll('[data-f="profit-hour"], [data-f="profit-kill"]').forEach(function (el) {
            if (el.classList.contains('text-profit') || el.classList.contains('text-loss')) {
                el.classList.toggle('text-profit', profit >= 0);
                el.classList.toggle('text-loss', profit < 0);
            }
        });
    }

    // ---------- One boss: a section per method ----------
    function bossPage(methods) {
        var sections = document.querySelectorAll('.boss-method');
        var states = [];

        sections.forEach(function (section, i) {
            var method = methods[i];
            if (!method) return;
            var state = { kph: method.kph, lootTotal: method.lootTotal, supplyTotal: method.supplyTotal };
            states[i] = state;

            function renderHour() {
                var profitKill = state.lootTotal - state.supplyTotal;
                var profitHour = profitKill * state.kph;
                setAll(section, 'kph-label', String(state.kph));
                setAll(section, 'profit-kill', signedGp(profitKill));
                setAll(section, 'profit-hour', signedGp(profitHour));
                setAll(section, 'loot-hour', gp(state.lootTotal * state.kph));
                setAll(section, 'supplies-hour', gp(state.supplyTotal * state.kph));
                setProfitClass(section, profitHour);
            }
            state.renderHour = renderHour;

            state.render = function (prices, live) {
                var result = priceMethod(method, prices);
                var lootRows = section.querySelectorAll('.loot-table tbody tr');
                result.loot.forEach(function (r, n) {
                    var row = lootRows[n];
                    if (!row || !method.loot[n][0]) return;
                    var price = row.querySelector('[data-field="price"]');
                    var use = row.querySelector('[data-field="use"]');
                    price.textContent = r.price ? num(r.price) : '\u2013';
                    use.textContent = r.use === 'wiki' ? 'Wiki value' : !r.each ? 'No price' : r.use === 'alch' ? 'High alch' : 'Sell';
                    use.className = 'col-use' + (r.use === 'alch' && r.each ? ' is-alch' : '');
                    row.querySelector('[data-field="gp"]').textContent = gpCell(r.gp);
                });
                var supplyRows = section.querySelectorAll('.supply-table tbody tr');
                result.supplies.forEach(function (r, n) {
                    var row = supplyRows[n];
                    if (!row || !method.supplies[n][0]) return;
                    row.querySelector('[data-field="price"]').textContent = r.price ? num(r.price) : '\u2013';
                    row.querySelector('[data-field="gp"]').textContent = gpCell(r.gp);
                });
                state.lootTotal = result.lootTotal;
                state.supplyTotal = result.supplyTotal;
                setAll(section, 'loot-kill', gp(result.lootTotal));
                setAll(section, 'supplies-kill', gp(result.supplyTotal));
                setAll(section, 'loot-cell', num(result.lootTotal));
                setAll(section, 'supplies-cell', num(result.supplyTotal));
                if (live) setAll(section, 'price-source', 'live');
                renderHour();
            };

            var input = section.querySelector('input[data-f="kph"]');
            if (input) {
                input.addEventListener('input', function () {
                    var value = Number(input.value);
                    if (!value || value <= 0) return;
                    state.kph = Math.round(Math.min(value, 500) * 10) / 10;
                    renderHour();
                });
                // Show the number actually used once the box loses focus (empty or 0 goes back to it)
                input.addEventListener('change', function () { input.value = state.kph; });
            }

            // Long loot tables start with the most valuable rows; every row is in the HTML for search engines
            var moreBtn = section.querySelector('[data-loot-more]');
            var lootTable = section.querySelector('.loot-table');
            if (moreBtn && lootTable) {
                lootTable.classList.add('is-collapsed');
                moreBtn.hidden = false;
                moreBtn.addEventListener('click', function () {
                    lootTable.classList.remove('is-collapsed');
                    moreBtn.parentNode.hidden = true;
                });
            }
        });

        // Method picker
        var buttons = document.querySelectorAll('[data-method-btn]');
        buttons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                var pick = btn.getAttribute('data-method-btn');
                buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
                sections.forEach(function (section) { section.hidden = section.getAttribute('data-method') !== pick; });
            });
        });

        return function render(prices, live) {
            states.forEach(function (state) { if (state) state.render(prices, live); });
        };
    }

    // ---------- All bosses ----------
    function hubPage(bosses) {
        return function render(prices) {
            bosses.forEach(function (boss) {
                var row = document.querySelector('[data-boss-row="' + boss.slug + '"]');
                if (!row) return;
                var result = priceMethod(boss, prices);
                var profitHour = (result.lootTotal - result.supplyTotal) * boss.kph;
                var cell = row.querySelector('[data-field="profit-hour"]');
                cell.textContent = shortGp(profitHour);
                cell.className = profitHour < 0 ? 'col-loss' : 'col-profit';
                row.querySelector('[data-field="loot-kill"]').textContent = num(result.lootTotal);
                row.querySelector('[data-field="supplies-kill"]').textContent = num(result.supplyTotal);
                row.querySelector('[data-field="rare"]').textContent = Math.round(result.rareShare * 100) + '%';
            });
        };
    }

    var render = data.page === 'boss' ? bossPage(data.methods) : hubPage(data.bosses);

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
