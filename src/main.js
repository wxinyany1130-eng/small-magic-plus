// Magic: a meadow, seen through the eyes of whoever is walking in it, staff in hand.
//   ?capture       no clock: window.lab.step(dt, n) advances it (for stills and films)
//   ?patch-test=1  as Patch's test opens it: it begins by itself once loaded, never pauses, and reads no controller;
//                  the rival walks about and never attacks, so whoever is walked by the test's keys is never down
//   ?nostaff       the staff is not drawn
//   ?marks         a burnt patch and a frozen one by the start
//   ?noruin        no ruin (the thing there is to break), and so no physics
//   ?sandbox       no duel: the meadow as it was, with all eight spells and the buildings, and a wizard who rehearses
//   ?bot=0..1      how well the other wizard fights (0.2)
//   ?calm          the other wizard begins calm: he moves and never attacks
//   ?asleep        he begins still: he stands where he is and does nothing (T goes round: fights, calm, still)
//   ?nowizard      no wizards: neither the one by the start nor your own
//   ?still         the wizard by the start stands still (for stills of him)
//   ?first         begins seen through your own eyes, not from behind your wizard (V changes the view)
import * as THREE from 'three';
import { createAir, SUN } from './air.js';
import { createWorld } from './meadow/world.js';
import { createStaff } from './staff.js';
import { createPage } from './page.js';
import { Walker } from './player.js';
import { Input } from './input.js';
import { createFx } from './fx.js';
import { createFire } from './fire.js';
import { createFlames } from './flames.js';
import { createBeam } from './beam.js';
import { createRuin } from './ruin.js';
import { createBlast } from './blast.js';
import { createHole } from './hole.js';
import { createTwister } from './twister.js';
import { createSpells, SPELLS, COLOSSUS } from './spells.js';
import { createSound } from './sound.js';
import { createTime } from './time.js';
import { spellBar } from './hud.js';
import { createProceduralWizard } from './procedural-wizard.js';
import { createDuel, RULES, BOT_TIERS, BOT_TIER_ORDER } from './duel.js';
import { createNet } from './net.js';
import { createMenu } from './menu.js';
import { createMusic } from './music.js';
import { glyph, kindOf, padNow, KINDS } from './pads.js';
import { createCleave } from './cleave.js';
import { createGiant } from './giant.js';
import { TUTORIAL_STEPS, TRIAL_LEVELS } from './data/game-config.js';
import { createQuality, QUALITY_MODES, QUALITY_MODE_LABELS } from './quality.js';
import { createTutorial } from './tutorial.js';
import { createSkills } from './skills.js';
import { createEnvironment, ENV_TIME_LABELS, ENV_WEATHER_LABELS } from './env.js';
import { createTrials } from './trials.js';
import { createTouchUi } from './touch-ui.js';

const q = new URLSearchParams(location.search);
const capture = q.has('capture'), testing = q.has('patch-test');
// ?dev: what is there for making the game, kept from players: the rule sets (a Rules page, the keys 5 to 0 and their name
// under the round), the rival calmed or stilled with T, and Settings' menu sounds and looking about.
const dev = q.has('dev');
if (dev) document.body.classList.add('dev');
// Sandbox opens by default; ?duel enters 1v1 Best-of-3 local duel mode (without buildings, using procedural wizards).
let duelling = q.has('duel') && !q.has('sandbox') && !q.has('nowizard');
const autoStartDuel = duelling && q.has('autostart');
if (duelling) document.body.classList.add('duelling');
const goMode = (toDuel, { autostart = false } = {}) => {
  const u = new URL(location.href);
  u.searchParams.delete('sandbox');
  u.searchParams.delete('autostart');
  if (toDuel) {
    u.searchParams.set('duel', '');
    if (autostart) u.searchParams.set('autostart', '1');
  } else {
    u.searchParams.delete('duel');
  }
  location.href = u.toString().replace(/=(?=&|$)/g, '');
};
// What is missing from this copy, said where it is seen: one line at the foot of the page.
const lacking = [];
const lack = (text) => { lacking.push(text); const note = document.getElementById('note'); if (note) { note.textContent = lacking.join(' · '); note.hidden = false; } };
if (q.has('shot')) document.body.classList.add('shot');
const timings = {};
let mark = performance.now();
const lap = (name) => { const now = performance.now(); timings[name] = Math.round(now - mark); mark = now; };
const loading = document.getElementById('loading');
const reloadBtn = document.getElementById('cover-reload');
if (reloadBtn) reloadBtn.addEventListener('click', () => location.reload());
// The cover is over everything while the meadow is made, and until they begin.
const title = document.getElementById('title'), bar = document.getElementById('sigil');
if (capture) title?.remove();
let shown = true, loaded = false, told = 0.02, begun = capture, paused = false;
// (the title, where the game is a duel: the meadow is alive behind the menu, and seen from an eye that goes slowly by)
let titled = false, titleT = 0, leaveTitle = null, menuUp = false;
// (a menu over a game: what is typed and moved is the menu's, not the wizard's, whether or not the game has stopped)
let deaf = false;
const titleEye = { position: new THREE.Vector3(), target: new THREE.Vector3() };
const say = (text) => { told = Math.min(0.95, told + 0.1); if (loading) loading.textContent = text; bar?.style.setProperty('--p', told); };
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
// If making the game fails, they are told so, and are not left looking at a circle that will never close.
let ready = false;
const failed = (e) => {
  if (ready || !loading?.isConnected) return;
  loading.textContent = '渲染初始化失败（请确认浏览器支持 WebGL2 并开启硬件加速）· Could not start WebGL2';
  loading.classList.add('failed');
  if (reloadBtn) reloadBtn.hidden = false;
  console.error('loading failed:', e?.reason ?? e?.error ?? e?.message ?? e);
};
addEventListener('error', failed);
addEventListener('unhandledrejection', failed);

const isMobileDevice = Boolean(
  window.matchMedia?.('(pointer: coarse)')?.matches ||
  /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent) ||
  ('ontouchstart' in window && innerWidth <= 1024)
);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  failed(err);
  throw err;
}
renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio, isMobileDevice ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.autoClear = false;
// Detect software rasterizer and gracefully fall back to Low quality instead of hanging the page
let isSoftwareRenderer = false;
{
  const gl = renderer.getContext(), named = gl?.getExtension?.('WEBGL_debug_renderer_info');
  const card = named ? String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)) : '';
  if (!capture && !q.has('slow') && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) {
    isSoftwareRenderer = true;
    console.warn('software renderer detected, using low quality preset:', card);
    lack('检测到当前环境使用软件渲染：已自动开启低画质保障流畅（桌面端建议在浏览器设置开启硬件加速）');
  }
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('view').appendChild(renderer.domElement);
// Listened for from the start, not once loaded: the page may go fullscreen while the world is still being made.
const fitting = [];
let fitW = 0, fitH = 0;
function fitView() {
  fitW = innerWidth; fitH = innerHeight;
  const now = renderer.getSize(new THREE.Vector2());
  if (now.x !== innerWidth || now.y !== innerHeight) renderer.setSize(innerWidth, innerHeight);
  for (const fit of fitting) fit();
}
addEventListener('resize', fitView);

