// Procedural MIT Code-Built Stylized Wizards for Local Duel & First/Third-Person View (Zero external GLTF/textures).
import * as THREE from 'three';
import { createHeld, GRIP } from './staff.js';

const HIT_FLASH_COL = new THREE.Color('#ff5544');

const PALETTES = {
  you: {
    robe: '#243b6b',
    tunic: '#355ea8',
    trim: '#e5b84b',
    cloak: '#1a2b52',
    hat: '#1f335e',
    glove: '#3c2a24',
    hood: '#121022',
    eye: '#8ce8ff',
    glow: '#58d8ff',
  },
  foe: {
    robe: '#5a1d46',
    tunic: '#7b2d6f',
    trim: '#f26bc4',
    cloak: '#3c1130',
    hat: '#29152b',
    glove: '#2f1a29',
    hood: '#170a1c',
    eye: '#ff82d6',
    glow: '#ff5cc8',
  },
};

/**
 * Factory creating code-built painterly wizards matching `wizard.js` (`make()` contract):
 * returns `{ body, held, is, place(x, z, yaw), drive(to), update(dt, eye) }`.
 */
export function createProceduralWizard({ air, world, scene }) {
  function make(theme = 'you') {
    const pal = PALETTES[theme] ?? PALETTES.you;
    const body = new THREE.Group();
    scene.add(body);

    const rigPivot = new THREE.Group();
    body.add(rigPivot);

    const flashables = [];
    const matOf = (color, opts = {}) => {
      const m = new THREE.MeshLambertMaterial({
        color,
        emissive: opts.emissive ?? '#000000',
        emissiveIntensity: opts.emissiveIntensity ?? 0,
        side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
      });
      flashables.push({ m, baseEmissive: new THREE.Color(opts.emissive ?? '#000000'), baseInt: opts.emissiveIntensity ?? 0 });
      return m;
    };

    const robeMat = matOf(pal.robe);
    const tunicMat = matOf(pal.tunic);
    const trimMat = matOf(pal.trim, { emissive: pal.trim, emissiveIntensity: 0.35 });
    const cloakMat = matOf(pal.cloak, { double: true });
    const hatMat = matOf(pal.hat);
    const hoodMat = matOf(pal.hood);
    const gloveMat = matOf(pal.glove);
    const eyeMat = new THREE.MeshBasicMaterial({ color: pal.eye });

    const addMesh = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = cast;
      m.receiveShadow = cast;
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };

    // Lower body / pelvis + flared robe skirt + boots
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.86, 0);
    rigPivot.add(pelvis);

    addMesh(pelvis, new THREE.CylinderGeometry(0.18, 0.41, 0.86, 10), robeMat, 0, -0.39, 0, 0, 0, 0, true);
    addMesh(pelvis, new THREE.TorusGeometry(0.4, 0.025, 6, 16), trimMat, 0, -0.8, 0, Math.PI / 2, 0, 0);

    const makeBoot = (sx) => {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.13, -0.68, 0.03);
      pelvis.add(pivot);
      const b = addMesh(pivot, new THREE.SphereGeometry(0.09, 8, 6), gloveMat, 0, -0.1, 0.04);
      b.scale.set(0.85, 0.65, 1.55);
      return pivot;
    };
    const rightFoot = makeBoot(-1);
    const leftFoot = makeBoot(1);

    // Upper torso + mantle + sash + trailing cloak
    const torso = new THREE.Group();
    pelvis.add(torso);
    addMesh(torso, new THREE.CylinderGeometry(0.22, 0.19, 0.52, 10), tunicMat, 0, 0.25, 0, 0, 0, 0, true);
    addMesh(torso, new THREE.TorusGeometry(0.2, 0.032, 6, 16), trimMat, 0, 0.04, 0, Math.PI / 2, 0, 0);
    addMesh(torso, new THREE.ConeGeometry(0.36, 0.32, 10, 1, true), cloakMat, 0, 0.4, 0);

    const cloakPivot = new THREE.Group();
    cloakPivot.position.set(0, 0.48, -0.19);
    torso.add(cloakPivot);
    addMesh(cloakPivot, new THREE.BoxGeometry(0.26, 0.56, 0.035), cloakMat, 0, -0.28, -0.02, 0.08, 0, 0);

    // Head + glowing eyes + iconic pointed wizard hat (facing +Z)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.62, 0);
    torso.add(headPivot);
    addMesh(headPivot, new THREE.SphereGeometry(0.145, 10, 8), hoodMat, 0, 0.02, 0.01);
    addMesh(headPivot, new THREE.SphereGeometry(0.022, 6, 5), eyeMat, -0.048, 0.03, 0.135);
    addMesh(headPivot, new THREE.SphereGeometry(0.022, 6, 5), eyeMat, 0.048, 0.03, 0.135);

    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.1, -0.01);
    hatGroup.rotation.set(-0.08, 0, 0.04);
    headPivot.add(hatGroup);
    addMesh(hatGroup, new THREE.CylinderGeometry(0.38, 0.4, 0.026, 14), hatMat, 0, 0, 0);
    addMesh(hatGroup, new THREE.TorusGeometry(0.165, 0.022, 6, 16), trimMat, 0, 0.025, 0, Math.PI / 2, 0, 0);
    addMesh(hatGroup, new THREE.ConeGeometry(0.17, 0.34, 10), hatMat, 0, 0.18, 0, 0, 0, 0, true);
    addMesh(hatGroup, new THREE.ConeGeometry(0.085, 0.24, 8), hatMat, -0.03, 0.37, -0.04, -0.26, 0, 0.18);

    // Left arm (+X when facing +Z)
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(0.27, 0.46, 0.02);
    torso.add(leftArmPivot);
    addMesh(leftArmPivot, new THREE.CylinderGeometry(0.068, 0.092, 0.46, 8), tunicMat, 0, -0.22, 0.03, -0.18, 0, 0);
    addMesh(leftArmPivot, new THREE.SphereGeometry(0.062, 7, 6), gloveMat, 0, -0.45, 0.07);

    // Right arm (-X when facing +Z) holding procedural staff
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(-0.27, 0.46, 0.02);
    torso.add(rightArmPivot);
    addMesh(rightArmPivot, new THREE.CylinderGeometry(0.068, 0.092, 0.46, 8), tunicMat, 0, -0.22, 0.03, -0.18, 0, 0);
    addMesh(rightArmPivot, new THREE.SphereGeometry(0.062, 7, 6), gloveMat, 0, -0.45, 0.07);

    const staffSocket = new THREE.Group();
    staffSocket.position.set(-0.02, -0.45, 0.09);
    staffSocket.rotation.set(0.32, 0, -0.08);
    rightArmPivot.add(staffSocket);

    const held = createHeld({ air, atlas: world.atlas });
    held.group.position.set(-GRIP.x, -GRIP.y, -GRIP.z);
    staffSocket.add(held.group);

    // Also attach a crisp circular aura ring on ground when gathering/blocking? Handled by duel.js.
    const is = {
      vx: 0,
      vz: 0,
      grounded: true,
      circle: 0,
      kick: 0,
      pour: false,
      power: 1,
      ward: false,
      struck: 0,
      dead: false,
      colour: new THREE.Color(pal.glow),
    };

    let tAnim = Math.random() * 10;
    let stride = 0;
    let lastStruck = 0;
    let hitFlash = 0;
    let deadBlend = 0;
    let wardBlend = 0;
    let pourBlend = 0;
    let kickBlend = 0;

    return {
      body,
      rigPivot,
      held,
      is,
      place(x, z, yaw) {
        body.position.set(x, world.ground(x, z), z);
        body.rotation.set(0, yaw, 0);
      },
      drive(to) {
        if (to.x !== undefined || to.z !== undefined) {
          const nx = to.x ?? body.position.x;
          const nz = to.z ?? body.position.z;
          body.position.set(nx, to.y ?? world.ground(nx, nz), nz);
        }
        if (to.yaw !== undefined) body.rotation.y = to.yaw;
        if (to.lean) {
          body.rotation.order = 'YXZ';
          body.rotation.x = to.lean[0];
          body.rotation.z = -to.lean[1];
        } else {
          body.rotation.x = 0;
          body.rotation.z = 0;
        }
        for (const k of ['vx', 'vz', 'grounded', 'circle', 'kick', 'pour', 'power', 'ward', 'struck', 'dead']) {
          if (to[k] !== undefined) is[k] = to[k];
        }
        if (to.colour) is.colour.set(to.colour);
        if (is.struck > lastStruck) {
          lastStruck = is.struck;
          hitFlash = 1;
        }
      },
      update(dt, eye) {
        const sDt = Math.min(dt, 0.05);
        tAnim += sDt;

        const speed = Math.hypot(is.vx, is.vz);
        const moveMix = Math.min(1, speed / 4.2);
        if (is.grounded) stride += speed * sDt * 2.1;

        wardBlend += ((is.ward ? 1 : 0) - wardBlend) * Math.min(1, sDt * 14);
        pourBlend += ((is.pour ? 1 : 0) - pourBlend) * Math.min(1, sDt * 12);
        deadBlend += ((is.dead ? 1 : 0) - deadBlend) * Math.min(1, sDt * 7);
        kickBlend += (Math.min(1, is.kick * 0.7) - kickBlend) * Math.min(1, sDt * 18);
        hitFlash = Math.max(0, hitFlash - sDt * 4.5);

        // Death tumble vs standing posture
        rigPivot.rotation.x = -deadBlend * 1.48;
        rigPivot.rotation.z = deadBlend * 0.22;
        const bob = (1 - deadBlend) * (Math.abs(Math.sin(stride)) * 0.045 * moveMix + Math.sin(tAnim * 2.2) * 0.015);
        pelvis.position.y = 0.86 * (1 - deadBlend * 0.78) + bob;

        // Torso twist & cast recoil
        const gatherLift = Math.min(1, is.circle);
        torso.rotation.x = 0.06 * moveMix - gatherLift * 0.14 + kickBlend * 0.22 - hitFlash * 0.28;
        torso.rotation.y = Math.sin(stride) * 0.08 * moveMix - wardBlend * 0.22;

        // Feet swing while moving
        const legSwing = Math.sin(stride) * 0.45 * moveMix * (1 - deadBlend);
        rightFoot.rotation.x = legSwing;
        leftFoot.rotation.x = -legSwing;

        // Cloak flutter
        cloakPivot.rotation.x = 0.08 + moveMix * 0.42 + Math.sin(tAnim * 3.1) * 0.05;

        // Right arm (staff hand)
        const baseRightX = -0.35 + Math.sin(tAnim * 2.0) * 0.04 + Math.cos(stride) * 0.22 * moveMix;
        rightArmPivot.rotation.x = baseRightX
          - gatherLift * 0.75
          - pourBlend * 0.92
          - kickBlend * 0.55
          - wardBlend * 0.58;
        rightArmPivot.rotation.y = wardBlend * 0.72 - kickBlend * 0.18;
        rightArmPivot.rotation.z = -0.16 - gatherLift * 0.28 + wardBlend * 0.34;

        staffSocket.rotation.x = 0.32 + pourBlend * 0.72 + kickBlend * 0.45 - gatherLift * 0.15;
        staffSocket.rotation.z = -0.08 + wardBlend * 0.45;

        // Left arm (off-hand gesture / shield guard)
        leftArmPivot.rotation.x = -0.22 + Math.sin(tAnim * 2.0 + 1) * 0.04 - Math.cos(stride) * 0.25 * moveMix - gatherLift * 0.7 - wardBlend * 1.15;
        leftArmPivot.rotation.y = -wardBlend * 0.75;
        leftArmPivot.rotation.z = 0.18 + gatherLift * 0.34 - wardBlend * 0.35;

        // Head subtle tracking
        headPivot.rotation.x = Math.sin(tAnim * 1.6) * 0.04 - gatherLift * 0.08;
        hatGroup.rotation.z = 0.04 + Math.sin(tAnim * 1.8) * 0.025;

        // Emissive flash when struck
        if (hitFlash > 0.01) {
          for (const item of flashables) {
            item.m.emissive.copy(item.baseEmissive).lerp(HIT_FLASH_COL, hitFlash * 0.75);
            item.m.emissiveIntensity = item.baseInt + hitFlash * 1.1;
          }
        } else {
          for (const item of flashables) {
            if (item.m.emissiveIntensity !== item.baseInt) {
              item.m.emissive.copy(item.baseEmissive);
              item.m.emissiveIntensity = item.baseInt;
            }
          }
        }

        body.updateMatrixWorld(true);
        held.cast(is.colour, is.power + 0.8 * is.circle, sDt);
        held.update(sDt, eye, world.sunAt?.(body.position) ?? 1);
      },
    };
  }

  return { make, giant: null };
}
