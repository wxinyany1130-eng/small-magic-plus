// The spells, and casting them.
//
// The staff holds one spell at a time (1 to 4, or the wheel). The left button casts it: some are thrown when the
// button is let go, and are bigger the longer it was held; some pour for as long as it is held.
//   Fire    thrown. A bolt that bursts where it lands and sets light to what will burn. Held: a ball of it.
//   Frost   poured. Cold that whitens the grass, puts out fire, freezes water hard enough to walk on, rimes a tree.
//   Wind    thrown. A gust that lays the grass flat ahead, strips leaves, and drives fire on. Held: a longer, wider one.
//   Growth  poured. What was burnt or frozen comes back, and more: long grass, and flowers where there were none.
//   Tornado  called down over a place (twister.js), then led about by where the staff points for as long as the button is down.
//   Singularity  held open over a place for as long as the button is down (hole.js); let go, it shuts and throws out what it took.
//   Explosion  gathered: held for some seconds until it goes by itself (blast.js). Let go sooner and it comes to nothing.
//   Cleave  drawn: held while the staff is swept across what is to be cut, let go to cut it (cleave.js): a line, a
//           frozen instant, and everything it crossed comes apart along it.
// Every spell is a light, and where a poured one works it draws its seal on the ground.
import * as THREE from 'three';
import { createExtraSpells } from './spells-extra.js';

