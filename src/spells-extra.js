// Original MIT implementation of Spells 10-12: Gather, Zenith, and Hollow.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function createExtraSpells({ world, fx, fire, ruin, scene, heard, onImpact, getModifiers }) {
  const modsOf = (key) => getModifiers?.(key) ?? { level: 1, radiusMult: 1, powerMult: 1, chargeSpeedMult: 1 };

  // --- Procedural VFX Meshes (zero external assets) ---
  const gatherGroup = new THREE.Group();
  const gatherCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45, 1),
    new THREE.MeshBasicMaterial({ color: '#6be5ff', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const gatherRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.055, 8, 36),
    new THREE.MeshBasicMaterial({ color: '#6be5ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  gatherGroup.add(gatherCore, gatherRing);
  gatherGroup.visible = false;
  scene.add(gatherGroup);

  const zenithGroup = new THREE.Group();
  const zenithSigil = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 1.0, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffe066', side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const zenithInner = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.56, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fff4c2', side: THREE.DoubleSide, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const zenithBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 90, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffea88', side: THREE.DoubleSide, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  zenithBeam.position.y = 45;
  zenithBeam.visible = false;
  zenithGroup.add(zenithSigil, zenithInner, zenithBeam);
  zenithGroup.visible = false;
  scene.add(zenithGroup);

  const drillGroup = new THREE.Group();
  const drillCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.95, 12).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#4df2d6', transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const drillHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.04, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#b4fff0', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  drillGroup.add(drillCore, drillHalo);
  drillGroup.visible = false;
  scene.add(drillGroup);

  // --- State ---
  let gatherHold = 0, gatherSoundT = 0;
  const gatherPos = V();

  let zenithHold = 0, zenithSoundSent = false;
  const zenithTarget = V();
  let zenithActive = null; // { pos, radius, power, life, maxLife, hitStop }

  let hollowHold = 0;
  const drills = []; // { p, dir, speed, radius, power, life, hits, maxHits, cooldown, big, lvl }

  let shakeOut = 0, fovOut = 0, darkOut = 0, paceOut = 1;
  const lightOut = { x: 0, y: -999, z: 0, r: 1, c: [1, 1, 1], power: 0 };

  function reset() {
    gatherHold = 0; gatherSoundT = 0; gatherGroup.visible = false;
    zenithHold = 0; zenithSoundSent = false; zenithActive = null; zenithGroup.visible = false; zenithBeam.visible = false;
    hollowHold = 0;
    for (const d of drills) { if (d.mesh) scene.remove(d.mesh); }
    drills.length = 0;
    drillGroup.visible = false;
    shakeOut = 0; fovOut = 0; darkOut = 0; paceOut = 1; lightOut.power = 0;
  }

  function spawnSpiral(pos, dir, col, radius, count = 4) {
    const up = Math.abs(dir.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0);
    const side = V().crossVectors(dir, up).normalize();
    const binorm = V().crossVectors(side, dir).normalize();
    const ang0 = performance.now() * 0.02;
    for (let i = 0; i < count; i++) {
      const a = ang0 + (i / count) * Math.PI * 2;
      const off = side.clone().multiplyScalar(Math.cos(a) * radius * 0.55).addScaledVector(binorm, Math.sin(a) * radius * 0.55);
      fx.spawn({
        kind: 1,
        x: pos.x + off.x, y: pos.y + off.y, z: pos.z + off.z,
        vx: -dir.x * 3 + off.x * 2, vy: -dir.y * 3 + off.y * 2, vz: -dir.z * 3 + off.z * 2,
        life: 0.25 + 0.15 * Math.random(), size: [0.055, 0.015], colour: col,
      });
    }
  }

  function stepGather({ down, dt, camera, dir, tip }) {
    const mod = modsOf('gather');
    const charge = Math.min(1, gatherHold / (1.2 / mod.chargeSpeedMult));
    if (down) {
      gatherHold += dt;
      const anchor = gatherPos.copy(camera.position).addScaledVector(dir, 6.2);
      const minFloor = Math.max(world.ground(anchor.x, anchor.z), world.water) + 1.1;
      if (anchor.y < minFloor) anchor.y = minFloor;
      const reform = charge >= 0.65;

      gatherGroup.visible = true;
      gatherGroup.position.copy(anchor);
      gatherCore.scale.setScalar(0.55 + 0.55 * charge);
      gatherRing.scale.setScalar(0.65 + 0.85 * charge);
      gatherRing.rotation.x += dt * (3 + 4 * charge);
      gatherRing.rotation.y += dt * (4 + 5 * charge);
      const hex = reform ? '#ffd98a' : '#6be5ff';
      gatherCore.material.color.set(hex);
      gatherRing.material.color.set(hex);

      const pullR = (6.5 + 4.5 * charge) * mod.radiusMult;
      ruin?.gatherPull?.(anchor, pullR, (1.1 + 1.3 * charge) * mod.powerMult, dt, reform);

      gatherSoundT -= dt;
      if (gatherSoundT <= 0) {
        heard?.('gatherPull', { charge });
        gatherSoundT = 0.35;
      }
      if (Math.random() < 45 * dt) {
        const a = Math.random() * 6.283, r = 1.4 + 2.2 * Math.random();
        fx.spawn({
          kind: 3,
          x: anchor.x + Math.cos(a) * r, y: anchor.y + (Math.random() - 0.5) * 1.6, z: anchor.z + Math.sin(a) * r,
          vx: -Math.cos(a) * 4, vy: 0.4, vz: -Math.sin(a) * 4,
          life: 0.35, size: [0.09, 0.03], colour: reform ? [1, 0.86, 0.5] : [0.42, 0.9, 1],
        });
      }
      Object.assign(lightOut, { x: anchor.x, y: anchor.y, z: anchor.z, r: 9, c: reform ? [1.2, 0.95, 0.45] : [0.4, 0.9, 1.2], power: 0.8 });
      return { active: true, charge, circle: 0.3 + 0.7 * charge, power: 1.4 + 1.0 * charge, target: anchor, seal: 0.45 + 0.55 * charge, sealRadius: pullR * 0.45, kick: 0 };
    }

    if (gatherHold > 0) {
      const reform = charge >= 0.65;
      const r = (6.5 + 4.5 * charge) * mod.radiusMult;
      if (reform) {
        ruin?.gatherPull?.(gatherPos, r * 1.25, 2.2 * mod.powerMult, 0.25, true);
        for (let i = 0; i < 36; i++) {
          const a = Math.random() * 6.283, sp = 2 + 5 * Math.random();
          fx.spawn({ kind: 3, x: gatherPos.x, y: gatherPos.y, z: gatherPos.z, vx: Math.cos(a) * sp, vy: 1 + 3 * Math.random(), vz: Math.sin(a) * sp, life: 0.55, size: [0.11, 0.02], colour: [1, 0.88, 0.52] });
        }
        onImpact?.('gatherReform', gatherPos, 1.0, { reform: true, radius: r });
      } else {
        const res = ruin?.gatherThrow?.(gatherPos, dir, r, (24 + 14 * charge) * mod.powerMult) ?? { thrown: 0 };
        for (let i = 0; i < 28; i++) {
          fx.spawn({ kind: 1, x: gatherPos.x + fx.rnd(0.5), y: gatherPos.y + fx.rnd(0.5), z: gatherPos.z + fx.rnd(0.5), vx: dir.x * 18 + fx.rnd(4), vy: dir.y * 18 + fx.rnd(4), vz: dir.z * 18 + fx.rnd(4), life: 0.45, size: [0.08, 0.02], colour: [0.55, 0.92, 1] });
        }
        onImpact?.('gatherThrow', gatherPos, res.thrown > 0 ? 1.1 : 0.7, { reform: false, thrown: res.thrown });
      }
      heard?.('gatherRelease', { charge, reform });
      shakeOut = Math.max(shakeOut, 0.45 + 0.3 * charge);
      gatherHold = 0;
      gatherGroup.visible = false;
      return { active: false, charge: 0, circle: 0, power: 1, target: null, seal: 0, sealRadius: 1, kick: 0.9 };
    }

    gatherGroup.visible = false;
    return { active: false, charge: 0, circle: 0, power: 1, target: null, seal: 0, sealRadius: 1, kick: 0 };
  }

  function stepZenith({ down, dt, camera, dir, hit }) {
    const mod = modsOf('zenith');
    const charge = Math.min(1, zenithHold / (1.8 / mod.chargeSpeedMult));
    if (down && !zenithActive) {
      zenithHold += dt;
      if (!zenithSoundSent) {
        heard?.('zenithCharge', {});
        zenithSoundSent = true;
      }
      if (!hit.none) zenithTarget.copy(hit.point);
      else {
        const flat = V(dir.x, 0, dir.z).normalize();
        zenithTarget.copy(camera.position).addScaledVector(flat, 36);
        zenithTarget.y = Math.max(world.ground(zenithTarget.x, zenithTarget.z), world.water);
      }
      const r = (1.8 + 2.8 * charge) * mod.radiusMult;
      zenithGroup.visible = true;
      zenithBeam.visible = false;
      zenithGroup.position.set(zenithTarget.x, Math.max(world.ground(zenithTarget.x, zenithTarget.z), world.water) + 0.08, zenithTarget.z);
      zenithSigil.scale.setScalar(r);
      zenithInner.scale.setScalar(r * (0.75 + 0.25 * Math.sin(performance.now() * 0.008)));
      zenithInner.rotation.z += dt * (1.2 + 3.0 * charge);
      darkOut = Math.max(darkOut, 0.35 * charge);
      Object.assign(lightOut, { x: zenithTarget.x, y: zenithTarget.y + 1.5, z: zenithTarget.z, r: r * 2.5, c: [1.5, 1.25, 0.55], power: 0.5 + 0.9 * charge });
      return { active: true, charge, circle: 0.3 + 0.7 * charge, power: 1.5 + 1.3 * charge, target: zenithTarget, seal: 0.5 + 0.5 * charge, sealRadius: r, kick: 0 };
    }

    if (zenithHold > 0) {
      const r = (1.8 + 2.8 * charge) * mod.radiusMult;
      const pwr = (1.15 + 1.15 * charge) * mod.powerMult;
      const p = zenithTarget.clone();
      p.y = Math.max(world.ground(p.x, p.z), world.water);
      zenithActive = { pos: p, radius: r, power: pwr, life: 0, maxLife: 0.5 + 0.85 * charge, hitStop: 0.055, charge };
      zenithGroup.visible = true;
      zenithGroup.position.copy(p).setY(p.y + 0.08);
      zenithSigil.scale.setScalar(r);
      zenithBeam.visible = true;
      zenithBeam.scale.set(r * 0.65, 1, r * 0.65);

      const res = ruin?.columnStrike?.(p, r, pwr) ?? { hitCount: 0, woodCount: 0, stoneCount: 0, shattered: 0 };
      world.mark(p.x, p.z, r * 1.1, 0, 0.85);
      if (charge >= 0.4) fire.ignite(p.x, p.z, r * 0.8, 0.55);
      if (res.shattered > 0) heard?.('iceShatter', { p });
      heard?.('zenithBeam', { p, charge });
      onImpact?.('zenith', p, 1.0 + charge, { ...res, radius: r, charge });

      for (let i = 0; i < (36 + 50 * charge); i++) {
        const a = Math.random() * 6.283, sp = (4 + 10 * Math.random()) * (0.8 + 0.5 * charge);
        fx.spawn({ kind: i % 3 === 0 ? 3 : 1, x: p.x + fx.rnd(r * 0.4), y: p.y + 0.3 + Math.random() * 6, z: p.z + fx.rnd(r * 0.4), vx: Math.cos(a) * sp, vy: 2 + 8 * Math.random(), vz: Math.sin(a) * sp, life: 0.6 + 0.6 * Math.random(), size: [0.14, 0.03], colour: [1, 0.9, 0.48], grav: -6 });
      }
      shakeOut = Math.max(shakeOut, 0.55 + 0.45 * charge);
      fovOut = Math.max(fovOut, 1.4 + 1.1 * charge);
      zenithHold = 0;
      zenithSoundSent = false;
      return { active: false, charge: 0, circle: 1, power: 2.2, target: p, seal: 1, sealRadius: r, kick: 1.4 };
    }

    if (!zenithActive) zenithGroup.visible = false;
    return { active: false, charge: 0, circle: 0, power: 1, target: null, seal: 0, sealRadius: 1, kick: 0 };
  }

  function stepHollow({ down, dt, tip, dir }) {
    const mod = modsOf('hollow');
    const charge = Math.min(1, hollowHold / (1.1 / mod.chargeSpeedMult));
    if (down) {
      hollowHold += dt;
      drillGroup.visible = true;
      drillGroup.position.copy(tip).addScaledVector(dir, 0.35);
      drillGroup.lookAt(drillGroup.position.clone().add(dir));
      drillHalo.rotation.z += dt * (8 + 12 * charge);
      const sc = 0.55 + 0.55 * charge;
      drillGroup.scale.setScalar(sc);
      if (Math.random() < 40 * dt) spawnSpiral(drillGroup.position, dir, [0.35, 0.95, 0.88], 0.4 + 0.3 * charge, 2);
      return { active: true, charge, circle: 0.3 + 0.7 * charge, power: 1.4 + 1.2 * charge, target: null, seal: 0, sealRadius: 1, kick: 0 };
    }

    if (hollowHold > 0) {
      const r = (1.1 + 0.55 * charge) * mod.radiusMult;
      const pwr = (1.0 + 0.8 * charge) * mod.powerMult;
      const maxHits = charge >= 0.65 ? 5 : 2;
      const speed = (34 + 10 * charge);
      const mesh = drillGroup.clone();
      mesh.visible = true;
      mesh.scale.setScalar(0.8 + 0.5 * charge);
      scene.add(mesh);
      drills.push({
        p: tip.clone().addScaledVector(dir, 0.6),
        dir: dir.clone().normalize(),
        speed,
        radius: r,
        power: pwr,
        life: 0,
        hits: 0,
        maxHits,
        cooldown: 0,
        big: charge,
        lvl: mod.level,
        mesh,
      });
      heard?.('hollowFire', { charge });
      hollowHold = 0;
      drillGroup.visible = false;
      return { active: false, charge: 0, circle: 0.8, power: 1.8, target: null, seal: 0, sealRadius: 1, kick: 0.8 + 0.5 * charge };
    }

    drillGroup.visible = false;
    return { active: false, charge: 0, circle: 0, power: 1, target: null, seal: 0, sealRadius: 1, kick: 0 };
  }

  function update(dt, realDt, { activeKey, down, camera, dir, tip, hit }) {
    shakeOut = Math.max(0, shakeOut - realDt * 2.4);
    fovOut = Math.max(0, fovOut - realDt * 4.5);
    darkOut = Math.max(0, darkOut - realDt * 1.4);
    lightOut.power = Math.max(0, lightOut.power - realDt * 2.5);
    paceOut = 1;

    if (zenithActive) {
      zenithActive.life += realDt;
      if (zenithActive.hitStop > 0) {
        zenithActive.hitStop -= realDt;
        paceOut = 0.25;
      }
      const u = zenithActive.life / zenithActive.maxLife;
      const fade = Math.max(0, 1 - u);
      zenithBeam.material.opacity = 0.85 * fade;
      zenithSigil.material.opacity = 0.9 * fade;
      zenithInner.material.opacity = 0.75 * fade;
      zenithInner.rotation.z += realDt * 4;
      darkOut = Math.max(darkOut, 0.45 * fade);
      Object.assign(lightOut, { x: zenithActive.pos.x, y: zenithActive.pos.y + 3, z: zenithActive.pos.z, r: zenithActive.radius * 3, c: [1.8, 1.5, 0.7], power: 1.6 * fade });
      if (u >= 1) {
        zenithActive = null;
        zenithGroup.visible = false;
        zenithBeam.visible = false;
      }
    }

    for (let i = drills.length - 1; i >= 0; i--) {
      const b = drills[i];
      b.life += dt;
      b.cooldown = Math.max(0, b.cooldown - dt);
      b.p.addScaledVector(b.dir, b.speed * dt);
      b.mesh.position.copy(b.p);
      b.mesh.lookAt(b.p.clone().add(b.dir));
      b.mesh.rotateZ(b.life * 20);
      spawnSpiral(b.p, b.dir, b.lvl >= 3 ? [0.45, 0.9, 1] : [0.3, 0.95, 0.85], b.radius * 0.45, 3);
      Object.assign(lightOut, { x: b.p.x, y: b.p.y, z: b.p.z, r: 7, c: [0.45, 1.2, 1.1], power: 0.9 });

      if (b.cooldown <= 0 && ruin?.touches?.(b.p, b.radius * 0.65)) {
        const bore = ruin.boreAt?.(b.p, b.dir, b.radius, b.power) ?? { hitCount: 0, mat: 'stone' };
        if (bore.hitCount > 0) {
          b.hits++;
          b.cooldown = 0.055;
          heard?.('hollowBore', { p: b.p, mat: bore.mat });
          onImpact?.('hollow', b.p, 0.9 + 0.4 * b.big, { ...bore, hitIndex: b.hits });
          for (let k = 0; k < 14; k++) {
            fx.spawn({ kind: 2, x: b.p.x + fx.rnd(0.4), y: b.p.y + fx.rnd(0.4), z: b.p.z + fx.rnd(0.4), vx: fx.rnd(4), vy: 1 + 3 * Math.random(), vz: fx.rnd(4), life: 0.9, size: [0.35, 1.2], colour: bore.mat === 'wood' ? [0.7, 0.55, 0.35] : [0.78, 0.75, 0.7], alpha: 0.45 });
          }
          if (b.hits >= b.maxHits) {
            if (b.big >= 0.75 || b.lvl >= 3) {
              ruin.blast?.(b.p, b.radius * 2.0, 1.15 * b.power);
            }
            scene.remove(b.mesh);
            drills.splice(i, 1);
            continue;
          }
        }
      }

      const floor = Math.max(world.ground(b.p.x, b.p.z), world.water);
      if (b.p.y <= floor + 0.1 || b.life > 2.2) {
        if (b.p.y <= floor + 0.1) {
          world.mark(b.p.x, b.p.z, b.radius * 1.1, 0, 0.45);
          if (b.big >= 0.75) ruin?.blast?.(b.p, b.radius * 1.6, 0.95 * b.power);
          onImpact?.('hollowGround', b.p, 0.8, { mat: 'grass' });
        }
        scene.remove(b.mesh);
        drills.splice(i, 1);
      }
    }

    if (activeKey === 'gather') return stepGather({ down, dt, camera, dir, tip });
    if (gatherHold > 0) { gatherHold = 0; gatherGroup.visible = false; }

    if (activeKey === 'zenith') return stepZenith({ down, dt, camera, dir, hit });
    if (zenithHold > 0) { zenithHold = 0; zenithSoundSent = false; if (!zenithActive) zenithGroup.visible = false; }

    if (activeKey === 'hollow') return stepHollow({ down, dt, tip, dir });
    if (hollowHold > 0) { hollowHold = 0; drillGroup.visible = false; }

    return { active: false, charge: 0, circle: 0, power: 1, target: null, seal: 0, sealRadius: 1, kick: 0 };
  }

  return {
    update,
    reset,
    get busy() { return drills.length + (zenithActive ? 1 : 0); },
    get shake() { return shakeOut; },
    get fov() { return Math.min(2.8, fovOut); },
    get dark() { return darkOut; },
    get pace() { return paceOut; },
    get light() { return lightOut; },
    get state() { return { gatherHold, zenithHold, zenithActive: Boolean(zenithActive), hollowHold, drills: drills.length }; },
  };
}
