/* Player tools: the dry calculator, cost to 99 pages, gear setups, item comparisons and the update
   price watch. Each page carries its data and today's prices in #tool-data (built by page-kit.js and
   the build-*.js scripts), so it works before live prices arrive. Bump TOOLS_ASSET_VERSION in
   page-kit.js after changing this file. */
(function () {
    'use strict';

    var GE_TAX_EXEMPT = [13190, 1755, 5325, 1785, 2347, 1733, 233, 5341, 8794, 5329, 5343, 1735, 952, 5331];
    var prices = {};

    // ---------- Helpers ----------
    function $(id) { return document.getElementById(id); }
    function tax(id, price) {
        if (!price || GE_TAX_EXEMPT.indexOf(Number(id)) !== -1) return 0;
        return Math.min(Math.floor(price * 0.02), 5000000);
    }
    function buy(id) { var p = prices[id] || {}; return p.high || p.low || 0; }
    function sellNet(id) { var p = prices[id] || {}; var s = p.low || p.high || 0; return s - tax(id, s); }
    function num(value) { return Math.round(value).toLocaleString('en-US'); }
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
    function esc(text) {
        return String(text).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c];
        });
    }
    function setAll(root, field, text) {
        root.querySelectorAll('[data-f="' + field + '"]').forEach(function (el) { el.textContent = text; });
    }
    function readNumber(input, max) {
        var value = Number(input.value);
        if (!isFinite(value) || value < 0) return 0;
        return Math.min(value, max);
    }
    function percent(x) {
        var p = x * 100;
        if (p >= 99.95) return '99.9%';
        if (p > 0 && p < 0.05) return 'under 0.1%';
        return (p >= 99 || p < 1 ? Math.round(p * 10) / 10 : Math.round(p)) + '%';
    }
    function oneIn(p) {
        var n = 1 / p;
        return '1 in ' + (n >= 100 ? num(n) : (Math.round(n * 10) / 10).toLocaleString('en-US'));
    }

    // ---------- Odds ----------

    // Chance of fewer than `hits` successes in n rolls of q, in logs so big kill counts don't underflow
    function fewerThan(hits, n, q) {
        if (hits <= 0) return 0;
        if (hits > n) return 1;
        if (q >= 1) return 0;
        var log = n * Math.log1p(-q);
        var step = Math.log(q) - Math.log1p(-q);
        var total = 0;
        for (var k = 0; k < hits; k++) {
            total += Math.exp(log);
            log += Math.log((n - k) / (k + 1)) + step;
        }
        return Math.min(total, 1);
    }
    function exactly(k, n, q) { return Math.max(fewerThan(k + 1, n, q) - fewerThan(k, n, q), 0); }

    // More kills for a 90% chance of the next drop, given the kills and drops so far
    function killsToNext(d, kills, got) {
        if (d.p >= 1) return 1;
        if (d.need === 1) return Math.ceil(Math.log(0.1) / Math.log1p(-d.p));
        // Vestiges: how many of the three hidden hits have probably landed already
        var q = d.p * d.need;
        var start = [];
        var sum = 0;
        for (var j = 0; j < d.need; j++) { start[j] = exactly(got * d.need + j, kills, q); sum += start[j]; }
        if (!(sum > 0)) { start = [1, 0, 0]; sum = 1; }
        function missed(more) {
            var total = 0;
            for (var i = 0; i < d.need; i++) total += start[i] / sum * fewerThan(d.need - i, more, q);
            return total;
        }
        var low = 1, high = 1e6;
        while (low < high) {
            var mid = Math.floor((low + high) / 2);
            if (missed(mid) <= 0.1) high = mid; else low = mid + 1;
        }
        return low;
    }

    // Share of players at this kill count with more, and with fewer, than `got`
    function luck(d, kills, got) {
        var q = Math.min(d.p * d.need, 1);
        return { more: 1 - fewerThan((got + 1) * d.need, kills, q), fewer: fewerThan(got * d.need, kills, q) };
    }
    function luckLabel(l) {
        if (l.more >= 0.65) return { cls: 'is-dry', text: l.more >= 0.9 ? 'Very dry' : 'Dry', note: percent(l.more) + ' have more' };
        if (l.fewer >= 0.65) return { cls: 'is-lucky', text: l.fewer >= 0.9 ? 'Very lucky' : 'Lucky', note: percent(l.fewer) + ' have fewer' };
        return { cls: '', text: 'Average', note: l.fewer > l.more ? percent(l.fewer) + ' have fewer' : percent(l.more) + ' have more' };
    }

    // Kills for a given chance of the first drop, counting from zero
    function killsFor(chance, p, need) {
        if (need === 1) return Math.ceil(Math.log(1 - chance) / Math.log1p(-p));
        var low = need, high = 1e7;
        while (low < high) {
            var mid = Math.floor((low + high) / 2);
            if (1 - fewerThan(need, mid, p * need) >= chance) high = mid; else low = mid + 1;
        }
        return low;
    }

    // ---------- Training routes ----------
    // action = { name, lvl, xp, per (actions an hour), in/out: [[id, qty]], fee, hourFee, wild }

    var XP_TABLE = [0, 0];
    for (var level = 2, points = 0; level <= 99; level++) {
        points += Math.floor(level - 1 + 300 * Math.pow(2, (level - 1) / 7));
        XP_TABLE[level] = Math.floor(points / 4);
    }

    // Profit or cost (negative) of one action after selling what it makes, or null without a price
    function actionNet(a, buyPrice, sellPrice) {
        var total = -(a.fee || 0) - (a.hourFee || 0) / a.per;
        var i;
        for (i = 0; i < a.in.length; i++) {
            var cost = buyPrice(a.in[i][0]);
            if (!cost) return null;
            total -= cost * a.in[i][1];
        }
        for (i = 0; i < a.out.length; i++) total += sellPrice(a.out[i][0]) * a.out[i][1];
        return total;
    }

    // The best action at every level, joined into stretches of the same one.
    // mode: 'cheap' (the best GP per XP that is at least `share` as fast as the fastest), 'fast', or
    // 'value' (the lowest total once an hour of your time counts as `hourValue` GP)
    function trainingRoute(actions, from, to, mode, opts) {
        var priced = actions.map(function (a) {
            var net = actionNet(a, opts.buy, opts.sell);
            return { a: a, net: net, gpxp: net === null ? null : net / a.xp, xph: a.xp * a.per };
        }).filter(function (p) { return p.net !== null && !(opts.safe && p.a.wild); });
        var steps = [];
        for (var lvl = from; lvl < to; lvl++) {
            var open = priced.filter(function (p) { return p.a.lvl <= lvl; });
            var best = null;
            if (open.length) {
                var top = Math.max.apply(null, open.map(function (p) { return p.xph; }));
                var score = function (p) {
                    if (mode === 'fast') return p.xph;
                    if (mode === 'value') return p.gpxp - opts.hourValue / p.xph;
                    return p.xph >= top * opts.share ? p.gpxp : -Infinity;
                };
                best = open.reduce(function (x, y) { return score(y) > score(x) ? y : x; });
            }
            var xp = XP_TABLE[lvl + 1] - XP_TABLE[lvl];
            var last = steps[steps.length - 1];
            if (last && last.pick === best) { last.to = lvl + 1; last.xp += xp; } else steps.push({ pick: best, from: lvl, to: lvl + 1, xp: xp });
        }
        var total = { steps: steps, gp: 0, hours: 0 };
        steps.forEach(function (s) {
            // Levels before the first method (quests and starter training) cost next to nothing
            s.count = s.pick ? Math.ceil(s.xp / s.pick.a.xp) : 0;
            s.gp = s.pick ? s.count * s.pick.net : 0;
            s.hours = s.pick ? s.count / s.pick.a.per : 0;
            total.gp += s.gp;
            total.hours += s.hours;
        });
        return total;
    }

    // The build scripts use the same sums as the page
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { XP_TABLE: XP_TABLE, fewerThan: fewerThan, killsFor: killsFor, actionNet: actionNet, trainingRoute: trainingRoute };
        return;
    }

    var dataEl = $('tool-data');
    if (!dataEl) return;
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (err) { return; }
    prices = data.prices || {};

    // ---------- Dry calculator ----------
    function dryPage() {
        var bossSelect = $('dry-boss');
        var kcInput = $('dry-kc');
        var choiceField = $('dry-choice-field');
        var choiceSelect = $('dry-choice');
        var body = $('dry-body');
        var boss = null;
        var got = [];

        function dropValue(d) {
            if (d.id) return sellNet(d.id);
            if (!d.makes) return 0;
            var parts = d.makes.parts.reduce(function (sum, part) { return sum + buy(part[0]) * part[1]; }, 0);
            return Math.max((sellNet(d.makes.id) - parts) / d.makes.share, 0);
        }

        // Every drop at the picked team size or points, with the "any unique" line first for raids
        function currentDrops() {
            var mult = boss.choice ? boss.choice.options[Number(choiceSelect.value) || 0][1] : 1;
            return boss.drops.map(function (d) {
                return { name: d.name, p: d.p * mult, need: d.need, id: d.id, slug: d.slug, makes: d.makes };
            });
        }

        function pickBoss(slug) {
            boss = data.bosses.filter(function (b) { return b.slug === slug; })[0] || data.bosses[0];
            bossSelect.value = boss.slug;
            got = boss.drops.map(function () { return 0; });
            choiceField.hidden = !boss.choice;
            if (boss.choice) {
                $('dry-choice-label').textContent = boss.choice.label;
                choiceSelect.innerHTML = boss.choice.options.map(function (o, i) {
                    return '<option value="' + i + '"' + (i === boss.choice.selected ? ' selected' : '') + '>' + esc(o[0]) + '</option>';
                }).join('');
            }
            $('dry-kc-label').textContent = boss.unit === 'kill' ? 'Your kill count' : 'Your completed ' + boss.unit + 's';
            var vestige = boss.drops.some(function (d) { return d.need > 1; });
            var note = boss.note ? esc(boss.note) + ' ' : '';
            if (vestige) note += 'The vestige needs three hidden hits, which this counts. ';
            if (boss.page) note += '<a class="link" href="' + boss.page + '">What ' + esc(boss.name) + ' makes per hour</a>';
            $('dry-note').innerHTML = note;
            drawRows();
            update();
        }

        function drawRows() {
            var any = boss.any ? '<tr class="is-any"><th scope="row">' + esc(boss.any) + '<small></small></th><td data-f="have">0</td><td data-f="exp"></td><td data-f="luck"></td><td data-f="next"></td><td>\u2013</td></tr>' : '';
            body.innerHTML = any + boss.drops.map(function (d, i) {
                var name = d.slug ? '<a href="/items/' + d.slug + '">' + esc(d.name) + '</a>' : esc(d.name);
                return '<tr data-drop="' + i + '"><th scope="row">' + name + '<small></small></th>' +
                    '<td><input class="field" type="number" inputmode="numeric" min="0" max="9999" value="0" aria-label="' + esc(d.name) + ' drops you have"></td>' +
                    '<td data-f="exp"></td><td data-f="luck"></td><td data-f="next"></td><td class="col-profit" data-f="worth"></td></tr>';
            }).join('');
            body.querySelectorAll('tr[data-drop] input').forEach(function (input, i) {
                input.addEventListener('input', function () { got[i] = Math.floor(readNumber(input, 9999)); update(); });
            });
        }

        function fillRow(row, d, kills, have) {
            var l = luckLabel(luck(d, kills, have));
            var expected = kills * d.p;
            row.querySelector('small').textContent = oneIn(d.p);
            setAll(row, 'exp', expected >= 100 ? num(expected) : expected.toFixed(expected >= 10 ? 1 : 2));
            setAll(row, 'next', num(killsToNext(d, kills, have)));
            var cell = row.querySelector('[data-f="luck"]');
            cell.className = l.cls;
            cell.innerHTML = '<strong>' + l.text + '</strong><small>' + l.note + '</small>';
        }

        function update() {
            var kills = Math.floor(readNumber(kcInput, 1000000));
            var drops = currentDrops();
            var expectedGp = 0, gotGp = 0;
            drops.forEach(function (d, i) {
                var row = body.querySelector('[data-drop="' + i + '"]');
                fillRow(row, d, kills, got[i]);
                var value = dropValue(d);
                expectedGp += value * d.p * kills;
                gotGp += value * got[i];
                var worth = row.querySelector('[data-f="worth"]');
                worth.textContent = value ? shortGp(value) : '\u2013';
                worth.title = d.makes ? 'Its share of ' + d.makes.name + ' after the other parts' : '';
            });
            var anyRow = body.querySelector('.is-any');
            if (anyRow) {
                var total = got.reduce(function (a, b) { return a + b; }, 0);
                anyRow.querySelector('[data-f="have"]').textContent = total;
                fillRow(anyRow, { p: drops.reduce(function (sum, d) { return sum + d.p; }, 0), need: 1 }, kills, total);
            }

            var gap = gotGp - expectedGp;
            var gpBox = $('dry-gp');
            setAll(gpBox, 'expected', shortGp(expectedGp) + ' GP');
            setAll(gpBox, 'got', shortGp(gotGp) + ' GP');
            setAll(gpBox, 'gap-label', gap < 0 ? 'You are behind by' : 'You are ahead by');
            setAll(gpBox, 'gap', shortGp(Math.abs(gap)) + ' GP');
            gpBox.querySelector('[data-f="gap"]').className = gap < 0 ? 'text-loss' : 'text-profit';

            renderResult(drops, kills);
        }

        function renderResult(drops, kills) {
            var out = $('dry-result');
            if (!kills) { out.textContent = 'Enter your kill count, then how many of each drop you have.'; return; }
            var units = num(kills) + ' ' + boss.unit + (kills === 1 ? '' : 's');
            var ranked = drops.map(function (d, i) { return { d: d, got: got[i], l: luck(d, kills, got[i]) }; });
            var driest = ranked.reduce(function (a, b) { return b.l.more > a.l.more ? b : a; });
            var luckiest = ranked.reduce(function (a, b) { return b.l.fewer > a.l.fewer ? b : a; });
            var text;
            if (driest.l.more >= 0.65 && driest.l.more >= luckiest.l.fewer) {
                text = 'After ' + units + ' you are driest on <strong>' + esc(driest.d.name) + '</strong>: ' + percent(driest.l.more) + ' of players would have ' + (driest.got ? 'more than your ' + driest.got : 'at least one') + ' by now.';
            } else if (luckiest.l.fewer >= 0.65) {
                text = 'After ' + units + ' you are luckiest on <strong>' + esc(luckiest.d.name) + '</strong>: ' + percent(luckiest.l.fewer) + ' of players would have fewer than your ' + luckiest.got + '.';
            } else {
                text = 'After ' + units + ' your luck is about average. ' + (driest.got ? '' : percent(driest.l.more) + ' of players would have ' + esc(driest.d.name) + ' by now.');
            }
            out.innerHTML = text;
        }

        function ownRate() {
            var rate = Math.max(Number($('own-rate').value) || 0, 1);
            var kills = Math.floor(readNumber($('own-kc'), 10000000));
            var have = Math.floor(readNumber($('own-got'), 9999));
            var d = { p: 1 / rate, need: 1 };
            if (rate === 1) { $('own-result').textContent = 'A 1 in 1 drop comes every kill.'; return; }
            var l = luck(d, kills, have);
            var label = luckLabel(l);
            $('own-result').innerHTML = '<strong>' + label.text + '.</strong> ' + percent(l.more) + ' of players would have more than ' + have + ' after ' + num(kills) + ' kills, and ' + percent(l.fewer) + ' would have fewer. ' +
                num(killsToNext(d, kills, have)) + ' more kills give you a 90% chance of the next one.';
        }

        bossSelect.addEventListener('change', function () {
            pickBoss(bossSelect.value);
            history.replaceState(null, '', '#' + bossSelect.value);
        });
        kcInput.addEventListener('input', update);
        choiceSelect.addEventListener('change', update);
        ['own-rate', 'own-kc', 'own-got'].forEach(function (id) { $(id).addEventListener('input', ownRate); });
        function fromHash() {
            var slug = location.hash.slice(1);
            return data.bosses.some(function (b) { return b.slug === slug; }) ? slug : null;
        }
        // Boss pages link here as /calculators/dry#<boss>
        window.addEventListener('hashchange', function () { if (fromHash()) pickBoss(fromHash()); });
        pickBoss(fromHash() || data.first);
        ownRate();
        return update;
    }

    // ---------- Cost to 99: one skill ----------
    function signedGp(value) {
        return value >= 0 ? '+' + shortGp(value) : '\u2212' + shortGp(-value);
    }
    function hoursText(h) {
        return h >= 10 ? num(h) : (Math.round(h * 10) / 10).toLocaleString('en-US');
    }
    function costPage() {
        var from = $('cost-from');
        var to = $('cost-to');
        var worth = $('cost-hour');
        var safe = $('cost-safe');
        var pick = 'cheap';
        var buttons = document.querySelectorAll('[data-route-btn]');

        function level(input, fallback) {
            var v = Math.floor(Number(input.value));
            return v >= 1 && v <= 99 ? v : fallback;
        }
        function itemLink(a) { return '<a href="/items/' + a.slug + '">' + esc(a.name) + '</a>'; }

        function update() {
            var opts = {
                buy: buy, sell: sellNet, share: data.share, safe: !!(safe && safe.checked),
                hourValue: readNumber(worth, 10000) * 1e6
            };
            var a = level(from, 1);
            var b = level(to, 99);
            var routes = {};
            ['cheap', 'value', 'fast'].forEach(function (mode) {
                var route = routes[mode] = trainingRoute(data.actions, Math.min(a, b), b, mode, opts);
                var card = document.querySelector('[data-route-card="' + mode + '"]');
                var gpEl = card.querySelector('[data-f="gp"]');
                gpEl.textContent = signedGp(route.gp) + ' GP';
                gpEl.className = route.gp >= 0 ? 'text-profit' : 'text-loss';
                setAll(card, 'hours', hoursText(route.hours) + ' hours');
            });

            var extraGp = routes.cheap.gp - routes.fast.gp;
            var saved = routes.cheap.hours - routes.fast.hours;
            var line = $('cost-compare');
            if (a >= b) line.textContent = 'Your target level needs to be above your current level.';
            else if (saved > 0.05 && extraGp > 0) line.innerHTML = 'The fastest route costs <strong>' + shortGp(extraGp) + ' GP</strong> more than the cheapest and saves about <strong>' + hoursText(saved) + ' hours</strong>, so each hour saved costs ' + shortGp(extraGp / saved) + ' GP.';
            else line.textContent = 'The cheapest and fastest routes are the same at these prices.';

            var route = routes[pick];
            $('cost-body').innerHTML = route.steps.map(function (s) {
                var levels = s.from + '\u2013' + s.to;
                if (!s.pick) return '<tr><th scope="row">' + levels + '<small>Quests or starter training</small></th><td>\u2013</td><td>\u2013</td><td>\u2013</td></tr>';
                return '<tr><th scope="row">' + levels + '<small>' + itemLink(s.pick.a) + '</small></th><td>' + num(s.count) + '</td><td class="' + (s.gp >= 0 ? 'col-profit' : 'col-loss') + '">' + signedGp(s.gp) + '</td><td>' + hoursText(s.hours) + '</td></tr>';
            }).join('');
            var total = $('cost-total');
            total.textContent = signedGp(route.gp);
            total.className = route.gp >= 0 ? 'col-profit' : 'col-loss';
            $('cost-hours').textContent = hoursText(route.hours);

            data.actions.forEach(function (action, i) {
                var row = document.querySelector('[data-method-row="' + i + '"]');
                if (!row) return;
                var net = actionNet(action, buy, sellNet);
                if (net === null) return;
                var cell = row.querySelector('[data-f="gpxp"]');
                cell.textContent = (net < 0 ? '\u2212' : '+') + Math.abs(net / action.xp).toFixed(2);
                cell.className = net >= 0 ? 'col-profit' : 'col-loss';
                var full = row.querySelector('[data-f="full"]');
                var fullGp = (XP_TABLE[99] - XP_TABLE[Math.min(action.lvl, 98)]) / action.xp * net;
                full.textContent = signedGp(fullGp);
                full.className = fullGp >= 0 ? 'col-profit' : 'col-loss';
            });
        }

        buttons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                pick = btn.getAttribute('data-route-btn');
                buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === btn)); });
                update();
            });
        });
        [from, to, worth].forEach(function (input) { input.addEventListener('input', update); });
        if (safe) safe.addEventListener('change', update);
        update();
        return update;
    }

    // ---------- Cost to 99: all skills ----------
    function costHub() {
        function update() {
            data.skills.forEach(function (skill) {
                var row = document.querySelector('[data-skill-row="' + skill.slug + '"]');
                ['cheap', 'fast'].forEach(function (mode) {
                    var route = trainingRoute(skill.actions, 1, 99, mode, { buy: buy, sell: sellNet, share: skill.share, hourValue: 0 });
                    var cell = row.querySelector('[data-f="' + mode + '"]');
                    cell.innerHTML = '<span class="' + (route.gp >= 0 ? 'text-profit' : 'text-loss') + '">' + signedGp(route.gp) + '</span><small>' + hoursText(route.hours) + ' hours</small>';
                });
            });
        }
        return update;
    }

    // ---------- Gear setups ----------

    function partsCost(parts) {
        return parts.reduce(function (sum, part) { return sum + buy(part[0]) * part[1]; }, 0);
    }

    function gearPage() {
        var KEY = 'osrs-gear-owned';
        var owned = {};
        try { owned = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private browsing */ }
        var sections = document.querySelectorAll('[data-gear-tier]');
        var buttons = document.querySelectorAll('[data-tier-btn]');

        function show(index) {
            sections.forEach(function (section, i) { section.hidden = i !== index; });
            buttons.forEach(function (button, i) { button.setAttribute('aria-pressed', String(i === index)); });
        }
        function fromHash() {
            var wanted = data.tiers.findIndex(function (t) { return '#' + t.budget + 'm' === location.hash; });
            if (wanted !== -1) show(wanted);
        }
        function update() {
            sections.forEach(function (section, i) {
                var tier = data.tiers[i];
                var total = 0;
                section.querySelectorAll('[data-gear-row]').forEach(function (row) {
                    var name = row.getAttribute('data-gear-row');
                    var parts = tier.items[name];
                    if (!parts) return;
                    var has = owned[name] === true;
                    var cost = partsCost(parts);
                    row.querySelector('input').checked = has;
                    row.classList.toggle('is-owned', has);
                    row.querySelector('[data-f="cost"]').textContent = shortGp(cost);
                    if (!has) total += cost;
                });
                var left = tier.budget * 1e6 - total;
                setAll(section, 'total', shortGp(total));
                setAll(section, 'left', left >= 0 ? shortGp(left) : shortGp(-left) + ' over');
            });
        }

        buttons.forEach(function (button, i) {
            button.addEventListener('click', function () {
                show(i);
                history.replaceState(null, '', '#' + data.tiers[i].budget + 'm');
            });
        });
        document.addEventListener('change', function (event) {
            var row = event.target.closest('[data-gear-row]');
            if (!row) return;
            owned[row.getAttribute('data-gear-row')] = event.target.checked;
            try { localStorage.setItem(KEY, JSON.stringify(owned)); } catch (e) { /* private browsing */ }
            update();
        });
        window.addEventListener('hashchange', fromHash);
        fromHash();
        update();
        return update;
    }

    function gearHub() {
        return function () {
            data.bosses.forEach(function (boss) {
                var row = document.querySelector('[data-gear-boss="' + boss.slug + '"]');
                boss.tiers.forEach(function (parts, i) { setAll(row, 't' + i, shortGp(partsCost(parts))); });
            });
        };
    }

    // ---------- Comparisons ----------

    function sellParts(parts) {
        return parts.reduce(function (sum, part) { return sum + sellNet(part[0]) * part[1]; }, 0);
    }
    function roundTenth(value) { return (Math.round(value * 10) / 10).toLocaleString('en-US'); }

    function comparePage() {
        var hour = $('compare-hour');
        var root = document;
        function update() {
            var a = partsCost(data.a);
            var b = partsCost(data.b);
            var cost = a - sellParts(data.b);
            setAll(root, 'a', shortGp(a));
            setAll(root, 'b', shortGp(b));
            setAll(root, 'cost', shortGp(cost));
            if (data.gain > 0) setAll(root, 'per', shortGp(cost / data.gain));
            setAll(root, 'ratio', (a / b >= 10 ? num(a / b) : roundTenth(a / b)) + 'x the price');
            var perHour = readNumber(hour, 10000) * 1e6;
            var hours = perHour ? Math.max(cost, 0) / perHour : 0;
            setAll(root, 'hours', !perHour ? '\u2013' : hours < 1 ? 'under an hour' : (hours >= 10 ? num(hours) : roundTenth(hours)) + ' hours');
        }
        hour.addEventListener('input', update);
        update();
        return update;
    }

    function compareHub() {
        return function () {
            data.pairs.forEach(function (pair, i) {
                var row = document.querySelector('[data-compare-row="' + i + '"]');
                setAll(row, 'a', shortGp(partsCost(pair.a)));
                setAll(row, 'b', shortGp(partsCost(pair.b)));
                setAll(row, 'cost', shortGp(partsCost(pair.a) - sellParts(pair.b)));
            });
            // Ranked again, because the cheapest upgrade changes with the prices
            data.upgrades.forEach(function (list, t) {
                var body = document.querySelector('[data-upgrades="' + t + '"]');
                list.map(function (u, i) {
                    var cost = partsCost(u.next) - sellParts(u.old);
                    var row = body.querySelector('[data-upgrade="' + i + '"]');
                    setAll(row, 'cost', shortGp(cost));
                    setAll(row, 'per', shortGp(cost / u.gain));
                    return { row: row, per: cost / u.gain };
                }).sort(function (x, y) { return x.per - y.per; }).forEach(function (x) { body.appendChild(x.row); });
            });
        };
    }

    // ---------- Price watch ----------

    function watchPage() {
        return function () {
            document.querySelectorAll('[data-watch]').forEach(function (row) {
                var p = prices[row.getAttribute('data-watch')] || {};
                var base = Number(row.getAttribute('data-base'));
                var now = ((p.high || p.low || 0) + (p.low || p.high || 0)) / 2;
                if (!base || !now) return;
                var change = now / base - 1;
                var flat = Math.abs(change) < 0.005;
                var cell = row.querySelector('[data-f="now"]');
                cell.className = flat ? '' : change > 0 ? 'col-profit' : 'col-loss';
                cell.innerHTML = (flat ? '0%' : (change > 0 ? '+' : '\u2212') + Math.abs(change * 100).toFixed(0) + '%') + '<small>' + shortGp(now) + '</small>';
            });
        };
    }


    var pages = { dry: dryPage, cost: costPage, 'cost-hub': costHub, gear: gearPage, 'gear-hub': gearHub, compare: comparePage, 'compare-hub': compareHub, watch: watchPage };
    if (!pages[data.page]) return;
    var render = pages[data.page]();

    // ---------- Live prices ----------
    // A plain GET with no custom headers, so Firefox doesn't send a CORS preflight the Wiki rejects
    if (!render || !data.prices) return;
    fetch('https://prices.runescape.wiki/api/v1/osrs/latest')
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        })
        .then(function (json) {
            if (!json || !json.data) return;
            // Keep today's snapshot for anything the live data is missing
            Object.keys(prices).forEach(function (id) {
                var live = json.data[id];
                if (live && (live.high || live.low)) prices[id] = live;
            });
            render(true);
            document.querySelectorAll('[data-price-status]').forEach(function (el) {
                el.innerHTML = 'Live prices from the <a href="https://prices.runescape.wiki/">OSRS Wiki</a>, updated just now.';
            });
        })
        .catch(function () {
            // Keep today's snapshot on screen if live prices can't load
        });
})();
