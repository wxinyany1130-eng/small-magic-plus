// Original MIT implementation of 3-tier quality presets & adaptive framerate scaling for Small Magic Plus.

export const QUALITY_PRESETS = {
  high: {
    id: 'high',
    label: '高',
    renderScale: 1.0,
    dprCap: 1.5,
    postSamples: 4,
    postMipmaps: true,
    postQuality: 2,
    grassScale: 1.0,
    flowerScale: 1.0,
    dabScale: 1.0,
    bladeWidthBoost: 1.0,
    dabSizeBoost: 1.0,
    shadowEnabled: true,
    shadowSize: 4096,
    shadowEvery: 1,
    fxDensity: 1.0,
    maxSubsteps: 2,
    readbackEvery: 1,
  },
  medium: {
    id: 'medium',
    label: '中',
    renderScale: 0.64,
    dprCap: 1.0,
    postSamples: 0,
    postMipmaps: false,
    postQuality: 1,
    grassScale: 0.055,
    flowerScale: 0.08,
    dabScale: 0.28,
    bladeWidthBoost: 1.85,
    dabSizeBoost: 1.25,
    shadowEnabled: true,
    shadowSize: 1024,
    shadowEvery: 8,
    fxDensity: 0.45,
    maxSubsteps: 1,
    readbackEvery: 2,
  },
  low: {
    id: 'low',
    label: '低',
    renderScale: 0.50,
    dprCap: 1.0,
    postSamples: 0,
    postMipmaps: false,
    postQuality: 0,
    grassScale: 0.025,
    flowerScale: 0.035,
    dabScale: 0.16,
    bladeWidthBoost: 2.2,
    dabSizeBoost: 1.4,
    shadowEnabled: false,
    shadowSize: 512,
    shadowEvery: 16,
    fxDensity: 0.25,
    maxSubsteps: 1,
    readbackEvery: 3,
  },
};

export const QUALITY_MODES = ['auto', 'high', 'medium', 'low'];
export const QUALITY_MODE_LABELS = { auto: '自动', high: '高', medium: '中', low: '低' };

export function createQuality({ renderer, post, world, fx, ruin, fitView, onAutoStep } = {}) {
  let mode = 'auto';
  let tier = 'high';
  let frameCount = 0;
  let warm = 0;
  let sampleFrames = 0;
  let sampleSec = 0;
  let cooldown = 0;
  let lastAutoNote = null;

  function applyTier(nextTier) {
    const p = QUALITY_PRESETS[nextTier] ?? QUALITY_PRESETS.high;
    tier = p.id;

    const dpr = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, p.dprCap) * p.renderScale;
    renderer?.setPixelRatio(dpr);
    fitView?.();

    post?.setQuality?.({
      samples: p.postSamples,
      mipmaps: p.postMipmaps,
      postQuality: p.postQuality,
    });

    world?.setQuality?.({
      grassScale: p.grassScale,
      flowerScale: p.flowerScale,
      dabScale: p.dabScale,
      bladeWidthBoost: p.bladeWidthBoost,
      dabSizeBoost: p.dabSizeBoost ?? 1,
      shadowEnabled: p.shadowEnabled,
      shadowSize: p.shadowSize,
    });

    if (fx) fx.density = p.fxDensity;
    if (ruin?.world) {
      ruin.world.maxSubsteps = p.maxSubsteps;
      ruin.world.readbackEvery = p.readbackEvery;
    }

    if (renderer?.shadowMap) {
      renderer.shadowMap.enabled = p.shadowEnabled;
      renderer.shadowMap.autoUpdate = p.shadowEvery <= 1;
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function setMode(nextMode, { initialTier } = {}) {
    const normalized = QUALITY_MODES.includes(nextMode) ? nextMode : 'auto';
    mode = normalized;
    warm = 0;
    sampleFrames = 0;
    sampleSec = 0;
    cooldown = 0;
    const fallbackTier = initialTier && QUALITY_PRESETS[initialTier] ? initialTier : 'high';
    const targetTier = normalized === 'auto' ? fallbackTier : normalized;
    applyTier(targetTier);
  }

  function forceShadow() {
    const p = QUALITY_PRESETS[tier];
    if (renderer?.shadowMap && p?.shadowEnabled) {
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function onFrame(dt, { begun = false, paused = false, ruinAsleep = true } = {}) {
    const clampedDt = Math.min(Math.max(dt || 0, 0), 0.25);
    const p = QUALITY_PRESETS[tier] ?? QUALITY_PRESETS.high;

    if (renderer?.shadowMap && p.shadowEnabled && p.shadowEvery > 1) {
      frameCount++;
      const interval = ruinAsleep ? p.shadowEvery * 4 : p.shadowEvery;
      if (frameCount % interval === 0) renderer.shadowMap.needsUpdate = true;
    }

    if (mode !== 'auto' || !begun || paused || tier === 'low') return;

    if (cooldown > 0) {
      cooldown = Math.max(0, cooldown - clampedDt);
      return;
    }
    if (warm < 1.5) {
      warm += clampedDt;
      return;
    }

    sampleFrames += 1;
    sampleSec += clampedDt;
    if (sampleSec >= 2.0) {
      const avgFps = sampleFrames / sampleSec;
      sampleFrames = 0;
      sampleSec = 0;
      if (avgFps < 28) {
        const nextTier = tier === 'high' ? 'medium' : 'low';
        applyTier(nextTier);
        cooldown = 2.5;
        lastAutoNote = { from: nextTier === 'medium' ? 'high' : 'medium', to: nextTier, measuredFps: Math.round(avgFps), at: Date.now() };
        onAutoStep?.(nextTier, Math.round(avgFps));
      }
    }
  }

  return {
    get mode() { return mode; },
    get tier() { return tier; },
    get label() { return QUALITY_PRESETS[tier]?.label ?? '高'; },
    get modeLabel() { return QUALITY_MODE_LABELS[mode] ?? '自动'; },
    get preset() { return QUALITY_PRESETS[tier]; },
    get lastAutoNote() { return lastAutoNote; },
    setMode,
    applyTier,
    forceShadow,
    onFrame,
  };
}
