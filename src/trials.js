// Original MIT Challenge Trials System: 5 Trials, Procedural Stone Guardians, & Celebration Fireworks.
import * as THREE from 'three';
import { TRIAL_LEVELS, SPELL_CODEX } from './data/game-config.js';
import { SITES } from './structures.js';

const STORAGE_KEY = 'small-magic-trials-v1';

const SITE_SPAWNS = {
  keep: [-9, 25],
  cottage: [3, 36],
  mill: [11, 28],
  abbey: [12, 40],
};

const FIREWORK_COLORS = [
  [1, 0.85, 0.35],
  [0.45, 0.92, 1],
  [1, 0.48, 0.72],
  [0.6, 1, 0.48],
];

export function createTrials({ world, ruin, fx, scene, walker, spells, sound, hudEl, resultEl, onResetMeadow, onToast, onFinish } = {}) {
  const bestStars = {};
  for (const t of TRIAL_LEVELS) bestStars[t.id] = 0;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      for (const t of TRIAL_LEVELS) {
        if (typeof saved[t.id] === 'number') {
          bestStars[t.id] = Math.max(0, Math.min(3, Math.round(saved[t.id])));
        }
      }
    }
  } catch { /* ignore storage issues */ }

  function saveStars() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bestStars));
    } catch { /* ignore storage issues */ }
  }

  const spellByKey = Object.fromEntries(SPELL_CODEX.map((s) => [s.key, s]));
  const guardianGroup = new THREE.Group();
  scene?.add(guardianGroup);

  const guardians = [];
  const fwQueue = [];
  let fireworksLaunched = 0;

  let activeIndex = -1;
  let completed = false;
  let remainingSec = 0;
  let castsUsed = 0;
  let sitePct = 0;
  let stars = 0;
  let knockedBack = false;
  let singleCleaveMultiCut = false;
  let combosInTrial = 0;
  let guardianStuns = 0;
  let guardianRepairs = 0;
  let hudCache = '';
  let hudTickAcc = 0;

  function clearGuardians() {
    while (guardianGroup.children.length) {
      const ch = guardianGroup.children.pop();
      ch.traverse?.((m) => {
        if (m.isMesh) {
          m.geometry?.dispose?.();
          m.material?.dispose?.();
        }
      });
    }
    guardians.length = 0;
  }

  function buildGuardian(trial, idx) {
    const [sx, sz] = SITES[trial.targetSite] ?? [0, 24];
    const angle = idx * Math.PI + 0.35;
    const orbitR = 5.6 + idx * 1.4;
    const gx = sx + Math.cos(angle) * orbitR;
    const gz = sz + Math.sin(angle) * orbitR;
    const gy = (world?.ground?.(gx, gz) ?? 0) + 2.4;

    const group = new THREE.Group();
    group.position.set(gx, gy, gz);

    const coreMat = new THREE.MeshStandardMaterial({ color: '#8b887f', roughness: 0.78, metalness: 0.14 });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), coreMat);
    core.castShadow = true;
    group.add(core);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#5d5852', roughness: 0.85 });
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.05, 0.24), frameMat);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 2.05), frameMat);
    group.add(bar1, bar2);

    const eyeMat = new THREE.MeshBasicMaterial({ color: '#55ddff' });
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), eyeMat);
    eye.position.set(0, 0.12, 0.72);
    group.add(eye);

    const haloMat = new THREE.MeshBasicMaterial({ color: '#88e8ff', transparent: true, opacity: 0.85 });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.055, 8, 28), haloMat);
    halo.rotation.x = Math.PI / 2;
    group.add(halo);

    const slabMat = new THREE.MeshStandardMaterial({ color: '#7a746c', roughness: 0.82 });
    const slabs = [];
    for (let k = 0; k < 2; k++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.05, 0.14), slabMat);
      slab.position.set(k === 0 ? -1.55 : 1.55, 0, 0);
      slab.castShadow = true;
      group.add(slab);
      slabs.push(slab);
    }

    guardianGroup.add(group);
    const cfg = trial.guardians ?? {};
    guardians.push({
      group,
      core,
      coreMat,
      halo,
      haloMat,
      eyeMat,
      slabs,
      siteX: sx,
      siteZ: sz,
      angle,
      orbitR,
      pos: group.position,
      bobT: idx * 1.4,
      repairTimer: (cfg.repairIntervalSec ?? 10) * (0.65 + 0.35 * idx),
      repairCast: 0,
      knockTimer: 2.0 + idx * 1.5,
      telegraph: 0,
      stunTimer: 0,
    });
  }

  function launchFireworks(centerPos = null) {
    fireworksLaunched++;
    const base = centerPos
      ? new THREE.Vector3(centerPos.x, centerPos.y, centerPos.z)
      : new THREE.Vector3(-10, 6, 28);
    sound?.cue?.('combo', { id: 'fireworks' });
    for (let i = 0; i < 4; i++) {
      fwQueue.push({
        delay: i * 0.45,
        pos: new THREE.Vector3(
          base.x + (Math.random() - 0.5) * 14,
          Math.max(base.y, 5) + 9 + Math.random() * 5,
          base.z + (Math.random() - 0.5) * 14
        ),
        col: FIREWORK_COLORS[i % FIREWORK_COLORS.length],
      });
    }
  }

  function stepFireworks(realDt) {
    if (!fx || !fwQueue.length) return;
    for (let i = fwQueue.length - 1; i >= 0; i--) {
      const item = fwQueue[i];
      item.delay -= realDt;
      if (item.delay > 0) continue;
      const p = item.pos;
      const c = item.col;
      sound?.cue?.('fireBurst', { p, big: 0.7, water: false });
      for (let q = 0; q < 55; q++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const sp = 5 + 9 * Math.random();
        fx.spawn({
          kind: q % 3 === 0 ? 3 : 1,
          x: p.x,
          y: p.y,
          z: p.z,
          vx: Math.sin(phi) * Math.cos(theta) * sp,
          vy: Math.cos(phi) * sp + 2.5,
          vz: Math.sin(phi) * Math.sin(theta) * sp,
          life: 0.85 + 0.65 * Math.random(),
          size: [0.16, 0.02],
          colour: q % 4 === 0 ? [1, 0.96, 0.85] : c,
          grav: -5,
          drag: 0.8,
        });
      }
      fwQueue.splice(i, 1);
    }
  }

  function evaluateStars(trial) {
    let earned = 0;
    for (const s of trial.stars) {
      if (sitePct < (s.destructionPct ?? 0)) continue;
      if (s.minRemainingSec !== undefined && remainingSec < s.minRemainingSec) continue;
      if (s.maxCasts !== undefined && castsUsed > s.maxCasts) continue;
      if (s.special === 'single_cleave_multi_cut' && !singleCleaveMultiCut) continue;
      if (s.noKnockback && knockedBack) continue;
      if (s.minCombos !== undefined && combosInTrial < s.minCombos) continue;
      earned = Math.max(earned, s.star);
    }
    return earned;
  }

  function finishTrial() {
    if (completed || activeIndex < 0) return;
    completed = true;
    const trial = TRIAL_LEVELS[activeIndex];
    stars = evaluateStars(trial);
    if (stars > (bestStars[trial.id] ?? 0)) {
      bestStars[trial.id] = stars;
      saveStars();
    }
    spells?.release?.();
    if (stars >= 1) {
      const [sx, sz] = SITES[trial.targetSite] ?? [0, 28];
      launchFireworks({ x: sx, y: (world?.ground?.(sx, sz) ?? 0) + 5, z: sz });
    }
    document.exitPointerLock?.();

    if (resultEl) {
      const starGlyphs = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      const hasNext = activeIndex + 1 < TRIAL_LEVELS.length;
      const conds = trial.stars.map((s) => {
        const hit = stars >= s.star;
        return `<div class="tr-cond ${hit ? 'hit' : ''}">${'★'.repeat(s.star)} ${s.label}</div>`;
      }).join('');
      resultEl.innerHTML = `<div class="tr-title">${trial.title} · ${stars >= 1 ? '试炼通过' : '时间耗尽'}</div>
        <div class="tr-stars">${starGlyphs}</div>
        <div class="tr-stats">目标「${trial.targetName}」破坏度：<b>${sitePct.toFixed(1)}%</b> · 用时 ${(trial.timeLimitSec - remainingSec).toFixed(1)}s · 施法 ${castsUsed} 次</div>
        <div class="tr-conds">${conds}</div>
        <div class="tr-actions">
          ${hasNext ? '<button data-action="next">下一关</button>' : ''}
          <button data-action="retry">重试本关</button>
          <button data-action="exit">返回沙盒</button>
        </div>`;
      resultEl.hidden = false;
    }
    onFinish?.({ trial, stars, sitePct, castsUsed });
  }

  function renderHud(trial) {
    if (!hudEl) return;
    const nextGoal = trial.stars.find((s) => stars < s.star) ?? trial.stars[trial.stars.length - 1];
    const goalPct = Math.max(1, nextGoal?.destructionPct ?? 100);
    const barPct = Math.min(100, Math.round((sitePct / goalPct) * 100));
    const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const remStr = Math.max(0, Math.ceil(remainingSec));
    const guardianLine = guardians.length
      ? `守卫状态：${guardians.every((g) => g.stunTimer > 0) ? '<span class="st-stun">已击晕</span>' : '<span class="st-act">巡逻修缮中</span>'}`
      : '';
    const sig = `${trial.id}|${remStr}|${sitePct.toFixed(1)}|${stars}|${castsUsed}|${guardianLine}`;
    if (sig === hudCache) return;
    hudCache = sig;

    hudEl.innerHTML = `<div class="th-head"><span>${trial.title}</span><b class="th-stars">${starStr}</b></div>
      <div class="th-meta"><span>目标：${trial.targetName}</span><span>剩余 <b>${remStr}s</b></span></div>
      <div class="th-bar"><div class="th-fill" style="width:${barPct}%"></div></div>
      <div class="th-nums"><span>破坏度 <b>${sitePct.toFixed(1)}%</b></span><span>施法 ${castsUsed} 次</span></div>
      <div class="th-goal">${nextGoal?.label ?? ''}${guardianLine ? ` · ${guardianLine}` : ''}</div>
      <div class="th-tip">${trial.tip}</div>`;
    hudEl.hidden = false;
  }

  function start(index = 0) {
    const idx = Math.max(0, Math.min(TRIAL_LEVELS.length - 1, index));
    activeIndex = idx;
    completed = false;
    hudCache = '';
    const trial = TRIAL_LEVELS[idx];
    remainingSec = trial.timeLimitSec;
    castsUsed = 0;
    sitePct = 0;
    stars = 0;
    knockedBack = false;
    singleCleaveMultiCut = false;
    combosInTrial = 0;
    guardianStuns = 0;
    guardianRepairs = 0;

    clearGuardians();
    if (resultEl) resultEl.hidden = true;
    onResetMeadow?.();

    const [tx, tz] = SITES[trial.targetSite] ?? [0, 24];
    const [sx, sz] = SITE_SPAWNS[trial.targetSite] ?? [0, 40];
    walker?.place?.(sx, sz, Math.atan2(tx - sx, tz - sz));
    if (walker) walker.pitch = 0.06;

    spells?.setAllowedSpells?.(trial.allowedSpells);
    const gCount = trial.guardians?.count ?? 0;
    for (let i = 0; i < gCount; i++) buildGuardian(trial, i);

    renderHud(trial);
    onToast?.(`${trial.title} 开始！（限时 ${trial.timeLimitSec}s）`, 2200);
    return trial;
  }

  function exit() {
    activeIndex = -1;
    completed = false;
    hudCache = '';
    clearGuardians();
    spells?.setAllowedSpells?.(null);
    if (hudEl) hudEl.hidden = true;
    if (resultEl) resultEl.hidden = true;
  }

  function restart() {
    if (activeIndex < 0) return;
    start(activeIndex);
  }

  function update(dt, realDt = dt) {
    stepFireworks(realDt);
    if (activeIndex < 0) return;
    const trial = TRIAL_LEVELS[activeIndex];
    if (!trial || completed) return;

    remainingSec = Math.max(0, remainingSec - realDt);
    const sStats = ruin?.destructionStats?.(trial.targetSite);
    sitePct = sStats?.pct ?? 0;
    stars = evaluateStars(trial);

    // Update procedural Stone Guardians
    const cfg = trial.guardians ?? {};
    for (const g of guardians) {
      g.bobT += dt;
      if (g.stunTimer > 0) {
        g.stunTimer = Math.max(0, g.stunTimer - dt);
        g.coreMat.color.set('#79c8ff');
        g.haloMat.color.set('#b8ebff');
        g.eyeMat.color.set('#79c8ff');
        g.group.rotation.y += dt * 0.4;
        const gy = (world?.ground?.(g.pos.x, g.pos.z) ?? 0) + 1.35 + Math.sin(g.bobT * 5) * 0.08;
        g.pos.y += (gy - g.pos.y) * Math.min(1, dt * 6);
        continue;
      }

      g.angle += dt * 0.35;
      const tx = g.siteX + Math.cos(g.angle) * g.orbitR;
      const tz = g.siteZ + Math.sin(g.angle) * g.orbitR;
      const ty = (world?.ground?.(tx, tz) ?? 0) + 2.4 + Math.sin(g.bobT * 2.4) * 0.3;
      g.pos.x += (tx - g.pos.x) * Math.min(1, dt * 3);
      g.pos.z += (tz - g.pos.z) * Math.min(1, dt * 3);
      g.pos.y += (ty - g.pos.y) * Math.min(1, dt * 4);
      g.group.rotation.y += dt * 1.1;
      g.slabs[0].rotation.y = Math.sin(g.bobT * 2) * 0.35;
      g.slabs[1].rotation.y = -Math.sin(g.bobT * 2) * 0.35;

      // Knockback logic
      g.knockTimer = Math.max(0, g.knockTimer - dt);
      if (walker && g.telegraph > 0) {
        g.telegraph -= dt;
        g.coreMat.color.set('#c46858');
        g.haloMat.color.set('#ff4848');
        g.eyeMat.color.set('#ff4848');
        if (g.telegraph <= 0) {
          const dx = walker.feet.x - g.pos.x;
          const dz = walker.feet.z - g.pos.z;
          const dist = Math.hypot(dx, dz) || 1;
          if (dist <= (cfg.knockbackRadiusM ?? 6.5) + 1.5) {
            walker.vel.x += (dx / dist) * 11;
            walker.vel.z += (dz / dist) * 11;
            walker.vel.y = Math.max(walker.vel.y, 3.6);
            walker.grounded = false;
            spells?.release?.();
            knockedBack = true;
            sound?.cue?.('windThrow', { charge: 0.7 });
            onToast?.('⚡ 被石像守卫气浪震退！', 1800);
          }
          if (fx) {
            for (let k = 0; k < 22; k++) {
              const a = (k / 22) * Math.PI * 2;
              fx.spawn({ kind: 1, x: g.pos.x, y: g.pos.y, z: g.pos.z, vx: Math.cos(a) * 9, vy: 0.5, vz: Math.sin(a) * 9, life: 0.45, size: [0.1, 0.02], colour: [1, 0.38, 0.32] });
            }
          }
          g.knockTimer = cfg.knockbackCooldownSec ?? 8;
        }
      } else if (walker && g.knockTimer <= 0 && Math.hypot(walker.feet.x - g.pos.x, walker.feet.z - g.pos.z) <= (cfg.knockbackRadiusM ?? 6.5)) {
        g.telegraph = 0.65;
      } else if (g.repairCast > 0) {
        g.repairCast -= dt;
        g.coreMat.color.set('#b89d6b');
        g.haloMat.color.set('#ffe066');
        g.eyeMat.color.set('#ffe066');
        if (fx && Math.random() < 16 * dt) {
          fx.spawn({ kind: 3, x: g.pos.x + fx.rnd(0.8), y: g.pos.y + 0.3, z: g.pos.z + fx.rnd(0.8), vx: (g.siteX - g.pos.x) * 0.8, vy: 0.6, vz: (g.siteZ - g.pos.z) * 0.8, life: 0.6, size: [0.1, 0.02], colour: [1, 0.88, 0.42] });
        }
        if (g.repairCast <= 0) {
          const rep = ruin?.repairSite?.(trial.targetSite, 5);
          if ((rep?.repaired ?? 0) > 0) {
            guardianRepairs += rep.repaired;
            onToast?.('石像守卫修复了部分残垣！', 1800);
          }
          g.repairTimer = cfg.repairIntervalSec ?? 10;
        }
      } else {
        g.coreMat.color.set('#8b887f');
        g.haloMat.color.set('#88e8ff');
        g.eyeMat.color.set('#55ddff');
        if (sitePct > 0.5) {
          g.repairTimer -= dt;
          if (g.repairTimer <= 0) g.repairCast = cfg.repairCastSec ?? 2.5;
        }
      }
    }

    renderHud(trial);
    if (stars === 3 || remainingSec <= 0) finishTrial();
  }

  function onSpellCast() {
    if (activeIndex < 0 || completed) return;
    castsUsed++;
  }

  function onCleavePieces(pieces) {
    if (activeIndex < 0 || completed) return;
    if ((pieces ?? 0) >= 12) singleCleaveMultiCut = true;
  }

  function onComboTriggered() {
    if (activeIndex < 0 || completed) return;
    combosInTrial++;
  }

  function onSpellImpact({ key, pos, radius = 4 } = {}) {
    if (activeIndex < 0 || completed || !guardians.length) return;
    if (!['gather', 'frost', 'explosion', 'zenith', 'hollow', 'fire', 'time'].includes(key)) return;
    const trial = TRIAL_LEVELS[activeIndex];
    const dur = trial?.guardians?.stunDurationSec ?? 5.0;
    let stunnedAny = false;
    for (const g of guardians) {
      if (g.stunTimer > 0.5) continue;
      const hitByTime = key === 'time';
      const dist = pos ? Math.hypot(g.pos.x - pos.x, g.pos.y - pos.y, g.pos.z - pos.z) : Infinity;
      if (hitByTime || dist <= radius + 3.2) {
        g.stunTimer = dur;
        g.repairCast = 0;
        g.telegraph = 0;
        guardianStuns++;
        stunnedAny = true;
        if (fx) {
          for (let k = 0; k < 20; k++) {
            const a = (k / 20) * Math.PI * 2;
            fx.spawn({ kind: 3, x: g.pos.x + Math.cos(a) * 1.2, y: g.pos.y, z: g.pos.z + Math.sin(a) * 1.2, vx: Math.cos(a) * 3, vy: 2, vz: Math.sin(a) * 3, life: 0.65, size: [0.12, 0.03], colour: [0.55, 0.9, 1] });
          }
        }
      }
    }
    if (stunnedAny) {
      sound?.cue?.('iceShatter', {});
      onToast?.('⚡ 石像守卫已被击晕！', 1800);
    }
  }

  resultEl?.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('button[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;
    if (act === 'next' && activeIndex + 1 < TRIAL_LEVELS.length) start(activeIndex + 1);
    else if (act === 'retry') restart();
    else if (act === 'exit') exit();
  });

  function renderMenuHtml() {
    return `<div class="trials-intro">${TRIAL_LEVELS.map((t, idx) => {
      const s = bestStars[t.id] ?? 0;
      const starStr = '★'.repeat(s) + '☆'.repeat(3 - s);
      const spellNames = t.allowedSpells.length >= 12
        ? '全部 12 法术'
        : t.allowedSpells.map((k) => spellByKey[k]?.nameZh ?? k).join(' / ');
      return `<div class="trial-row-meta"><b>${t.title}</b> <small>${starStr} · ${t.targetName} · ${t.timeLimitSec}s · ${spellNames}</small></div>`;
    }).join('')}</div>`;
  }

  return {
    start,
    exit,
    restart,
    update,
    launchFireworks,
    onSpellCast,
    onCleavePieces,
    onComboTriggered,
    onSpellImpact,
    renderMenuHtml,
    get active() { return activeIndex >= 0; },
    get activeIndex() { return activeIndex; },
    get bestStars() { return { ...bestStars }; },
    get state() {
      return {
        active: activeIndex >= 0,
        trialId: TRIAL_LEVELS[activeIndex]?.id ?? null,
        completed,
        remainingSec: Number(remainingSec.toFixed(1)),
        sitePct,
        castsUsed,
        stars,
        knockedBack,
        singleCleaveMultiCut,
        combosInTrial,
        guardianCount: guardians.length,
        guardianStuns,
        guardianRepairs,
        fireworksLaunched,
      };
    },
  };
}
