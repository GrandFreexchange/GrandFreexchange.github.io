#!/usr/bin/env node
// Makes data/item-info.json, the item facts build.js adds to item pages: release date, weight,
// equipment slot, bonuses, requirements and attack speed. Source: osrsreboxed-db (data from the
// OSRS Wiki), which stopped updating in January 2025, so newer items have no entry and their pages
// simply leave these facts out.
//
//   curl -o /tmp/items-complete.json https://raw.githubusercontent.com/0xNeffarion/osrsreboxed-db/master/docs/items-complete.json
//   node tools/extract-item-info.js /tmp/items-complete.json
const fs = require('fs');
const path = require('path');

const source = process.argv[2];
if (!source) {
    console.error('Usage: node tools/extract-item-info.js <items-complete.json>');
    process.exit(1);
}

const BONUSES = ['attack_stab', 'attack_slash', 'attack_crush', 'attack_magic', 'attack_ranged',
    'defence_stab', 'defence_slash', 'defence_crush', 'defence_magic', 'defence_ranged',
    'melee_strength', 'ranged_strength', 'magic_damage', 'prayer'];

const items = JSON.parse(fs.readFileSync(source, 'utf8'));
const out = {};
for (const item of Object.values(items)) {
    if (!item.tradeable_on_ge || item.noted || item.placeholder || item.duplicate) continue;
    const info = {};
    if (item.release_date) info.released = item.release_date;
    if (typeof item.weight === 'number') info.weight = item.weight;
    if (item.quest_item) info.quest = true;
    if (item.equipable_by_player && item.equipment) {
        const eq = item.equipment;
        info.slot = eq.slot;
        info.bonuses = BONUSES.map(key => eq[key] || 0);
        if (eq.requirements && Object.keys(eq.requirements).length) info.requires = eq.requirements;
    }
    if (item.weapon) {
        info.speed = item.weapon.attack_speed;
        info.weaponType = item.weapon.weapon_type;
    }
    out[item.id] = info;
}

const target = path.join(__dirname, '..', 'data', 'item-info.json');
fs.writeFileSync(target, JSON.stringify({ bonusOrder: BONUSES, items: out }) + '\n');
console.log(`Wrote ${Object.keys(out).length} items to ${path.relative(process.cwd(), target)}`);