/** The Colossus is not finished: he is in the game only when the address says ?colossus. */
export const COLOSSUS = new URLSearchParams(location.search).has('colossus');
export const SPELLS = [
  { key: 'fire', name: 'Fire', label: '火焰 Fire', colour: '#ff7a1c', pour: false, sides: 3, art: '1' },
  { key: 'frost', name: 'Frost', label: '冰霜 Frost', colour: '#9fe6ff', pour: true, sides: 6, art: '2' },
  { key: 'wind', name: 'Wind', label: '风 Wind', colour: '#dffff0', pour: false, sides: 4, art: '3' },
  { key: 'growth', name: 'Growth', label: '生长 Growth', colour: '#7dff5a', pour: true, sides: 5, art: '4' },
  { key: 'explosion', name: 'Explosion', label: '爆炸 Explosion', colour: '#ff4a1c', pour: false, sides: 8, art: '5' },
  { key: 'singularity', name: 'Singularity', label: '奇点 Singularity', colour: '#a06bff', pour: false, sides: 7, art: '6' },
  { key: 'tornado', name: 'Tornado', label: '龙卷风 Tornado', colour: '#8fe0e4', pour: false, sides: 9, art: '7' },
  { key: 'time', name: 'Time', label: '时间 Time', colour: '#ffd98a', pour: false, sides: 12, art: '8' },
  { key: 'cleave', name: 'Cleave', label: '斩击切割 Cleave', colour: '#fff1c9', pour: false, sides: 2, art: '9' },
  { key: 'gather', name: 'Gather', label: '聚拢重组 Gather', colour: '#6be5ff', pour: false, sides: 6 },
  { key: 'zenith', name: 'Zenith', label: '天降光柱 Zenith', colour: '#ffe066', pour: false, sides: 10 },
  { key: 'hollow', name: 'Hollow', label: '穿透钻洞弹 Hollow', colour: '#4df2d6', pour: false, sides: 5 },
  { key: 'colossus', name: 'Colossus', label: '巨像 Colossus', colour: '#ffd27a', pour: false, sides: 10, sandbox: true },
].filter((s) => s.key !== 'colossus' || COLOSSUS);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createSpells({ world, air, fx, fire, staff, beam, ruin, blast, hole, twister, time, cleave, giant, scene, camera, walker, dom, skills = null, onSkillFeedback = null, getEnvModifiers = null, getAimDir = null, isActive = null, isThird = null, onSpellCast = null, onSpellImpact = null, onCleavePieces = null, onSelect }) {
  const U = air.uniforms, rnd = fx.rnd, cols = SPELLS.map((s) => new THREE.Color(s.colour));
  const dir = V(0, 0, -1), tip = V(0, 0, 0), tmp = V(0, 0, 0), flat = V(0, 0, 0), rayStart = V();
  const bolts = [], gusts = [], flash = { x: 0, y: -999, z: 0, power: 0, r: 1, c: [1, 1, 1] }, shock = { x: 0, z: 0, r: 1, power: 0 };
  let selected = 0, mouseDown = false, virtualDown = false, down = false, wasDown = false, prevPour = null, hold = 0, sealPower = 0, cooldown = 0, kick = 0, beamPower = 0, beamKind = 'frost', channel = false, tether = false, leash = false;
  const syncDown = () => { down = mouseDown || virtualDown; };
  let wasFullCharge = false, fullChargeShake = 0, pourHitT = 0, lastBlastPhase = 'idle', curUiCharge = 0;
  let allowedSet = null;
  const hitCounts = { wood: 0, stone: 0, grass: 0, air: 0, fullCharge: 0, iceShatter: 0 };
  const beamTo = V(0, 0, -1);
  const select = (i, stepDir = 0) => {
    let next = ((i % SPELLS.length) + SPELLS.length) % SPELLS.length;
    if (allowedSet && !allowedSet.has(SPELLS[next].key)) {
      if (stepDir) {
        let found = -1;
        for (let s = 1; s < SPELLS.length; s++) {
          const cand = (((selected + stepDir * s) % SPELLS.length) + SPELLS.length) % SPELLS.length;
          if (allowedSet.has(SPELLS[cand].key)) { found = cand; break; }
        }
        if (found < 0) return;
        next = found;
      } else {
        onSkillFeedback?.({ reason: 'locked', label: SPELLS[next].label });
        return;
      }
    }
    if (time && time.phase !== 'idle' && next !== selected) time.end();
    if (channel) { channel = false; blast.cancel(); }
    if (tether) { tether = false; hole.release(); }
    if (leash) { leash = false; twister.release(); }
    cleave?.cancel();
    if (giant?.busy && giant.phase !== 'after') giant.clear();
    selected = next;
    hold = 0;
    wasFullCharge = false;
    wasDown = false;
    prevPour = null;
    onSelect?.(selected);
  };
  if (dom) {
    dom.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (isActive && !isActive()) return;
      mouseDown = true; syncDown();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) { mouseDown = false; syncDown(); } });
    addEventListener('blur', () => { mouseDown = false; virtualDown = false; syncDown(); });
    addEventListener('keydown', (e) => { const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'].indexOf(e.code); if (n >= 0 && n < SPELLS.length) select(n); });
    dom.addEventListener('wheel', (e) => { const s = Math.sign(e.deltaY); if (s) select(selected + s, s); });
  }
  let lit = false;
  let heard = null;
  const cast = { key: 'fire', holding: false, charge: 0, pour: null, target: null, spread: 0, water: false };
  const lamp = (i, x, y, z, r, c, power) => { if (power > 0.004) lit = true; U.uLamp.value[i].set(x, y, z, r); U.uLampCol.value[i].set(c[0] * power, c[1] * power, c[2] * power); };

  const groveGroup = new THREE.Group();
  scene?.add(groveGroup);
  function clearGrove() {
    while (groveGroup.children.length) {
      const g = groveGroup.children.pop();
      g.traverse?.((c) => {
        if (c.isMesh) {
          c.geometry?.dispose?.();
          c.material?.dispose?.();
        }
      });
    }
  }

  function triggerComboEffect(recipe, rawPos = null) {
    if (!recipe) return;
    flat.set(dir.x, 0, dir.z);
    if (flat.lengthSq() < 1e-4) flat.set(0, 0, -1);
    else flat.normalize();
    const p = rawPos ? V(rawPos.x, rawPos.y, rawPos.z) : walker.feet.clone().addScaledVector(flat, 10);
    p.y = Math.max(world.ground(p.x, p.z), world.water);

    if (recipe.id === 'fire_tornado') {
      fire.ignite(p.x, p.z, 9, 1.0);
      ruin?.blast?.(p, 9.5, 1.35);
      for (let i = 0; i < 75; i++) {
        const a = (i / 75) * Math.PI * 6, r = 0.6 + (i / 75) * 4.5, h = (i / 75) * 14;
        fx.spawn({ kind: i % 2 ? 0 : 1, x: p.x + Math.cos(a) * r, y: p.y + h * 0.45, z: p.z + Math.sin(a) * r, vx: -Math.sin(a) * 6, vy: 5 + 6 * Math.random(), vz: Math.cos(a) * 6, life: 0.9 + 0.6 * Math.random(), size: [0.35, 0.08], colour: [1, 0.64, 0.14] });
      }
      Object.assign(flash, { x: p.x, y: p.y + 3, z: p.z, power: 1, r: 22, c: [2.6, 1.05, 0.25] });
    } else if (recipe.id === 'singularity_explosion') {
      ruin?.blast?.(p, 18, 2.35);
      fullChargeShake = Math.max(fullChargeShake, 0.9);
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.283, sp = 8 + 16 * Math.random();
        fx.spawn({ kind: 1, x: p.x, y: p.y + 1.2, z: p.z, vx: Math.cos(a) * sp, vy: 2 + 12 * Math.random(), vz: Math.sin(a) * sp, life: 0.75 + 0.5 * Math.random(), size: [0.09, 0.02], colour: i % 2 ? [0.76, 0.45, 1] : [1, 0.86, 0.4], grav: -8 });
      }
      Object.assign(flash, { x: p.x, y: p.y + 2, z: p.z, power: 1, r: 26, c: [1.8, 0.9, 2.6] });
      Object.assign(shock, { x: p.x, z: p.z, r: 14, power: 1 });
    } else if (recipe.id === 'blizzard') {
      world.mark(p.x, p.z, 12, 1, 1.0);
      ruin?.freezeAt?.(p, 12, 11.5);
      fire.quench(p.x, p.z, 12);
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.283, r = 1 + 10 * Math.random(), sp = 4 + 8 * Math.random();
        fx.spawn({ kind: i % 3 === 0 ? 2 : 3, x: p.x + Math.cos(a) * r, y: p.y + 0.4 + Math.random() * 4.5, z: p.z + Math.sin(a) * r, vx: -Math.sin(a) * sp, vy: rnd(1.5), vz: Math.cos(a) * sp, life: 1.0 + 0.6 * Math.random(), size: [0.16, 0.04], colour: [0.76, 0.94, 1], alpha: 0.65 });
      }
      Object.assign(flash, { x: p.x, y: p.y + 2, z: p.z, power: 0.85, r: 18, c: [0.55, 1.3, 2.2] });
    } else if (recipe.id === 'ancient_grove') {
      fire.regrow(p.x, p.z, 16, 4.0);
      world.mark(p.x, p.z, 16, 3, 1.5);
      ruin?.thawAt?.(p, 16);
      skills?.restoreMana?.(30);
      for (let t = 1; t < world.trees.length; t++) {
        const tree = world.trees[t];
        if (Math.hypot(tree.x - p.x, tree.z - p.z) < 22) {
          tree.burnt = 0; tree.frost = 0; tree.burning = 0; world.treeChanged(tree);
        }
      }
      if (scene) {
        const leafColors = ['#4f9a38', '#68b845', '#90cc4e'];
        for (let k = 0; k < 3; k++) {
          const ang = (k / 3) * Math.PI * 2 + 0.4, rad = 5 + k * 1.8;
          const tx = p.x + Math.cos(ang) * rad, tz = p.z + Math.sin(ang) * rad;
          const ty = Math.max(world.ground(tx, tz), world.water);
          const treeObj = new THREE.Group();
          treeObj.position.set(tx, ty, tz);
          const h = 4.2 + k * 0.7;
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.34, h, 8),
            new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 0.92 })
          );
          trunk.position.y = h * 0.5;
          trunk.castShadow = true;
          treeObj.add(trunk);
          for (let c = 0; c < 3; c++) {
            const cr = 1.5 - c * 0.25;
            const puff = new THREE.Mesh(
              new THREE.IcosahedronGeometry(cr, 1),
              new THREE.MeshStandardMaterial({ color: leafColors[(k + c) % leafColors.length], roughness: 0.82 })
            );
            puff.position.set((c - 1) * 0.65, h * 0.82 + c * 0.75, c % 2 ? -0.45 : 0.45);
            puff.castShadow = true;
            treeObj.add(puff);
          }
          groveGroup.add(treeObj);
        }
      }
      for (let i = 0; i < 80; i++) {
        const a = Math.random() * 6.283, r = Math.random() * 11;
        fx.spawn({ kind: 3, x: p.x + Math.cos(a) * r, y: p.y + 0.2 + Math.random() * 2, z: p.z + Math.sin(a) * r, vx: rnd(1.2), vy: 2 + 4 * Math.random(), vz: rnd(1.2), life: 1.2 + 0.6 * Math.random(), size: [0.16, 0.04], colour: i % 2 ? [0.55, 1, 0.4] : [1, 0.9, 0.42] });
      }
    }
  }

  function emitHit(kind, p, intensity = 1) {
    hitCounts[kind] = (hitCounts[kind] ?? 0) + 1;
    if (kind === 'wood') {
      for (let i = 0; i < 10; i++) fx.spawn({ kind: 4, x: p.x + rnd(0.4), y: p.y + 0.25 + Math.random() * 0.4, z: p.z + rnd(0.4), vx: rnd(4), vy: 2 + 4 * Math.random(), vz: rnd(4), life: 0.75, size: [0.07, 0.04], colour: [0.74, 0.52, 0.28], grav: -8, spin: rnd(10) });
      heard?.('hitWood', { p, intensity });
    } else if (kind === 'stone') {
      for (let i = 0; i < 8; i++) fx.spawn({ kind: 2, x: p.x + rnd(0.4), y: p.y + 0.2, z: p.z + rnd(0.4), vx: rnd(2), vy: 0.8 + 1.8 * Math.random(), vz: rnd(2), life: 0.85, size: [0.3, 1.0], colour: [0.78, 0.74, 0.68], alpha: 0.35 });
      for (let i = 0; i < 8; i++) fx.spawn({ kind: 1, x: p.x + rnd(0.3), y: p.y + 0.2, z: p.z + rnd(0.3), vx: rnd(5), vy: 2 + 5 * Math.random(), vz: rnd(5), life: 0.45, size: [0.05, 0.015], colour: [1, 0.86, 0.55], grav: -9 });
      heard?.('hitStone', { p, intensity });
    } else if (kind === 'grass') {
      for (let i = 0; i < 10; i++) fx.spawn({ kind: 4, x: p.x + rnd(0.5), y: p.y + 0.15, z: p.z + rnd(0.5), vx: rnd(3), vy: 2 + 3 * Math.random(), vz: rnd(3), life: 0.8, size: [0.06, 0.05], colour: [0.36, 0.72, 0.2], grav: -6, spin: rnd(9) });
      heard?.('hitGrass', { p, intensity });
    } else {
      for (let i = 0; i < 6; i++) fx.spawn({ kind: 3, x: p.x + rnd(0.4), y: p.y + rnd(0.4), z: p.z + rnd(0.4), vx: rnd(1.5), vy: rnd(1.5), vz: rnd(1.5), life: 0.35, size: [0.07, 0.02], colour: [0.85, 0.92, 1] });
      heard?.('hitAir', { p, intensity });
    }
  }

  const extra = scene ? createExtraSpells({
    world, fx, fire, ruin, scene,
    getModifiers: (key) => skills?.getModifiers(key),
    heard: (w, o) => heard?.(w, o),
    onImpact: (type, pos, intensity, meta = {}) => {
      if ((meta.shattered ?? 0) > 0) hitCounts.iceShatter += meta.shattered;
      let kind = 'air';
      if (meta.mat === 'wood' || (meta.woodCount ?? 0) > (meta.stoneCount ?? 0)) kind = 'wood';
      else if ((meta.hitCount ?? 0) > 0 || (meta.stoneCount ?? 0) > 0 || (meta.thrown ?? 0) > 0 || meta.reform) kind = 'stone';
      else if (meta.mat === 'grass' || world.ground(pos.x, pos.z) >= world.water) kind = 'grass';
      emitHit(kind, pos, intensity);
      const extraKey = type.startsWith('gather') ? 'gather' : type.startsWith('hollow') ? 'hollow' : 'zenith';
      if ((meta.hitCount ?? 0) > 0 || (meta.thrown ?? 0) > 0 || meta.reform) {
        skills?.awardHitXp(extraKey);
      }
      onSpellImpact?.({ key: extraKey, pos, radius: meta.radius ?? 4 });
    },
  }) : null;

  // --- fire ---
  function throwFire(charge, hit, mod = { level: 1, radiusMult: 1, powerMult: 1 }) {
    heard?.('fireThrow', { charge });
    const big = charge, speed = 36 - 12 * big, to = tmp.copy(hit.point).sub(tip), far = to.length();
    const v = to.normalize().multiplyScalar(speed); v.y += (far / speed) * 1.6;
    bolts.push({ p: tip.clone(), v: v.clone(), life: 0, big, mod });
    kick = 0.6 + 0.6 * big; cooldown = 0.25;
    skills?.consumeCast('fire', hit.none ? tip : hit.point, { discrete: true });
    onSpellCast?.('fire');
    const sparks = mod.level >= 2 ? 22 : 14;
    for (let i = 0; i < sparks; i++) fx.spawn({ kind: 1, x: tip.x, y: tip.y, z: tip.z, vx: dir.x * 6 + rnd(3), vy: dir.y * 6 + rnd(3), vz: dir.z * 6 + rnd(3), life: 0.3 + 0.3 * Math.random(), size: [0.03, 0.01], colour: mod.level >= 3 ? [1, 0.92, 0.7] : [1, 0.6, 0.15], drag: 2 });
  }
  function burst(p, big, onBlock = false, mod = { level: 1, radiusMult: 1, powerMult: 1 }) {
    const onWater = world.ground(p.x, p.z) < world.water, r = (1.5 + 2.3 * big) * (mod?.radiusMult ?? 1);
    heard?.('fireBurst', { p, big, water: onWater });
    for (let i = 0, n = 70 + 150 * big; i < n; i++) {
      const a = Math.random() * 6.283, up = Math.random(), sp = (2 + 7 * Math.random()) * (1 + big);
      fx.spawn({ kind: 0, x: p.x + rnd(0.3), y: p.y + 0.2, z: p.z + rnd(0.3), vx: Math.cos(a) * sp * (1 - up * 0.6), vy: 1 + up * sp * 0.8, vz: Math.sin(a) * sp * (1 - up * 0.6), life: 0.35 + 0.55 * Math.random(), size: [0.5 + 0.6 * big, 1.0 + 1.3 * big], colour: mod?.level >= 3 ? [1, 0.95, 0.85] : [1, 1, 1], drag: 2.4 });
    }
    for (let i = 0, n = (40 + 90 * big) * (mod?.level >= 2 ? 1.4 : 1); i < n; i++) { const a = Math.random() * 6.283, sp = 4 + 12 * Math.random(); fx.spawn({ kind: 1, x: p.x, y: p.y + 0.3, z: p.z, vx: Math.cos(a) * sp, vy: 3 + 9 * Math.random(), vz: Math.sin(a) * sp, life: 0.8 + 1.2 * Math.random(), size: [0.045, 0.012], colour: [1, 0.6, 0.15], grav: -9, drag: 0.6 }); }
    for (let i = 0, n = 7 + 9 * big; i < n; i++) fx.spawn({ kind: 2, x: p.x + rnd(r * 0.5), y: p.y + 0.6 + Math.random(), z: p.z + rnd(r * 0.5), vx: rnd(1.2), vy: 1.8 + 1.8 * Math.random(), vz: rnd(1.2), life: 2.6 + 2 * Math.random(), size: [0.9 + big, 3.2 + 2.4 * big], colour: onWater ? [0.9, 0.93, 1] : [0.1, 0.1, 0.13], alpha: onWater ? 0.5 : 0.5, wind: 1, drag: 0.5 });
    fx.spawn({ kind: 6, x: p.x, y: p.y + 0.8, z: p.z, life: 0.28, size: [2 + 2.5 * big, 5 + 7 * big], colour: [1, 0.86, 0.55], alpha: 0.7 });
    fx.spawn({ kind: 6, x: p.x, y: p.y + 1.2, z: p.z, life: 1.3, size: [3 + 3 * big, 6 + 7 * big], colour: [1, 0.4, 0.08], alpha: 0.16 });
    Object.assign(flash, { x: p.x, y: p.y + 1, z: p.z, power: 1, r: 10 + 10 * big, c: [2.2, 1.0, 0.3] });
    Object.assign(shock, { x: p.x, z: p.z, r: 3.5 + 5.5 * big, power: 1 });
    // what is built of blocks is torn open by it
    const blockMat = ruin?.materialAt?.(p, 1.8 + big);
    ruin?.blast(p, (1.7 + 2.1 * big) * (mod?.radiusMult ?? 1), (1 + 0.9 * big) * (mod?.powerMult ?? 1));
    if (blockMat || onBlock) skills?.awardHitXp('fire');
    if ((ruin?.lastShattered ?? 0) > 0) { hitCounts.iceShatter += ruin.lastShattered; heard?.('iceShatter', { p }); }
    const thawedBlocks = ruin?.thawAt?.(p, r * 1.1) ?? 0;
    // it melts frost where it lands, and sets light to what will burn
    if (melt(p.x, p.z, r * 1.2) > 0 || thawedBlocks > 0) for (let i = 0; i < 10; i++) fx.spawn({ kind: 2, x: p.x + rnd(r), y: p.y + 0.5, z: p.z + rnd(r), vy: 2, life: 2, size: [0.8, 2.6], colour: [0.92, 0.95, 1], alpha: 0.4, wind: 0.6 });
    if (!onWater) fire.ignite(p.x, p.z, r, 0.6 * (mod?.powerMult ?? 1));
    for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t]; if (tree.clumps.some(([x, y, z, cr]) => Math.hypot(x - p.x, y - p.y, z - p.z) < cr + 0.6 + 1.5 * big)) { tree.frost = 0; fire.kindle(tree); world.treeChanged(tree); } }
    emitHit(blockMat ?? ((onBlock || !onWater) ? (onBlock ? 'stone' : 'grass') : 'air'), p, 0.9 + 0.5 * big);
    onSpellImpact?.({ key: 'fire', pos: p, radius: r });
  }
  /** Takes frost off the ground within r of a place. Says how much there was. */
  function melt(x, z, r) {
    const S = world.state; let had = 0;
    for (let j = Math.floor((z - r - S.z0) / S.cell); j <= (z + r - S.z0) / S.cell; j++) for (let i = Math.floor((x - r - S.x0) / S.cell); i <= (x + r - S.x0) / S.cell; i++) {
      if (i < 0 || j < 0 || i >= S.N || j >= S.N) continue;
      if (Math.hypot(S.x0 + (i + 0.5) * S.cell - x, S.z0 + (j + 0.5) * S.cell - z) < r) { had += S.data[(j * S.N + i) * 4 + 1]; S.data[(j * S.N + i) * 4 + 1] = 0; }
    }
    if (had) S.touch();
    return had;
  }

  // --- wind ---
  function throwWind(charge, hit, mod = { level: 1, radiusMult: 1, powerMult: 1 }) {
    heard?.('windThrow', { charge });
    flat.set(dir.x, 0, dir.z).normalize();
    const wide = (4.5 + 4.5 * charge) * (mod?.radiusMult ?? 1);
    const life = (1.1 + 0.8 * charge) * (1 + 0.15 * ((mod?.level ?? 1) - 1));
    gusts.push({ x: walker.feet.x + flat.x * 1.5, z: walker.feet.z + flat.z * 1.5, dx: flat.x, dz: flat.z, t: 0, life, wide, speed: 22, powerMult: (mod?.powerMult ?? 1) * (1 + 1.15 * charge), hit: new Set() });
    kick = 0.5 + 0.5 * charge; cooldown = 0.3;
    const targetPos = hit && !hit.none ? hit.point : tip.clone().addScaledVector(flat, 10);
    skills?.consumeCast('wind', targetPos, { discrete: true });
    onSpellCast?.('wind');
    for (let i = 0; i < (mod.level >= 2 ? 36 : 26); i++) fx.spawn({ kind: 5, x: tip.x + rnd(0.3), y: tip.y + rnd(0.3), z: tip.z + rnd(0.3), vx: dir.x * 26 + rnd(7), vy: dir.y * 26 + rnd(5), vz: dir.z * 26 + rnd(7), life: 0.22 + 0.15 * Math.random(), size: [0.012, 0.012], colour: [0.92, 1, 0.96], alpha: 0.5, rot: 30 + 30 * Math.random() });
    if (hit && !hit.none && hit.dist < 28) {
      const m = ruin?.materialAt?.(hit.point, 2.2);
      if (m) skills?.awardHitXp('wind');
      emitHit(m ?? (hit.ground ? 'grass' : 'air'), hit.point, 0.7 + 0.5 * charge);
    } else {
      emitHit('air', tip.clone().addScaledVector(dir, 3), 0.7 + 0.4 * charge);
    }
    onSpellImpact?.({ key: 'wind', pos: targetPos, radius: wide });
  }

  const api = {
    get selected() { return selected; }, select,
    setAllowedSpells(list) {
      allowedSet = list?.length ? new Set(list) : null;
      if (allowedSet && !allowedSet.has(SPELLS[selected].key)) {
        const firstIdx = SPELLS.findIndex((s) => allowedSet.has(s.key));
        if (firstIdx >= 0) select(firstIdx);
      }
      api.onAllowedChange?.(allowedSet);
    },
    get allowedSpells() { return allowedSet ? [...allowedSet] : null; },
    get cast() { return cast; }, set hear(fn) { heard = fn; },
    press(src = 'virtual') { if (src === 'mouse') mouseDown = true; else virtualDown = true; syncDown(); },
    release(src = 'all') { if (src === 'mouse') mouseDown = false; else if (src === 'virtual') virtualDown = false; else { mouseDown = false; virtualDown = false; } syncDown(); },
    get busy() { return bolts.length + gusts.length + (extra?.busy ?? 0); },
    get shake() { return fullChargeShake + (extra?.shake ?? 0); },
    get uiCharge() { return curUiCharge; },
    get hitCounts() { return hitCounts; },
    get groveCount() { return groveGroup.children.length; },
    triggerComboEffect,
    extra,
    /** Whatever is being cast or is in the air comes to nothing (the world is being put back). */
    reset() { bolts.length = 0; gusts.length = 0; channel = false; blast.reset?.(); if (!blast.reset) blast.cancel(); lastBlastPhase = 'idle'; tether = false; if (hole.busy) hole.release(); leash = false; if (twister.busy) twister.release(); cleave?.clear(); giant?.clear(); extra?.reset(); clearGrove(); mouseDown = false; virtualDown = false; down = false; wasDown = false; hold = 0; wasFullCharge = false; fullChargeShake = 0; cooldown = 0.4; flash.power = 0; shock.power = 0; },
    /** How bright the last burst still is to the eye, 0 to 1. */
    get glare() { return flash.power * flash.power * Math.max(0, 1 - Math.hypot(flash.x - camera.position.x, flash.z - camera.position.z) / 50); },
    blast, hole, twister, cleave, giant,
    update(dt, realDt = dt) {
      const spell = SPELLS[selected], col = cols[selected];
      const mod = skills?.getModifiers(spell.key) ?? { level: 1, radiusMult: 1, powerMult: 1, chargeSpeedMult: 1 };
      const useCursor = Boolean(mouseDown && !virtualDown && dom && document.pointerLockElement !== dom && getAimDir);
      if (!useCursor || !getAimDir(camera, dir)) camera.getWorldDirection(dir);
      staff.tip(camera, tip);
      rayStart.copy(camera.position);
      if (isThird?.()) rayStart.addScaledVector(dir, 3.6);
      const hit = world.aim(rayStart, dir, 70), reach = spell.key === 'frost' ? 17 : 34;
      // (a block of the ruin may stand nearer than the ground or a tree)
      const block = ruin ? ruin.ray(rayStart, dir, hit.dist) : null;
      if (block !== null) { hit.point.copy(rayStart).addScaledVector(dir, block); hit.dist = block; hit.ground = hit.water = hit.none = false; hit.tree = null; }
      cooldown = Math.max(0, cooldown - dt);
      fullChargeShake = Math.max(0, fullChargeShake - realDt * 1.8);
      pourHitT = Math.max(0, pourHitT - realDt);

      const preExtra = extra ? { ...extra.state } : null;
      const inProgress = (spell.key === 'gather' || spell.key === 'zenith' || spell.key === 'hollow')
        ? ((preExtra?.gatherHold ?? 0) > 0 || (preExtra?.zenithHold ?? 0) > 0 || (preExtra?.hollowHold ?? 0) > 0)
        : spell.key === 'time' ? (time?.phase !== 'idle')
        : spell.key === 'tornado' ? leash
        : spell.key === 'cleave' ? (cleave?.phase !== 'idle')
        : spell.key === 'colossus' ? Boolean(giant?.busy)
        : spell.key === 'singularity' ? tether
        : spell.key === 'explosion' ? channel
        : !spell.pour ? hold > 0
        : false;

      let allowDown = down && cooldown <= 0;
      if (down && !inProgress && skills) {
        const g = skills.canCast(spell.key);
        if (!g.ok) {
          if (!wasDown) {
            skills.noteBlocked(g.reason);
            onSkillFeedback?.({ ...g, key: spell.key, label: spell.label });
          }
          allowDown = false;
        }
      }
      wasDown = down;

      skills?.update(realDt, { pouringKey: (spell.pour && allowDown) ? spell.key : null });

      let power = 1, circle = 0, seal = 0, target = null;
      if (allowDown) hold += dt;
      const charge = Math.min(1, Math.max(0, (hold - 0.25) / (1.1 / mod.chargeSpeedMult)));
      const extraRes = extra ? extra.update(dt, realDt, { activeKey: spell.key, down: allowDown, camera, dir, tip, hit }) : { active: false, charge: 0, circle: 0, power: 1, target: null, seal: 0, sealRadius: 1, kick: 0 };

      if (preExtra && extra) {
        const postExtra = extra.state;
        if (preExtra.gatherHold > 0 && postExtra.gatherHold === 0) { skills?.consumeCast('gather', extraRes.target ?? (hit.none ? walker.feet : hit.point), { discrete: true }); onSpellCast?.('gather'); }
        if (preExtra.zenithHold > 0 && postExtra.zenithHold === 0) { skills?.consumeCast('zenith', extraRes.target ?? (hit.none ? walker.feet : hit.point), { discrete: true }); onSpellCast?.('zenith'); }
        if (preExtra.hollowHold > 0 && postExtra.hollowHold === 0) { skills?.consumeCast('hollow', hit.none ? tip : hit.point, { discrete: true }); onSpellCast?.('hollow'); }
      }

      if (spell.key === 'gather' || spell.key === 'zenith' || spell.key === 'hollow') {
        power = extraRes.power; circle = extraRes.circle; target = extraRes.target; seal = extraRes.seal;
        if (seal > 0) U.uSeal.value.z = extraRes.sealRadius;
        if (extraRes.kick > 0) { kick = extraRes.kick; cooldown = Math.max(cooldown, 0.35); }
        hold = 0;
      } else if (spell.key === 'time') {
        // Time: pressed it stops, held it is wound back, pressed again it is let go (time.js)
        const preTime = time?.phase ?? 'idle';
        time?.hold(preTime !== 'idle' ? down : allowDown, realDt, walker.feet, tip);
        if (preTime === 'idle' && time && time.phase !== 'idle') {
          skills?.consumeCast('time', hit.none ? walker.feet : hit.point, { discrete: true });
          onSpellCast?.('time');
          onSpellImpact?.({ key: 'time', pos: walker.feet, radius: 999 });
        }
        // (a bolt or a gust that was on its way when time was wound back is unmade)
        if (time?.phase === 'back') { bolts.length = 0; gusts.length = 0; }
        hold = 0;
        // (the seal another spell left on the ground would stand there for as long as time did: it goes out)
        if (time && time.phase !== 'idle') { power = 1.6 + 0.5 * time.back; circle = 1; sealPower = Math.max(0, sealPower - realDt * 2.5); }
      } else if (spell.key === 'tornado') {
        if (allowDown && (leash || !twister.busy)) {
          // where the staff points on the ground: it is called down there, and afterwards led toward there
          flat.set(dir.x, 0, dir.z).normalize();
          // (looking up at it, at the sky, leaves it where it is)
          const p = leash && hit.none ? tmp.copy(twister.base) : hit.none || hit.tree ? tmp.copy(camera.position).addScaledVector(flat, hit.tree ? hit.dist : 40) : tmp.copy(hit.point);
          if (!leash && Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 16) { p.x = camera.position.x + flat.x * 16; p.z = camera.position.z + flat.z * 16; }
          p.y = Math.max(world.ground(p.x, p.z), world.water);
          if (!leash) { leash = true; twister.begin(p); skills?.consumeCast('tornado', p, { discrete: true }); onSpellCast?.('tornado'); }
          if (twister.steer(p, dt)) { twister.release(); leash = false; cooldown = 2.5; }
        } else if (leash) { leash = false; twister.release(); cooldown = 2.5; }
        // (its circle is on the ground from the first instant, and is gone once it has struck)
        if (leash) {
          power = 1.2 + 0.15 * Math.sin(U.uNow.value * 12); circle = 0.25; target = twister.base; seal = twister.mark; U.uSeal.value.z = 8 * mod.radiusMult;
          if (mod.level >= 2 && Math.random() < 35 * dt) {
            const a = Math.random() * 6.283, r = 3 + Math.random() * 5 * mod.radiusMult;
            fx.spawn({ kind: 4, x: twister.base.x + Math.cos(a) * r, y: twister.base.y + 0.4 + Math.random() * 4, z: twister.base.z + Math.sin(a) * r, vx: -Math.sin(a) * 6, vy: 3, vz: Math.cos(a) * 6, life: 0.7, size: [0.1, 0.08], colour: mod.level >= 3 ? [0.65, 0.92, 1] : [0.55, 0.85, 0.75] });
          }
        }
        hold = 0;
      } else if (spell.key === 'cleave' && cleave) {
        // The Cleave: held, the staff draws its line across the view; let go, everything it crossed is cut (cleave.js)
        const was = cleave.phase;
        cleave.hold((cleave.phase !== 'idle' ? down : allowDown) && (cooldown <= 0 || cleave.phase !== 'idle'), camera.position, dir);
        if (cleave.phase === 'aim') { power = 1.1; circle = 0.25; }
        else if (cleave.phase === 'draw') {
          power = 1.1 + 0.8 * cleave.charge; circle = 0.3 + 0.7 * cleave.charge;
          // (light gathers at the staff's head as it draws, and is drawn out along the way it is swept)
          const n = 30 * realDt;
          for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) fx.spawn({ kind: 3, x: tip.x + rnd(0.04), y: tip.y + rnd(0.04), z: tip.z + rnd(0.04), vx: rnd(0.3), vy: rnd(0.3), vz: rnd(0.3), life: 0.25 + 0.2 * Math.random(), size: [0.06, 0.02], colour: [1, 0.95, 0.8] });
        } else if (cleave.phase === 'strike') { power = 1.6; circle = 1; }
        if (was === 'draw' && cleave.phase === 'strike') {
          kick = 1.5; cooldown = 0.9;
          skills?.consumeCast('cleave', hit.none ? walker.feet : hit.point, { discrete: true });
          onSpellCast?.('cleave');
          onCleavePieces?.(cleave.pieces ?? 0);
          if ((cleave.pieces ?? 0) > 0) skills?.awardHitXp('cleave');
          if (mod.level >= 2) {
            for (let i = 0; i < 24; i++) fx.spawn({ kind: 3, x: tip.x + rnd(0.3), y: tip.y + rnd(0.3), z: tip.z + rnd(0.3), vx: rnd(5), vy: rnd(5), vz: rnd(5), life: 0.4, size: [0.1, 0.02], colour: mod.level >= 3 ? [1, 0.9, 0.55] : [0.88, 0.7, 1] });
          }
        }
        hold = 0;
      } else if (spell.key === 'colossus' && giant) {
        // The Colossus: held, a giant is written behind them and raises his staff as they do; let go, his comes down (giant.js)
        giant.hold((giant.busy ? down : allowDown) && (cooldown <= 0 || giant.busy), walker.feet, walker.yaw);
        if (giant.charge > 0) { power = 1.3 + 1.3 * giant.charge; circle = 0.35 + 0.65 * giant.charge; }
        if (giant.aiming) { target = giant.aim; seal = 0.4 + 0.6 * giant.charge; U.uSeal.value.z = 5.5; }
        if (giant.kick > 1.5) { kick = 1.7; cooldown = 3.2; }
        if (giant.phase === 'strike') { power = 2.6; circle = 1; }
        hold = 0;
      } else if (spell.key === 'singularity') {
        if (allowDown && (tether || !hole.busy)) {
          if (!tether) {
            // over the place aimed at (never nearer than twenty-two metres)
            flat.set(dir.x, 0, dir.z).normalize();
            const p = hit.none ? tmp.copy(camera.position).addScaledVector(flat, 40) : tmp.copy(hit.point);
            if (Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 22) { p.x = camera.position.x + flat.x * 22; p.z = camera.position.z + flat.z * 22; }
            p.y = Math.max(world.ground(p.x, p.z), world.water);
            tether = true; hole.begin(p, camera.position);
            skills?.consumeCast('singularity', p, { discrete: true });
            onSpellCast?.('singularity');
          }
          if (hole.hold(dt)) {
            hole.release(); tether = false; cooldown = 3; kick = 1.3;
            if (mod.level >= 2) { ruin?.blast?.(hole.centre, 5 * mod.radiusMult, 0.7 * mod.powerMult); skills?.awardHitXp('singularity'); }
          }
        } else if (tether) {
          tether = false; hole.release(); cooldown = 3; kick = 1.3;
          if (mod.level >= 2) { ruin?.blast?.(hole.centre, 5 * mod.radiusMult, 0.7 * mod.powerMult); skills?.awardHitXp('singularity'); }
        }
        if (tether) { power = 1.5 + 0.2 * Math.sin(U.uNow.value * 16); circle = 0.3; target = hole.ground; seal = hole.power; U.uSeal.value.z = (6 + 2.6 * hole.radius) * mod.radiusMult; }
        hold = 0;
      } else if (spell.key === 'explosion') {
        if (allowDown && !blast.busy) {
          if (!channel) {
            // over the place aimed at (never nearer than sixteen metres: it is not a thing to stand under)
            flat.set(dir.x, 0, dir.z).normalize();
            const p = hit.none ? tmp.copy(camera.position).addScaledVector(flat, 45) : tmp.copy(hit.point);
            if (Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 16) { p.x = camera.position.x + flat.x * 16; p.z = camera.position.z + flat.z * 16; }
            p.y = Math.max(world.ground(p.x, p.z), world.water);
            channel = true; blast.begin(p);
          }
          if (blast.gather(dt * mod.chargeSpeedMult)) {
            blast.fire(); channel = false; cooldown = 2.5; kick = 1.6;
            skills?.consumeCast('explosion', blast.centre, { discrete: true });
            onSpellCast?.('explosion');
          }
        } else if (channel) { channel = false; blast.cancel(); }
        if (blast.charge > 0) { power = 2.4 + 0.4 * Math.sin(U.uNow.value * 18); circle = 0.4 + 0.6 * blast.charge; target = blast.centre; seal = blast.charge; U.uSeal.value.z = (4 + 8 * blast.charge) * mod.radiusMult; }
        hold = 0;
      } else if (!spell.pour) {
        // gathered while the button is held, and thrown when it is let go
        if (allowDown) {
          power = 1.3 + 1.7 * charge; circle = 0.35 + 0.65 * charge;
          if (spell.key === 'fire') {
            const n = (24 + 50 * charge) * dt;
            for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) fx.spawn({ kind: 0, x: tip.x + rnd(0.05), y: tip.y - 0.03, z: tip.z + rnd(0.05), vx: rnd(0.12), vy: 0.2 + 0.3 * Math.random(), vz: rnd(0.12), life: 0.2 + 0.18 * Math.random(), size: [0.022 + 0.04 * charge, 0.04 + 0.055 * charge], colour: [1, 1, 1], alpha: 0.9 });
            if (hit.ground && !hit.water) { seal = 0.5 + 0.5 * charge; target = hit.point; U.uSeal.value.z = (1.5 + 3.4 * charge) * mod.radiusMult; }
          } else {
            const n = 40 * dt * (0.4 + charge);
            for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) { const a = Math.random() * 6.283, r = 0.05 + 0.05 * Math.random(); fx.spawn({ kind: 5, x: tip.x + Math.cos(a) * r, y: tip.y + rnd(0.05), z: tip.z + Math.sin(a) * r, vx: -Math.sin(a) * 0.5, vy: rnd(0.1), vz: Math.cos(a) * 0.5, life: 0.3, size: [0.004, 0.004], colour: [0.9, 1, 0.95], alpha: 0.5 }); }
          }
        } else if (hold > 0) {
          if (spell.key === 'fire') throwFire(charge, hit, mod); else throwWind(charge, hit, mod);
          hold = 0;
        }
      } else if (allowDown) {
        const envMod = getEnvModifiers?.() ?? { frostRadiusMult: 1, frostPowerMult: 1 };
        power = 2.2 + 0.3 * Math.sin(U.uNow.value * 14); circle = 0.7;
        if (!hit.none && hit.dist < reach) { target = hit.point; seal = 1; U.uSeal.value.z = (spell.key === 'frost' ? 3.1 * envMod.frostRadiusMult : 3.4) * mod.radiusMult; }
        if (prevPour !== spell.key) { prevPour = spell.key; onSpellCast?.(spell.key); }
        skills?.consumeCast(spell.key, target ?? tip, { discrete: false, pourDt: dt });
        if (spell.key === 'frost') {
          // Cold streams from the staff to the place in lines that show against anything, with ice in it. Where it
          // lands it rolls outward along the ground, and the frost spreads from there for as long as it is poured.
          const far = Math.min(hit.dist, reach), spread = (1.2 + 4.3 * (1 - Math.exp(-hold * 0.55))) * mod.radiusMult * envMod.frostRadiusMult, n = 200 * dt * (mod.level >= 2 ? 1.25 : 1);
          for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) {
            const sp = 16 + 6 * Math.random(), wide = sp * 0.055, pick = Math.random(), life = Math.min(1.1, far / sp);
            const vx = dir.x * sp + rnd(wide), vy = dir.y * sp + rnd(wide), vz = dir.z * sp + rnd(wide);
            if (pick < 0.36) fx.spawn({ kind: 1, x: tip.x, y: tip.y, z: tip.z, vx, vy, vz, life, size: [0.03, 0.06], colour: Math.random() < 0.5 ? [0.3, 0.72, 1] : [0.75, 0.95, 1] });
            else if (pick < 0.6) fx.spawn({ kind: 3, x: tip.x, y: tip.y, z: tip.z, vx: vx * 0.95, vy: vy * 0.95, vz: vz * 0.95, life, size: [0.05, 0.11], colour: [0.85, 0.97, 1], drag: 0.1 });
            else if (pick < 0.8) fx.spawn({ kind: 6, x: tip.x, y: tip.y, z: tip.z, vx, vy, vz, life, size: [0.12, 0.75], colour: [0.25, 0.65, 1], alpha: 0.2 });
            else fx.spawn({ kind: 2, x: tip.x, y: tip.y, z: tip.z, vx, vy, vz, life: Math.min(0.9, far / sp), size: [0.07, 0.8], colour: [0.42, 0.66, 1], alpha: 0.3, drag: 0.2 });
          }
          if (target) {
            U.uSeal.value.z = spread;
            const floor = (x, z) => Math.max(world.ground(x, z), world.water);
            world.mark(target.x, target.z, spread, 1, dt * 1.3 * mod.powerMult * envMod.frostPowerMult);
            ruin?.freezeAt?.(target, spread * 0.95, 7.5 * mod.powerMult * envMod.frostPowerMult);
            if (fire.quench(target.x, target.z, spread * 0.9)) for (let i = 0; i < 3; i++) fx.spawn({ kind: 2, x: target.x + rnd(1.5), y: target.y + 0.4, z: target.z + rnd(1.5), vy: 2.2, life: 1.8, size: [0.6, 2.2], colour: [0.92, 0.95, 1], alpha: 0.4, wind: 0.5 });
            if (pourHitT <= 0) {
              pourHitT = 0.38;
              const mat = ruin?.materialAt?.(target, 1.8);
              if (mat) skills?.awardHitXp('frost');
              emitHit(mat ?? (hit.ground ? 'grass' : 'air'), target, 0.7);
              onSpellImpact?.({ key: 'frost', pos: target, radius: spread });
            }
            // cold rolling outward over the ground from where it lands: mist that keeps low, and lines of it
            const n2 = 46 * dt;
            for (let q = Math.floor(n2) + (Math.random() < n2 % 1 ? 1 : 0); q > 0; q--) {
              const a = Math.random() * 6.283, r = spread * 0.2 * Math.random(), x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r, sp = 2.4 + 3 * Math.random();
              fx.spawn({ kind: 2, x, y: floor(x, z) + 0.2, z, vx: Math.cos(a) * sp, vy: 0.15, vz: Math.sin(a) * sp, life: 0.8 + 0.6 * Math.random(), size: [0.25, 1.0], colour: [0.48, 0.7, 1], alpha: 0.2, drag: 0.9 });
            }
            const n3 = 34 * dt;
            for (let q = Math.floor(n3) + (Math.random() < n3 % 1 ? 1 : 0); q > 0; q--) {
              const a = Math.random() * 6.283, r = spread * 0.12, x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r, sp = 6 + 3 * Math.random();
              fx.spawn({ kind: 5, x, y: floor(x, z) + 0.14, z, vx: Math.cos(a) * sp, vy: 0, vz: Math.sin(a) * sp, life: Math.min(1.1, (spread * 0.9) / sp), size: [0.012, 0.012], colour: [0.35, 0.78, 1], alpha: 0.8, rot: 14 + 12 * Math.random() });
            }
            // and crystals glinting where the frost has just reached
            const n4 = 40 * dt;
            for (let q = Math.floor(n4) + (Math.random() < n4 % 1 ? 1 : 0); q > 0; q--) { const a = Math.random() * 6.283, r = spread * (0.75 + 0.25 * Math.random()), x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r; fx.spawn({ kind: 3, x, y: floor(x, z) + 0.1 + 0.4 * Math.random(), z, vy: 0.5, life: 0.6, size: [0.07, 0.02], colour: [0.8, 0.95, 1] }); }
            for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t]; if (tree === hit.tree || Math.hypot(tree.x - target.x, tree.z - target.z) < spread * 0.7) { tree.frost = Math.min(1, tree.frost + dt * (tree === hit.tree ? 0.7 : 0.35)); if (tree.frost > 0.4) tree.burning = 0; world.treeChanged(tree); } }
          } else if (pourHitT <= 0) {
            pourHitT = 0.5;
            emitHit('air', tip.clone().addScaledVector(dir, 3), 0.5);
          }
        } else {
          // Growth: a stream of green and gold light arcs from the staff to the place, with leaves and petals borne
          // on it. Where it lands light wells up out of the ground, leaves wind upward round it, and the meadow
          // comes back, and more than back, in a ring that widens for as long as it is poured.
          if (target) {
            const far = tmp.copy(target).sub(tip).length(), spread = (1.4 + 4.4 * (1 - Math.exp(-hold * 0.5))) * mod.radiusMult, G = 7, n = 150 * dt * (mod.level >= 2 ? 1.25 : 1);
            const PETALS = [[1, 0.55, 0.75], [1, 0.97, 0.9], [1, 0.85, 0.3], [0.35, 0.72, 0.16], [0.5, 0.82, 0.2]];
            U.uSeal.value.z = spread;
            for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) {
              // (lobbed, so that it arcs over and comes down on the place)
              const sp = 13 + 4 * Math.random(), T = far / sp, pick = Math.random(), c = Math.random() < 0.35 ? [1, 0.88, 0.4] : [0.45, 1, 0.3];
              const o = { x: tip.x, y: tip.y, z: tip.z, vx: (target.x - tip.x) / T + rnd(0.7), vy: (target.y - tip.y) / T + 0.5 * G * T + rnd(0.7), vz: (target.z - tip.z) / T + rnd(0.7), life: T, grav: -G };
              if (pick < 0.34) fx.spawn({ ...o, kind: 1, size: [0.03, 0.06], colour: c });
              else if (pick < 0.58) fx.spawn({ ...o, kind: 3, size: [0.05, 0.1], colour: c });
              else if (pick < 0.78) fx.spawn({ ...o, kind: 6, size: [0.1, 0.6], colour: [0.35, 0.9, 0.25], alpha: 0.16 });
              else fx.spawn({ ...o, kind: 4, size: [0.012, 0.085], colour: PETALS[Math.floor(Math.random() * PETALS.length)], rot: Math.random() * 6.283, spin: rnd(9) });
            }
            const n2 = 150 * dt;
            for (let q = Math.floor(n2) + (Math.random() < n2 % 1 ? 1 : 0); q > 0; q--) {
              const a = Math.random() * 6.283, r = spread * Math.sqrt(Math.random()), x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r, y = world.ground(x, z), pick = Math.random();
              const c = Math.random() < 0.4 ? [1, 0.9, 0.45] : [0.5, 1, 0.35];
              // light welling up in motes and in wavering threads; leaves and petals winding upward round the place;
              // lines of it running out along the ground; and a glow over all
              if (pick < 0.3) fx.spawn({ kind: 3, x, y: y + 0.1, z, vx: rnd(0.2), vy: 0.8 + 1.8 * Math.random(), vz: rnd(0.2), life: 1 + Math.random(), size: [0.13, 0.04], colour: c });
              else if (pick < 0.5) fx.spawn({ kind: 5, x, y: y + 0.3, z, vx: rnd(0.3), vy: 2.2 + 1.5 * Math.random(), vz: rnd(0.3), life: 0.9 + 0.6 * Math.random(), size: [0.02, 0.02], colour: c, alpha: 0.7, rot: 22 + 16 * Math.random() });
              else if (pick < 0.78) fx.spawn({ kind: 4, x, y: y + 0.2, z, vx: -Math.sin(a) * 2.4 + rnd(0.4), vy: 0.9 + 1.8 * Math.random(), vz: Math.cos(a) * 2.4 + rnd(0.4), life: 1.4 + Math.random(), size: [0.1, 0.15], colour: PETALS[Math.floor(Math.random() * PETALS.length)], grav: -0.6, drag: 0.5, rot: Math.random() * 6.283, spin: rnd(8) });
              else if (pick < 0.9) { const sp = 4 + 2.5 * Math.random(), r0 = spread * 0.12; fx.spawn({ kind: 5, x: target.x + Math.cos(a) * r0, y: world.ground(target.x + Math.cos(a) * r0, target.z + Math.sin(a) * r0) + 0.16, z: target.z + Math.sin(a) * r0, vx: Math.cos(a) * sp, vy: 0, vz: Math.sin(a) * sp, life: Math.min(1.2, (spread * 0.9) / sp), size: [0.02, 0.02], colour: c, alpha: 0.8, rot: 12 + 10 * Math.random() }); }
              else fx.spawn({ kind: 6, x, y: y + 0.6, z, life: 1 + 0.6 * Math.random(), size: [1.0, 2.4], colour: [0.6, 1, 0.3], alpha: 0.09 });
            }
            // where it has just reached, the flowers come out: a puff of petals and a wink of light at the edge of it
            const n3 = 22 * dt;
            for (let q = Math.floor(n3) + (Math.random() < n3 % 1 ? 1 : 0); q > 0; q--) {
              const a = Math.random() * 6.283, r = spread * (0.8 + 0.2 * Math.random()), x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r, y = world.ground(x, z), petal = PETALS[Math.floor(Math.random() * 3)];
              fx.spawn({ kind: 3, x, y: y + 0.35, z, life: 0.4, size: [0.3, 0.08], colour: [1, 0.95, 0.6] });
              for (let k = 0; k < 6; k++) fx.spawn({ kind: 4, x, y: y + 0.35, z, vx: rnd(1.3), vy: 1.4 + 1.6 * Math.random(), vz: rnd(1.3), life: 0.9 + 0.6 * Math.random(), size: [0.07, 0.1], colour: petal, grav: -4, drag: 0.6, rot: Math.random() * 6.283, spin: rnd(10) });
            }
            melt(target.x, target.z, spread * 0.9 * Math.min(1, hold));
            ruin?.thawAt?.(target, spread);
            fire.regrow(target.x, target.z, spread, dt * 0.9 * mod.powerMult);
            world.mark(target.x, target.z, spread, 3, dt * 0.7 * mod.powerMult);
            for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t]; if (tree === hit.tree || Math.hypot(tree.x - target.x, tree.z - target.z) < spread * 0.8) { if (tree.burning <= 0) tree.burnt = Math.max(0, tree.burnt - dt * 0.3); tree.frost = Math.max(0, tree.frost - dt * 0.6); world.treeChanged(tree); } }
            if (pourHitT <= 0) {
              pourHitT = 0.38;
              const mat = ruin?.materialAt?.(target, 1.8);
              if (mat) skills?.awardHitXp('growth');
              emitHit(mat ?? (hit.ground ? 'grass' : 'air'), target, 0.6);
            }
          } else if (pourHitT <= 0) {
            pourHitT = 0.5;
            emitHit('air', tip.clone().addScaledVector(dir, 3), 0.5);
          }
        }
        hold += 0;
      } else { hold = 0; prevPour = null; }

      const envMod2 = getEnvModifiers?.() ?? { frostRadiusMult: 1 };
      cast.key = spell.key; cast.holding = (spell.key === 'fire' || spell.key === 'wind') && allowDown; cast.charge = cast.holding ? charge : 0;
      cast.pour = spell.pour && allowDown ? spell.key : null; cast.target = cast.pour && target ? target : null;
      cast.spread = (spell.key === 'frost' ? (1.2 + 4.3 * (1 - Math.exp(-hold * 0.55))) * envMod2.frostRadiusMult : 1.4 + 4.4 * (1 - Math.exp(-hold * 0.5))) * mod.radiusMult;
      cast.water = Boolean(cast.target) && world.ground(target.x, target.z) < world.water;

      const holdChargeNow = (spell.key === 'gather' || spell.key === 'zenith' || spell.key === 'hollow')
        ? extraRes.charge
        : cast.holding
          ? charge
          : spell.key === 'explosion'
            ? (blast.phase === 'fall' && lastBlastPhase === 'gather' ? 1 : blast.charge)
            : spell.key === 'cleave'
              ? (cleave?.charge ?? 0)
              : spell.key === 'colossus'
                ? (giant?.charge ?? 0)
                : 0;
      if (holdChargeNow >= 0.98 && !wasFullCharge) {
        wasFullCharge = true;
        fullChargeShake = 0.28;
        hitCounts.fullCharge++;
        heard?.('fullCharge', { key: spell.key });
        for (let i = 0; i < 18; i++) fx.spawn({ kind: 3, x: tip.x + rnd(0.08), y: tip.y + rnd(0.08), z: tip.z + rnd(0.08), vx: rnd(2.2), vy: 0.6 + rnd(1.8), vz: rnd(2.2), life: 0.45, size: [0.09, 0.02], colour: [1, 0.92, 0.42] });
      } else if (holdChargeNow < 0.15) {
        wasFullCharge = false;
      }
      curUiCharge = time?.phase !== 'idle'
        ? time.left
        : (spell.key === 'gather' || spell.key === 'zenith' || spell.key === 'hollow')
          ? extraRes.charge
          : cast.holding
            ? cast.charge
            : blast.charge > 0
              ? blast.charge
              : (cleave?.charge ?? 0) > 0
                ? cleave.charge
                : (giant?.charge ?? 0) > 0
                  ? giant.charge
                  : (cast.pour || hole.phase === 'open' || twister.phase === 'gather' || twister.phase === 'live')
                    ? 1
                    : 0;

      // --- what has been thrown ---
      let carried = null;
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.life += dt; b.v.y -= 3.2 * dt; b.p.addScaledVector(b.v, dt);
        const n = (130 + 150 * b.big) * dt;
        for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) fx.spawn({ kind: 0, x: b.p.x + rnd(0.1 + 0.2 * b.big), y: b.p.y + rnd(0.1 + 0.2 * b.big), z: b.p.z + rnd(0.1 + 0.2 * b.big), vx: b.v.x * 0.12 + rnd(0.6), vy: b.v.y * 0.12 + 0.8, vz: b.v.z * 0.12 + rnd(0.6), life: 0.22 + 0.25 * Math.random(), size: [(0.13 + 0.2 * b.big) * Math.min(1, 0.25 + b.life * 3), (0.24 + 0.34 * b.big) * Math.min(1, 0.25 + b.life * 3)], colour: [1, 1, 1], rot: Math.random() * 6.283 });
        fx.spawn({ kind: 1, x: b.p.x, y: b.p.y, z: b.p.z, vx: b.v.x, vy: b.v.y, vz: b.v.z, life: 0.05, size: [(0.12 + 0.14 * b.big) * Math.min(1, 0.2 + b.life * 3), 0.1 + 0.1 * b.big], colour: [1, 0.72, 0.3], alpha: 0.9 });
        fx.spawn({ kind: 6, x: b.p.x, y: b.p.y, z: b.p.z, life: 0.07, size: [0.6 + 0.6 * b.big, 0.6 + 0.6 * b.big], colour: [1, 0.5, 0.12], alpha: 0.16 });
        if (Math.random() < 20 * dt) fx.spawn({ kind: 1, x: b.p.x, y: b.p.y, z: b.p.z, vx: rnd(3), vy: rnd(3), vz: rnd(3), life: 0.5 + 0.5 * Math.random(), size: [0.035, 0.01], colour: [1, 0.6, 0.15], grav: -4, drag: 1 });
        if (Math.random() < 14 * dt) fx.spawn({ kind: 2, x: b.p.x, y: b.p.y, z: b.p.z, life: 1.1, size: [0.25, 1.1 + b.big], colour: [0.12, 0.12, 0.15], alpha: 0.3, vy: 0.6 });
        carried = b;
        const floor = Math.max(world.ground(b.p.x, b.p.z), world.water);
        const inTree = world.trees.some((t, k) => k && t.burnt < 0.9 && t.clumps.some(([x, y, z, r]) => Math.hypot(x - b.p.x, y - b.p.y, z - b.p.z) < r * 0.75));
        const onBlock = Boolean(ruin?.touches(b.p, 0.25 + 0.2 * b.big));
        if (b.p.y <= floor + 0.1 || inTree || b.life > 4 || onBlock) { if (b.p.y < floor) b.p.y = floor; burst(b.p, b.big, onBlock, b.mod); bolts.splice(i, 1); carried = null; }
      }
      let blowing = null;
      for (let i = gusts.length - 1; i >= 0; i--) {
        const g = gusts[i];
        g.t += dt; g.x += g.dx * g.speed * dt; g.z += g.dz * g.speed * dt;
        const u = Math.min(1, g.t / g.life), fade = Math.min(1, g.t / 0.12) * (1 - Math.max(0, (u - 0.55) / 0.45) ** 2), y = world.ground(g.x, g.z);
        // lines of moving air, and what it tears loose: blades of grass, petals
        const n = 150 * dt * (0.3 + 0.7 * fade) * (g.wide / 4.5);
        for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) { const s = rnd(g.wide), back = 9 * Math.random(), up = Math.random(); fx.spawn({ kind: 5, x: g.x - g.dz * s - g.dx * back, y: y + 0.25 + 3.2 * up * up, z: g.z + g.dx * s - g.dz * back, vx: g.dx * g.speed * 1.15, vy: rnd(1.2), vz: g.dz * g.speed * 1.15, life: 0.35 + 0.3 * Math.random(), size: [0.03, 0.03], colour: [0.94, 1, 0.97], alpha: 0.5, rot: 55 + 70 * Math.random() }); }
        // (and the dust and pollen it lifts off the meadow)
        const n3 = 34 * dt * fade;
        for (let q = Math.floor(n3) + (Math.random() < n3 % 1 ? 1 : 0); q > 0; q--) { const s = rnd(g.wide); fx.spawn({ kind: 2, x: g.x - g.dz * s, y: y + 0.3 + 0.5 * Math.random(), z: g.z + g.dx * s, vx: g.dx * 11 + rnd(1.5), vy: 0.6 + Math.random(), vz: g.dz * 11 + rnd(1.5), life: 0.9 + 0.7 * Math.random(), size: [0.35, 1.7], colour: [0.97, 0.98, 0.9], alpha: 0.13, drag: 1.4 }); }
        const n2 = 90 * dt * world.grassAt(g.x, g.z);
        for (let q = Math.floor(n2) + (Math.random() < n2 % 1 ? 1 : 0); q > 0; q--) { const s = rnd(g.wide * 0.8), petal = Math.random() < 0.25; fx.spawn({ kind: 4, x: g.x - g.dz * s, y: y + 0.25, z: g.z + g.dx * s, vx: g.dx * (9 + 9 * Math.random()) + rnd(2), vy: 2 + 4 * Math.random(), vz: g.dz * (9 + 9 * Math.random()) + rnd(2), life: 1.2 + Math.random(), size: [petal ? 0.045 : 0.07, petal ? 0.045 : 0.07], colour: petal ? [[0.9, 0.2, 0.12], [0.2, 0.35, 0.9], [1, 0.95, 0.85], [0.95, 0.75, 0.1]][Math.floor(Math.random() * 4)] : [0.3, 0.62, 0.12], grav: -5, drag: 0.9, rot: Math.random() * 6.283, spin: rnd(9) }); }
        // it strips leaves off the trees it passes, and drives fire on ahead of it
        for (let t = 1; t < world.trees.length; t++) {
          const tree = world.trees[t];
          if (g.hit.has(t) || !tree.clumps.length || tree.burnt > 0.6 || Math.hypot(tree.x - g.x, tree.z - g.z) > g.wide + tree.r) continue;
          g.hit.add(t); tree.shake = 1; world.treeChanged(tree); heard?.('treeShake', { x: tree.x, z: tree.z });
          for (let q = 0; q < 130; q++) { const [x, cy, z, r] = tree.clumps[Math.floor(Math.random() * tree.clumps.length)]; fx.spawn({ kind: 4, x: x + rnd(r), y: cy + rnd(r * 0.6), z: z + rnd(r), vx: g.dx * (8 + 10 * Math.random()) + rnd(3), vy: 1 + 3 * Math.random(), vz: g.dz * (8 + 10 * Math.random()) + rnd(3), life: 1.6 + 1.4 * Math.random(), size: [0.13, 0.13], colour: tree.frost > 0.5 ? [0.85, 0.94, 1] : [0.3 + 0.3 * Math.random(), 0.62, 0.12], grav: -3.5, drag: 0.7, rot: Math.random() * 6.283, spin: rnd(9) }); }
        }
        fire.fan(g.x, g.z, g.dx, g.dz, g.wide);
        {
          const S = world.state;
          if (S) {
            const x0 = Math.max(0, Math.floor((g.x - g.wide - S.x0) / S.cell));
            const x1 = Math.min(S.N - 1, Math.floor((g.x + g.wide - S.x0) / S.cell));
            const z0 = Math.max(0, Math.floor((g.z - g.wide - S.z0) / S.cell));
            const z1 = Math.min(S.N - 1, Math.floor((g.z + g.wide - S.z0) / S.cell));
            let fireCells = 0;
            for (let j = z0; j <= z1 && fireCells < 12; j += 2) {
              for (let i = x0; i <= x1 && fireCells < 12; i += 2) {
                if (S.data[(j * S.N + i) * 4 + 2] > 60) fireCells++;
              }
            }
            if (fireCells > 0) {
              const sparks = Math.min(18, fireCells * 3) * dt * 20;
              for (let q = Math.floor(sparks) + (Math.random() < sparks % 1 ? 1 : 0); q > 0; q--) {
                const s = rnd(g.wide * 0.7);
                fx.spawn({ kind: 1, x: g.x - g.dz * s, y: y + 0.35 + Math.random() * 0.6, z: g.z + g.dx * s, vx: g.dx * (14 + 10 * Math.random()) + rnd(2), vy: 2 + 4 * Math.random(), vz: g.dz * (14 + 10 * Math.random()) + rnd(2), life: 0.55 + 0.45 * Math.random(), size: [0.07, 0.02], colour: [1, 0.62, 0.14], grav: -5 });
              }
              if (Math.random() < dt * 8) fire.ignite(g.x + g.dx * 4.5, g.z + g.dz * 4.5, g.wide * 0.45, 0.45);
            }
          }
        }
        ruin?.push(g.x, g.z, g.dx, g.dz, g.wide, 20 * fade * (g.powerMult ?? 1), dt);
        ruin?.gust(g.x, g.z, g.dx, g.dz, g.wide, (g.wide - 4.5) / 4.5);
        blowing = { g, fade };
        if (g.t >= g.life) gusts.splice(i, 1);
      }
      if (blowing) { U.uGust.value.set(blowing.g.x, blowing.g.z, blowing.g.wide * 1.4, 1.9 * blowing.fade); U.uGustDir.value.set(blowing.g.dx, blowing.g.dz); U.uGustTail.value = Math.min(blowing.g.t * blowing.g.speed, 16); } else U.uGust.value.w = 0;
      // (a tree a gust has struck goes on shaking for a moment)
      for (let t = 1; t < world.trees.length; t++) { const tree = world.trees[t]; if (tree.shake > 0) { tree.shake = Math.max(0, tree.shake - dt * 0.8); world.treeChanged(tree); } }

      // --- light, the seal, the shock in the grass, and the staff ---
      lit = false;
      flash.power = Math.max(0, flash.power - dt * 2.6); shock.power = Math.max(0, shock.power - dt * 2.2);
      U.uPush.value[1].set(shock.x, shock.z, shock.r * (1.3 - 0.5 * shock.power), 2.2 * shock.power);
      if (carried) lamp(0, carried.p.x, carried.p.y, carried.p.z, 5 + 5 * carried.big, [1.2, 0.5, 0.13], Math.min(1, carried.life * 2.5));
      else if (extra && extra.light.power > 0.02) { const el = extra.light; lamp(0, el.x, el.y, el.z, el.r, el.c, el.power); }
      else if (target && allowDown) lamp(0, target.x, target.y + 1, target.z, 9, spell.key === 'growth' ? [0.8, 1, 0.42] : [col.r, col.g, col.b], spell.key === 'growth' ? 0.6 : spell.pour ? 0.9 : 0.5 * charge);
      else lamp(0, 0, -999, 0, 1, [0, 0, 0], 0);
      blast.update(dt, realDt, camera.position);
      if (blast.phase === 'boom' && lastBlastPhase !== 'boom') {
        const em = skills?.getModifiers('explosion');
        if (em && em.level >= 2) {
          ruin?.blast?.(blast.centre, 14 * em.radiusMult, 1.2 * em.powerMult);
          for (let i = 0; i < 40; i++) {
            const a = Math.random() * 6.283, sp = 7 + 12 * Math.random();
            fx.spawn({ kind: 1, x: blast.centre.x, y: blast.centre.y + 1, z: blast.centre.z, vx: Math.cos(a) * sp, vy: 2 + 6 * Math.random(), vz: Math.sin(a) * sp, life: 0.7, size: [0.1, 0.02], colour: em.level >= 3 ? [0.92, 0.72, 1] : [1, 0.92, 0.72] });
          }
        }
        skills?.awardHitXp('explosion');
        onSpellImpact?.({ key: 'explosion', pos: blast.centre, radius: 14 * (em?.radiusMult ?? 1) });
        if ((ruin?.lastShattered ?? 0) > 0) {
          hitCounts.iceShatter += ruin.lastShattered;
          heard?.('iceShatter', { p: blast.centre });
        }
      }
      lastBlastPhase = blast.phase;
      cleave?.update(realDt);
      giant?.update(realDt);
      hole.update(dt, realDt, camera.position);
      twister.update(dt, realDt, camera.position);
      const hl = hole.light.power >= twister.light.power ? hole.light : twister.light, bl = blast.light.power >= hl.power ? blast.light : hl;
      if (bl.power > flash.power * flash.power) lamp(1, bl.x, bl.y, bl.z, bl.r, bl.c, bl.power); else lamp(1, flash.x, flash.y, flash.z, flash.r, flash.c, flash.power * flash.power);
      const [ground, tree] = fire.lamps();
      lamp(2, ground.x, ground.y, ground.z, 15, [2.2, 0.85, 0.2], ground.power);
      lamp(3, tree.x, tree.y, tree.z, 20, [2.2, 0.85, 0.22], tree.power);
      U.uLampOn.value = lit ? 1 : 0;
      // (a blast leaves its circle branded on the burnt ground for a while)
      let branded = false;
      if (seal <= 0 && blast.brand > 0) { branded = true; target = blast.centre; seal = blast.brand; U.uSeal.value.z = 12; }
      U.uSealSides.value = branded ? 8 : spell.sides;
      sealPower += ((seal > 0 ? seal : 0) - sealPower) * Math.min(1, dt * (seal > 0 ? 8 : 5));
      if (target) { U.uSeal.value.x = target.x; U.uSeal.value.y = target.z; }
      U.uSeal.value.w = sealPower;
      if (branded) U.uSealCol.value.set(3.4, 0.75, 0.1);
      else if (fullChargeShake > 0.04) U.uSealCol.value.set(4.5, 3.4, 0.85);
      else if (spell.key === 'tornado' && twister.fire > 0.3) U.uSealCol.value.set(5, 1.4, 0.3);
      else if (spell.key === 'growth') U.uSealCol.value.set(0.85, 1.35, 0.4);
      else if (spell.key === 'explosion') U.uSealCol.value.set(7, 1.6, 0.3);
      else U.uSealCol.value.set(col.r * 2.4, col.g * 2.4, col.b * 2.4);
      staff.cast(col, power, circle, kick, dt, spell.sides);
      // the stream from the staff, for a spell that is poured
      // (a whirlwind is on a lead only once it stands: until then nothing goes from the staff, it all happens over there)
      const pouring = (spell.pour && allowDown) || tether || (leash && twister.down);
      beamPower += ((pouring ? 1 : 0) - beamPower) * Math.min(1, dt * (pouring ? 10 : 7));
      if (pouring) { beamKind = spell.key; if (tether) beamTo.copy(hole.centre); else if (leash) beamTo.copy(twister.base).setY(twister.base.y + 5); else if (target) beamTo.copy(target); else beamTo.copy(tip).addScaledVector(dir, Math.min(hit.dist, reach)); }
      const span = tip.distanceTo(beamTo);
      if (beamKind === 'tornado') beam.set(tip, beamTo, 0, 0.012, 0.35, [0.25, 0.7, 0.75], [0.9, 1, 1], beamPower * 0.4);
      else if (beamKind === 'singularity') beam.set(tip, beamTo, 0, 0.012, 0.28, [0.3, 0.12, 1], [1, 0.8, 1], beamPower * 1.1);
      else if (beamKind === 'frost') beam.set(tip, beamTo, 0, 0.02, 0.5, [0.16, 0.5, 1], [0.75, 0.95, 1], beamPower * 1.3);
      else beam.set(tip, beamTo, (7 * (span / 15) ** 2) / 8, 0.02, 0.36, [0.25, 0.85, 0.15], [1, 0.9, 0.4], beamPower * 1.1);
      kick = Math.max(0, kick - dt * 5);
    },
  };
  select(0);
  return api;
}
