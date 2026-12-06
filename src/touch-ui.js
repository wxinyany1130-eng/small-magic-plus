// Original MIT touch controls & unlocked quick-action bar for Small Magic Plus.
// Provides:
//   - Virtual analog movement joystick (bottom-left)
//   - Multi-touch viewport drag-to-aim & single-thumb cast-drag aiming
//   - Mode-specific touch spell/ability buttons (Sandbox vs 1v1 Duel)
//   - Compact quick-action pill bar (Pause/Menu, Pointer-Lock toggle on desktop, Target-Lock in Duel, Reset, Day/Night, Weather, View)

const CSS = `
  #quick-bar {
    position: fixed;
    top: max(12px, env(safe-area-inset-top, 12px));
    right: max(12px, env(safe-area-inset-right, 12px));
    z-index: 4;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    max-width: min(460px, 52vw);
    pointer-events: none;
  }
  #quick-bar button {
    pointer-events: auto;
    cursor: pointer;
    padding: 6px 11px;
    border-radius: 999px;
    background: rgba(16, 11, 32, 0.78);
    border: 1px solid rgba(241, 217, 164, 0.38);
    color: #f8eed4;
    font: 600 12px/1.2 'Palatino Linotype', 'Microsoft YaHei', sans-serif;
    letter-spacing: 0.03em;
    box-shadow: 0 3px 10px rgba(6, 4, 16, 0.45);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    transition: background 0.15s, border-color 0.15s, transform 0.12s;
    user-select: none;
    -webkit-user-select: none;
    touch-action: manipulation;
  }
  #quick-bar button:hover {
    background: rgba(45, 29, 82, 0.9);
    border-color: #ffe2a0;
  }
  #quick-bar button:active {
    transform: scale(0.95);
  }
  #quick-bar button.on {
    background: rgba(74, 48, 122, 0.88);
    border-color: #ffd97a;
    color: #fff5d6;
    box-shadow: 0 0 12px rgba(255, 210, 110, 0.35);
  }
  body.duelling #quick-bar {
    top: auto;
    bottom: max(12px, env(safe-area-inset-bottom, 12px));
    left: 50%;
    right: auto;
    transform: translateX(-50%);
    justify-content: center;
    max-width: 92vw;
  }
  body.titled #quick-bar,
  body.menued #quick-bar,
  body.shot #quick-bar,
  body.paused #quick-bar {
    display: none;
  }

  #touch-controls {
    position: fixed;
    inset: 0;
    z-index: 4;
    pointer-events: none;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
  }
  body.titled #touch-controls,
  body.menued #touch-controls,
  body.shot #touch-controls,
  body.paused #touch-controls {
    display: none;
  }
  body.touch-on #hint {
    display: none;
  }

  #touch-joy {
    position: fixed;
    left: max(16px, env(safe-area-inset-left, 16px));
    bottom: max(22px, env(safe-area-inset-bottom, 22px));
    width: 116px;
    height: 116px;
    border-radius: 50%;
    background: radial-gradient(circle at center, rgba(28, 20, 56, 0.42), rgba(14, 10, 28, 0.68));
    border: 1.5px solid rgba(241, 217, 164, 0.42);
    box-shadow: 0 6px 20px rgba(6, 4, 16, 0.5), inset 0 0 16px rgba(241, 217, 164, 0.12);
    pointer-events: auto;
    touch-action: none;
    display: grid;
    place-items: center;
  }
  #touch-joy .joy-label {
    position: absolute;
    bottom: -18px;
    font: 600 10px/1 'Microsoft YaHei', sans-serif;
    color: rgba(246, 234, 208, 0.72);
    letter-spacing: 0.08em;
    pointer-events: none;
  }
  #touch-joy .joy-knob {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #fff6dc, #dcb86e 68%, #9b7430);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.55), 0 0 14px rgba(255, 218, 128, 0.45);
    transform: translate(0px, 0px);
    transition: transform 0.06s linear;
    pointer-events: none;
  }
  #touch-joy.active .joy-knob {
    transition: none;
  }

  .touch-cluster {
    position: fixed;
    right: max(14px, env(safe-area-inset-right, 14px));
    bottom: max(18px, env(safe-area-inset-bottom, 18px));
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 9px;
    pointer-events: none;
  }
  .touch-row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }
  .t-btn {
    pointer-events: auto;
    touch-action: none;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: rgba(18, 13, 36, 0.76);
    border: 1.5px solid rgba(241, 217, 164, 0.52);
    color: #fff3d6;
    font: 600 11px/1.1 'Microsoft YaHei', sans-serif;
    box-shadow: 0 4px 14px rgba(6, 4, 16, 0.55);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    transition: transform 0.08s, background 0.12s, border-color 0.12s;
  }
  .t-btn span.ic {
    font-size: 17px;
    line-height: 1;
  }
  .t-btn.active {
    transform: scale(0.92);
    background: rgba(94, 58, 148, 0.88);
    border-color: #ffe28a;
    box-shadow: 0 0 16px rgba(255, 214, 102, 0.55);
  }
  .t-btn.cast-main {
    width: 78px;
    height: 78px;
    font-size: 12px;
    background: radial-gradient(circle at 35% 30%, rgba(255, 198, 92, 0.42), rgba(52, 26, 86, 0.86));
    border: 2px solid rgba(255, 218, 128, 0.85);
    box-shadow: 0 4px 20px rgba(255, 168, 76, 0.38);
  }
  .t-btn.cast-main span.ic {
    font-size: 24px;
  }
  .t-btn.ward-btn { border-color: rgba(127, 216, 255, 0.72); }
  .t-btn.frost-btn { border-color: rgba(159, 230, 255, 0.72); }
  .t-btn.blast-btn { border-color: rgba(255, 122, 60, 0.78); }
  .t-btn.wall-btn { border-color: rgba(240, 189, 98, 0.75); }

  @media (max-width: 760px) {
    #quick-bar {
      top: max(8px, env(safe-area-inset-top, 8px));
      right: max(8px, env(safe-area-inset-right, 8px));
      gap: 4px;
      max-width: calc(100vw - 16px);
    }
    body.duelling #quick-bar {
      top: 56px;
      bottom: auto;
      left: 50%;
      transform: translateX(-50%);
      max-width: 96vw;
    }
    #quick-bar button {
      padding: 5px 8px;
      font-size: 11px;
    }
    #touch-joy {
      width: 102px;
      height: 102px;
      left: 12px;
      bottom: max(18px, env(safe-area-inset-bottom, 18px));
    }
    #touch-joy .joy-knob {
      width: 42px;
      height: 42px;
    }
    .touch-cluster {
      right: 10px;
      bottom: max(16px, env(safe-area-inset-bottom, 16px));
      gap: 7px;
    }
    .touch-row {
      gap: 6px;
    }
    .t-btn {
      width: 50px;
      height: 50px;
      font-size: 10px;
    }
    .t-btn span.ic { font-size: 15px; }
    .t-btn.cast-main {
      width: 70px;
      height: 70px;
      font-size: 11px;
    }
    .t-btn.cast-main span.ic { font-size: 21px; }
  }

  @media (max-height: 460px) and (orientation: landscape) {
    #touch-joy {
      width: 92px;
      height: 92px;
      bottom: 12px;
      left: 14px;
    }
    #touch-joy .joy-label { display: none; }
    .touch-cluster {
      bottom: 10px;
      right: 14px;
      gap: 6px;
    }
    .t-btn { width: 46px; height: 46px; }
    .t-btn.cast-main { width: 64px; height: 64px; }
  }
`;