const scene = new THREE.Scene();
lap('start');
const air = createAir();
const world = await createWorld({ air, renderer, scene, say, turn });
const camera = new THREE.PerspectiveCamera(world.fov, innerWidth / innerHeight, 0.12, world.far);
fitting.push(() => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
// ?marks: a burnt patch and a frozen one by the start, to see that the ground takes what magic will write to it
if (q.has('marks')) { world.mark(-5, 27, 4.5, 0, 1); world.mark(5.5, 26, 4.5, 1, 1); }
lap('world');

say('Taking up the staff');
await turn();
const walker = new Walker(world);
const staff = q.has('nostaff') ? null : createStaff({ air, atlas: world.atlas });
if (staff) { staff.resize(innerWidth / innerHeight); fitting.push(() => staff.resize(innerWidth / innerHeight)); }
// Wizards: code-generated procedural stylized figures (MIT, zero external GLTF).
const wizards = q.has('nowizard') ? null : createProceduralWizard({ air, world, scene });
const me = wizards?.make('you') ?? null;
const other = duelling && wizards ? wizards.make('foe') : null;
if (other) { const s = world.start; other.place(s.x + Math.sin(s.yaw) * 7, s.z + Math.cos(s.yaw) * 7, s.yaw + Math.PI); }
const drill = null;
if (me) me.body.visible = false;
let third = duelling && !q.has('first');
// (what the spell in hand is doing, as the staff is told it: your own wizard is told the same)
const spellNow = { colour: '#58d8ff', power: 1, circle: 0, kick: 0 };
if (staff) {
  const cast0 = staff.cast, tip0 = staff.tip;
  staff.cast = (colour, power, circle, kick, dt, sides) => { spellNow.colour = colour; spellNow.power = power; spellNow.circle = circle; spellNow.kick = kick; cast0(colour, power, circle, kick, dt, sides); };
  // (seen from behind, a spell leaves the staff he holds, not the one before the eye)
  staff.tip = (eye, out) => (third && me ? me.held.heart(out) : tip0(eye, out));
}
const input = new Input(renderer.domElement, { pads: !capture && !testing && !q.has('nopad') });
const post = createPage(renderer);
// magic: what is seen of it in the air, the fire that spreads by itself, and the spells
const fx = createFx(air);
scene.add(fx.group);
// things to break: what is built in the meadow, standing on Patch's destruction physics. Where there is no WebGPU, none.
// (They are raised before the fire is made: nothing grows through their paving, so nothing burns there.)
say('正在搭建魔法建筑 · Raising the walls');
await turn();
const ruin = q.has('noruin') || duelling ? null : await createRuin({ air, meadow: world, scene, fx, say, turn }).catch((e) => { console.warn('no buildings:', e); return null; });
if (ruin) world.blockers = (f) => { ruin.block(f); world.capBlock?.(f); };
// (no WebGPU, or it failed: the meadow and the spells are all there, the buildings are not, and they are told why)
else if (!q.has('noruin') && !duelling) lack('提示：当前浏览器暂不支持 WebGPU 建筑物理，沙盒已自动省略房屋倒塌物理（草地/树木/12种法术均可畅玩）；「⚔️ 魔法对决模式」不依赖 WebGPU，可完整游玩！');
lap('ruin');
const flames = createFlames(air);
scene.add(flames.mesh);
const fire = createFire({ world, air, fx, flames });
let spells = null;
const spellsBar = spellBar(document.getElementById('spells'), SPELLS, 'ui/', (i) => spells?.select(i));
const beam = createBeam(air);
scene.add(beam.mesh);
// (the ground is dug where there are no duels: in one, both would have to see the same holes)
world.digs = !duelling && !q.has('nodig');
const blast = createBlast({ air, world, fx, fire, ruin, scene });
const hole = createHole({ air, world, fx, fire, ruin, scene });
const twister = createTwister({ air, world, fx, fire, ruin, scene });
const time = createTime({ air, world, fx, fire, ruin, blast, hole, twister, scene });
fitting.push(() => time.resize(innerHeight * renderer.getPixelRatio()));
// (the Cleave draws its stroke in the scene and runs its own instant; its sounds go to the sound, which is made further down)
const cutTip = document.getElementById('cut-tip');
const giant = staff && !duelling && COLOSSUS ? createGiant({ air, world, ruin, fx, scene, wizards, heard: (what, o) => sound?.cue(what, o) }) : null;
const cleave = staff && !duelling ? createCleave({ air, world, ruin, fx, scene, camera, heard: (what, o) => sound?.cue(what, o) }) : null;
const toastEl = document.getElementById('toast');
let toastTimer = 0;
function showToast(text, ms = 2400) {
  if (!toastEl || capture) return;
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}
const quality = createQuality({
  renderer,
  post,
  world,
  fx,
  ruin,
  fitView,
  onAutoStep: (nextTier, avgFps) => {
    const label = QUALITY_MODE_LABELS[nextTier] ?? nextTier;
    showToast(`帧率偏低（${avgFps} FPS），已自动切换为「${label}」画质`, 3000);
    if (fpsEl && begun && !paused) fpsEl.textContent = `${fpsValue} FPS · ${label}`;
  },
});
const tutorial = !capture && !duelling ? createTutorial({
  root: document.getElementById('tutorial'),
  steps: TUTORIAL_STEPS,
  onToast: showToast,
}) : null;
const manaBarEl = document.getElementById('mana-bar');
const manaFillEl = manaBarEl?.querySelector('.fill');
const manaTxtEl = manaBarEl?.querySelector('.txt');
const comboBannerEl = document.getElementById('combo-banner');
let comboTimer = 0;
function showComboBanner(recipe, firstTime) {
  if (!comboBannerEl || capture) return;
  clearTimeout(comboTimer);
  comboBannerEl.className = recipe.isEasterEgg ? 'egg' : '';
  comboBannerEl.innerHTML = `${firstTime ? '★ 新发现' : '✦ 触发'}${recipe.isEasterEgg ? '隐藏彩蛋组合' : '组合技'}：<b>${recipe.name}</b><br><small>${recipe.effectDesc}</small>`;
  comboBannerEl.hidden = false;
  comboTimer = setTimeout(() => { comboBannerEl.hidden = true; }, 3400);
}
const env = createEnvironment({ air, world, fire, fx, scene, renderer, onToast: showToast });
let trials = null;
const destMeterEl = document.getElementById('dest-meter');
const destPctEl = destMeterEl?.querySelector('.dm-pct');
const destFillEl = destMeterEl?.querySelector('.dm-fill');
let destSampleT = 0, lastDestPct = '', fireworksDone = false;

const skills = !duelling ? createSkills({
  onLevelUp: (spec, lv) => {
    sound?.cue('levelUp', { level: lv });
    showToast(`★ ${spec.nameZh} Lv${lv}：${spec.levels?.[lv - 1]?.vfxNote ?? ''}`, 2800);
  },
  onCombo: (recipe, firstTime, atPos) => {
    sound?.cue('combo', { id: recipe.id });
    showComboBanner(recipe, firstTime);
    spells?.triggerComboEffect?.(recipe, atPos);
    trials?.onComboTriggered?.();
  },
}) : null;
if (manaBarEl) manaBarEl.hidden = Boolean(duelling) || capture;
spells = staff && !duelling ? createSpells({
  world, air, fx, fire, staff, beam, ruin, blast, hole, twister, time, cleave, giant, scene, camera, walker,
  dom: renderer.domElement,
  skills,
  getEnvModifiers: () => env.getModifiers(),
  getAimDir: (cam, out) => input.getAimRay(cam, out),
  isActive: () => begun && !paused && !deaf && !menuUp,
  isThird: () => third,
  onSpellCast: (key) => { env.noteSpellInRain(key); trials?.onSpellCast(key); },
  onSpellImpact: (info) => trials?.onSpellImpact(info),
  onCleavePieces: (pieces) => trials?.onCleavePieces(pieces),
  onSkillFeedback: (fb) => {
    if (fb.reason === 'cooldown') showToast(`${fb.label ?? fb.key} 冷却中（剩余 ${fb.remaining.toFixed(1)}s）`, 1400);
    else if (fb.reason === 'mana') showToast(`魔力不足（需要 ${Math.ceil(fb.cost)} MP）`, 1400);
    else if (fb.reason === 'locked') showToast(`${fb.label ?? ''} 本关未解锁`, 1200);
  },
  onSelect: (i) => spellsBar.select(i),
}) : null;
if (spells) spells.onAllowedChange = (set) => spellsBar.setAllowed(set);
spellsBar.select(spells?.selected ?? 0);
fitting.push(() => post.resize());
lap('staff');

// Sound. A film of the game is made with no clock and no sound card: then the sound is worked out alongside, frame by
// frame, only when it is asked for (?capture&sound=<seconds>).
// (If a browser will not make it, the game is played without: it is never a reason not to load.)
let onQuiet = null;
const sound = q.has('nosound') || (capture && !q.get('sound')) ? null : (() => { try { return createSound({ offline: capture ? Number(q.get('sound')) : 0 }); } catch (e) { console.warn('no sound:', e); return null; } })();
if (sound && !capture) {
  for (const what of ['pointerdown', 'keydown']) addEventListener(what, () => sound.wake());
  addEventListener('keydown', (e) => { if (e.code === 'KeyM') { sound.quiet = !sound.quiet; onQuiet?.(sound.quiet); } });
}

if (spells) spells.hear = (what, o) => {
  sound?.cue(what, o);
  if (what === 'fireThrow' || what === 'fireBurst') tutorial?.notifyFireCast();
};

trials = !duelling && spells && !capture ? createTrials({
  world, ruin, fx, scene, walker, spells, sound,
  hudEl: document.getElementById('trial-hud'),
  resultEl: document.getElementById('trial-result'),
  onResetMeadow: () => resetMeadow(true),
  onToast: showToast,
}) : null;

const duelResultEl = document.getElementById('duel-result');
const showDuelResult = ({ winner, won, tier }) => {
  if (!duelResultEl || capture) return;
  const idx = BOT_TIER_ORDER.indexOf(tier.id);
  const nextTier = BOT_TIERS[BOT_TIER_ORDER[(idx + 1) % BOT_TIER_ORDER.length]];
  duelResultEl.innerHTML = `<div class="dr-title">${winner === 'you' ? '🏆 对决胜利 · VICTORY' : '💀 对决落败 · DEFEAT'}</div>
    <div class="dr-score">${won.you} : ${won.foe}</div>
    <div class="dr-tier">AI 难度：${tier.label}（三局两胜）</div>
    <div class="dr-actions">
      <button data-action="rematch">再来一局 · Rematch</button>
      <button data-action="cycleTier">切换难度 (${nextTier.shortLabel})</button>
      <button data-action="sandbox">返回自由沙盒 · Sandbox</button>
    </div>`;
  duelResultEl.hidden = false;
  const grabEl = document.getElementById('grab');
  if (grabEl) grabEl.hidden = true;
  document.exitPointerLock?.();
};
let touchUi = null;
const duel = duelling && me && other ? createDuel({
  world, air, fx, scene, camera, walker, staff, me, other, sound,
  dom: capture ? null : renderer.domElement,
  view: () => third,
  skill: q.has('bot') ? Math.min(1, Math.max(0, Number(q.get('bot')))) : 0.55,
  difficulty: q.get('bot') ?? 'normal',
  onMatchEnd: showDuelResult,
  getAimDir: (cam, out) => input.getAimRay(cam, out),
  isActive: () => begun && !paused && !deaf && !menuUp,
  isLooking: () => Boolean(touchUi?.isLooking),
  calm: q.has('calm') || testing,
  asleep: q.has('asleep'),
  dev,
  set: q.get('rules') ?? 'duel',
}) : null;
if (duelResultEl && duel) {
  duelResultEl.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'rematch') {
      duelResultEl.hidden = true;
      duel.again(duel.set);
    } else if (action === 'cycleTier') {
      const idx = BOT_TIER_ORDER.indexOf(duel.difficulty.id);
      const nextId = BOT_TIER_ORDER[(idx + 1) % BOT_TIER_ORDER.length];
      duel.setDifficulty(nextId);
      if (lab.settings) { lab.settings.botTier = nextId; lab.setSettings?.({ botTier: nextId }); }
      duelResultEl.hidden = true;
      duel.again(duel.set);
    } else if (action === 'sandbox') {
      goMode(false);
    }
  });
}
// Another player to fight, where the game is played on Patch (net.js); what the page does about it is said further down.
let onNet = null;
const net = duel ? createNet({ duel, onChange: (s) => onNet?.(s) }) : null;
if (duel) { document.getElementById('spells').hidden = true; const h = document.getElementById('hint'); if (h) h.innerHTML = `WASD 移动 · Space 跳跃/二段跳 · Shift 冲刺 · 左键点按闪电/按住火球 · 右键护盾 · F 石墙 · Q 爆炸 · E 冰霜<br>按 L 或右上角锁定 FPS 准星 · N 昼夜 · U 天气 · V 视角 · P 菜单 · H 隐藏提示${dev ? ' · 5-0 rules' : ''}`; }

