// Original MIT Environment System: Day / Dusk / Night palettes + Clear / Rain gameplay modifiers & rain curtain.
import * as THREE from 'three';
import { ENV_PALETTES, RAIN_MODIFIERS } from './data/game-config.js';

export const ENV_TIMES = ['day', 'dusk', 'night'];
export const ENV_WEATHERS = ['clear', 'rain'];
export const ENV_TIME_LABELS = { day: '白昼', dusk: '黄昏', night: '夜晚' };
export const ENV_WEATHER_LABELS = { clear: '晴朗', rain: '小雨' };

const SUN_DIRS = {
  day: new THREE.Vector3(-0.5, 0.56, -0.66).normalize(),
  dusk: new THREE.Vector3(-0.78, 0.17, -0.60).normalize(),
  night: new THREE.Vector3(0.42, 0.62, 0.66).normalize(),
};

export function createEnvironment({ air, world, fire, fx, scene, renderer, onToast } = {}) {
  let time = 'day';
  let weather = 'clear';
  let currentPalette = ENV_PALETTES[0];
  let fireTipShown = false;
  let frostTipShown = false;
  let splashAcc = 0;

  // Lightweight GPU-wrapped procedural LineSegments rain curtain (zero per-frame buffer uploads)
  const COUNT = 220;
  const BOX_W = 26;
  const BOX_H = 15;
  const BOX_D = 26;
  const positions = new Float32Array(COUNT * 6);
  const segTag = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i++) {
    const x = (Math.random() - 0.5) * BOX_W;
    const y = Math.random() * BOX_H;
    const z = (Math.random() - 0.5) * BOX_D;
    const p = i * 6;
    positions[p] = x;
    positions[p + 1] = y;
    positions[p + 2] = z;
    positions[p + 3] = x + 0.08;
    positions[p + 4] = y + 0.68;
    positions[p + 5] = z + 0.04;
    segTag[i * 2] = 0;
    segTag[i * 2 + 1] = 1;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  rainGeo.setAttribute('aTop', new THREE.BufferAttribute(segTag, 1));
  const rainUniforms = {
    uCenter: { value: new THREE.Vector3() },
    uFall: { value: 0 },
    uSize: { value: new THREE.Vector3(BOX_W, BOX_H, BOX_D) },
    uCol: { value: new THREE.Color('#c4dcff') },
  };
  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: rainUniforms,
    vertexShader: /* glsl */ `
      attribute float aTop;
      uniform vec3 uCenter;
      uniform float uFall;
      uniform vec3 uSize;
      void main() {
        vec3 base = position - vec3(0.08, 0.68, 0.04) * aTop;
        vec3 rel = base;
        rel.y = mod(base.y - uFall, uSize.y) - 3.0;
        vec3 world = uCenter + rel + vec3(0.08, 0.68, 0.04) * aTop;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol;
      void main() { gl_FragColor = vec4(uCol, 0.42); }
    `,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.renderOrder = 7;
  rainLines.visible = false;
  scene?.add(rainLines);

  let rainFall = 0;

  function apply(nextTime = time, nextWeather = weather) {
    if (ENV_TIMES.includes(nextTime)) time = nextTime;
    if (ENV_WEATHERS.includes(nextWeather)) {
      if (nextWeather !== weather) {
        fireTipShown = false;
        frostTipShown = false;
      }
      weather = nextWeather;
    }

    const palette = ENV_PALETTES.find((p) => p.time === time && p.weather === weather) ?? ENV_PALETTES[0];
    currentPalette = palette;
    const isRain = weather === 'rain';

    const zenith = new THREE.Color(palette.zenith);
    const horizon = new THREE.Color(palette.horizon);
    const sunCol = new THREE.Color(palette.keyLight).multiplyScalar(1.22 * palette.sunIntensity);

    const baseSkyTint = time === 'night' ? '#3a5798' : time === 'dusk' ? '#b078a8' : '#7c92ff';
    const skyCol = new THREE.Color(baseSkyTint).multiplyScalar(0.72 * palette.ambientFactor);

    const haze = horizon.clone().lerp(zenith, isRain ? 0.35 : 0.22);
    const hazeSun = new THREE.Color(palette.keyLight).multiplyScalar(time === 'night' ? 0.48 : 0.92);

    const cloudScale = time === 'night' ? 0.34 : time === 'dusk' ? 0.95 : (isRain ? 0.88 : 1.38);
    const cloud = new THREE.Color(palette.keyLight).multiplyScalar(cloudScale);
    const cloudMid = horizon.clone().lerp(new THREE.Color('#ffffff'), time === 'night' ? 0.08 : 0.35);
    const cloudShade = zenith.clone().lerp(horizon, 0.38);

    const airK = isRain ? 0.0066 : time === 'night' ? 0.0052 : 0.0044;

    world?.setAtmosphere?.({
      sunDir: SUN_DIRS[time],
      zenith,
      horizon,
      sunCol,
      skyCol,
      haze,
      hazeSun,
      cloud,
      cloudMid,
      cloudShade,
      airK,
    });

    fire?.setWeather?.(isRain
      ? { spreadMult: RAIN_MODIFIERS.fire.spreadRateMult, burnRateMult: 1 / RAIN_MODIFIERS.fire.burnDurationMult }
      : { spreadMult: 1, burnRateMult: 1 });

    rainLines.visible = isRain;
    if (renderer?.shadowMap) renderer.shadowMap.needsUpdate = true;
  }

  function update(dt, camera) {
    if (weather !== 'rain' || !camera) return;
    rainFall = (rainFall + dt * 21) % BOX_H;
    rainUniforms.uFall.value = rainFall;
    rainUniforms.uCenter.value.copy(camera.position);

    if (fx && world) {
      splashAcc += dt * 6;
      while (splashAcc >= 1) {
        splashAcc -= 1;
        const sx = camera.position.x + (Math.random() - 0.5) * 20;
        const sz = camera.position.z + (Math.random() - 0.5) * 20;
        const sy = Math.max(world.ground(sx, sz), world.water);
        fx.spawn({
          kind: 3,
          x: sx,
          y: sy + 0.08,
          z: sz,
          vx: 0,
          vy: 1.2 + Math.random() * 0.9,
          vz: 0,
          life: 0.22,
          size: [0.06, 0.015],
          colour: [0.78, 0.9, 1],
        });
      }
    }
  }

  function getModifiers() {
    const isRain = weather === 'rain';
    return {
      isRain,
      time,
      weather,
      frostRadiusMult: isRain ? RAIN_MODIFIERS.frost.radiusMult : 1,
      frostPowerMult: isRain ? RAIN_MODIFIERS.frost.freezeSpeedMult : 1,
      fireSpreadMult: isRain ? RAIN_MODIFIERS.fire.spreadRateMult : 1,
    };
  }

  function noteSpellInRain(key) {
    if (weather !== 'rain') return;
    if (key === 'fire' && !fireTipShown) {
      fireTipShown = true;
      onToast?.(RAIN_MODIFIERS.fire.tip, 3200);
    } else if (key === 'frost' && !frostTipShown) {
      frostTipShown = true;
      onToast?.(RAIN_MODIFIERS.frost.tip, 3200);
    }
  }

  function cycleTime() {
    const idx = ENV_TIMES.indexOf(time);
    apply(ENV_TIMES[(idx + 1) % ENV_TIMES.length], weather);
    return time;
  }

  function toggleWeather() {
    apply(time, weather === 'clear' ? 'rain' : 'clear');
    return weather;
  }

  return {
    apply,
    update,
    cycleTime,
    toggleWeather,
    getModifiers,
    noteSpellInRain,
    get time() { return time; },
    get weather() { return weather; },
    get rainActive() { return weather === 'rain' && rainLines.visible; },
    get palette() { return currentPalette; },
    get label() { return currentPalette?.label ?? `${ENV_TIME_LABELS[time]} · ${ENV_WEATHER_LABELS[weather]}`; },
  };
}
