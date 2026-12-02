// Original MIT interactive 30-second 4-step sandbox tutorial.

export function createTutorial({ root, steps, storageKey = 'small-magic.tutorialDone', onToast } = {}) {
  if (!root || !Array.isArray(steps) || steps.length === 0) {
    return {
      start() {},
      replay() {},
      skip() {},
      update() {},
      notifyFireCast() {},
      notifyReset() {},
      get state() { return { done: true, skipped: false, stepIndex: 0, completedSteps: [], visible: false }; },
    };
  }

  let done = false;
  try { done = localStorage.getItem(storageKey) === '1'; } catch { done = false; }

  let active = false;
  let stepIndex = 0;
  let completed = steps.map(() => false);
  let distM = 0;
  let yawRad = 0;
  let lastPos = null;
  let lastYaw = null;
  let initialSpell = null;
  let hideTimer = 0;

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function render(feedbackText = '') {
    root.hidden = !active;
    if (!active) return;

    const allDone = completed.every(Boolean);
    root.innerHTML = `
      <div class="tut-head">
        <span>新手试炼 (${completed.filter(Boolean).length}/${steps.length})</span>
        <button type="button" data-act="skip-tutorial" title="按 F1 跳过">跳过 (F1)</button>
      </div>
      <div class="tut-list">
        ${steps.map((st, i) => {
          const isDone = completed[i];
          const isCur = !allDone && i === stepIndex;
          return `<div class="tut-item${isDone ? ' done' : ''}${isCur ? ' cur' : ''}">
            <span class="tut-box">${isDone ? '✓' : i + 1}</span>
            <span class="tut-text">${esc(st.prompt)}</span>
          </div>`;
        }).join('')}
      </div>
      ${feedbackText ? `<div class="tut-fb">${esc(feedbackText)}</div>` : ''}
    `;
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-act="skip-tutorial"]')) {
      e.stopPropagation();
      skip();
    }
  });

  function finishStep(idx) {
    if (!active || completed[idx]) return;
    completed[idx] = true;
    const fb = steps[idx]?.feedback ?? '完成';
    onToast?.(fb, 1800);

    if (idx + 1 < steps.length) {
      stepIndex = idx + 1;
      render(fb);
    } else {
      done = true;
      try { localStorage.setItem(storageKey, '1'); } catch { /* ignore */ }
      render('试炼完成！尽情破坏吧');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        active = false;
        render();
      }, 2200);
    }
  }

  function start(spells) {
    if (done || active) return;
    clearTimeout(hideTimer);
    active = true;
    stepIndex = 0;
    completed = steps.map(() => false);
    distM = 0;
    yawRad = 0;
    lastPos = null;
    lastYaw = null;
    initialSpell = spells?.selected ?? 0;
    render();
  }

  function replay(spells) {
    clearTimeout(hideTimer);
    done = false;
    try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    active = false;
    start(spells);
  }

  function skip() {
    clearTimeout(hideTimer);
    done = true;
    active = false;
    try { localStorage.setItem(storageKey, '1'); } catch { /* ignore */ }
    render();
  }

  function update({ walker, spells }) {
    if (!active) return;

    if (stepIndex === 0 && walker) {
      const fx = walker.feet?.x ?? 0;
      const fz = walker.feet?.z ?? 0;
      const yaw = walker.yaw ?? 0;
      if (lastPos) {
        const d = Math.hypot(fx - lastPos.x, fz - lastPos.z);
        if (d < 5) distM += d;
      }
      if (lastYaw !== null) {
        let dy = yaw - lastYaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        yawRad += Math.abs(dy);
      }
      lastPos = { x: fx, z: fz };
      lastYaw = yaw;
      if (distM >= 2.0 && yawRad >= Math.PI / 4) {
        finishStep(0);
      }
    } else if (stepIndex === 1 && spells) {
      if (initialSpell === null) initialSpell = spells.selected ?? 0;
      if ((spells.selected ?? 0) !== initialSpell) {
        finishStep(1);
      }
    }
  }

  function notifyFireCast() {
    if (!active) return;
    if (stepIndex <= 2 && !completed[2]) {
      // Allow completing steps 1/2 smoothly if user switched or cast right away
      if (!completed[1] && stepIndex === 1) finishStep(1);
      if (stepIndex === 2) finishStep(2);
    }
  }

  function notifyReset() {
    if (!active) return;
    if (stepIndex === 3 && !completed[3]) {
      finishStep(3);
    }
  }

  return {
    start,
    replay,
    skip,
    update,
    notifyFireCast,
    notifyReset,
    get state() {
      return {
        done,
        active,
        stepIndex,
        completedSteps: [...completed],
        distM: Number(distM.toFixed(2)),
        yawDeg: Math.round((yawRad * 180) / Math.PI),
        visible: !root.hidden && active,
      };
    },
  };
}