// The one clock. Everything that moves is a function of it; `pace` is how fast it runs (1 as a rule).
const clock = { pace: 1 };
let padCast = false;
let free = null;
let shaking = 0;
const blastAt = new THREE.Vector3(), behind = new THREE.Vector3(), anchor = new THREE.Vector3(), eyeAt = { position: new THREE.Vector3() };
// The sandbox put back as it was: the buildings raised again, every tree standing, the ground unburnt and unfrozen,
// the earth untorn, no fire anywhere, nothing in the air. Whoever plays stays where they stand. (R, or the top button held.)
const state0 = world.state.data.slice(), woods0 = world.trees.map((t) => (t ? [t.burnt ?? 0, t.frost ?? 0] : null));
const resetTip = document.getElementById('reset-tip');
if (resetTip) resetTip.hidden = Boolean(duel) || !spells || capture;
const wideQ = new THREE.Quaternion(), wideM = new THREE.Matrix4();
function resetMeadow(fromTrial = false) {
  if (!spells || duel) return;
  if (!fromTrial && trials?.active) { trials.restart(); return; }
  if (resetTip) { resetTip.classList.add('done'); setTimeout(() => resetTip.classList.remove('done'), 450); }
  spells.reset();
  time.forget();
  // (the ground first, filled where it was dug: then what stands on it is put back)
  world.unbare(0);
  ruin?.reset();
  fire.reset();
  world.state.data.set(state0); world.state.touch();
  world.trees.forEach((t, i) => { if (!t || !woods0[i]) return; t.burnt = woods0[i][0]; t.frost = woods0[i][1]; t.burning = 0; t.warm = 0; t.shake = 0; world.treeChanged(t); });
  skills?.resetRound();
  fireworksDone = false;
  lastDestPct = '';
  tutorial?.notifyReset();
}
// The sandbox has the duel's dash: the same bound on a gust, as far and as fast (duel.js, RULES.dash), upward with a
// jump held, and one to spend at a time. Shift, or the right one of a pad's four. It has no medallion: it is not a spell.
const hop = { t: 0, way: [0, 0], up: 0, far: 0, wait: 0, since: 9 }, HOP_COLOUR = [0.75, 0.95, 1];
function gustOn(dt, inp) {
  const D = RULES.dash;
  hop.wait = Math.max(0, hop.wait - dt);
  if (inp.dash && hop.t <= 0 && hop.wait <= 0 && !paused) {
    const sy = Math.sin(walker.yaw), cy = Math.cos(walker.yaw), x = inp.move.y * sy - inp.move.x * cy, z = inp.move.y * cy + inp.move.x * sy, l = Math.hypot(x, z);
    if (inp.jumpHeld) { hop.up = l > 0.1 ? 0.87 : 1; hop.way = l > 0.1 ? [(x / l) * 0.5, (z / l) * 0.5] : [0, 0]; hop.far = D.up; }
    else { hop.up = 0; hop.way = l > 0.1 ? [x / l, z / l] : [sy, cy]; hop.far = D.far; }
    hop.t = D.takes; hop.wait = D.every;
    // (where he left: a ring of runes, and the grass's leaves thrown up)
    const f = walker.feet;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; fx.spawn({ kind: 7, x: f.x + Math.cos(a) * 0.7, y: f.y + 0.25, z: f.z + Math.sin(a) * 0.7, vx: Math.cos(a) * 1.5, vy: 0.8, vz: Math.sin(a) * 1.5, life: 0.5, size: [0.2, 0.3], colour: HOP_COLOUR }); }
    for (let i = 0; i < 14; i++) fx.spawn({ kind: 4, x: f.x + fx.rnd(0.5), y: f.y + 0.2, z: f.z + fx.rnd(0.5), vx: -hop.way[0] * 3 + fx.rnd(2), vy: 2 + 2 * Math.random(), vz: -hop.way[1] * 3 + fx.rnd(2), life: 0.9 + 0.6 * Math.random(), size: [0.07, 0.07], colour: [0.36, 0.7, 0.24], grav: -6, drag: 1, spin: fx.rnd(8) });
    sound?.cue('windThrow', { charge: 0 });
  }
  if (hop.t > 0) {
    // (fastest as it takes him, easing as it sets him down; he does not fall while it has him)
    const sp = (hop.far / D.takes) * 3 * (hop.t / D.takes) ** 2, f = walker.feet;
    walker.shove(hop.way[0] * sp * dt, hop.way[1] * sp * dt);
    f.y += hop.up * sp * dt; walker.vel.y = 0; walker.hang = true;
    if (hop.up > 0) walker.grounded = false;
    // (the gust he rides is seen: a ribbon of light and moving air where he has just been)
    for (let q = Math.max(2, sp * dt * 7); q > 0; q--) {
      const back = Math.random() * sp * dt, x = f.x - hop.way[0] * back, z = f.z - hop.way[1] * back, y = f.y + 0.25 + 1.5 * Math.random();
      fx.spawn({ kind: 3, x: x + fx.rnd(0.25), y, z: z + fx.rnd(0.25), vx: hop.way[0] * 2 + fx.rnd(0.6), vy: fx.rnd(0.6), vz: hop.way[1] * 2 + fx.rnd(0.6), life: 0.45 + 0.4 * Math.random(), size: [0.14, 0.03], colour: HOP_COLOUR });
      if (q % 2 < 1) fx.spawn({ kind: 5, x, y, z, vx: hop.way[0] * 20, vy: 0, vz: hop.way[1] * 20, life: 0.22 + 0.15 * Math.random(), size: [0.016, 0.016], colour: [0.92, 1, 0.96], alpha: 0.6, rot: 30 + 30 * Math.random() });
    }
    fx.spawn({ kind: 6, x: f.x, y: f.y + 1.0, z: f.z, life: 0.32, size: [1.5, 0.5], colour: HOP_COLOUR, alpha: 0.22 });
  }
  const rode = hop.t; hop.t = Math.max(0, hop.t - dt);
  // (as it sets him down he keeps some of its speed: a jump made then goes far)
  if (rode > 0 && hop.t <= 0) { walker.vel.x += hop.way[0] * D.carry; walker.vel.z += hop.way[1] * D.carry; if (hop.up > 0) walker.vel.y = 2; walker.hang = false; }
  hop.since = hop.t > 0 ? 0 : hop.since + dt;
}
function tick(dt) {
  dt = Math.min(dt, 1 / 20);
  // (a blast all but stops time for the instant it lands)
  // (and the spell of time stops it, and winds it back)
  // (and the Cleave stops it for its instant)
  const pace = clock.pace * blast.pace * hole.pace * time.pace * (cleave?.pace ?? 1) * (giant?.pace ?? 1) * (spells?.extra?.pace ?? 1), back = time.back;
  // (a singularity opens the eye wider)
  const fovNow = world.fov + hole.fov + (duel?.fov ?? 0) + (cleave?.fov ?? 0) + (giant?.fov ?? 0) + Math.min(2.8, spells?.extra?.fov ?? 0) + (duel ? 0 : 9 * Math.sin(Math.PI * Math.min(1, hop.t / RULES.dash.takes)));
  if (Math.abs(camera.fov - fovNow) > 0.01) { camera.fov = fovNow; camera.updateProjectionMatrix(); }
  air.uniforms.uNow.value += dt * pace - dt * back;
  const inp = input.read(dt);
  if (deaf) { inp.move.x = inp.move.y = 0; inp.look.x = inp.look.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.cast = null; inp.spell = 0; inp.zoom = 0; inp.duel = null; inp.view = false; }
  if (inp.view && me) third = !third;
  duel?.shape(inp);
  if (inp.cast !== null && spells) { if (inp.cast !== padCast) { padCast = inp.cast; if (padCast) spells.press(); else spells.release(); } if (inp.spell) spells.select(spells.selected + inp.spell); }
  if (inp.any) sound?.wake();
  if (inp.reset && !deaf) resetMeadow();
  if (resetTip && !resetTip.hidden) resetTip.style.setProperty('--g', inp.resetHold ?? 0);
  // (while the Cleave is drawn the look moves its brush, and the view holds still)
  // (and while its brush is out he stands where he is; the right button, or a pad's left trigger, puts it away)
  if (cleave?.locked && inp.strafe) cleave.cancel();
  input.leftLook = cleave?.phase === 'draw';
  if (cleave?.steer(inp.look.x, inp.look.y)) { inp.look.x = 0; inp.look.y = 0; inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  if (cutTip) cutTip.hidden = cleave?.phase !== 'aim';
  // (while the giant stands they stand where they are, and turn: he turns with them)
  if (giant?.locked) { inp.move.x = 0; inp.move.y = 0; inp.jump = inp.jumpHeld = false; inp.sprint = false; inp.dash = false; inp.spell = 0; }
  // (the Cleave's stopped and slowed time is his as well: he walks, jumps and falls as slowly as the world goes, and
  // only his look is his own. Otherwise he ran about at full speed among things hanging in the air.)
  walker.update(dt * (cleave?.pace ?? 1), inp);
  if (spells && !duel) gustOn(dt * (cleave?.pace ?? 1), inp);
  // (the title's eye: behind your own wizard and to his left, a little above his shoulder, swaying slowly. It looks
  // along the way he faces and a little to the left of it, so that he stands large in the right of the view with
  // his rival beyond him, and the menu has the left.)
  if (titled && duel) {
    titleT += dt;
    const a = duel.you.feet, b = duel.foe.feet, far = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / far, dz = (b.z - a.z) / far, lx = dz, lz = -dx;
    const back = 4.3 + 0.35 * Math.sin(titleT * 0.05), side = 2.5 + 0.45 * Math.sin(titleT * 0.071 + 1), ex = a.x - dx * back + lx * side, ez = a.z - dz * back + lz * side;
    titleEye.position.set(ex, Math.max(world.ground(ex, ez) + 0.9, a.y + 1.75 + 0.12 * Math.sin(titleT * 0.09)), ez);
    titleEye.target.set(a.x + dx * 10 + lx * 4.2, a.y + 1.45, a.z + dz * 10 + lz * 4.2);
  }
  if (free) { camera.position.copy(free.position); camera.lookAt(free.target); } else walker.look(camera);
  eyeAt.position.copy(walker.feet).setY(walker.feet.y + 1.66);
  // (from behind your own wizard: back along the way you look, a little over his right shoulder, never under the ground)
  if (third && me && !free) {
    // (in a dash the eye is left behind a moment and comes after, so that he is seen to go)
    const keep = duel?.follow ?? (hop.since > 0.7 ? 0 : 6 + 39 * (hop.since / 0.7));
    if (keep > 0) camera.position.copy(anchor.lerp(camera.position, 1 - Math.exp(-dt * keep))); else anchor.copy(camera.position);
    camera.updateMatrixWorld(true);
    camera.position.addScaledVector(behind.setFromMatrixColumn(camera.matrixWorld, 2), 3.3).addScaledVector(behind.setFromMatrixColumn(camera.matrixWorld, 0), 0.62);
    camera.position.y = Math.max(camera.position.y + 0.22, world.ground(camera.position.x, camera.position.z) + 0.35);
  }
  // (the giant: the eye is taken back and up behind him, so that he, they and what he strikes are all in it)
  const wide = !free && giant ? giant.view.k : 0;
  if (wide > 0) { camera.updateMatrixWorld(true); wideQ.setFromRotationMatrix(wideM.lookAt(giant.view.eye, giant.view.target, camera.up)); camera.position.lerp(giant.view.eye, wide); camera.quaternion.slerp(wideQ, wide); }
  // (and shakes the eye)
  if (blast.shake + hole.shake + twister.shake + (duel?.shake ?? 0) + (cleave?.shake ?? 0) + (giant?.shake ?? 0) + (spells?.shake ?? 0) > 0.002) { const s = blast.shake + hole.shake + twister.shake * 0.5 + (duel?.shake ?? 0) + (cleave?.shake ?? 0) * 0.8 + (giant?.shake ?? 0) * 0.6 + (spells?.shake ?? 0) * 0.7; shaking += dt; camera.rotateX(Math.sin(shaking * 61) * Math.sin(shaking * 37 + 1) * 0.03 * s); camera.rotateY(Math.sin(shaking * 53 + 2) * Math.sin(shaking * 29) * 0.03 * s); camera.rotateZ(Math.sin(shaking * 47 + 4) * 0.018 * s); }
  // (and the Cleave's blows)
  if (cleave && (cleave.jolt.x || cleave.jolt.y || cleave.jolt.z)) { camera.rotateX(cleave.jolt.x); camera.rotateY(cleave.jolt.y); camera.rotateZ(cleave.jolt.z); }
  camera.updateMatrixWorld(true);
  world.update(dt, walker.feet, camera, walker.speed);
  staff?.update(dt, walker, camera, world.sunAt?.(camera.position) ?? 1);
  if (me && !duel) {
    me.body.visible = third || wide > 0.03;
    if (me.body.visible) {
      // (a spell that is poured is neither gathered nor thrown: his arms are not raised for it)
      const pours = Boolean(SPELLS[spells?.selected ?? 0]?.pour);
      me.drive({ x: walker.feet.x, y: walker.feet.y, z: walker.feet.z, yaw: walker.yaw, vx: walker.vel.x, vz: walker.vel.z, grounded: walker.grounded, circle: pours ? 0 : spellNow.circle, kick: pours ? 0 : spellNow.kick, pour: Boolean(spells?.cast.pour), colour: spellNow.colour, power: spellNow.power });
      me.update(dt * pace, camera);
    }
  }
  drill?.update(dt * pace, eyeAt);
  if (!duel) other?.update(dt * pace, camera);
  time.before(dt);
  ruin?.update(dt * pace);
  // (what the Cleave cut off the land: hung by the clock on the wall, slid by the world's)
  world.slide?.(dt * pace, dt, fx, ruin?.heave);
  if (spells) spells.update(dt * pace, dt); else { blast.update(dt * pace, dt, camera.position); hole.update(dt * pace, dt, camera.position); twister.update(dt * pace, dt, camera.position); }
  fire.step(dt * pace, camera.position);
  env.update(dt, camera);
  if (ruin && spells && !duel && !capture) {
    destSampleT -= dt;
    if (destSampleT <= 0) {
      destSampleT = 0.25;
      const dStats = ruin.destructionStats();
      if (destMeterEl) {
        destMeterEl.hidden = Boolean(trials?.active) || !begun || paused;
        const pctStr = `${dStats.pct.toFixed(1)}%`;
        if (pctStr !== lastDestPct && destPctEl && destFillEl) {
          lastDestPct = pctStr;
          destPctEl.textContent = pctStr;
          destFillEl.style.width = `${Math.min(100, dStats.pct)}%`;
        }
      }
      if (!trials?.active && !fireworksDone && dStats.pct >= 95) {
        fireworksDone = true;
        trials?.launchFireworks?.(new THREE.Vector3(-10, 8, 28));
        showToast('🎆 破坏度达成 100%！全村夷平烟花庆典！', 3800);
      }
    }
  }
  trials?.update(dt * pace, paused ? 0 : dt);
  // (what the Cleave's blast throws is not slowed by the Cleave's own slowing of the world: by everything else, it is)
  { const cp = cleave?.pace ?? 1; fx.update(dt * pace - time.went, cp > 0.02 ? (dt * pace) / cp - time.went : dt * pace - time.went); }
  time.after(dt * pace);
  duel?.update(dt * pace);
  if (begun && !paused) tutorial?.update({ walker, spells });
  sound?.update(dt, { blast, hole, twister, time, ruin, camera, fire, cast: duel ? duel.cast : spells?.cast, theirs: duel?.theirs, world, walker });
  // (the rim of the spell in hand fills as it is gathered, and stands full while it is poured or held open)
  if (spells && skills) {
    spellsBar.charge(spells.uiCharge);
    const snap = skills.snapshot();
    spellsBar.updateSkills(snap);
    if (manaBarEl && manaFillEl && manaTxtEl) {
      const pct = snap.unlimited ? 100 : Math.max(0, Math.min(100, Math.round((snap.mana / snap.maxMana) * 100)));
      const txt = snap.unlimited ? '∞ / ∞' : `${Math.round(snap.mana)} / ${snap.maxMana}${snap.surge ? ' ↑' : ''}`;
      if (manaTxtEl.textContent !== txt) manaTxtEl.textContent = txt;
      manaFillEl.style.width = `${pct}%`;
      manaBarEl.classList.toggle('low', !snap.unlimited && snap.mana < 20);
      manaBarEl.classList.toggle('surge', snap.surge && !snap.unlimited);
    }
  } else if (spells) { spellsBar.charge(spells.uiCharge); }
  // (the day goes dark red for a blast being gathered, and violet for a singularity)
  // (and the grey of a storm for a whirlwind)
  // (and the cold silver of stopped time, gold while it is wound back)
  const zDark = spells?.extra?.dark ?? 0;
  const maxDark = Math.max(twister.dark, hole.dark, blast.dark, zDark);
  post.doomWarm = time.dark > maxDark ? 1 : 0;
  if (time.dark > maxDark) { post.doom = time.dark; const c = time.tint; post.doomTint(c[0], c[1], c[2], c[3]); }
  else if (twister.dark > hole.dark && twister.dark > Math.max(blast.dark, zDark)) { post.doom = twister.dark; post.doomTint(0.2 + 0.3 * twister.fire, 0.25 - 0.08 * twister.fire, 0.34 - 0.24 * twister.fire, 0.3); }
  else if (hole.dark > Math.max(blast.dark, zDark)) { post.doom = hole.dark; const g = hole.gone; post.doomTint(0.07 * (1 - g), 0.035 * (1 - g), 0.3 * (1 - 0.9 * g), 0.22 * (1 - g)); }
  else if (zDark > blast.dark) { post.doom = zDark; post.doomTint(0.32, 0.28, 0.09, 0.18); }
  else { post.doom = blast.dark; post.doomTint(0.5, 0.06, 0.05); }
  post.ink = blast.ink !== 0 ? blast.ink : time.ink; post.wave = time.wave; post.rewind = time.streak; post.white = Math.max(blast.white, hole.white, twister.white, time.white, duel?.white ?? 0); post.blaze = blast.blaze * (1 - 0.88 * time.on);
  if (time.shockP > 0) post.shock(camera, time.centre, time.shockR, time.shockP);
  else if (hole.shockP > 0) post.shock(camera, hole.centre, hole.shockR, hole.shockP); else post.shock(camera, blastAt.copy(blast.centre).setY(blast.centre.y + 3), blast.shockR, blast.shockP);
  post.hole(camera, hole.centre, hole.radius, hole.power, hole.blur, hole.reach * 1.05);
  if (cleave) post.cleave(cleave.post);
  // (in stopped time the eye has all the time it wants to get used to a glare: the blaze over the whole view and the closing of the eye for fire ease off)
  post.heat = Math.min(1, fire.glare * 0.85 + (spells?.glare ?? 0) * 0.6) * (1 - 0.6 * time.on);
  post.render(scene, camera, free || (third && me) || (giant?.view.k ?? 0) > 0.03 ? null : staff, air.uniforms.uSun.value);
}

// (the measuring tools were written for a figure seen from behind: these are the same handles on one seen from within)
const head = new THREE.Vector3();
const lab = window.lab = {
  giant, THREE, camera, input, post, renderer, scene, timings, world, walker, clock, air, fx, fire, flames, spells, ruin, blast, hole, twister, time, quality, tutorial, skills, env, trials, wizard: other, me, drill, duel, net, set third(v) { third = Boolean(v); }, get third() { return third; }, way: world.way, heightAt: world.ground, ground: world.ground, counts: world.counts,
  player: walker,
  follow: { get yaw() { return walker.yaw; }, set yaw(v) { walker.yaw = v; }, get pitch() { return walker.pitch; }, set pitch(v) { walker.pitch = v; }, want: 0, distance: 0, pivot: new THREE.Vector3() },
  doll: { man: { bones: { Head: { getWorldPosition: (v) => v.copy(walker.feet).setY(walker.feet.y + 1.66) } } } },
  step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt); },
  sound,
  /** One frame, and the sound of it worked out before the next (films with sound). */
  async stepSound(dt = 1 / 60) { tick(dt); await sound.advance(dt); },
  setInput(fn) { input.override = fn; },
  /** Puts them at (x, z), facing (fx, fz). */
  teleport(x, z, fx, fz) { walker.place(x, z, Math.atan2(fx - x, fz - z)); tick(1 / 60); },
  /** A fixed view for stills: eye and what it looks at. Call with nothing to see through their eyes again. */
  view(eye, target) { free = eye ? { position: new THREE.Vector3(...eye), target: new THREE.Vector3(...target) } : null; },
};
void head;