export function createTouchUi({
  dom,
  input,
  isDuel = false,
  isMobile = false,
  hasPointerLock = true,
  isActive = () => true,
  onPause = () => {},
  onToggleLock = () => {},
  onToggleTargetLock = () => {},
  onReset = () => {},
  onCycleTime = () => {},
  onToggleWeather = () => {},
  onToggleView = () => {},
  onSandboxCast = () => {},
  onDuelPress = () => {},
} = {}) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // --- Quick-Action Bar (always available for unlocked desktop & mobile) ---
  const quickBar = document.createElement('div');
  quickBar.id = 'quick-bar';
  quickBar.innerHTML = [
    `<button type="button" data-act="pause" title="菜单与设置 (P / Esc)">⏸ 菜单</button>`,
    hasPointerLock ? `<button type="button" data-act="lock" title="点击锁定鼠标准星进行 FPS 瞄准 (快捷键 L)">🎯 锁定视角</button>` : '',
    isDuel ? `<button type="button" data-act="targetLock" title="切换自动面向对手">👁 追踪对手</button>` : '',
    !isDuel ? `<button type="button" data-act="reset" title="复原草地与建筑 (R)">🔄 复原</button>` : '',
    `<button type="button" data-act="time" title="切换白昼/黄昏/夜晚 (N)">🌓 昼夜</button>`,
    `<button type="button" data-act="weather" title="切换晴朗/小雨 (U)">🌧 天气</button>`,
    `<button type="button" data-act="view" title="切换第一/三人称 (V)">👁 视角</button>`,
  ].filter(Boolean).join('');
  document.body.appendChild(quickBar);

  const lockBtn = quickBar.querySelector('[data-act="lock"]');
  const targetLockBtn = quickBar.querySelector('[data-act="targetLock"]');

  quickBar.addEventListener('pointerdown', (e) => e.stopPropagation());
  quickBar.addEventListener('mousedown', (e) => e.stopPropagation());
  quickBar.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('button[data-act]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.act;
    if (act === 'pause') onPause();
    else if (act === 'lock') onToggleLock();
    else if (act === 'targetLock') onToggleTargetLock();
    else if (act === 'reset') onReset();
    else if (act === 'time') onCycleTime();
    else if (act === 'weather') onToggleWeather();
    else if (act === 'view') onToggleView();
  });

  // --- Touch Controls Overlay ---
  const root = document.createElement('div');
  root.id = 'touch-controls';
  const actionsHtml = isDuel
    ? `<div class="touch-cluster">
        <div class="touch-row">
          <button type="button" class="t-btn wall-btn" data-duel="wall"><span class="ic">🧱</span><span>石墙</span></button>
          <button type="button" class="t-btn blast-btn" data-duel="blast"><span class="ic">💥</span><span>爆炸</span></button>
          <button type="button" class="t-btn frost-btn" data-duel="frost"><span class="ic">❄️</span><span>冰霜</span></button>
        </div>
        <div class="touch-row">
          <button type="button" class="t-btn" data-v="dash"><span class="ic">💨</span><span>冲刺</span></button>
          <button type="button" class="t-btn" data-v="jump"><span class="ic">⬆️</span><span>跳跃</span></button>
          <button type="button" class="t-btn ward-btn" data-duel="ward"><span class="ic">🛡</span><span>护盾</span></button>
          <button type="button" class="t-btn cast-main" data-duel="bolt" data-aim-drag="1"><span class="ic">🔥</span><span>闪电/火</span></button>
        </div>
      </div>`
    : `<div class="touch-cluster">
        <div class="touch-row">
          <button type="button" class="t-btn" data-v="dash"><span class="ic">💨</span><span>冲刺</span></button>
          <button type="button" class="t-btn" data-v="jump"><span class="ic">⬆️</span><span>跳跃</span></button>
        </div>
        <div class="touch-row">
          <button type="button" class="t-btn cast-main" data-sandbox="cast" data-aim-drag="1"><span class="ic">✨</span><span>施法</span></button>
        </div>
      </div>`;

  root.innerHTML = `
    <div id="touch-joy">
      <div class="joy-knob"></div>
      <span class="joy-label">移动 · 推满疾跑</span>
    </div>
    ${actionsHtml}
  `;
  document.body.appendChild(root);

  let mode = 'auto'; // 'auto' | 'on' | 'off'
  let touchSeen = isMobile;

  function syncVisibility() {
    const show = mode === 'on' ? true : mode === 'off' ? false : touchSeen;
    root.hidden = !show;
    document.body.classList.toggle('touch-on', show);
    if (lockBtn) lockBtn.hidden = isMobile && !hasPointerLock;
  }
  syncVisibility();

  // --- Virtual Joystick ---
  const joy = root.querySelector('#touch-joy');
  const knob = joy.querySelector('.joy-knob');
  let joyPointerId = null;
  let joyCenter = { x: 0, y: 0, r: 44 };

  const updateJoy = (cx, cy) => {
    const dx = cx - joyCenter.x;
    const dy = cy - joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const maxR = joyCenter.r;
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const ox = dist > 0.5 ? Math.cos(ang) * clamped : 0;
    const oy = dist > 0.5 ? Math.sin(ang) * clamped : 0;
    knob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    const norm = clamped / maxR;
    if (norm < 0.12) {
      input.virtual.moveX = 0;
      input.virtual.moveY = 0;
      input.virtual.sprint = false;
    } else {
      input.virtual.moveX = (ox / maxR);
      input.virtual.moveY = -(oy / maxR);
      input.virtual.sprint = norm > 0.86;
    }
  };

  const resetJoy = () => {
    joyPointerId = null;
    joy.classList.remove('active');
    knob.style.transform = 'translate(0px, 0px)';
    input.virtual.moveX = 0;
    input.virtual.moveY = 0;
    input.virtual.sprint = false;
  };

  joy.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isActive() || joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    joy.setPointerCapture?.(e.pointerId);
    const rect = joy.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5, r: rect.width * 0.42 };
    joy.classList.add('active');
    input.virtual.any = true;
    updateJoy(e.clientX, e.clientY);
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    updateJoy(e.clientX, e.clientY);
  });
  const endJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    resetJoy();
  };
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);

  // --- Action Buttons (with single-thumb drag-to-aim on cast buttons!) ---
  const activeButtons = new Map();
  const LOOK_SENS_TOUCH = 0.0046;

  root.querySelectorAll('.t-btn').forEach((btn) => {
    const startBtn = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isActive()) return;
      btn.setPointerCapture?.(e.pointerId);
      btn.classList.add('active');
      input.virtual.any = true;
      activeButtons.set(e.pointerId, { btn, lastX: e.clientX, lastY: e.clientY });

      const v = btn.dataset.v;
      if (v === 'jump') {
        input.virtual.jumpQueued = true;
        input.virtual.jumpHeld = true;
      } else if (v === 'dash') {
        input.virtual.dashQueued = true;
      } else if (btn.dataset.sandbox === 'cast') {
        onSandboxCast(true);
      } else if (btn.dataset.duel) {
        onDuelPress(btn.dataset.duel, true);
      }
    };

    const moveBtn = (e) => {
      const rec = activeButtons.get(e.pointerId);
      if (!rec) return;
      e.preventDefault();
      if (btn.dataset.aimDrag) {
        const dx = e.clientX - rec.lastX;
        const dy = e.clientY - rec.lastY;
        rec.lastX = e.clientX;
        rec.lastY = e.clientY;
        input.virtual.lookX += dx * LOOK_SENS_TOUCH;
        input.virtual.lookY += dy * LOOK_SENS_TOUCH;
      }
    };

    const endBtn = (e) => {
      const rec = activeButtons.get(e.pointerId);
      if (!rec) return;
      activeButtons.delete(e.pointerId);
      btn.classList.remove('active');
      const v = btn.dataset.v;
      if (v === 'jump') {
        input.virtual.jumpHeld = false;
      } else if (btn.dataset.sandbox === 'cast') {
        onSandboxCast(false);
      } else if (btn.dataset.duel && ['bolt', 'ward', 'frost'].includes(btn.dataset.duel)) {
        onDuelPress(btn.dataset.duel, false);
      }
    };

    btn.addEventListener('pointerdown', startBtn);
    btn.addEventListener('pointermove', moveBtn);
    btn.addEventListener('pointerup', endBtn);
    btn.addEventListener('pointercancel', endBtn);
  });

  // --- Viewport Touch-Drag Camera Look ---
  let lookPointerId = null;
  let lookLastX = 0, lookLastY = 0;

  if (dom) {
    // Prevent touch-generated synthetic mousedown/scroll on canvas
    dom.addEventListener('touchstart', (e) => {
      if (!touchSeen) { touchSeen = true; syncVisibility(); }
      if (isActive()) e.preventDefault();
    }, { passive: false });

    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (!touchSeen) { touchSeen = true; syncVisibility(); }
      if (!isActive() || lookPointerId !== null) return;
      e.preventDefault();
      dom.setPointerCapture?.(e.pointerId);
      lookPointerId = e.pointerId;
      lookLastX = e.clientX;
      lookLastY = e.clientY;
      input.virtual.any = true;
    });
    dom.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookPointerId) return;
      e.preventDefault();
      const dx = e.clientX - lookLastX;
      const dy = e.clientY - lookLastY;
      lookLastX = e.clientX;
      lookLastY = e.clientY;
      input.virtual.lookX += dx * LOOK_SENS_TOUCH;
      input.virtual.lookY += dy * LOOK_SENS_TOUCH;
    });
    const endLook = (e) => {
      if (e.pointerId !== lookPointerId) return;
      lookPointerId = null;
    };
    dom.addEventListener('pointerup', endLook);
    dom.addEventListener('pointercancel', endLook);
  }

  addEventListener('touchstart', () => {
    if (!touchSeen) { touchSeen = true; syncVisibility(); }
  }, { passive: true, once: false });

  addEventListener('blur', () => {
    resetJoy();
    lookPointerId = null;
    activeButtons.clear();
    root.querySelectorAll('.t-btn.active').forEach((b) => b.classList.remove('active'));
    input.virtual.jumpHeld = false;
  });

  return {
    get isLooking() {
      return lookPointerId !== null || Array.from(activeButtons.values()).some((r) => Boolean(r.btn.dataset.aimDrag));
    },
    get visible() {
      return !root.hidden;
    },
    setMode(next) {
      mode = ['auto', 'on', 'off'].includes(next) ? next : 'auto';
      syncVisibility();
    },
    setLocked(v) {
      if (!lockBtn) return;
      lockBtn.classList.toggle('on', Boolean(v));
      lockBtn.textContent = v ? '🔒 已锁视角 (Esc)' : '🎯 锁定视角';
    },
    setTargetLock(v) {
      if (!targetLockBtn) return;
      targetLockBtn.classList.toggle('on', Boolean(v));
      targetLockBtn.textContent = v ? '👁 追踪对手: 开' : '👁 追踪对手: 关';
    },
    releaseAll() {
      resetJoy();
      lookPointerId = null;
      activeButtons.clear();
      root.querySelectorAll('.t-btn.active').forEach((b) => b.classList.remove('active'));
      input.virtual.jumpHeld = false;
    },
  };
}
