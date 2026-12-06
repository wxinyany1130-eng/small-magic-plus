// Original MIT Skill System: mana, per-spell cooldowns, Lv1-Lv3 mastery, 3+1 combos, and Codex rendering.
import { SPELL_CODEX, COMBO_RECIPES } from './data/game-config.js';

const STORAGE_KEY = 'small-magic-skills-v1';
const KEY_CAPS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

function levelFromXp(xp) {
  if (xp >= 8) return 3;
  if (xp >= 3) return 2;
  return 1;
}

export function createSkills({ onLevelUp, onCombo } = {}) {
  const byKey = Object.fromEntries(SPELL_CODEX.map((s, idx) => [s.key, { ...s, keyCap: KEY_CAPS[idx] ?? String(idx + 1) }]));
  const maxCooldowns = Object.fromEntries(SPELL_CODEX.map((s) => [s.key, s.cooldownSec]));

  const mastery = {};
  for (const s of SPELL_CODEX) mastery[s.key] = { xp: 0, level: 1 };
  const discoveredCombos = new Set();

  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (raw.mastery && typeof raw.mastery === 'object') {
        for (const s of SPELL_CODEX) {
          const saved = raw.mastery[s.key];
          if (saved && typeof saved.xp === 'number') {
            const xp = Math.max(0, Math.floor(saved.xp));
            mastery[s.key] = { xp, level: levelFromXp(xp) };
          }
        }
      }
      if (Array.isArray(raw.discoveredCombos)) {
        for (const id of raw.discoveredCombos) {
          if (COMBO_RECIPES.some((c) => c.id === id)) discoveredCombos.add(id);
        }
      }
    }
  } catch { /* ignore storage restrictions */ }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        mastery,
        discoveredCombos: [...discoveredCombos],
      }));
    } catch { /* ignore storage restrictions */ }
  }

  let mana = 100;
  const maxMana = 100;
  let unlimitedMana = false;
  let manaSurgeT = 0;
  let clock = 0;

  const cooldowns = Object.fromEntries(SPELL_CODEX.map((s) => [s.key, 0]));
  const recentCasts = [];
  const comboCooldowns = {};
  const pourXpAcc = {};
  const pourStamp = {};
  const hitXpLast = {};

  const stats = {
    totalCasts: 0,
    levelUps: 0,
    combosTriggered: 0,
    blockedCooldown: 0,
    blockedMana: 0,
    comboCounts: {},
  };

  function awardXp(key, amount = 1) {
    const m = mastery[key];
    const spec = byKey[key];
    if (!m || !spec) return;
    const prev = m.level;
    m.xp += amount;
    m.level = levelFromXp(m.xp);
    if (m.level > prev) {
      stats.levelUps++;
      save();
      onLevelUp?.(spec, m.level);
    } else {
      save();
    }
  }

  function pruneRecent() {
    while (recentCasts.length && clock - recentCasts[0].t > 6.0) recentCasts.shift();
  }

  function checkCombos(newKey, pos) {
    for (const recipe of COMBO_RECIPES) {
      if (!recipe.ingredients.includes(newKey)) continue;
      if (clock - (comboCooldowns[recipe.id] ?? -99) < 3.0) continue;
      const otherKey = recipe.ingredients.find((k) => k !== newKey);
      let matched = null;
      for (let i = recentCasts.length - 1; i >= 0; i--) {
        const entry = recentCasts[i];
        if (entry.key === otherKey && clock - entry.t <= recipe.windowSec) {
          matched = entry;
          break;
        }
      }
      if (!matched) continue;

      comboCooldowns[recipe.id] = clock;
      stats.combosTriggered++;
      stats.comboCounts[recipe.id] = (stats.comboCounts[recipe.id] ?? 0) + 1;
      const firstTime = !discoveredCombos.has(recipe.id);
      if (firstTime) {
        discoveredCombos.add(recipe.id);
        save();
      }
      const atPos = pos ?? matched.pos ?? null;
      onCombo?.(recipe, firstTime, atPos);
    }
  }

  function update(dt, { pouringKey = null } = {}) {
    clock += dt;
    for (const k in cooldowns) {
      cooldowns[k] = unlimitedMana ? 0 : Math.max(0, cooldowns[k] - dt);
    }
    manaSurgeT = Math.max(0, manaSurgeT - dt);

    if (unlimitedMana) {
      mana = maxMana;
      return;
    }

    const regenRate = 14 + (manaSurgeT > 0 ? 12 : 0);
    if (pouringKey === 'growth') {
      manaSurgeT = 1.8;
      mana = Math.min(maxMana, Math.max(0, mana + (regenRate - 3) * dt));
    } else if (pouringKey === 'frost') {
      mana = Math.max(0, mana - 8 * dt);
      if (mana <= 0) {
        mana = 0;
        cooldowns.frost = Math.max(cooldowns.frost, 0.5);
      }
    } else {
      mana = Math.min(maxMana, mana + regenRate * dt);
    }
  }

  function canCast(key) {
    if (unlimitedMana) return { ok: true };
    const spec = byKey[key];
    if (!spec) return { ok: true };
    const rem = cooldowns[key] ?? 0;
    if (rem > 0.02) return { ok: false, reason: 'cooldown', remaining: rem };
    const need = (key === 'frost' || key === 'growth') ? 4 : spec.manaCost;
    if (mana + 1e-4 < need) return { ok: false, reason: 'mana', cost: need, mana };
    return { ok: true };
  }

  function noteBlocked(reason) {
    if (reason === 'cooldown') stats.blockedCooldown++;
    else if (reason === 'mana') stats.blockedMana++;
  }

  function consumeCast(key, pos = null, { discrete = true, pourDt = 0 } = {}) {
    const spec = byKey[key];
    if (!spec) return;
    const pCopy = pos ? { x: pos.x, y: pos.y, z: pos.z } : null;

    if (discrete) {
      if (!unlimitedMana) {
        mana = Math.max(0, mana - spec.manaCost);
        cooldowns[key] = spec.cooldownSec;
      }
      stats.totalCasts++;
      awardXp(key, 1);
      recentCasts.push({ key, t: clock, pos: pCopy });
      pruneRecent();
      checkCombos(key, pCopy);
      return;
    }

    // Continuous pour: stamp combo availability promptly so quick Frost->Wind or Growth->Time reacts naturally
    if (clock - (pourStamp[key] ?? -9) >= 0.35) {
      pourStamp[key] = clock;
      recentCasts.push({ key, t: clock, pos: pCopy });
      pruneRecent();
      checkCombos(key, pCopy);
    }
    pourXpAcc[key] = (pourXpAcc[key] ?? 0) + pourDt;
    if (pourXpAcc[key] >= 1.0) {
      pourXpAcc[key] -= 1.0;
      awardXp(key, 1);
    }
  }

  function awardHitXp(key) {
    if (!byKey[key]) return;
    if (clock - (hitXpLast[key] ?? -9) < 0.6) return;
    hitXpLast[key] = clock;
    awardXp(key, 1);
  }

  function getModifiers(key) {
    const spec = byKey[key];
    const lv = mastery[key]?.level ?? 1;
    const lvSpec = spec?.levels?.[lv - 1] ?? spec?.levels?.[0];
    if (!lvSpec) return { level: lv, radiusMult: 1, powerMult: 1, chargeSpeedMult: 1, vfxNote: '' };
    return {
      level: lv,
      radiusMult: lvSpec.radiusMult,
      powerMult: lvSpec.powerMult,
      chargeSpeedMult: lvSpec.chargeSpeedMult,
      vfxNote: lvSpec.vfxNote,
    };
  }

  function setUnlimited(v) {
    unlimitedMana = Boolean(v);
    if (unlimitedMana) {
      mana = maxMana;
      for (const k in cooldowns) cooldowns[k] = 0;
    }
  }

  function resetRound() {
    mana = maxMana;
    manaSurgeT = 0;
    for (const k in cooldowns) cooldowns[k] = 0;
    recentCasts.length = 0;
    for (const k in comboCooldowns) delete comboCooldowns[k];
    for (const k in pourXpAcc) delete pourXpAcc[k];
    for (const k in pourStamp) delete pourStamp[k];
    for (const k in hitXpLast) delete hitXpLast[k];
  }

  function restoreMana(amount) {
    mana = Math.min(maxMana, mana + Math.max(0, amount));
  }

  function snapshot() {
    return {
      mana,
      maxMana,
      unlimited: unlimitedMana,
      surge: manaSurgeT > 0,
      cooldowns: { ...cooldowns },
      maxCooldowns,
      mastery: Object.fromEntries(SPELL_CODEX.map((s) => [s.key, { ...mastery[s.key] }])),
      discoveredCombos: [...discoveredCombos],
      stats: { ...stats, comboCounts: { ...stats.comboCounts } },
    };
  }

  function renderCodexHtml() {
    const spellCards = SPELL_CODEX.map((s, idx) => {
      const m = mastery[s.key] ?? { xp: 0, level: 1 };
      const lvSpec = s.levels?.[m.level - 1] ?? s.levels?.[0];
      const nextText = m.level >= 3 ? 'MAX' : m.level === 2 ? `XP ${m.xp}/8` : `XP ${m.xp}/3`;
      const cap = KEY_CAPS[idx] ?? String(idx + 1);
      return `<div class="codex-card" data-key="${s.key}">
        <div class="codex-head">
          <span class="codex-cap">${cap}</span>
          <span class="codex-title">${s.nameZh} <small>${s.nameEn}</small></span>
          <span class="codex-lv lv${m.level}">Lv${m.level} · ${nextText}</span>
        </div>
        <div class="codex-meta">蓝耗 ${s.manaCost} (${s.manaTier}) · 冷却 ${s.cooldownSec}s</div>
        <div class="codex-desc">${s.tapVsCharge}</div>
        <div class="codex-vfx">当前形态：${lvSpec?.vfxNote ?? s.summary}</div>
      </div>`;
    }).join('');

    const comboCards = COMBO_RECIPES.map((c) => {
      const found = discoveredCombos.has(c.id);
      const ingText = c.ingredients.map((k) => byKey[k]?.nameZh ?? k).join(' + ');
      const title = (!found && c.isEasterEgg) ? '？？？ · 隐藏彩蛋' : `${c.name}${c.isEasterEgg ? ' · 彩蛋' : ''}`;
      return `<div class="combo-card ${found ? 'found' : 'locked'}" data-combo="${c.id}">
        <div class="combo-head">
          <span class="combo-name">${title}</span>
          <span class="combo-badge ${found ? 'on' : ''}">${found ? '✓ 已发现' : '未发现'}</span>
        </div>
        ${found
          ? `<div class="combo-ing">配方：${ingText}（${c.windowSec}s 窗口）</div><div class="combo-desc">${c.triggerDesc}</div><div class="combo-eff">${c.effectDesc}</div>`
          : `<div class="combo-riddle">${c.riddle}</div>`}
      </div>`;
    }).join('');

    return `<div class="codex-wrap">
      <div class="codex-sec">12 法术图鉴与熟练度（施法与命中积攒熟练度自动进阶）</div>
      <div class="codex-grid">${spellCards}</div>
      <div class="codex-sec">元素组合技（3 常规 + 1 隐藏彩蛋 · 已发现 ${discoveredCombos.size}/${COMBO_RECIPES.length}）</div>
      <div class="combo-grid">${comboCards}</div>
    </div>`;
  }

  return {
    update,
    canCast,
    noteBlocked,
    consumeCast,
    awardHitXp,
    getModifiers,
    setUnlimited,
    resetRound,
    restoreMana,
    snapshot,
    renderCodexHtml,
    specOf: (key) => byKey[key] ?? null,
    get mana() { return mana; },
    get maxMana() { return maxMana; },
    get unlimited() { return unlimitedMana; },
    get mastery() { return mastery; },
    get cooldowns() { return cooldowns; },
    get discoveredCombos() { return [...discoveredCombos]; },
    get stats() { return stats; },
  };
}