say('Letting the light in');
await turn();
if (!capture) await post.compile(scene, camera, staff);
lap('shaders');
// The first frames are drawn before Patch is told the demo is ready, and each is waited for: the card builds a
// good deal the first time it draws a thing, after JavaScript has gone on, and that must not land after ready.
function gpuDone() {
  const gl = renderer.getContext();
  if (!gl?.fenceSync || !gl?.clientWaitSync) return Promise.resolve();
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return Promise.resolve();
  gl.flush();
  return new Promise((resolve) => {
    const startT = performance.now();
    const poll = () => {
      if (performance.now() - startT > 1200 || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
        gl.deleteSync(sync);
        return void resolve();
      }
      setTimeout(poll, 4);
    };
    poll();
  });
}
// Everything magic draws is drawn in these frames too, small, a few metres ahead and gone again at once: a card
// builds a thing the first time it is really drawn, and that must not be the first time a spell is cast.
const ahead = new THREE.Vector3();
function warmMagic() {
  camera.getWorldDirection(ahead).multiplyScalar(7).add(camera.position);
  for (let kind = 0; kind <= 7; kind++) fx.spawn({ kind, x: ahead.x + (kind - 3) * 0.2, y: ahead.y, z: ahead.z, vx: 0.1, life: 0.04, size: 0.05, alpha: 0.03 });
  flames.extra = [ahead.x, world.ground(ahead.x, ahead.z), ahead.z];
  beam.warm(ahead.clone().setY(ahead.y - 0.6), ahead);
  blast.warm(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  hole.warm(ahead.clone());
  twister.warm(ahead.clone().setY(world.ground(ahead.x, ahead.z)));
  time.warm();
  world.warm?.(true);
}
timings.warm = [];
for (let i = 0; i < (capture ? 3 : 6); i++) {
  const t = performance.now();
  if (i > 0) warmMagic();
  tick(1 / 60);
  if (!capture) { await gpuDone(); say('Letting the light in'); await turn(); }
  timings.warm.push(Math.round(performance.now() - t));
}
world.warm?.(false);
lap('first frames');

let last = performance.now();
const fpsEl = document.getElementById('fps');
let fpsFrames = 0, fpsSince = performance.now(), fpsValue = 0;
function updateFpsHud(now) {
  fpsFrames++;
  const span = now - fpsSince;
  if (span >= 350) {
    fpsValue = Math.round((fpsFrames * 1000) / span);
    fpsFrames = 0;
    fpsSince = now;
    if (fpsEl) {
      fpsEl.hidden = !begun || paused || capture;
      fpsEl.textContent = `${fpsValue} FPS · ${quality.label}`;
    }
  }
}
function run() {
  last = performance.now();
  fpsFrames = 0;
  fpsSince = last;
  if (fpsEl) fpsEl.hidden = !begun || paused || capture;
  // (every frame also looks at the window's size itself, in case a resize was ever missed)
  const going = shown && (begun || titled) && !paused && !capture;
  // (stopped with a menu over it, sound goes on: the menu has sounds of its own, and the world is turned down under it)
  if (sound && !capture) { if (going || (menuUp && shown)) sound.wake(); else sound.sleep(); }
  renderer.setAnimationLoop(going ? () => {
    if (innerWidth !== fitW || innerHeight !== fitH) fitView();
    const now = performance.now();
    const rawDt = (now - last) / 1000;
    last = now;
    // Apply quality scaling before rendering the frame so buffer resizes never leave a cleared black frame
    quality.onFrame(rawDt, { begun, paused, ruinAsleep: ruin?.asleep ?? true });
    tick(rawDt);
    updateFpsHud(now);
  } : null);
}
fitView();
loaded = true;
run();
const hint = document.getElementById('hint');
if (capture) hint?.remove();
if (sound && capture) await sound.ready;
if (!capture) {
  // Stopped: when the window is left, when the mouse is let go (Esc is Patch's, and lets it go), on P, or on a pad's
  // Start. Never while Patch tests it: its window cannot hold the mouse.
  const pauseEl = document.getElementById('pause'), resume = document.getElementById('resume'), begin = document.getElementById('begin');
  const dom = renderer.domElement;
  let byPad = false, locked = false, device = 'keys';
  // what they are told follows what they last used: a pad left plugged in changes nothing for someone on the keys
  // (and a pad is shown as the kind it is: a PlayStation pad's shapes, or another's letters; `SET.pad` can say which)
  let padKind = 'xbox';
  const kind = () => (SET.pad === 'ps' || SET.pad === 'xbox' ? SET.pad : padKind);
  const G = (b) => glyph(kind(), b), dot = ' &middot; ';
  const keysTold = hint.innerHTML;
  const padTold = () => (duel
    ? `${G('ls')} moves${dot}${G('rs')} aims${dot}${G('south')} jumps, again in the air${dot}${G('r2')} dashes, upward with ${G('south')}<br>${G('r1')} tapped is lightning, held is fire${dot}${G('l2')} wards${dot}${G('west')} raises a wall${dot}${G('north')} sets an explosion${dot}hold ${G('l1')} for frost<br>${G('r3')} changes the view${dot}${G('start')} pauses`
    : `${G('ls')} moves${dot}${G('rs')} looks${dot}${G('r2')} casts, hold for more${dot}${G('l1')} ${G('r1')} change spell<br>${G('south')} jumps${dot}${G('east')} dashes${dot}press ${G('l3')} to sprint${dot}${G('r3')} changes the view${dot}${G('start')} pauses`);
  let shownAs = '';
  const showDevice = () => {
    const as = device === 'pad' ? kind() : 'keys';
    if (as === shownAs) return;
    shownAs = as;
    hint.innerHTML = as === 'keys' ? keysTold : padTold();
    if (resetTip) { resetTip.querySelector('.k').innerHTML = as === 'keys' ? '<span class="pb pill">R</span>' : G('north'); resetTip.querySelector('.w').textContent = as === 'keys' ? 'Reset' : 'Hold to reset'; }
    resume.textContent = as === 'keys' ? 'Click to carry on' : 'Press Start to carry on';
    if (cutTip) cutTip.innerHTML = as === 'keys' ? 'Drag to cut' : `Hold ${G('r2')}, sweep ${G('rs')}`;
    if (duel) duel.device = as;
    menu?.foot(as === 'keys' ? `Arrows move${dot}Enter chooses${dot}Esc goes back` : `${G('dpad')} moves${dot}${G('south')} chooses${dot}${G('east')} goes back`);
    if (menu?.shown) menu.draw();
    told();
  };
  const useDevice = (d) => { if (d !== device) device = d; showDevice(); };
  // (never while another player is being fought: their page goes on, and so must this)
  // (stopped, the menu is over it: to carry on, to see the controls, to change a setting, or to leave)
  const setPaused = (v) => {
    if (!begun || testing || v === paused || (v && net?.playing)) return;
    paused = v;
    document.body.classList.toggle('paused', v);
    if (menu) { menuUp = v; sound?.dull(v); if (v) page('pause'); else shut(); } else pauseEl.hidden = !v;
    if (v) {
      spells?.release();
      duel?.forget();
      touchUi?.releaseAll();
      padCast = false;
      document.exitPointerLock?.();
    }
    run();
  };
  // The title: the meadow alive behind the menu, the two wizards standing in the ring, the eye going slowly by.
  // (Where the game is a duel; the sandbox keeps its plain cover for now.)
  const titleOn = Boolean(duel) && !testing && !autoStartDuel, online = Boolean(net?.available);
  const toTitle = (page = 'main') => {
    titled = true; free = titleEye; titleT = 0;
    document.body.classList.add('titled'); document.body.classList.remove('menued', 'paused'); document.body.classList.toggle('blurred', page !== 'main');
    duel.held = true; duel.again(rulesKey);
    menuUp = true; deaf = true; duel.deaf = true; if (music) music.on = true; menu.show(page); run();
  };
  const fromTitle = () => {
    if (!titled) return;
    titled = false; free = null;
    document.body.classList.remove('titled', 'blurred');
    duel.held = false; menuUp = false; deaf = false; duel.deaf = false; if (music) music.on = false; menu?.hide();
  };
  leaveTitle = fromTitle;
  const start = (pad, { lockPointer = false } = {}) => {
    if (begun) return;
    if (titled) { fromTitle(); duel.again(rulesKey); duel.forget(); }
    document.body.classList.remove('titled', 'paused');
    input.hush = true;
    begun = true; byPad = pad;
    title.classList.add('gone'); setTimeout(() => { if (begun) title.hidden = true; }, 1100);
    if (lockPointer && !pad && !testing && !isMobileDevice) dom.requestPointerLock?.()?.catch?.(() => {});
    setTimeout(() => hint.classList.add('faded'), 12000);
    tutorial?.start(spells);
    if (!ruin && !duelling) {
      showToast('已进入自由草地沙盒（当前环境无 WebGPU 建筑，12 法术均可正常施展）', 3600);
    }
    run();
  };
  // The ways in, and the rest of what the title's menu holds. A duel with a friend (a room of your own, and a link to
  // send them) and a quick match with whoever else is looking are there where another player can be fought (the game
  // is on Patch); practice against the rival the game makes, and the sandbox, are there anywhere.
  const lobby = document.getElementById('lobby'), grab = document.getElementById('grab');
  const WHY = { left: 'Your rival left', lost: 'The connection was lost', room_full: 'That duel is full', room_not_found: 'That duel is over', room_needs_update: 'Reload the page to play' };
  let copied = null;
  const told = () => {
    if (grab) grab.hidden = true;
  };
  // (what is kept from one visit to the next)
  const SET = { sound: true, music: true, volume: 75, quality: 'auto', touchUi: 'auto', targetLock: isMobileDevice, unlimitedMana: false, botTier: 'normal', envTime: 'day', envWeather: 'clear', piece: 'achaidh', menu: 'paper', behind: true, look: 2, hint: true, pad: 'auto' };
  const VOLUMES = [0, 25, 50, 75, 100];
  const TOUCH_MODES = [['auto', '自动 (触屏显示)'], ['on', '始终显示'], ['off', '隐藏']];
  const MENUS = [['paper', 'paper'], ['clicks', 'soft clicks'], ['balafon', 'a balafon'], ['off', 'none']];
  try { Object.assign(SET, JSON.parse(localStorage.getItem('small-magic.settings') ?? '{}')); } catch { /* nothing kept */ }
  const LOOK = [0.6, 0.8, 1, 1.3, 1.7], LOOKS = ['slow', 'gentle', 'as made', 'quick', 'fast'], look0 = input.sensitivity;
  const settle = () => {
    const vol = Math.max(0, Math.min(1, (SET.volume ?? 75) / 100));
    if (sound) { sound.quiet = !SET.sound; sound.volume = vol; }
    if (music) { music.quiet = !SET.sound; music.off = !SET.music; music.piece = SET.piece; music.volume = vol; }
    quality.setMode(SET.quality ?? 'auto', {
      initialTier: isSoftwareRenderer ? 'low' : isMobileDevice ? 'medium' : 'high',
    });
    touchUi?.setMode(SET.touchUi ?? 'auto');
    if (duel) {
      duel.targetLock = Boolean(SET.targetLock);
      touchUi?.setTargetLock(duel.targetLock);
    }
    skills?.setUnlimited(Boolean(SET.unlimitedMana));
    if (duel && !q.has('bot')) duel.setDifficulty(SET.botTier ?? 'normal');
    env.apply(SET.envTime ?? 'day', SET.envWeather ?? 'clear');
    if (hint) hint.classList.toggle('off', SET.hint === false);
    if (duel) third = Boolean(SET.behind) && Boolean(me) && !q.has('first');
    input.sensitivity = look0 * (LOOK[SET.look] ?? 1); input.padLook = LOOK[SET.look] ?? 1;
    try { localStorage.setItem('small-magic.settings', JSON.stringify(SET)); } catch { /* nowhere to keep it */ }
  };
  // (what only ?dev can change is as made for everyone else, whatever was kept from a visit with ?dev)
  if (!dev) { SET.menu = 'paper'; }
  // The title's music (music.js): on while the title is up, and waiting for the first key or click as all sound must.
  const music = !testing && !q.has('nosound') && !q.has('nomusic') ? createMusic() : null;
  if (music) { for (const what of ['pointerdown', 'keydown']) addEventListener(what, () => music.wake()); }
  onQuiet = (v) => { SET.sound = !v; settle(); };
  lab.music = music;
  lab.settings = SET;
  lab.setSettings = (patch) => { Object.assign(SET, patch); settle(); menu?.draw(); };
  if (!testing) {
    // initial settle after touchUi is created below; here only apply audio/env before menu setup
    const vol = Math.max(0, Math.min(1, (SET.volume ?? 75) / 100));
    if (sound) { sound.quiet = !SET.sound; sound.volume = vol; }
    if (music) { music.quiet = !SET.sound; music.off = !SET.music; music.piece = SET.piece; music.volume = vol; }
  }
  const BACK = { do: 'back', text: 'Back' };
  const key = (k, what) => `<i>${k}</i><span>${what}</span>`;
  const pages = {
    main: () => ({
      text: net?.state.why ? `<p><b>${WHY[net.state.why] ?? 'Could not connect'}</b></p>` : '',
      lines: [
        { do: 'practise', text: '开始对决 · Start Duel (三局两胜)' },
        duel && { do: 'botTier', text: 'AI 难度 · Difficulty', value: duel.difficulty.label },
        online && { do: 'friend', text: 'Play a friend' },
        online && { do: 'quick', text: 'Quick match' },
        dev && { do: 'rules', text: 'Rules', value: duel.sets[rulesKey].name },
        { do: 'sandbox', text: '返回自由沙盒 · Sandbox' },
        { do: 'controls', text: 'Controls 操作说明' },
        { do: 'settings', text: 'Settings 设置' },
        { do: 'credits', text: 'Credits 致谢' },
      ],
      after: online ? '' : '<p class="small">本地 1v1 对决 · 三局两胜制 · 支持简单/普通/困难三档 AI</p>',
    }),
    friend: () => ({ title: 'Play a friend', text: `<p>Send your friend the link</p>${copied && !copied.copied ? `<p class="link">${copied.link}</p>` : ''}`, lines: [{ do: 'copy', text: copied?.copied ? 'Link copied' : 'Copy link' }, BACK] }),
    // (nobody may be looking just then: the wait can be spent against the game's own rival, and the match begins
    // over it when someone comes)
    quick: () => ({ title: 'Quick match', text: '<p>Looking for a rival</p>', lines: [{ do: 'warmup', text: 'Practise while you wait' }, BACK] }),
    joining: () => ({ title: 'Play a friend', text: '<p>Joining</p>', lines: [] }),
    rules: () => ({ title: 'Rules', text: '<p class="small">Which rules a duel is fought by, while they are being tried</p>', lines: [...Object.entries(duel.sets).map(([k, v]) => ({ do: 'pick', rules: k, text: v.name, on: k === rulesKey })), BACK] }),
    controls: () => ({
      title: 'Controls',
      text: `<div class="keys">${(device === 'pad' ? (duel
        ? [[G('ls'), 'Move'], [G('rs'), 'Aim'], [G('south'), 'Jump, and again in the air'], [G('r2'), `Dash; upward with ${G('south')} held`], [`${G('r1')} tapped`, 'Lightning'], [`${G('r1')} held`, 'Fire, larger the longer'], [G('l2'), 'Ward'], [G('west'), 'Wall of stone'], [G('north'), 'Explosion'], [`${G('l1')} held`, 'Frost'], [G('r3'), 'Change the view'], [G('start'), 'Pause']]
        : [[G('ls'), 'Move'], [G('rs'), 'Look'], [G('l3'), 'Sprint'], [G('south'), 'Jump'], [G('east'), `Dash; upward with ${G('south')} held`], [G('r2'), 'Cast; hold for more'], ...(COLOSSUS ? [[`${G('r2')}, with the tenth spell`, 'The Colossus: hold, then let go']] : []), [`${G('l1')} ${G('r1')}`, 'Change spell'], [`${G('r2')}, then ${G('r2')} held and ${G('rs')}`, 'Cleave: time stops; draw the line, let go to cut'], [G('l2'), 'Cleave: never mind'], [`${G('north')}, held`, 'Reset the meadow'], [G('r3'), 'Change the view'], [G('start'), 'Pause']])
        : duel ? [['W A S D', '移动 Move'], ['Space', '跳跃 / 二段跳 Jump'], ['Shift', '冲刺（配合 Space 腾空）Dash'], ['左键点按 / 长按', '闪电 / 蓄力火球（自由光标指向落点）'], ['右键按住', '魔法护盾（精准招架反弹火球）'], ['F / Q / E', '石墙 / 爆炸圈 / 寒霜喷流'], ['L 键 / 右上角', '切换 FPS 锁定准星视角'], ['触屏设备', '左下摇杆移动 · 滑屏转向 · 右下技能键'], ['V / N / U / P', '视角 / 昼夜 / 天气 / 菜单']]
        : [['W A S D', '移动 Move'], ['Shift / Space', '冲刺疾跑 / 跳跃'], ['左键点按 / 长按', '施放或蓄力法术（自由光标指向施法）'], ['右键拖拽 / 滑屏', '自由转动视角 Look'], ['1–9, 0, -, = 或点击图标', '切换 12 种沙盒法术'], ['L 键 / 右上角', '切换 FPS 锁定准星视角'], ['C / T / R', '法术图鉴 / 五关试炼 / 复原场景'], ['N / U / V / P', '昼夜 / 天气 / 第一三人称 / 菜单']]).map(([a, b]) => key(a, b)).join('')}</div>`,
      lines: [BACK],
    }),
    settings: () => ({
      title: 'Settings',
      lines: [
        { do: 'quality', text: 'Quality 画质', value: SET.quality === 'auto' ? `自动 (${quality.label})` : (QUALITY_MODE_LABELS[SET.quality] ?? '高') },
        { do: 'touchUi', text: 'Touch Controls 触屏按键', value: TOUCH_MODES.find(([k]) => k === (SET.touchUi ?? 'auto'))?.[1] ?? '自动' },
        duel && { do: 'targetLock', text: 'Target Lock 追踪对手', value: SET.targetLock ? '开' : '关' },
        duel && { do: 'botTier', text: 'AI Difficulty 难度', value: duel.difficulty.label },
        !duel && skills && { do: 'manaMode', text: 'Mana 魔力机制', value: SET.unlimitedMana ? '无限 (自由沙盒)' : '正常 (蓝耗+冷却)' },
        { do: 'envTime', text: 'Time 时段', value: ENV_TIME_LABELS[SET.envTime ?? 'day'] ?? '白昼' },
        { do: 'envWeather', text: 'Weather 天气', value: ENV_WEATHER_LABELS[SET.envWeather ?? 'clear'] ?? '晴朗' },
        { do: 'volume', text: 'Volume 音量', value: `${SET.volume ?? 75}%` },
        { do: 'sound', text: 'Sound 音效', value: SET.sound ? 'on' : 'off' },
        dev && { do: 'menus', text: 'Menu sounds', value: MENUS.find(([k]) => k === SET.menu)?.[1] ?? 'paper', off: !SET.sound },
        music && { do: 'music', text: 'Music 音乐', value: SET.music ? 'on' : 'off' },
        music && { do: 'piece', text: 'Piece 曲目', value: music.pieces.find((p) => p.id === SET.piece)?.name ?? '', off: !SET.music || !SET.sound },
        { do: 'look', text: 'Sensitivity 灵敏度', value: LOOKS[SET.look] ?? 'as made' },
        { do: 'hint', text: 'Controls hint 按键提示', value: SET.hint !== false ? 'on' : 'off' },
        !duel && tutorial && { do: 'tutorial', text: 'Replay tutorial 重播引导' },
        { do: 'view', text: 'View 视角', value: SET.behind ? 'from behind him' : 'through his eyes' },
        { do: 'padkind', text: 'Controller shown as', value: KINDS.find(([k]) => k === SET.pad)?.[1] ?? KINDS[0][1] },
        BACK,
      ],
    }),
    codex: () => ({
      title: 'Spell Codex · 法术图鉴',
      text: skills ? skills.renderCodexHtml() : '<p>图鉴仅在沙盒模式可用</p>',
      lines: [BACK],
    }),
    trials: () => {
      const best = trials?.bestStars ?? {};
      return {
        title: 'Trials · 五关试炼',
        text: ruin
          ? '<p class="small">限定法术摧毁指定建筑冲刺三星；第 4/5 关石像守卫会巡逻修缮并震退靠近的巫师（聚拢 / 冰霜 / 爆炸等可击晕）。</p>'
          : '<p class="small"><b>提示：</b>当前设备/浏览器暂不支持 WebGPU 建筑破坏物理，五关破坏试炼暂不可用。你可以继续在草地自由施放全部 12 种法术，或体验「⚔️ 魔法对决模式」！</p>',
        lines: ruin ? [
          ...TRIAL_LEVELS.map((t, idx) => {
            const s = best[t.id] ?? 0;
            return { do: 'startTrial', rules: String(idx), text: t.title, value: `${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t.targetName} · ${t.timeLimitSec}s` };
          }),
          trials?.active && { do: 'exitTrial', text: '退出试炼 · 返回自由沙盒' },
          BACK,
        ] : [
          { do: 'duel', text: '⚔️ 切换至 1v1 魔法对决模式 (无需 WebGPU)' },
          BACK,
        ],
      };
    },
    // (in a game: stopped, or, against another player, only the mouse let go, for their page goes on)
    pause: () => ({
      title: net?.playing ? '' : 'Paused', esc: 'resume',
      lines: duel
        ? [
            { do: 'resume', text: 'Resume 继续对决' },
            !net?.playing && { do: 'rematch', text: 'Rematch 重新开始' },
            !net?.playing && { do: 'botTier', text: 'AI 难度 · Difficulty', value: duel.difficulty.label },
            { do: 'sandbox', text: 'Sandbox 切换自由沙盒' },
            { do: 'controls', text: 'Controls 操作说明' },
            { do: 'settings', text: 'Settings 设置' },
            { do: 'leave', text: net?.playing ? 'Leave the duel' : 'Leave to Duel Title 返回对决标题' },
          ]
        : [
            { do: 'resume', text: 'Resume 继续游戏' },
            skills && { do: 'codex', text: 'Codex 法术图鉴' },
            trials && { do: 'trials', text: 'Trials 挑战试炼 (5关)' },
            { do: 'duel', text: '⚔️ 切换魔法对决模式 (1v1)' },
            { do: 'controls', text: 'Controls 操作说明' },
            { do: 'settings', text: 'Settings 设置' },
            { do: 'cover', text: '🏠 返回开场封面' },
          ],
    }),
    credits: () => ({
      title: 'Credits',
      text: '<p><b>Small Magic</b> is made by blendi, with Patch (MIT v2.2.1 base).</p><p>Music: "Achaidh Cheide", "Enchanted Valley" and "Evening Fall (Harp)" by Kevin MacLeod (incompetech.com), licensed Creative Commons: By Attribution 4.0, creativecommons.org/licenses/by/4.0</p><p>Small Magic Plus adds 100% procedural code-built duel wizards, 3-tier AI, 12 spells, skill mastery & elemental combos, 5 challenge trials with stone guardians, and day/dusk/night + rain weather modifiers under MIT.</p><p>Built on three.js, and on three-avbd by Steven Bobyn for what breaks.</p>',
      lines: [BACK],
    }),
  };
  // Looking for a rival while practising: said on the page, and what it says when one comes.
  let warming = false, seekT = 0;
  const seek = document.getElementById('seek');
  const seekSay = (text, ms = 0) => { if (!seek) return; clearTimeout(seekT); seek.hidden = !text; seek.textContent = text ?? ''; seek.classList.toggle('here', ms > 0); if (ms) seekT = setTimeout(() => { seek.hidden = true; }, ms); };
  const page = (to) => { lobby.classList.toggle('wide', to === 'codex'); document.body.classList.toggle('blurred', to !== 'main' && !net?.playing); document.body.classList.toggle('menued', begun); if (begun) { deaf = true; if (duel) duel.deaf = true; spells?.release(); } menu.show(to); told(); };
  // (the menu taken off a game that goes on: the keys are the wizard's again, and nothing typed meanwhile is cast)
  const shut = () => { lobby.classList.remove('wide'); menu.hide(); document.body.classList.remove('blurred', 'menued'); deaf = false; input.hush = true; if (duel) { duel.deaf = false; duel.forget(); } told(); };
  // Out of a game, back to the title. (Switching between sandbox and duel reloads cleanly.)
  const leave = () => {
    if (!duel) { goMode(false); return; }
    if (net?.playing || warming) net.leave();
    warming = false; seekSay(null);
    if (duelResultEl) duelResultEl.hidden = true;
    begun = false; paused = false; menuUp = false; sound?.dull(false); document.exitPointerLock?.();
    if (net) net.state.why = null;
    toTitle('main');
  };
  const menu = !testing ? createMenu({
    root: lobby, name: '<span class="logo" role="img" aria-label="Small Magic"></span>', under: duel ? 'a duel of wizards' : 'a meadow, and twelve spells', pages,
    hear: (what, l) => { if (l?.do !== 'menus') sound?.cue('menu', { set: SET.menu, what: what === 'choose' && ['practise', 'friend', 'quick', 'sandbox'].includes(l?.do) ? 'start' : what }); },
    act: (l) => {
      const act = l.do;
      if (act === 'resume') { if (net?.playing) shut(); else setPaused(false); return; }
      if (act === 'leave') return leave();
      if (act === 'practise') start(device === 'pad');
      else if (act === 'friend') { copied = null; net.friend(); }
      else if (act === 'quick') net.quick();
      else if (act === 'warmup') { warming = true; seekSay('Looking for a rival'); start(device === 'pad'); }
      else if (act === 'copy') net.invite().then((r) => { copied = r; menu.draw(); });
      else if (act === 'sandbox') goMode(false);
      else if (act === 'duel') goMode(true, { autostart: true });
      else if (act === 'cover') goMode(false);
      else if (act === 'rematch') { if (duelResultEl) duelResultEl.hidden = true; duel?.again(rulesKey); setPaused(false); }
      else if (act === 'botTier') {
        const cur = duel?.difficulty?.id ?? SET.botTier ?? 'normal';
        const i = BOT_TIER_ORDER.indexOf(cur);
        SET.botTier = BOT_TIER_ORDER[(i + 1) % BOT_TIER_ORDER.length];
        duel?.setDifficulty(SET.botTier);
        if (!testing) settle();
        menu.draw();
      }
      else if (act === 'pick') pickRules(l.rules);
      else if (act === 'quality') { const i = QUALITY_MODES.indexOf(SET.quality ?? 'auto'); SET.quality = QUALITY_MODES[(i + 1) % QUALITY_MODES.length]; settle(); menu.draw(); }
      else if (act === 'touchUi') { const i = TOUCH_MODES.findIndex(([k]) => k === (SET.touchUi ?? 'auto')); SET.touchUi = TOUCH_MODES[(i + 1) % TOUCH_MODES.length][0]; settle(); menu.draw(); }
      else if (act === 'targetLock') { SET.targetLock = !SET.targetLock; settle(); menu.draw(); }
      else if (act === 'manaMode') { SET.unlimitedMana = !SET.unlimitedMana; settle(); menu.draw(); }
      else if (act === 'envTime') { env.cycleTime(); SET.envTime = env.time; settle(); menu.draw(); }
      else if (act === 'envWeather') { env.toggleWeather(); SET.envWeather = env.weather; settle(); menu.draw(); }
      else if (act === 'startTrial') { setPaused(false); trials?.start(Number(l.rules) || 0); }
      else if (act === 'exitTrial') { trials?.exit(); setPaused(false); }
      else if (act === 'volume') { const i = VOLUMES.indexOf(SET.volume ?? 75); SET.volume = VOLUMES[(i + 1) % VOLUMES.length]; settle(); menu.draw(); }
      else if (act === 'sound') { SET.sound = !SET.sound; settle(); menu.draw(); }
      else if (act === 'music') { SET.music = !SET.music; settle(); menu.draw(); }
      else if (act === 'hint') { SET.hint = SET.hint === false; settle(); menu.draw(); }
      else if (act === 'tutorial') { tutorial?.replay(spells); if (begun) setPaused(false); else menu.draw(); }
      else if (act === 'menus') { const i = MENUS.findIndex(([k]) => k === SET.menu); SET.menu = MENUS[(i + 1) % MENUS.length][0]; settle(); menu.draw(); setTimeout(() => sound?.cue('menu', { what: 'choose', set: SET.menu }), 260); }
      else if (act === 'piece') { const all = music.pieces, i = all.findIndex((p) => p.id === SET.piece); SET.piece = all[(i + 1) % all.length].id; settle(); menu.draw(); }
      else if (act === 'view') { SET.behind = !SET.behind; settle(); menu.draw(); }
      else if (act === 'look') { SET.look = (SET.look + 1) % LOOK.length; settle(); menu.draw(); }
      else if (act === 'padkind') { const i = KINDS.findIndex(([k]) => k === SET.pad); SET.pad = KINDS[(i + 1) % KINDS.length][0]; settle(); showDevice(); menu.draw(); }
      else if (act === 'back') { if (!begun && (net?.state.phase === 'waiting' || net?.state.phase === 'joining')) net.leave(); else page(begun ? 'pause' : 'main'); }
      else if (pages[act]) page(act);
    },
  }) : null;
  showDevice();
  // (what the menu shows follows what is going on with the other player)
  const draw = () => {
    if (!menu || !titled) return;
    const s = net.state, on = menu.page;
    const want = s.phase === 'joining' ? 'joining' : s.phase === 'waiting' ? (s.mode === 'quick' ? 'quick' : 'friend') : ['friend', 'quick', 'joining'].includes(on) ? 'main' : on;
    if (want !== on) page(want); else menu.draw();
  };
  // Which rules: kept from one visit to the next; in a duel, the keys 5 6 7 8 9 0 change them (the room's maker's do, for both).
  const KEYS = { Digit5: 'duel', Digit6: 'blast', Digit7: 'now', Digit8: 'ring', Digit9: 'fade', Digit0: 'spark' };
  let rulesKey = q.get('rules') ?? 'duel';
  try { if (dev && !q.has('rules')) rulesKey = localStorage.getItem('duel-rules-3') ?? 'duel'; } catch { /* nowhere to keep it */ }
  if (!duel?.sets[rulesKey]) rulesKey = 'duel';
  const pickRules = (key) => {
    rulesKey = key;
    try { localStorage.setItem('duel-rules-3', key); } catch { /* nowhere to keep it */ }
    if (net.playing) net.setRules(key); else { net.setRules(key); duel.again(key); }
    draw();
  };
  if (duel) { net.setRules(rulesKey); duel.use(rulesKey); }
  onNet = (s) => {
    if (warming && s.phase === 'playing') {
      // a rival has come while the wait was being spent practising: the match begins over the practice, from its
      // first round, whatever was going on (a menu up, the game stopped)
      warming = false;
      seekSay('Your rival is here', 3200);
      if (paused) setPaused(false);
      if (menu?.shown) shut();
      input.hush = true; duel.forget();
    } else if (warming && s.phase !== 'waiting' && s.phase !== 'joining') {
      // (the looking came to nothing: the practice goes on as plain practice)
      warming = false; seekSay(null);
    } else if (s.phase === 'playing' && !begun) {
      // the other player is here: the title goes, and the page runs whatever the mouse is doing
      fromTitle(); input.hush = true;
      begun = true; paused = false; pauseEl.hidden = true;
      title.classList.add('gone'); setTimeout(() => { if (begun) title.hidden = true; }, 1400);
      dom.requestPointerLock?.()?.catch?.(() => {});
      run();
    } else if (begun && s.phase === 'idle' && s.why) {
      // the duel ended under them: back to the title, which says why
      begun = false; document.exitPointerLock?.();
      paused = false; menuUp = false; sound?.dull(false);
      if (titleOn) toTitle('main'); else { title.hidden = false; title.classList.remove('gone'); run(); }
    }
    draw(); told();
  };
  addEventListener('blur', () => { if (locked) setPaused(true); });
  document.addEventListener('visibilitychange', () => { shown = !document.hidden; if (music) music.hidden = document.hidden; if (document.hidden && begun) setPaused(true); else run(); });
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === dom;
    const wasLocked = locked;
    locked = now;
    touchUi?.setLocked(now);
    if (now) byPad = false;
    if (wasLocked && !now && begun) {
      if (duel && !net?.playing && !byPad && document.getElementById('duel-result')?.hidden !== false) {
        setPaused(true);
      } else if (!duel && !paused) {
        showToast('已退出准星锁定（恢复自由光标模式 · 按 L 可重新锁定）', 2200);
      }
    }
    if (menu && begun && net?.playing) { if (wasLocked && !now) page('pause'); else if (now && menu.shown) shut(); }
    told();
  });
  addEventListener('keydown', (e) => {
    useDevice('keys');
    if (e.code === 'KeyH' && !e.repeat) { SET.hint = SET.hint === false; settle(); if (menu?.shown) menu.draw(); }
    if (e.code === 'KeyL' && !e.repeat && begun && !paused && !menu?.shown && !isMobileDevice) {
      if (document.pointerLockElement === dom) document.exitPointerLock?.();
      else dom.requestPointerLock?.()?.catch?.(() => {});
      return;
    }
    if (e.code === 'F1' && !e.repeat && begun && !paused) { e.preventDefault(); tutorial?.skip(); return; }
    if (e.code === 'KeyC' && !e.repeat && begun && !duel && skills) {
      e.preventDefault();
      if (!paused) { setPaused(true); page('codex'); }
      else if (menu?.shown && menu.page === 'codex') setPaused(false);
      else if (menu?.shown) page('codex');
      return;
    }
    if (e.code === 'KeyT' && !e.repeat && begun && !duel && trials) {
      e.preventDefault();
      if (!paused) { setPaused(true); page('trials'); }
      else if (menu?.shown && menu.page === 'trials') setPaused(false);
      else if (menu?.shown) page('trials');
      return;
    }
    if (e.code === 'KeyN' && !e.repeat && begun && !paused) {
      env.cycleTime(); SET.envTime = env.time; settle(); showToast(`时段切换：${env.label}`, 1800);
      return;
    }
    if (e.code === 'KeyU' && !e.repeat && begun && !paused) {
      env.toggleWeather(); SET.envWeather = env.weather; settle(); showToast(`天气切换：${env.label}`, 2200);
      return;
    }
    if (!begun) { if (titleOn) { if (menu.key(e)) e.preventDefault(); } return; }
    // (a menu over the game takes the keys; P carries on as it stopped)
    if (menu?.shown) { if (e.code === 'KeyP' && !e.repeat) { if (paused) setPaused(false); else if (net?.playing) shut(); } else if (menu.key(e)) e.preventDefault(); return; }
    // (P or Esc stops the game; against another player nothing can stop, and it only lets the mouse go and lays the menu over the fight)
    if ((e.code === 'KeyP' || (e.code === 'Escape' && !cleave?.locked)) && !e.repeat) { if (net?.playing) { document.exitPointerLock?.(); if (menu) page('pause'); } else setPaused(!paused); }
    if (e.code === 'KeyV' && me) third = !third;
    if (e.code === 'KeyR' && !e.repeat && spells && begun && !paused) resetMeadow();
    // (which rules: against the game's own rival, anyone's keys; against a player, the room's maker's)
    if (dev && duel && KEYS[e.code] && !e.repeat && (!net.playing || net.state.maker)) pickRules(KEYS[e.code]);
  });
  touchUi = createTouchUi({
    dom,
    input,
    isDuel: Boolean(duel),
    isMobile: isMobileDevice,
    hasPointerLock: typeof dom.requestPointerLock === 'function' && !isMobileDevice,
    isActive: () => begun && !paused && !deaf && !menuUp,
    onPause: () => { if (begun && !menu?.shown) setPaused(true); else if (paused) setPaused(false); },
    onToggleLock: () => {
      if (!begun || paused) return;
      if (document.pointerLockElement === dom) document.exitPointerLock?.();
      else dom.requestPointerLock?.()?.catch?.(() => { showToast('当前环境不支持锁定鼠标，已保持自由光标模式', 2200); });
    },
    onToggleTargetLock: () => {
      if (!duel) return;
      SET.targetLock = !SET.targetLock;
      if (!testing) settle();
      showToast(SET.targetLock ? '👁 已开启自动追踪对手视角' : '👁 已关闭追踪对手视角', 1600);
    },
    onReset: () => { if (spells && begun && !paused) resetMeadow(); },
    onCycleTime: () => { if (!begun || paused) return; env.cycleTime(); SET.envTime = env.time; settle(); showToast(`时段切换：${env.label}`, 1600); },
    onToggleWeather: () => { if (!begun || paused) return; env.toggleWeather(); SET.envWeather = env.weather; settle(); showToast(`天气切换：${env.label}`, 1800); },
    onToggleView: () => { if (me && begun && !paused) third = !third; },
    onSandboxCast: (down) => {
      if (!spells || !begun || paused) return;
      if (down) spells.press('virtual');
      else spells.release('virtual');
    },
    onDuelPress: (what, down) => {
      if (!duel || !begun || paused) return;
      duel.press(what, down);
    },
  });
  if (!testing) settle();
  // A pad, looked at every frame, even while the game is stopped: any of its buttons says it is what is in hand; in a
  // menu its d-pad or left stick moves, its bottom button chooses and its right one goes back; and Start stops the
  // game and starts it again (against another player, lays the menu over the fight and takes it off).
  const was = { start: false, south: false, east: false, way: 0, since: 0, last: performance.now() };
  const padWatch = () => {
    const pad = testing || q.has('nopad') ? null : padNow();
    const now = performance.now(), dt = (now - was.last) / 1000; was.last = now;
    const down = (i) => Boolean(pad?.buttons[i]?.pressed);
    const any = Boolean(pad?.buttons.some((b, i) => i !== 16 && (b.pressed || b.value > 0.4))), tilt = pad ? Math.max(...pad.axes.slice(0, 4).map(Math.abs)) : 0;
    if (pad && (any || tilt > 0.5)) { padKind = kindOf(pad.id); useDevice('pad'); if (begun) byPad = true; }
    if (any && !begun && !titleOn) start(true);
    const startDown = down(9), south = down(0), east = down(1);
    if (menu?.shown) {
      // (held, a way goes on being stepped: after a moment, and then quickly)
      const ay = pad?.axes[1] ?? 0, way = down(12) || ay < -0.6 ? -1 : down(13) || ay > 0.6 ? 1 : 0;
      if (way !== was.way) { was.since = 0; if (way) menu.key({ code: way < 0 ? 'ArrowUp' : 'ArrowDown' }); }
      else if (way) { was.since += dt; if (was.since > 0.42) { was.since -= 0.13; menu.key({ code: way < 0 ? 'ArrowUp' : 'ArrowDown' }); } }
      was.way = way;
      if (south && !was.south) menu.key({ code: 'Enter' });
      else if (east && !was.east) menu.key({ code: 'Escape' });
      else if (startDown && !was.start && begun) { if (paused) setPaused(false); else if (net?.playing) shut(); }
    } else if (begun && startDown && !was.start) { byPad = true; if (net?.playing) page('pause'); else setPaused(true); }
    was.start = startDown; was.south = south; was.east = east;
    requestAnimationFrame(padWatch);
  };
  requestAnimationFrame(padWatch);
  // (with a pad plugged in, they are told it can begin the game too)
  addEventListener('gamepadconnected', () => { if (!testing) begin.textContent = 'Click, or press any button, to begin'; });
  // Patch may ask for less to be drawn on a PC that struggles: respect active quality tier when refitting view
  window.patch?.addEventListener?.('qualitychange', () => { quality.applyTier(quality.tier); });
  // ready: the bar is full, and mode buttons appear on the cover
  ready = true;
  bar?.style.setProperty('--p', 1);
  loading?.remove();
  if (begin) begin.hidden = titleOn || autoStartDuel;
  const coverActions = document.getElementById('cover-actions');
  if (coverActions) coverActions.hidden = titleOn || autoStartDuel;
  const enterDuelBtn = document.getElementById('enter-duel');
  if (enterDuelBtn) {
    enterDuelBtn.addEventListener('click', (e) => { e.stopPropagation(); goMode(true, { autostart: true }); });
  }
  const enterSandboxBtn = document.getElementById('enter-sandbox');
  if (enterSandboxBtn) {
    enterSandboxBtn.addEventListener('click', (e) => { e.stopPropagation(); start(false, { lockPointer: false }); });
  }
  const diffRow = document.getElementById('cover-diff');
  if (diffRow) {
    const syncDiffBtns = () => {
      diffRow.querySelectorAll('button[data-diff]').forEach((b) => {
        b.classList.toggle('on', b.dataset.diff === (SET.botTier ?? 'normal'));
      });
    };
    syncDiffBtns();
    diffRow.addEventListener('click', (e) => {
      const b = e.target?.closest?.('button[data-diff]');
      if (!b) return;
      e.stopPropagation();
      SET.botTier = b.dataset.diff;
      if (!testing) settle();
      syncDiffBtns();
    });
  }
  // (a duel: the cover goes, and either the lobby appears or autostart jumps right into battle)
  if (titleOn) { title.classList.add('gone'); setTimeout(() => { title.hidden = true; }, 900); toTitle('main'); }
  else if (autoStartDuel) { start(false, { lockPointer: false }); }
  if (testing) start(false);
  // (Patch's test holds the walking keys for a few seconds, several times over, and looks for the picture moving each
  // time: so once they have been let go a while, the duel is begun again, and he walks from his own end each time and
  // not into the ring's edge.)
  if (testing && duel) {
    const walk = new Set(); let idle = 0, from = null;
    addEventListener('keydown', (e) => { if (['KeyW', 'ArrowUp'].includes(e.code)) walk.add(e.code); });
    addEventListener('keyup', (e) => walk.delete(e.code));
    setInterval(() => {
      if (!begun || duel.game.phase !== 'fight') { from = null; idle = 0; return; }
      from ??= { x: walker.feet.x, z: walker.feet.z };
      idle = walk.size ? 0 : idle + 0.25;
      if (idle >= 2 && Math.hypot(walker.feet.x - from.x, walker.feet.z - from.z) > 3) { from = null; idle = 0; duel.again(rulesKey); }
    }, 250);
  }
  // (opened from a friend's link: straight into their room)
  net?.launched().then((code) => { if (code) net.join(code); });
}
lab.reset = resetMeadow;
lab.ready = true;
// for the measuring tools
window.__block = { ready: true, timings, set() {} };
// (the measuring tools go straight in)
lab.begin = () => { if (!begun) { leaveTitle?.(); begun = true; title?.remove(); tutorial?.start(spells); run(); } };
