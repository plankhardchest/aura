// app.js - AURA v4 Adaptive Tablet, Phone & Native Android Controller

document.addEventListener('DOMContentLoaded', () => {
  // --- NATIVE ANDROID & WEB HARDWARE BRIDGE ---
  const NativeBridge = {
    isAndroidApp: () => typeof window.AuraNative !== 'undefined',

    haptic(ms = 18) {
      if (typeof state !== 'undefined' && state.prefs && !state.prefs.haptics) return;
      try {
        if (this.isAndroidApp() && window.AuraNative.vibrate) {
          window.AuraNative.vibrate(ms);
        } else if (navigator.vibrate) {
          navigator.vibrate(ms);
        }
      } catch (_) {}
    },

    setSystemBarTheme(themeName) {
      try {
        if (this.isAndroidApp() && window.AuraNative.setSystemBarTheme) {
          window.AuraNative.setSystemBarTheme(String(themeName));
        }
      } catch (_) {}
    },

    setKeepScreenOn(enabled) {
      try {
        if (this.isAndroidApp() && window.AuraNative.setKeepScreenOn) {
          window.AuraNative.setKeepScreenOn(Boolean(enabled));
        }
      } catch (_) {}
      requestWebWakeLock(enabled);
    },

    setScreenBrightness(value) {
      // value in [0.02..1.0], or -1 to restore system brightness
      try {
        if (this.isAndroidApp() && window.AuraNative.setScreenBrightness) {
          window.AuraNative.setScreenBrightness(Number(value));
        }
      } catch (_) {}
    },

    wakeScreenForAlarm() {
      try {
        if (this.isAndroidApp() && window.AuraNative.wakeScreenForAlarm) {
          window.AuraNative.wakeScreenForAlarm();
        }
      } catch (_) {}
    },

    syncBackgroundState(isPlaying, hasArmedAlarm, statusText) {
      try {
        if (this.isAndroidApp() && window.AuraNative.updateServiceState) {
          window.AuraNative.updateServiceState(Boolean(isPlaying), Boolean(hasArmedAlarm), String(statusText || 'Ready'));
        }
      } catch (_) {}
    }
  };

  let webWakeLock = null;
  async function requestWebWakeLock(shouldHold) {
    if (!('wakeLock' in navigator)) return;
    try {
      if (shouldHold && !webWakeLock) {
        webWakeLock = await navigator.wakeLock.request('screen');
        webWakeLock.addEventListener('release', () => {
          webWakeLock = null;
        });
      } else if (!shouldHold && webWakeLock) {
        await webWakeLock.release();
        webWakeLock = null;
      }
    } catch (_) {}
  }

  // --- SOUND METADATA ---
  const SOUNDS = ['white', 'pink', 'brown', 'rain', 'wind', 'ocean'];
  const SOUND_LABELS = ['White', 'Pink', 'Brown', 'Rain', 'Wind', 'Ocean'];
  const SOUND_COLORS = [
    { r: 248, g: 250, b: 252 }, // White
    { r: 244, g: 114, b: 182 }, // Pink
    { r: 245, g: 158, b: 11 },  // Brown
    { r: 6,   g: 182, b: 212 }, // Rain
    { r: 16,  g: 185, b: 129 }, // Wind
    { r: 59,  g: 130, b: 246 }  // Ocean
  ];

  const SOUND_PROFILES = {
    white: {
      title: 'White Noise',
      param: 'whiteSoftness',
      stateKey: 'synthWhite',
      label: 'Air Softness',
      color: '#f8fafc',
      format: (v) => (v < 55 ? 'Silky Fan' : v > 105 ? 'Crisp Air' : 'Balanced')
    },
    pink: {
      title: 'Pink Noise',
      param: 'pinkWarmth',
      stateKey: 'synthPink',
      label: 'Tone Shimmer',
      color: '#f472b6',
      format: (v) => (v < 55 ? 'Velvet Warm' : v > 105 ? 'Airy Bright' : 'Balanced')
    },
    brown: {
      title: 'Brown Noise',
      param: 'brownRumble',
      stateKey: 'synthBrown',
      label: 'Sub-Rumble Depth',
      color: '#f59e0b',
      format: (v) => (v < 55 ? 'Soft Hum' : v > 105 ? 'Deep Bass' : 'Warm Body')
    },
    rain: {
      title: 'Rainfall',
      param: 'rainIntensity',
      stateKey: 'synthRain',
      label: 'Droplet Intensity',
      color: '#06b6d4',
      format: (v) => (v < 55 ? 'Gentle Mist' : v > 105 ? 'Heavy Storm' : 'Balanced')
    },
    wind: {
      title: 'Wind',
      param: 'windGustiness',
      stateKey: 'synthWind',
      label: 'Wind Gust Sweep',
      color: '#10b981',
      format: (v) => (v < 55 ? 'Soft Breeze' : v > 105 ? 'Gale Gusts' : 'Balanced')
    },
    ocean: {
      title: 'Ocean Waves',
      param: 'oceanSpeed',
      stateKey: 'synthOcean',
      label: 'Wave Tempo',
      color: '#3b82f6',
      format: (v) => (v < 55 ? 'Deep Slow Swell' : v > 105 ? 'Brisk Surf' : 'Calm Swell')
    }
  };

  const DEFAULT_PRESETS = {
    1: {
      name: 'Ocean + Brown',
      orbX: -0.80,
      orbY: -0.46,
      dials: { white: 0, pink: 0, brown: 0.78, rain: 0, wind: 0, ocean: 0.25 },
      muted: { white: false, pink: false, brown: false, rain: false, wind: false, ocean: false }
    },
    2: {
      name: 'Night Rain',
      orbX: -0.22,
      orbY: 0.88,
      dials: { white: 0, pink: 0, brown: 0.35, rain: 0.30, wind: 0.20, ocean: 0 },
      muted: { white: false, pink: false, brown: false, rain: false, wind: false, ocean: false }
    },
    3: {
      name: 'Warm Brown',
      orbX: 0.80,
      orbY: 0.46,
      dials: { white: 0, pink: 0.22, brown: 0.45, rain: 0, wind: 0.18, ocean: 0 },
      muted: { white: true, pink: false, brown: false, rain: false, wind: false, ocean: false }
    },
    4: null
  };

  // --- APPLICATION STATE ---
  const state = {
    audioPlaying: false,
    orbX: 0, // Normalized [-1..1]
    orbY: 0,
    isDraggingOrb: false,

    dialBoosts: { white: 0, pink: 0, brown: 0, rain: 0, wind: 0, ocean: 0 },
    muted: { white: false, pink: false, brown: false, rain: false, wind: false, ocean: false },

    masterVolume: 75,
    eqBass: 0,
    eqTreble: 0,
    synthWhite: 75,
    synthPink: 75,
    synthBrown: 75,
    synthRain: 75,
    synthWind: 75,
    synthOcean: 65,
    selectedDiagramSound: null,

    timerActive: false,
    timerRemaining: 0,
    timerTotal: 0,
    timerInterval: null,

    nightstandActive: false,
    nightstandBrightness: 45,

    prefs: {
      theme: 'dark', // 'light' | 'dark' | 'dim'
      use24h: false,
      keepAwake: true,
      haptics: true,
      sleepbudsMode: false,
      sleepFadeSec: 30
    },

    presets: JSON.parse(JSON.stringify(DEFAULT_PRESETS)),
    activePresetId: null,

    alarms: [],
    editingAlarmId: null,
    activeTriggeredAlarm: null,
    alarmVibrateInterval: null,
    lastTriggeredMinuteKey: '',

    // Modal form state
    formAMPM: 'AM',
    formAction: 'melody',
    formChallenge: 'none',

    // Wake Challenges
    math: { solved: 0, target: 3, currentAns: '', answer: 0 },
    sequence: { pattern: [], userIndex: 0, playingDemo: false, hasShownDemo: false, demoTimers: [] },
    shake: { count: 0, target: 25, lastX: null, lastY: null, lastZ: null, lastTime: 0 }
  };

  // --- DOM REFERENCES ---
  const bgCanvas = document.getElementById('bg-canvas');
  const mixerCanvas = document.getElementById('mixer-canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const mixerCtx = mixerCanvas.getContext('2d');
  const sunriseBackdrop = document.getElementById('sunrise-backdrop');

  const headerClock = document.getElementById('header-clock');
  const headerNextAlarm = document.getElementById('header-next-alarm');
  const btnHeaderClock = document.getElementById('btn-header-clock');
  const btnTopbarAlarm = document.getElementById('btn-topbar-alarm');
  const topbarAlarmCount = document.getElementById('topbar-alarm-count');
  const alarmsCard = document.getElementById('alarms-card');
  const studioTabsCard = document.getElementById('studio-tabs-card');
  const btnCenterOrb = document.getElementById('btn-center-orb');

  const radialTrack = document.getElementById('radial-track');
  const handle = document.getElementById('blender-handle');
  const soundNodes = document.querySelectorAll('.sound-node');

  const nodeProfilePopover = document.getElementById('node-profile-popover');
  const nodePopoverDot = document.getElementById('node-popover-dot');
  const nodePopoverTitle = document.getElementById('node-popover-title');
  const nodePopoverMute = document.getElementById('node-popover-mute');
  const nodePopoverClose = document.getElementById('node-popover-close');
  const nodePopoverParamLabel = document.getElementById('node-popover-param-label');
  const nodePopoverParamVal = document.getElementById('node-popover-param-val');
  const nodePopoverSlider = document.getElementById('node-popover-slider');

  const btnPlay = document.getElementById('btn-play');
  const iconPlay = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  const volumeSlider = document.getElementById('volume-slider');
  const volumePct = document.getElementById('volume-pct');
  const sleepTimerRing = document.getElementById('sleep-timer-ring');

  const timerBadge = document.getElementById('timer-badge');
  const timerChips = document.querySelectorAll('.chip[data-time]');
  const btnCancelTimer = document.getElementById('btn-cancel-timer');

  const studioTabs = document.querySelectorAll('.studio-tab');
  const tabPanels = {
    dials: document.getElementById('tab-dials'),
    settings: document.getElementById('tab-settings')
  };

  const rotaryUnits = document.querySelectorAll('.rotary-unit');
  const btnResetDials = document.getElementById('btn-reset-dials');

  const btnThemeCycle = document.getElementById('btn-theme-cycle');
  const themeCycleLabel = document.getElementById('theme-cycle-label');
  const themeSegBtns = document.querySelectorAll('#theme-segmented .seg-btn');
  const pref24h = document.getElementById('pref-24h');
  const prefKeepAwake = document.getElementById('pref-keep-awake');
  const prefHaptics = document.getElementById('pref-haptics');
  const prefSleepbuds = document.getElementById('pref-sleepbuds');
  const prefSleepFade = document.getElementById('pref-sleep-fade');
  const iosInstallBanner = document.getElementById('ios-install-banner');
  const btnDismissIosBanner = document.getElementById('btn-dismiss-ios-banner');
  const btnExportData = document.getElementById('btn-export-data');
  const btnImportData = document.getElementById('btn-import-data');
  const inputImportJson = document.getElementById('input-import-json');
  const btnResetApp = document.getElementById('btn-reset-app');

  const btnCustomTimerToggle = document.getElementById('btn-custom-timer-toggle');
  const customTimerInline = document.getElementById('custom-timer-inline');
  const inputCustomTimerMins = document.getElementById('input-custom-timer-mins');
  const btnStartCustomTimer = document.getElementById('btn-start-custom-timer');
  const alarmsCountdownLead = document.getElementById('alarms-countdown-lead');

  const appToast = document.getElementById('app-toast');
  const appToastMsg = document.getElementById('app-toast-msg');
  const appToastAction = document.getElementById('app-toast-action');

  const sliderBass = document.getElementById('slider-bass');
  const sliderTreble = document.getElementById('slider-treble');

  // Nightstand DOM
  const btnNightstand = document.getElementById('btn-nightstand');
  const nightstandOverlay = document.getElementById('nightstand-overlay');
  const nightstandInner = document.getElementById('nightstand-inner');
  const btnExitNightstand = document.getElementById('btn-exit-nightstand');
  const nightstandTime = document.getElementById('nightstand-time');
  const nightstandAmpm = document.getElementById('nightstand-ampm');
  const nightstandDate = document.getElementById('nightstand-date');
  const nightstandAlarmPill = document.getElementById('nightstand-alarm-pill');
  const btnNightstandPlay = document.getElementById('btn-nightstand-play');
  const nightstandDimmer = document.getElementById('nightstand-dimmer');

  // Alarms & Modal DOM
  const alarmsCountBadge = document.getElementById('alarms-count-badge');
  const alarmsList = document.getElementById('alarms-list');
  const btnAddAlarm = document.getElementById('btn-add-alarm');
  const modalOverlay = document.getElementById('modal-overlay');
  const addAlarmSheet = document.getElementById('add-alarm-sheet');
  const modalSheetTitle = document.getElementById('modal-sheet-title');
  const btnCloseSheet = document.getElementById('btn-close-sheet');
  const btnSaveAlarm = document.getElementById('btn-save-alarm');

  const selHour = document.getElementById('alarm-hour');
  const selMinute = document.getElementById('alarm-minute');
  const btnAM = document.getElementById('btn-ampm-am');
  const btnPM = document.getElementById('btn-ampm-pm');
  const inputAlarmLabel = document.getElementById('alarm-label');
  const alarmDayBtns = document.querySelectorAll('.alarm-day');
  const actionSegBtns = document.querySelectorAll('#alarm-action-seg .seg-btn');
  const challengeSegBtns = document.querySelectorAll('#alarm-challenge-seg .seg-btn');
  const melodyOptionsRow = document.getElementById('melody-options-row');
  const behaviorExplainer = document.getElementById('behavior-explainer');
  const twostageOptionsRow = document.getElementById('twostage-options-row');
  const selStageDelay = document.getElementById('alarm-stage-delay');
  const silenceFallbackRow = document.getElementById('silence-fallback-row');
  const chkSilenceFallback = document.getElementById('alarm-silence-fallback');

  const btnPickAudio = document.getElementById('btn-pick-audio');
  const inputCustomAudio = document.getElementById('custom-audio-file');
  const customAudioOptgroup = document.getElementById('custom-audio-optgroup');
  const customFileStatus = document.getElementById('custom-file-status');

  const selAlarmSound = document.getElementById('alarm-sound-type');
  const btnPreviewChime = document.getElementById('btn-preview-chime');
  const selFadeSeconds = document.getElementById('alarm-fade-seconds');
  const sliderMaxAlarmVol = document.getElementById('alarm-max-volume');
  const labelMaxAlarmVol = document.getElementById('alarm-max-vol-label');
  const ambientBehaviorSubrow = document.getElementById('ambient-behavior-subrow');
  const selAmbientHandling = document.getElementById('alarm-ambient-handling');

  const selLightLead = document.getElementById('alarm-light-lead');
  const selLightTheme = document.getElementById('alarm-light-theme');
  const sliderLightBright = document.getElementById('alarm-light-brightness');
  const labelLightBright = document.getElementById('alarm-light-bright-label');
  const lightThemeWrap = document.getElementById('light-theme-wrap');
  const lightBrightnessWrap = document.getElementById('light-brightness-wrap');
  const btnPreviewLight = document.getElementById('btn-preview-light');
  const sunriseHud = document.getElementById('sunrise-hud');
  const sunriseHudBadge = document.getElementById('sunrise-hud-badge');
  const btnStopLightPreview = document.getElementById('btn-stop-light-preview');

  const selSnoozeLength = document.getElementById('alarm-snooze-length');

  // Triggered Alarm Overlay DOM
  const alarmOverlay = document.getElementById('alarm-overlay');
  const overlayAlarmLabel = document.getElementById('overlay-alarm-label');
  const overlayAlarmTime = document.getElementById('overlay-alarm-time');
  const overlayCrescendoPill = document.getElementById('overlay-crescendo-pill');
  const overlayInstruction = document.getElementById('overlay-challenge-instruction');
  const btnOverlaySnooze = document.getElementById('btn-overlay-snooze');
  const btnOverlayDismiss = document.getElementById('btn-overlay-dismiss');

  const challengeMath = document.getElementById('challenge-math');
  const mathStatus = document.getElementById('math-status');
  const mathExpr = document.getElementById('math-expr');
  const mathInputDisplay = document.getElementById('math-input-display');

  const challengeSequence = document.getElementById('challenge-sequence');
  const sequenceStatus = document.getElementById('sequence-status');
  const btnReplaySequence = document.getElementById('btn-replay-sequence');
  const seqPads = document.querySelectorAll('.seq-pad');

  const challengeShake = document.getElementById('challenge-shake');
  const shakeVisualizer = document.getElementById('shake-visualizer');
  const shakeCountText = document.getElementById('shake-count');
  const shakeProgress = document.getElementById('shake-progress');

  // --- SERVICE WORKER REGISTRATION (Skip on file:// inside Android WebView) ---
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // --- PERSISTENCE ---
  function saveMixState() {
    const payload = {
      orbX: state.orbX,
      orbY: state.orbY,
      dialBoosts: state.dialBoosts,
      muted: state.muted,
      masterVolume: state.masterVolume,
      eqBass: state.eqBass,
      eqTreble: state.eqTreble,
      synthWhite: state.synthWhite,
      synthPink: state.synthPink,
      synthBrown: state.synthBrown,
      synthRain: state.synthRain,
      synthWind: state.synthWind,
      synthOcean: state.synthOcean
    };
    try {
      localStorage.setItem('aura_mix_state_v4', JSON.stringify(payload));
    } catch (_) {}
  }

  function loadMixState() {
    try {
      const raw = localStorage.getItem('aura_mix_state_v4');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.orbX === 'number') state.orbX = saved.orbX;
      if (typeof saved.orbY === 'number') state.orbY = saved.orbY;
      if (saved.dialBoosts) Object.assign(state.dialBoosts, saved.dialBoosts);
      if (saved.muted) Object.assign(state.muted, saved.muted);
      if (typeof saved.masterVolume === 'number') state.masterVolume = saved.masterVolume;
      if (typeof saved.eqBass === 'number') state.eqBass = saved.eqBass;
      if (typeof saved.eqTreble === 'number') state.eqTreble = saved.eqTreble;
      if (typeof saved.synthWhite === 'number') state.synthWhite = saved.synthWhite;
      if (typeof saved.synthPink === 'number') state.synthPink = saved.synthPink;
      if (typeof saved.synthBrown === 'number') state.synthBrown = saved.synthBrown;
      if (typeof saved.synthRain === 'number') state.synthRain = saved.synthRain;
      if (typeof saved.synthWind === 'number') state.synthWind = saved.synthWind;
      if (typeof saved.synthOcean === 'number') state.synthOcean = saved.synthOcean;
    } catch (_) {}
  }

  function loadPresets() {
    try {
      const saved = localStorage.getItem('aura_presets_v4');
      if (saved) {
        const parsed = JSON.parse(saved);
        let migrated = false;
        [1, 2, 3, 4].forEach((id) => {
          if (parsed[id] !== undefined) {
            if (parsed[id] && parsed[id].name === 'Deep Cabin') {
              parsed[id].name = 'Warm Brown';
              migrated = true;
            }
            state.presets[id] = parsed[id];
          }
        });
        if (migrated) {
          savePresetsToStorage();
        }
      }
    } catch (_) {}
    renderPresetButtons();
  }

  function savePresetsToStorage() {
    try {
      localStorage.setItem('aura_presets_v4', JSON.stringify(state.presets));
    } catch (_) {}
  }

  // --- TOAST NOTIFICATIONS & PREFERENCES / THEME ENGINE ---
  let toastHideTimer = null;
  function showToast(message, actionLabel = null, onAction = null, durationMs = 3200) {
    if (!appToast) return;
    clearTimeout(toastHideTimer);
    appToastMsg.textContent = message;

    if (actionLabel && typeof onAction === 'function') {
      appToastAction.style.display = 'inline-block';
      appToastAction.textContent = actionLabel;
      appToastAction.onclick = () => {
        appToast.classList.remove('visible');
        onAction();
      };
    } else {
      appToastAction.style.display = 'none';
      appToastAction.onclick = null;
    }

    appToast.classList.add('visible');
    toastHideTimer = setTimeout(() => {
      appToast.classList.remove('visible');
    }, durationMs);
  }

  function savePrefs() {
    try {
      localStorage.setItem('aura_prefs_v4', JSON.stringify(state.prefs));
    } catch (_) {}
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem('aura_prefs_v4');
      if (raw) {
        const parsed = JSON.parse(raw);
        Object.assign(state.prefs, parsed);
      }
    } catch (_) {}

    pref24h.checked = Boolean(state.prefs.use24h);
    prefKeepAwake.checked = state.prefs.keepAwake !== false;
    prefHaptics.checked = state.prefs.haptics !== false;
    if (prefSleepbuds) prefSleepbuds.checked = Boolean(state.prefs.sleepbudsMode);
    prefSleepFade.value = String(state.prefs.sleepFadeSec || 30);
    if (window.AudioEngine) {
      window.AudioEngine.setSleepbudsMode(Boolean(state.prefs.sleepbudsMode));
    }
    applyTheme(state.prefs.theme || 'dark', false);
  }

  function applyTheme(themeName, announce = false) {
    const valid = ['light', 'dark', 'dim'].includes(themeName) ? themeName : 'dark';
    state.prefs.theme = valid;
    document.documentElement.setAttribute('data-theme', valid);

    const names = { light: 'Light', dark: 'Dark', dim: 'OLED Dim' };
    const metaColors = { light: '#eef2f9', dark: '#07090e', dim: '#000000' };
    themeCycleLabel.textContent = names[valid];

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', metaColors[valid]);

    themeSegBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-choice') === valid);
    });

    NativeBridge.setSystemBarTheme(valid);
    savePrefs();
    if (announce) {
      showToast(`Appearance: ${names[valid]}`);
    }
  }

  btnThemeCycle.addEventListener('click', () => {
    const order = ['dark', 'dim', 'light'];
    const next = order[(order.indexOf(state.prefs.theme) + 1) % order.length];
    NativeBridge.haptic(12);
    applyTheme(next, true);
  });

  themeSegBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      NativeBridge.haptic(12);
      applyTheme(btn.getAttribute('data-theme-choice'), true);
    });
  });

  pref24h.addEventListener('change', (e) => {
    state.prefs.use24h = e.target.checked;
    savePrefs();
    renderAlarms();
    updateClockAndNextAlarm();
    NativeBridge.haptic(10);
  });

  prefKeepAwake.addEventListener('change', (e) => {
    state.prefs.keepAwake = e.target.checked;
    savePrefs();
    if (state.audioPlaying && !state.nightstandActive) {
      NativeBridge.setKeepScreenOn(state.prefs.keepAwake);
    }
    NativeBridge.haptic(10);
  });

  prefHaptics.addEventListener('change', (e) => {
    state.prefs.haptics = e.target.checked;
    savePrefs();
    if (state.prefs.haptics) NativeBridge.haptic(15);
  });

  if (prefSleepbuds) {
    prefSleepbuds.addEventListener('change', (e) => {
      state.prefs.sleepbudsMode = e.target.checked;
      savePrefs();
      if (window.AudioEngine) {
        window.AudioEngine.setSleepbudsMode(state.prefs.sleepbudsMode);
      }
      NativeBridge.haptic(12);
      showToast(state.prefs.sleepbudsMode ? 'Ozlo / Sleepbuds Comfort EQ enabled' : 'Full-range Speaker EQ restored');
    });
  }

  prefSleepFade.addEventListener('change', (e) => {
    state.prefs.sleepFadeSec = parseInt(e.target.value, 10) || 30;
    savePrefs();
  });

  btnExportData.addEventListener('click', () => {
    const backup = {
      version: '4.5',
      exportedAt: new Date().toISOString(),
      prefs: state.prefs,
      mix: {
        orbX: state.orbX,
        orbY: state.orbY,
        dialBoosts: state.dialBoosts,
        muted: state.muted,
        masterVolume: state.masterVolume,
        eqBass: state.eqBass,
        eqTreble: state.eqTreble,
        synthWhite: state.synthWhite,
        synthPink: state.synthPink,
        synthBrown: state.synthBrown,
        synthRain: state.synthRain,
        synthWind: state.synthWind,
        synthOcean: state.synthOcean
      },
      presets: state.presets,
      alarms: state.alarms
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aura-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('Backup exported');
  });

  btnImportData.addEventListener('click', () => {
    inputImportJson.value = '';
    inputImportJson.click();
  });

  inputImportJson.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.prefs) {
        Object.assign(state.prefs, data.prefs);
        savePrefs();
        loadPrefs();
      }
      if (data.mix) {
        localStorage.setItem('aura_mix_state_v4', JSON.stringify(data.mix));
        loadMixState();
        applySlidersToEngine();
        positionOrbDOM();
        syncEngineMix();
      }
      if (data.presets) {
        state.presets = data.presets;
        savePresetsToStorage();
        renderPresetButtons();
      }
      if (Array.isArray(data.alarms)) {
        state.alarms = data.alarms;
        saveAlarms();
        renderAlarms();
      }
      showToast('Backup restored successfully');
    } catch (_) {
      showToast('Could not read backup file');
    }
  });

  btnResetApp.addEventListener('click', () => {
    if (!confirm('Reset AURA mixes, presets, themes, and alarms back to factory defaults?')) return;
    localStorage.removeItem('aura_mix_state_v4');
    localStorage.removeItem('aura_presets_v4');
    localStorage.removeItem('aura_alarms_v4');
    localStorage.removeItem('aura_prefs_v4');
    location.reload();
  });

  function formatAlarmDisplayTime(alarm) {
    if (!state.prefs.use24h) {
      return `${alarm.hour}:${alarm.minute} ${alarm.ampm}`;
    }
    const { h } = alarmTo24Hour(alarm);
    const hStr = h < 10 ? `0${h}` : `${h}`;
    return `${hStr}:${alarm.minute}`;
  }

  function formatDurationUntil(msDiff) {
    const totalMins = Math.max(1, Math.ceil(msDiff / 60000));
    const d = Math.floor(totalMins / 1440);
    const h = Math.floor((totalMins % 1440) / 60);
    const m = totalMins % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  // --- STUDIO TAB SWITCHING & TOP-BAR ALARM SHORTCUTS ---
  function activateStudioTab(target) {
    studioTabs.forEach((b) => {
      const active = b.getAttribute('data-tab') === target;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    Object.keys(tabPanels).forEach((k) => {
      if (tabPanels[k]) {
        tabPanels[k].classList.toggle('active', k === target);
      }
    });
  }

  studioTabs.forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.getAttribute('data-tab');
      activateStudioTab(target);
      NativeBridge.haptic(10);
    });
  });

  let alarmSpotlightTimer = null;
  function pulseAlarmsCard() {
    if (!alarmsCard) return;
    alarmsCard.classList.add('alarm-spotlight');
    clearTimeout(alarmSpotlightTimer);
    alarmSpotlightTimer = setTimeout(() => {
      alarmsCard.classList.remove('alarm-spotlight');
    }, 1100);
  }

  function getSoonestEnabledAlarm() {
    const now = new Date();
    let best = null;
    let bestMs = Infinity;
    state.alarms.forEach((a) => {
      if (!a.enabled) return;
      const ms = getNextOccurrenceMs(a, now);
      if (ms < bestMs) {
        bestMs = ms;
        best = a;
      }
    });
    return best;
  }

  if (btnHeaderClock) {
    btnHeaderClock.addEventListener('click', () => {
      NativeBridge.haptic(14);
      pulseAlarmsCard();
      // Open next active alarm (or New Smart Alarm if none) directly in place without jarring page scroll
      openAlarmModal(getSoonestEnabledAlarm());
    });
  }
  if (btnTopbarAlarm) {
    btnTopbarAlarm.addEventListener('click', () => {
      NativeBridge.haptic(14);
      pulseAlarmsCard();
      openAlarmModal(null);
    });
  }

  // --- UNIFIED POINTER-CAPTURE RADIAL ORB DRAGGING (GPU-COMPOSITED & SCROLL-SAFE) ---
  let cachedDragRect = null;

  function positionOrbDOM(rectOverride = null) {
    const rect = rectOverride || cachedDragRect || radialTrack.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const radius = rect.width / 2;
    const usableRadius = Math.max(36, radius - 26);
    const px = radius + state.orbX * usableRadius - 19; // 19 = half of 38px handle
    const py = radius + state.orbY * usableRadius - 19;
    handle.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
  }

  function updateOrbFromClientXY(clientX, clientY, rectOverride = null) {
    const rect = rectOverride || cachedDragRect || radialTrack.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const usableRadius = Math.max(36, rect.width / 2 - 26);

    let nx = (clientX - cx) / usableRadius;
    let ny = (clientY - cy) / usableRadius;
    const dist = Math.hypot(nx, ny);
    if (dist > 1) {
      nx /= dist;
      ny /= dist;
    }

    state.orbX = nx;
    state.orbY = ny;
    state.activePresetId = null;
    positionOrbDOM(rect);
    syncEngineMix();
  }

  function initRadialPointerEvents() {
    let activePointerId = null;

    // 1. Direct Orb Handle Drag (touch-action: none on handle + 78px halo -> smooth 360-deg orbit)
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      activePointerId = e.pointerId;
      cachedDragRect = radialTrack.getBoundingClientRect();
      state.isDraggingOrb = true;
      handle.classList.add('dragging');

      try {
        handle.setPointerCapture(e.pointerId);
      } catch (_) {}

      if (!state.audioPlaying) {
        toggleAudioPlay(true);
      }

      updateOrbFromClientXY(e.clientX, e.clientY, cachedDragRect);
      renderPresetButtons();
      NativeBridge.haptic(12);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!state.isDraggingOrb || e.pointerId !== activePointerId) return;
      e.preventDefault();
      updateOrbFromClientXY(e.clientX, e.clientY, cachedDragRect);
    });

    const finishOrbPointer = (e) => {
      if (!state.isDraggingOrb || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      state.isDraggingOrb = false;
      activePointerId = null;
      cachedDragRect = null;
      handle.classList.remove('dragging');
      try {
        handle.releasePointerCapture(e.pointerId);
      } catch (_) {}
      saveMixState();
    };

    handle.addEventListener('pointerup', finishOrbPointer);
    handle.addEventListener('pointercancel', finishOrbPointer);

    // 2. Scroll-Safe Tap on Radial Track (touch-action: pan-y allows vertical page scrolling; stationary tap moves orb)
    let trackTapId = null;
    let tapStartX = 0;
    let tapStartY = 0;
    let tapMoved = false;

    radialTrack.addEventListener('pointerdown', (e) => {
      if (e.target === handle || handle.contains(e.target)) return;
      if (e.target === btnCenterOrb || (btnCenterOrb && btnCenterOrb.contains(e.target))) return;
      if (e.target.closest && e.target.closest('.sound-node')) return;
      if (e.button !== undefined && e.button !== 0) return;
      trackTapId = e.pointerId;
      tapStartX = e.clientX;
      tapStartY = e.clientY;
      tapMoved = false;

      // On mouse desktop, allow immediate click-drag anywhere on the wheel too
      if (e.pointerType === 'mouse') {
        e.preventDefault();
        activePointerId = e.pointerId;
        cachedDragRect = radialTrack.getBoundingClientRect();
        state.isDraggingOrb = true;
        handle.classList.add('dragging');
        try {
          radialTrack.setPointerCapture(e.pointerId);
        } catch (_) {}
        if (!state.audioPlaying) toggleAudioPlay(true);
        updateOrbFromClientXY(e.clientX, e.clientY, cachedDragRect);
        renderPresetButtons();
      }
    });

    radialTrack.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && state.isDraggingOrb && e.pointerId === activePointerId) {
        updateOrbFromClientXY(e.clientX, e.clientY, cachedDragRect);
        return;
      }
      if (e.pointerId === trackTapId) {
        if (Math.hypot(e.clientX - tapStartX, e.clientY - tapStartY) > 10) {
          tapMoved = true;
        }
      }
    });

    radialTrack.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && state.isDraggingOrb && e.pointerId === activePointerId) {
        state.isDraggingOrb = false;
        activePointerId = null;
        cachedDragRect = null;
        handle.classList.remove('dragging');
        try {
          radialTrack.releasePointerCapture(e.pointerId);
        } catch (_) {}
        saveMixState();
        return;
      }
      if (e.pointerId === trackTapId && !tapMoved) {
        if (!state.audioPlaying) toggleAudioPlay(true);
        updateOrbFromClientXY(e.clientX, e.clientY);
        renderPresetButtons();
        saveMixState();
        NativeBridge.haptic(10);
      }
      trackTapId = null;
    });

    radialTrack.addEventListener('pointercancel', () => {
      trackTapId = null;
    });
  }

  btnCenterOrb.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  btnCenterOrb.addEventListener('click', (e) => {
    e.stopPropagation();
    state.orbX = 0;
    state.orbY = 0;
    state.activePresetId = null;
    positionOrbDOM();
    syncEngineMix();
    renderPresetButtons();
    saveMixState();
    NativeBridge.haptic(15);
  });

  // --- EMBEDDED PER-SOUND PROFILE CONTROLS ON RADIAL DIAGRAM NODES ---
  function syncDiagramPopoverMuteUI() {
    const sound = state.selectedDiagramSound;
    if (!sound || !nodePopoverMute) return;
    const isMuted = Boolean(state.muted[sound]);
    nodePopoverMute.textContent = isMuted ? 'Muted' : 'On';
    nodePopoverMute.classList.toggle('is-muted-pill', isMuted);
  }

  function renderDiagramSoundPopover() {
    const sound = state.selectedDiagramSound;
    if (!sound || !SOUND_PROFILES[sound] || !nodeProfilePopover) {
      if (nodeProfilePopover) nodeProfilePopover.style.display = 'none';
      updateActiveNodesDOM();
      return;
    }

    const meta = SOUND_PROFILES[sound];
    const val = state[meta.stateKey];

    nodeProfilePopover.style.display = 'flex';
    nodePopoverDot.style.background = meta.color;
    nodePopoverDot.style.color = meta.color;
    nodePopoverTitle.textContent = meta.title;
    nodePopoverParamLabel.textContent = meta.label;
    nodePopoverParamVal.textContent = meta.format(val);
    nodePopoverSlider.value = String(val);
    syncDiagramPopoverMuteUI();
    updateActiveNodesDOM();
  }

  function toggleDiagramSoundPopover(sound) {
    if (state.selectedDiagramSound === sound) {
      state.selectedDiagramSound = null;
    } else {
      state.selectedDiagramSound = sound;
    }
    renderDiagramSoundPopover();
  }

  soundNodes.forEach((node) => {
    const sound = node.getAttribute('data-sound');
    node.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      NativeBridge.haptic(12);
      toggleDiagramSoundPopover(sound);
    });
  });

  if (nodePopoverSlider) {
    nodePopoverSlider.addEventListener('input', (e) => {
      const sound = state.selectedDiagramSound;
      if (!sound || !SOUND_PROFILES[sound]) return;
      const meta = SOUND_PROFILES[sound];
      const val = parseFloat(e.target.value);
      state[meta.stateKey] = val;
      nodePopoverParamVal.textContent = meta.format(val);
      if (window.AudioEngine) {
        window.AudioEngine.updateCustomParam(meta.param, val / 100);
      }
      saveMixState();
    });
  }

  if (nodePopoverMute) {
    nodePopoverMute.addEventListener('click', () => {
      const sound = state.selectedDiagramSound;
      if (!sound) return;
      state.muted[sound] = !state.muted[sound];
      state.activePresetId = null;
      syncEngineMix();
      renderPresetButtons();
      saveMixState();
      NativeBridge.haptic(15);
    });
  }

  if (nodePopoverClose) {
    nodePopoverClose.addEventListener('click', () => {
      state.selectedDiagramSound = null;
      renderDiagramSoundPopover();
      NativeBridge.haptic(10);
    });
  }

  // --- 6 TACTILE ROTARY DIALS (RELIABLE POINTER-CAPTURE TOUCH & MOUSE) ---
  function initRotaryDials() {
    rotaryUnits.forEach((unit) => {
      const sound = unit.getAttribute('data-sound');
      const dialEl = unit.querySelector('.rotary-dial');
      const muteBtn = unit.querySelector('.btn-mute-channel');

      let dragPointerId = null;
      let startY = 0;
      let startX = 0;
      let startVal = 0;
      let lastTapTime = 0;
      let lastHapticDecile = -1;

      dialEl.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const now = Date.now();
        if (now - lastTapTime < 280) {
          state.dialBoosts[sound] = 0;
          state.activePresetId = null;
          syncEngineMix();
          renderPresetButtons();
          saveMixState();
          NativeBridge.haptic(20);
          lastTapTime = 0;
          return;
        }
        lastTapTime = now;

        dragPointerId = e.pointerId;
        startY = e.clientY;
        startX = e.clientX;
        startVal = state.dialBoosts[sound] || 0;
        lastHapticDecile = Math.round(startVal * 10);

        try {
          dialEl.setPointerCapture(e.pointerId);
        } catch (_) {}

        if (state.muted[sound]) {
          state.muted[sound] = false;
        }
        if (!state.audioPlaying) {
          toggleAudioPlay(true);
        }
      });

      dialEl.addEventListener('pointermove', (e) => {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        if (e.cancelable) e.preventDefault();

        // Both upward AND rightward finger movement smoothly increase the dial; down/left decrease
        const dy = startY - e.clientY;
        const dx = e.clientX - startX;
        const nextVal = Math.max(0, Math.min(1, startVal + (dy + dx * 0.75) / 100));

        state.dialBoosts[sound] = nextVal;
        state.activePresetId = null;

        const decile = Math.round(nextVal * 10);
        if (decile !== lastHapticDecile) {
          lastHapticDecile = decile;
          NativeBridge.haptic(8);
        }

        syncEngineMix();
      });

      const endDialDrag = (e) => {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        dragPointerId = null;
        try {
          dialEl.releasePointerCapture(e.pointerId);
        } catch (_) {}
        renderPresetButtons();
        saveMixState();
      };

      dialEl.addEventListener('pointerup', endDialDrag);
      dialEl.addEventListener('pointercancel', endDialDrag);

      muteBtn.addEventListener('click', () => {
        state.muted[sound] = !state.muted[sound];
        state.activePresetId = null;
        syncEngineMix();
        renderPresetButtons();
        saveMixState();
        NativeBridge.haptic(15);
      });
    });

    btnResetDials.addEventListener('click', () => {
      SOUNDS.forEach((s) => {
        state.dialBoosts[s] = 0;
        state.muted[s] = false;
      });
      state.activePresetId = null;
      syncEngineMix();
      renderPresetButtons();
      saveMixState();
      NativeBridge.haptic(20);
    });
  }

  function updateRotaryDialsDOM() {
    const weights = window.AudioEngine ? window.AudioEngine.weights : [0, 0, 0, 0, 0, 0];

    rotaryUnits.forEach((unit) => {
      const sound = unit.getAttribute('data-sound');
      const idx = SOUNDS.indexOf(sound);
      const boost = state.dialBoosts[sound] || 0;
      const isMuted = Boolean(state.muted[sound]);
      const effectiveW = isMuted ? 0 : Math.min(1, weights[idx] || 0);

      const knobCap = unit.querySelector('.knob-cap');
      const fillArc = unit.querySelector('.dial-fill');
      const orbArc = unit.querySelector('.dial-orb-meter');
      const pctText = unit.querySelector('.dial-pct');
      const muteBtn = unit.querySelector('.btn-mute-channel');

      // Rotate knob from -135deg to +135deg (270deg total sweep)
      const angle = -135 + boost * 270;
      knobCap.style.transform = `rotate(${angle}deg)`;

      // Inner arc (r=40 -> 270deg arc length = 0.75 * 2 * pi * 40 = 188.5)
      fillArc.setAttribute('stroke-dasharray', `${(boost * 188.5).toFixed(1)} 251.3`);

      // Outer meter ring (r=45 -> 270deg arc length = 0.75 * 2 * pi * 45 = 212.0)
      orbArc.setAttribute('stroke-dasharray', `${(effectiveW * 212.0).toFixed(1)} 283`);

      pctText.textContent = isMuted ? 'Muted' : `+${Math.round(boost * 100)}%`;
      muteBtn.textContent = isMuted ? 'Muted' : 'On';

      unit.classList.toggle('is-muted', isMuted);
      unit.classList.toggle('boosted', !isMuted && boost > 0.02);
    });
  }

  // --- SYNC ENGINE & UI ---
  function syncEngineMix() {
    if (window.AudioEngine) {
      SOUNDS.forEach((s) => {
        window.AudioEngine.dialBoosts[s] = state.dialBoosts[s] || 0;
        window.AudioEngine.muted[s] = Boolean(state.muted[s]);
      });
      window.AudioEngine.setBlend(state.orbX, state.orbY);
    }
    updateActiveNodesDOM();
    updateRotaryDialsDOM();
    syncDiagramPopoverMuteUI();
  }

  function updateActiveNodesDOM() {
    const weights = window.AudioEngine ? window.AudioEngine.weights : [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];

    soundNodes.forEach((node) => {
      const idx = parseInt(node.getAttribute('data-index'), 10);
      const sound = SOUNDS[idx];
      const w = weights[idx] || 0;
      const isMuted = state.muted[sound];
      const isSelected = state.selectedDiagramSound === sound;
      const labelEl = node.querySelector('.node-label');
      const iconEl = node.querySelector('.node-icon');
      const baseName = SOUND_LABELS[idx];

      node.classList.toggle('muted', isMuted);
      node.classList.toggle('selected', isSelected);

      if (labelEl.textContent !== baseName) {
        labelEl.textContent = baseName;
      }

      if (!isMuted && w > 0.14) {
        node.classList.add('active');
        const scale = (isSelected ? 1.08 : 1) + Math.min(0.2, (w - 0.14) * 0.22);
        iconEl.style.transform = `scale(${scale.toFixed(3)})`;
      } else {
        node.classList.remove('active');
        iconEl.style.transform = isSelected ? 'scale(1.1)' : 'scale(1)';
      }
    });
  }

  // --- TRANSPORT & VOLUME ---
  async function toggleAudioPlay(forceState) {
    if (!window.AudioEngine) return;
    const wantPlay = typeof forceState === 'boolean' ? forceState : !state.audioPlaying;

    if (wantPlay) {
      await window.AudioEngine.init();
      window.AudioEngine.setSleepbudsMode(Boolean(state.prefs.sleepbudsMode));
      applySlidersToEngine();
      syncEngineMix();
      window.AudioEngine.setMasterVolume(state.masterVolume / 100);
      await window.AudioEngine.start();
      state.audioPlaying = true;
    } else {
      window.AudioEngine.stop();
      state.audioPlaying = false;
    }

    updateTransportUI();
    if (!state.nightstandActive && !state.activeTriggeredAlarm) {
      NativeBridge.setKeepScreenOn(state.audioPlaying && state.prefs.keepAwake);
    }
    syncNativeKeepAlive();
  }

  function updateTransportUI() {
    btnPlay.classList.toggle('playing', state.audioPlaying);
    iconPlay.style.display = state.audioPlaying ? 'none' : 'block';
    iconPause.style.display = state.audioPlaying ? 'block' : 'none';
    btnNightstandPlay.textContent = state.audioPlaying ? 'Pause Ambient' : 'Play Ambient';
  }

  btnPlay.addEventListener('click', () => {
    NativeBridge.haptic(15);
    toggleAudioPlay();
  });

  btnNightstandPlay.addEventListener('click', () => {
    NativeBridge.haptic(15);
    toggleAudioPlay();
  });

  volumeSlider.addEventListener('input', (e) => {
    state.masterVolume = parseInt(e.target.value, 10);
    volumePct.textContent = `${state.masterVolume}%`;
    if (window.AudioEngine) {
      window.AudioEngine.setMasterVolume(state.masterVolume / 100);
    }
    saveMixState();
  });

  // --- SYNTH & EQ SLIDERS ---
  function applySlidersToEngine() {
    volumeSlider.value = state.masterVolume;
    volumePct.textContent = `${state.masterVolume}%`;

    sliderBass.value = state.eqBass;
    sliderTreble.value = state.eqTreble;

    updateSynthLabels();
    if (state.selectedDiagramSound) {
      renderDiagramSoundPopover();
    }

    if (window.AudioEngine) {
      SOUNDS.forEach((s) => {
        const meta = SOUND_PROFILES[s];
        window.AudioEngine.updateCustomParam(meta.param, state[meta.stateKey] / 100);
      });
      if (window.AudioEngine.initialized) {
        window.AudioEngine.setBassGain(state.eqBass);
        window.AudioEngine.setTrebleGain(state.eqTreble);
      }
    }
  }

  function updateSynthLabels() {
    document.getElementById('bass-val').textContent =
      state.eqBass === 0 ? 'Flat' : `${state.eqBass > 0 ? '+' : ''}${state.eqBass} dB`;
    document.getElementById('treble-val').textContent =
      state.eqTreble === 0 ? 'Flat' : `${state.eqTreble > 0 ? '+' : ''}${state.eqTreble} dB`;
  }

  sliderBass.addEventListener('input', (e) => {
    state.eqBass = parseFloat(e.target.value);
    updateSynthLabels();
    if (window.AudioEngine) window.AudioEngine.setBassGain(state.eqBass);
    saveMixState();
  });

  sliderTreble.addEventListener('input', (e) => {
    state.eqTreble = parseFloat(e.target.value);
    updateSynthLabels();
    if (window.AudioEngine) window.AudioEngine.setTrebleGain(state.eqTreble);
    saveMixState();
  });

  // --- PRESETS (ORB + ROTARY DIALS) ---
  function computeAutoPresetName() {
    const weights = window.AudioEngine ? window.AudioEngine.weights : [0, 0, 0, 0, 0, 0];
    const ranked = SOUNDS.map((s, idx) => ({ name: SOUND_LABELS[idx], w: state.muted[s] ? 0 : weights[idx] }))
      .filter((x) => x.w > 0.16)
      .sort((a, b) => b.w - a.w);
    if (ranked.length === 0) return 'Silent Mix';
    if (ranked.length === 1) return `Pure ${ranked[0].name}`;
    return `${ranked[0].name} + ${ranked[1].name}`;
  }

  function saveCurrentToPreset(slotId) {
    const autoName = computeAutoPresetName();
    state.presets[slotId] = {
      name: autoName,
      orbX: state.orbX,
      orbY: state.orbY,
      dials: { ...state.dialBoosts },
      muted: { ...state.muted }
    };
    state.activePresetId = String(slotId);
    savePresetsToStorage();
    renderPresetButtons();
    NativeBridge.haptic(45);
    showToast(`Saved "${autoName}" to Slot ${slotId}`, 'Rename', () => {
      const custom = prompt('Name this preset:', state.presets[slotId].name);
      if (custom && custom.trim()) {
        state.presets[slotId].name = custom.trim().slice(0, 22);
        savePresetsToStorage();
        renderPresetButtons();
      }
    });
  }

  function recallPreset(slotId) {
    const p = state.presets[slotId];
    if (!p) {
      saveCurrentToPreset(slotId);
      return;
    }

    state.orbX = typeof p.orbX === 'number' ? p.orbX : 0;
    state.orbY = typeof p.orbY === 'number' ? p.orbY : 0;
    SOUNDS.forEach((s) => {
      state.dialBoosts[s] = p.dials && typeof p.dials[s] === 'number' ? p.dials[s] : 0;
      state.muted[s] = Boolean(p.muted && p.muted[s]);
    });
    state.activePresetId = String(slotId);

    positionOrbDOM();
    syncEngineMix();
    renderPresetButtons();
    saveMixState();

    if (!state.audioPlaying) {
      toggleAudioPlay(true);
    }
    NativeBridge.haptic(18);
  }

  function renderPresetButtons() {
    [1, 2, 3, 4].forEach((id) => {
      const btn = document.getElementById(`preset-${id}`);
      const nameEl = document.getElementById(`preset-name-${id}`);
      const p = state.presets[id];
      if (!btn || !nameEl) return;

      nameEl.textContent = p ? p.name : `Slot ${id}`;
      btn.classList.toggle('saved', Boolean(p));
      btn.classList.toggle('active', String(state.activePresetId) === String(id));
    });
  }

  document.querySelectorAll('.btn-preset').forEach((btn) => {
    const slotId = btn.getAttribute('data-preset');
    let holdTimer = null;
    let heldTriggered = false;

    btn.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-save-preset]')) return;
      heldTriggered = false;
      holdTimer = setTimeout(() => {
        heldTriggered = true;
        saveCurrentToPreset(slotId);
      }, 650);
    });

    const clearHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };

    btn.addEventListener('pointerup', (e) => {
      if (e.target.closest('[data-save-preset]')) return;
      clearHold();
      if (!heldTriggered) {
        recallPreset(slotId);
      }
    });

    btn.addEventListener('pointerleave', clearHold);
    btn.addEventListener('pointercancel', clearHold);
  });

  document.querySelectorAll('[data-save-preset]').forEach((saveTag) => {
    saveTag.addEventListener('click', (e) => {
      e.stopPropagation();
      const slotId = saveTag.getAttribute('data-save-preset');
      saveCurrentToPreset(slotId);
    });
  });

  // --- SLEEP AUTO-OFF TIMER (DECOUPLED FROM ALARMS) ---
  const RING_CIRC = 201.06; // 2 * pi * 32

  function updateTimerRing(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    sleepTimerRing.style.strokeDashoffset = (RING_CIRC * (1 - clamped)).toFixed(2);
  }

  function formatMMSS(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function startSleepTimer(minutes) {
    clearInterval(state.timerInterval);
    state.timerActive = true;
    state.timerTotal = minutes * 60;
    state.timerRemaining = state.timerTotal;

    timerBadge.style.display = 'inline-block';
    btnCancelTimer.style.display = 'inline-block';
    timerBadge.textContent = formatMMSS(state.timerRemaining);
    updateTimerRing(1);

    if (!state.audioPlaying) {
      toggleAudioPlay(true);
    } else if (window.AudioEngine && window.AudioEngine.initialized) {
      const now = window.AudioEngine.ctx.currentTime;
      window.AudioEngine.sleepFadeNode.gain.cancelScheduledValues(now);
      window.AudioEngine.sleepFadeNode.gain.setValueAtTime(1.0, now);
    }

    state.timerInterval = setInterval(() => {
      state.timerRemaining--;
      timerBadge.textContent = formatMMSS(Math.max(0, state.timerRemaining));
      updateTimerRing(state.timerRemaining / state.timerTotal);

      const fadeWindow = Math.min(state.timerTotal - 1, state.prefs.sleepFadeSec || 30);
      if (state.timerRemaining === fadeWindow && window.AudioEngine) {
        window.AudioEngine.fadeAmbient(0.0, fadeWindow);
      }

      if (state.timerRemaining <= 0) {
        cancelSleepTimer(true);
      }
    }, 1000);
  }

  function cancelSleepTimer(stopAudio = false) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    state.timerActive = false;
    timerBadge.style.display = 'none';
    btnCancelTimer.style.display = 'none';
    timerChips.forEach((c) => c.classList.remove('active'));
    updateTimerRing(0);

    if (stopAudio) {
      toggleAudioPlay(false);
    } else if (window.AudioEngine && window.AudioEngine.initialized) {
      const now = window.AudioEngine.ctx.currentTime;
      window.AudioEngine.sleepFadeNode.gain.cancelScheduledValues(now);
      window.AudioEngine.sleepFadeNode.gain.setTargetAtTime(1.0, now, 0.2);
    }
  }

  timerChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const mins = parseInt(chip.getAttribute('data-time'), 10);
      NativeBridge.haptic(12);
      if (chip.classList.contains('active')) {
        cancelSleepTimer(false);
      } else {
        timerChips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        startSleepTimer(mins);
      }
    });
  });

  btnCancelTimer.addEventListener('click', () => {
    NativeBridge.haptic(12);
    btnCustomTimerToggle.classList.remove('active');
    customTimerInline.style.display = 'none';
    cancelSleepTimer(false);
    showToast('Sleep auto-off canceled');
  });

  btnCustomTimerToggle.addEventListener('click', () => {
    NativeBridge.haptic(10);
    const showing = customTimerInline.style.display !== 'none';
    customTimerInline.style.display = showing ? 'none' : 'flex';
  });

  btnStartCustomTimer.addEventListener('click', () => {
    const mins = Math.max(1, Math.min(720, parseInt(inputCustomTimerMins.value, 10) || 25));
    inputCustomTimerMins.value = String(mins);
    timerChips.forEach((c) => c.classList.remove('active'));
    btnCustomTimerToggle.classList.add('active');
    customTimerInline.style.display = 'none';
    startSleepTimer(mins);
    NativeBridge.haptic(15);
    showToast(`Ambient auto-off in ${mins} min`);
  });

  // --- BEDSIDE NIGHTSTAND OLED MODE ---
  function setNightstandMode(enabled) {
    state.nightstandActive = enabled;
    nightstandOverlay.classList.toggle('active', enabled);
    nightstandOverlay.setAttribute('aria-hidden', enabled ? 'false' : 'true');

    if (enabled) {
      NativeBridge.setKeepScreenOn(true);
      applyNightstandBrightness(state.nightstandBrightness);
    } else {
      NativeBridge.setScreenBrightness(-1);
      NativeBridge.setKeepScreenOn(state.audioPlaying);
    }
  }

  function applyNightstandBrightness(val) {
    state.nightstandBrightness = val;
    const norm = Math.max(0.12, val / 100);
    nightstandInner.style.opacity = norm.toFixed(2);
    // Dim physical Android display backlight smoothly between 2% and 85%
    NativeBridge.setScreenBrightness(Math.max(0.02, (val / 100) * 0.85));
  }

  btnNightstand.addEventListener('click', () => {
    NativeBridge.haptic(15);
    setNightstandMode(true);
  });

  btnExitNightstand.addEventListener('click', () => {
    NativeBridge.haptic(15);
    setNightstandMode(false);
  });

  nightstandDimmer.addEventListener('input', (e) => {
    applyNightstandBrightness(parseInt(e.target.value, 10));
  });

  // --- INDEXEDDB CUSTOM AUDIO TRACK STORE ---
  const CustomAudioStore = {
    dbPromise: null,
    tracksMeta: [],

    open() {
      if (this.dbPromise) return this.dbPromise;
      this.dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
        const req = indexedDB.open('aura_custom_audio_v4', 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('tracks')) {
            db.createObjectStore('tracks', { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this.dbPromise;
    },

    async saveFile(file) {
      const db = await this.open();
      const id = `track_${Date.now()}`;
      const record = {
        id,
        name: file.name.replace(/\.[^/.]+$/, '').slice(0, 36) || 'Custom Audio',
        fileName: file.name,
        mime: file.type || 'audio/mpeg',
        size: file.size,
        blob: file,
        createdAt: Date.now()
      };
      await new Promise((resolve, reject) => {
        const tx = db.transaction('tracks', 'readwrite');
        tx.objectStore('tracks').put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      await this.refreshList();
      return record;
    },

    async getBlob(trackId) {
      try {
        const db = await this.open();
        return await new Promise((resolve) => {
          const tx = db.transaction('tracks', 'readonly');
          const req = tx.objectStore('tracks').get(trackId);
          req.onsuccess = () => resolve(req.result ? req.result.blob : null);
          req.onerror = () => resolve(null);
        });
      } catch (_) {
        return null;
      }
    },

    async deleteTrack(trackId) {
      try {
        const db = await this.open();
        await new Promise((resolve) => {
          const tx = db.transaction('tracks', 'readwrite');
          tx.objectStore('tracks').delete(trackId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
        await this.refreshList();
      } catch (_) {}
    },

    async refreshList() {
      try {
        const db = await this.open();
        const all = await new Promise((resolve) => {
          const tx = db.transaction('tracks', 'readonly');
          const req = tx.objectStore('tracks').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });
        this.tracksMeta = all.map((r) => ({ id: r.id, name: r.name, fileName: r.fileName }));
      } catch (_) {
        this.tracksMeta = [];
      }
      renderCustomAudioOptions();
    },

    getDisplayName(soundValue) {
      if (!soundValue || !soundValue.startsWith('custom:')) return null;
      const id = soundValue.slice(7);
      const found = this.tracksMeta.find((t) => t.id === id);
      return found ? found.name : 'Custom File';
    }
  };

  function renderCustomAudioOptions() {
    const currentVal = selAlarmSound.value;
    customAudioOptgroup.innerHTML = '';

    if (CustomAudioStore.tracksMeta.length === 0) {
      customAudioOptgroup.style.display = 'none';
    } else {
      customAudioOptgroup.style.display = '';
      CustomAudioStore.tracksMeta.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = `custom:${t.id}`;
        opt.textContent = `Custom: ${t.name}`;
        customAudioOptgroup.appendChild(opt);
      });
    }

    if (currentVal && [...selAlarmSound.options].some((o) => o.value === currentVal)) {
      selAlarmSound.value = currentVal;
    }
    updateCustomFileHint();
  }

  function updateCustomFileHint() {
    const val = selAlarmSound.value;
    if (val && val.startsWith('custom:')) {
      const id = val.slice(7);
      const meta = CustomAudioStore.tracksMeta.find((t) => t.id === id);
      customFileStatus.style.display = 'flex';
      customFileStatus.innerHTML = `
        <span>Using device file: <strong>${escapeHtml(meta ? meta.fileName : 'Custom Audio')}</strong></span>
        <button type="button" class="btn-ghost-sm" id="btn-remove-custom-track">Remove File</button>
      `;
      const rmBtn = document.getElementById('btn-remove-custom-track');
      if (rmBtn) {
        rmBtn.addEventListener('click', async () => {
          await CustomAudioStore.deleteTrack(id);
          selAlarmSound.value = 'chime';
          updateCustomFileHint();
        });
      }
    } else {
      customFileStatus.style.display = 'none';
    }
  }

  btnPickAudio.addEventListener('click', () => {
    inputCustomAudio.value = '';
    inputCustomAudio.click();
  });

  inputCustomAudio.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const saved = await CustomAudioStore.saveFile(file);
      selAlarmSound.value = `custom:${saved.id}`;
      updateCustomFileHint();
      NativeBridge.haptic(20);
    } catch (_) {}
  });

  selAlarmSound.addEventListener('change', updateCustomFileHint);

  // --- WAKE-UP LIGHT MULTI-STAGE PALETTES & LIVE PREVIEW ---
  let lightPreviewRaf = null;
  let isLightPreviewRunning = false;

  function lerp(a, b, t) {
    return Math.round(a + (b - a) * t);
  }

  function computeWakeLightGradient(theme, progress) {
    // 3-stop progressive color interpolation from 0.0 (dawn) -> 0.5 (horizon) -> 1.0 (peak lamp)
    const palettes = {
      sunrise: [
        [[18, 16, 56], [58, 22, 68], [15, 23, 42]],
        [[249, 115, 22], [190, 24, 93], [49, 46, 129]],
        [[255, 251, 235], [253, 186, 116], [245, 158, 11]]
      ],
      daylight: [
        [[15, 23, 42], [30, 41, 59], [9, 13, 24]],
        [[186, 230, 253], [125, 211, 252], [51, 65, 85]],
        [[255, 255, 255], [240, 249, 255], [224, 242, 254]]
      ],
      ember: [
        [[28, 7, 8], [45, 10, 12], [12, 6, 8]],
        [[185, 28, 28], [124, 45, 18], [67, 20, 7]],
        [[255, 237, 213], [251, 146, 60], [194, 65, 12]]
      ],
      ocean: [
        [[8, 47, 73], [30, 27, 75], [7, 15, 34]],
        [[56, 189, 248], [109, 40, 217], [15, 23, 42]],
        [[236, 254, 255], [254, 240, 138], [125, 211, 252]]
      ]
    };

    const stops = palettes[theme] || palettes.sunrise;
    const stage = progress < 0.5 ? 0 : 1;
    const localT = progress < 0.5 ? progress * 2 : (progress - 0.5) * 2;
    const A = stops[stage];
    const B = stops[stage + 1];

    const c0 = `rgb(${lerp(A[0][0], B[0][0], localT)}, ${lerp(A[0][1], B[0][1], localT)}, ${lerp(A[0][2], B[0][2], localT)})`;
    const c1 = `rgb(${lerp(A[1][0], B[1][0], localT)}, ${lerp(A[1][1], B[1][1], localT)}, ${lerp(A[1][2], B[1][2], localT)})`;
    const c2 = `rgb(${lerp(A[2][0], B[2][0], localT)}, ${lerp(A[2][1], B[2][1], localT)}, ${lerp(A[2][2], B[2][2], localT)})`;

    return `radial-gradient(circle at 50% 68%, ${c0} 0%, ${c1} 48%, ${c2} 100%)`;
  }

  function setWakeLightLayer(active, theme = 'sunrise', progress = 0, peakBrightPct = 100, badgeText = '', isPreview = false) {
    if (!active || progress <= 0.005) {
      sunriseBackdrop.style.opacity = '0';
      sunriseBackdrop.classList.remove('preview-interactive');
      sunriseHud.style.display = 'none';
      btnStopLightPreview.style.display = 'none';
      return;
    }

    const maxAlpha = Math.max(0.25, Math.min(1, peakBrightPct / 100));
    const effectiveOpacity = Math.min(maxAlpha, (0.12 + progress * 0.88) * maxAlpha);

    sunriseBackdrop.style.background = computeWakeLightGradient(theme, Math.max(0, Math.min(1, progress)));
    sunriseBackdrop.style.opacity = effectiveOpacity.toFixed(3);
    sunriseBackdrop.classList.toggle('preview-interactive', isPreview);

    if (badgeText) {
      sunriseHud.style.display = 'flex';
      sunriseHudBadge.textContent = badgeText;
      btnStopLightPreview.style.display = isPreview ? 'inline-block' : 'none';
    } else {
      sunriseHud.style.display = 'none';
    }

    NativeBridge.setScreenBrightness(Math.max(0.05, effectiveOpacity));
  }

  function stopWakeLightPreview() {
    if (lightPreviewRaf) {
      cancelAnimationFrame(lightPreviewRaf);
      lightPreviewRaf = null;
    }
    isLightPreviewRunning = false;
    setWakeLightLayer(false);
    NativeBridge.setScreenBrightness(state.nightstandActive ? Math.max(0.02, (state.nightstandBrightness / 100) * 0.85) : -1);
  }

  btnPreviewLight.addEventListener('click', () => {
    stopWakeLightPreview();
    const lead = parseInt(selLightLead.value, 10);
    const theme = selLightTheme.value || 'sunrise';
    const peak = parseInt(sliderLightBright.value, 10) || 100;
    const themeLabel = selLightTheme.options[selLightTheme.selectedIndex].text.split(' (')[0];

    isLightPreviewRunning = true;
    const startMs = performance.now();
    const durationMs = 5000;

    const step = (now) => {
      if (!isLightPreviewRunning) return;
      const t = Math.min(1, (now - startMs) / durationMs);
      const pct = Math.round(t * peak);
      const leadNote = lead > 0 ? `${lead}m ramp` : 'Preview';
      setWakeLightLayer(true, theme, t, peak, `${themeLabel} (${leadNote}) • ${pct}% brightness`, true);
      if (t < 1) {
        lightPreviewRaf = requestAnimationFrame(step);
      } else {
        setTimeout(() => {
          if (isLightPreviewRunning) stopWakeLightPreview();
        }, 1200);
      }
    };
    lightPreviewRaf = requestAnimationFrame(step);
  });

  btnStopLightPreview.addEventListener('click', stopWakeLightPreview);
  sunriseBackdrop.addEventListener('click', (e) => {
    if (isLightPreviewRunning && e.target === sunriseBackdrop) {
      stopWakeLightPreview();
    }
  });

  // --- SMART ALARMS CRUD & MODAL ---
  function initTimePickerOptions() {
    selHour.innerHTML = '';
    for (let h = 1; h <= 12; h++) {
      const opt = document.createElement('option');
      opt.value = String(h);
      opt.textContent = String(h);
      if (h === 7) opt.selected = true;
      selHour.appendChild(opt);
    }

    selMinute.innerHTML = '';
    for (let m = 0; m < 60; m++) {
      const opt = document.createElement('option');
      const padded = m < 10 ? `0${m}` : `${m}`;
      opt.value = padded;
      opt.textContent = padded;
      selMinute.appendChild(opt);
    }

    document.querySelectorAll('.time-step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.getAttribute('data-step');
        let h = parseInt(selHour.value, 10);
        let m = parseInt(selMinute.value, 10);

        if (dir === 'hour-up') h = h === 12 ? 1 : h + 1;
        else if (dir === 'hour-down') h = h === 1 ? 12 : h - 1;
        else if (dir === 'min-up') m = (m + 5) % 60;
        else if (dir === 'min-down') m = (m + 55) % 60;

        selHour.value = String(h);
        selMinute.value = m < 10 ? `0${m}` : `${m}`;
        NativeBridge.haptic(8);
      });
    });
  }

  function setFormAMPM(ampm) {
    state.formAMPM = ampm;
    btnAM.classList.toggle('active', ampm === 'AM');
    btnPM.classList.toggle('active', ampm === 'PM');
  }

  btnAM.addEventListener('click', () => setFormAMPM('AM'));
  btnPM.addEventListener('click', () => setFormAMPM('PM'));

  alarmDayBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.classList.toggle('active');
      NativeBridge.haptic(8);
    });
  });

  function updateModalBehaviorSections() {
    const act = state.formAction;
    actionSegBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-action') === act));

    if (act === 'melody') {
      behaviorExplainer.textContent =
        'Fades out background white noise automatically so your chime or custom audio file rises clearly. Reliable for 1st, 2nd, or backup alarms.';
      twostageOptionsRow.style.display = 'none';
      silenceFallbackRow.style.display = 'none';
      melodyOptionsRow.style.display = 'flex';
      ambientBehaviorSubrow.style.display = 'flex';
    } else if (act === 'twostage') {
      behaviorExplainer.textContent =
        'Stage 1 silences the white noise to nudge you awake quietly. If you do not dismiss within the quiet window (or if noise was already off!), Stage 2 fades in your wake sound.';
      twostageOptionsRow.style.display = 'flex';
      silenceFallbackRow.style.display = 'none';
      melodyOptionsRow.style.display = 'flex';
      ambientBehaviorSubrow.style.display = 'none';
    } else {
      behaviorExplainer.textContent =
        'Shuts off continuous white noise on schedule. Keep Smart Safeguard checked so a 2nd alarm still chimes if an earlier alarm or timer already stopped the noise.';
      twostageOptionsRow.style.display = 'none';
      silenceFallbackRow.style.display = 'flex';
      melodyOptionsRow.style.display = chkSilenceFallback.checked ? 'flex' : 'none';
      ambientBehaviorSubrow.style.display = 'none';
    }
  }

  function updateLightModalControls() {
    const enabled = parseInt(selLightLead.value, 10) > 0;
    lightThemeWrap.style.opacity = enabled ? '1' : '0.45';
    lightBrightnessWrap.style.opacity = enabled ? '1' : '0.45';
  }

  actionSegBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.formAction = btn.getAttribute('data-action');
      updateModalBehaviorSections();
      NativeBridge.haptic(10);
    });
  });

  chkSilenceFallback.addEventListener('change', () => {
    updateModalBehaviorSections();
  });

  sliderMaxAlarmVol.addEventListener('input', (e) => {
    labelMaxAlarmVol.textContent = `${e.target.value}%`;
  });

  selLightLead.addEventListener('change', updateLightModalControls);
  sliderLightBright.addEventListener('input', (e) => {
    labelLightBright.textContent = `${e.target.value}%`;
  });

  challengeSegBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.formChallenge = btn.getAttribute('data-challenge');
      challengeSegBtns.forEach((b) => b.classList.toggle('active', b === btn));
      NativeBridge.haptic(10);
    });
  });

  let previewRestoreTimer = null;
  btnPreviewChime.addEventListener('click', async () => {
    if (!window.AudioEngine) return;
    clearTimeout(previewRestoreTimer);

    // Temporarily duck ambient noise during preview so you hear the alarm instrument/file clearly
    if (state.audioPlaying && window.AudioEngine.initialized) {
      window.AudioEngine.fadeAmbient(0.1, 0.25);
      previewRestoreTimer = setTimeout(() => {
        if (state.audioPlaying && !state.activeTriggeredAlarm) {
          window.AudioEngine.fadeAmbient(1.0, 0.6);
        }
      }, 4200);
    }

    const soundVal = selAlarmSound.value;
    if (soundVal && soundVal.startsWith('custom:')) {
      const blob = await CustomAudioStore.getBlob(soundVal.slice(7));
      await window.AudioEngine.previewAlarmSound('chime', blob);
    } else {
      await window.AudioEngine.previewAlarmSound(soundVal || 'chime', null);
    }
  });

  function openAlarmModal(alarmToEdit = null) {
    state.editingAlarmId = alarmToEdit ? alarmToEdit.id : null;
    modalSheetTitle.textContent = alarmToEdit ? 'Edit Smart Alarm' : 'New Smart Alarm';

    if (alarmToEdit) {
      selHour.value = String(alarmToEdit.hour);
      selMinute.value = alarmToEdit.minute;
      setFormAMPM(alarmToEdit.ampm);
      inputAlarmLabel.value = alarmToEdit.label || '';
      alarmDayBtns.forEach((b) => {
        const d = parseInt(b.getAttribute('data-day'), 10);
        b.classList.toggle('active', (alarmToEdit.days || []).includes(d));
      });
      state.formAction = alarmToEdit.action || 'melody';
      selStageDelay.value = String(alarmToEdit.stageDelayMin || 2);
      chkSilenceFallback.checked = alarmToEdit.silenceFallback !== false;

      if ([...selAlarmSound.options].some((o) => o.value === alarmToEdit.soundType)) {
        selAlarmSound.value = alarmToEdit.soundType;
      } else {
        selAlarmSound.value = 'chime';
      }

      selFadeSeconds.value = String(alarmToEdit.fadeSeconds ?? 60);
      sliderMaxAlarmVol.value = String(alarmToEdit.maxVolumePct ?? 95);
      labelMaxAlarmVol.textContent = `${sliderMaxAlarmVol.value}%`;
      selAmbientHandling.value = alarmToEdit.ambientHandling || 'stop';

      const legacyLead = alarmToEdit.lightLeadMin !== undefined
        ? alarmToEdit.lightLeadMin
        : (alarmToEdit.sunrise ? 15 : 0);
      selLightLead.value = String(legacyLead);
      selLightTheme.value = alarmToEdit.lightTheme || 'sunrise';
      sliderLightBright.value = String(alarmToEdit.lightBrightnessPct ?? 100);
      labelLightBright.textContent = `${sliderLightBright.value}%`;

      state.formChallenge = alarmToEdit.challenge || 'none';
      challengeSegBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-challenge') === state.formChallenge));
      selSnoozeLength.value = String(alarmToEdit.snoozeMinutes ?? 9);
    } else {
      selHour.value = '7';
      selMinute.value = '00';
      setFormAMPM('AM');
      inputAlarmLabel.value = '';
      alarmDayBtns.forEach((b) => b.classList.remove('active'));
      state.formAction = 'melody';
      selStageDelay.value = '2';
      chkSilenceFallback.checked = true;
      selAlarmSound.value = 'chime';
      selFadeSeconds.value = '60';
      sliderMaxAlarmVol.value = '95';
      labelMaxAlarmVol.textContent = '95%';
      selAmbientHandling.value = 'stop';
      selLightLead.value = '15';
      selLightTheme.value = 'sunrise';
      sliderLightBright.value = '100';
      labelLightBright.textContent = '100%';
      state.formChallenge = 'none';
      challengeSegBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-challenge') === 'none'));
      selSnoozeLength.value = '9';
    }

    updateCustomFileHint();
    updateModalBehaviorSections();
    updateLightModalControls();

    modalOverlay.classList.add('active');
    addAlarmSheet.classList.add('active');
  }

  function closeAlarmModal() {
    if (window.AudioEngine) window.AudioEngine.stopPreview();
    stopWakeLightPreview();
    modalOverlay.classList.remove('active');
    addAlarmSheet.classList.remove('active');
    state.editingAlarmId = null;
  }

  btnAddAlarm.addEventListener('click', () => {
    NativeBridge.haptic(12);
    openAlarmModal(null);
  });

  btnCloseSheet.addEventListener('click', closeAlarmModal);
  modalOverlay.addEventListener('click', closeAlarmModal);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && addAlarmSheet.classList.contains('active')) {
      closeAlarmModal();
    }
  });

  btnSaveAlarm.addEventListener('click', () => {
    const selectedDays = [];
    alarmDayBtns.forEach((b) => {
      if (b.classList.contains('active')) {
        selectedDays.push(parseInt(b.getAttribute('data-day'), 10));
      }
    });

    const lightLeadMin = parseInt(selLightLead.value, 10);
    const alarmData = {
      id: state.editingAlarmId || Date.now(),
      hour: parseInt(selHour.value, 10),
      minute: selMinute.value,
      ampm: state.formAMPM,
      label: inputAlarmLabel.value.trim(),
      days: selectedDays,
      action: state.formAction,
      stageDelayMin: parseInt(selStageDelay.value, 10) || 2,
      silenceFallback: chkSilenceFallback.checked,
      soundType: selAlarmSound.value,
      fadeSeconds: parseInt(selFadeSeconds.value, 10) || 60,
      maxVolumePct: parseInt(sliderMaxAlarmVol.value, 10) || 95,
      ambientHandling: selAmbientHandling.value || 'stop',
      lightLeadMin,
      lightTheme: selLightTheme.value || 'sunrise',
      lightBrightnessPct: parseInt(sliderLightBright.value, 10) || 100,
      sunrise: lightLeadMin > 0,
      challenge: state.formChallenge,
      snoozeMinutes: parseInt(selSnoozeLength.value, 10),
      enabled: true,
      snoozeUntil: null
    };

    if (state.editingAlarmId) {
      const idx = state.alarms.findIndex((a) => a.id === state.editingAlarmId);
      if (idx >= 0) state.alarms[idx] = alarmData;
    } else {
      state.alarms.push(alarmData);
    }

    saveAlarms();
    renderAlarms();
    closeAlarmModal();
    NativeBridge.haptic(25);

    // Request local web notification permission when saving an alarm inside an installed iOS/Desktop PWA
    try {
      if ('Notification' in window && Notification.permission === 'default' && !NativeBridge.isAndroidApp()) {
        Notification.requestPermission().catch(() => {});
      }
    } catch (_) {}

    const diffMs = getNextOccurrenceMs(alarmData, new Date()) - Date.now();
    if (diffMs > 0 && diffMs < Infinity) {
      showToast(`Alarm set for ${formatDurationUntil(diffMs)} from now`);
    }
  });

  function loadAlarms() {
    try {
      const raw = localStorage.getItem('aura_alarms_v4') || localStorage.getItem('aura_alarms');
      if (raw) {
        state.alarms = JSON.parse(raw);
      }
    } catch (_) {
      state.alarms = [];
    }
    renderAlarms();
  }

  function saveAlarms() {
    try {
      localStorage.setItem('aura_alarms_v4', JSON.stringify(state.alarms));
    } catch (_) {}
    updateClockAndNextAlarm();
    syncNativeKeepAlive();
  }

  function formatDaysSummary(days) {
    if (!days || days.length === 0) return 'One-time';
    if (days.length === 7) return 'Every day';
    if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Weekdays';
    if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days.map((d) => names[d]).join(', ');
  }

  function formatSoundBadgeName(soundType) {
    if (!soundType) return 'Zen Bowl';
    if (soundType.startsWith('custom:')) {
      return CustomAudioStore.getDisplayName(soundType) || 'Custom Track';
    }
    const map = { chime: 'Zen Bowl', marimba: 'Marimba', harp: 'Harp', beep: 'Pulse' };
    return map[soundType] || soundType;
  }

  function renderAlarms() {
    const enabledCount = state.alarms.filter((a) => a.enabled).length;
    alarmsCountBadge.textContent = String(enabledCount);
    if (topbarAlarmCount) {
      topbarAlarmCount.textContent = String(enabledCount);
      topbarAlarmCount.style.display = enabledCount > 0 ? 'inline-block' : 'none';
    }

    if (state.alarms.length === 0) {
      alarmsList.innerHTML = `<div class="empty-alarms">No alarms scheduled yet. Tap <strong>+ New Alarm</strong> to set a chime/custom song wake-up, 2-stage silence &rarr; backup sound, or sunrise light.</div>`;
      updateClockAndNextAlarm();
      return;
    }

    // Sort chronologically by 24h time for clean multi-alarm chaining visibility
    const sortedAlarms = [...state.alarms].sort((a, b) => {
      const ta = alarmTo24Hour(a);
      const tb = alarmTo24Hour(b);
      return (ta.h * 60 + ta.m) - (tb.h * 60 + tb.m);
    });

    // Track whether an earlier enabled alarm already stops background noise
    let earlierAlarmStopsNoise = false;

    alarmsList.innerHTML = '';
    const challengeNames = { none: 'Instant', math: 'Math x3', sequence: 'Pattern', shake: 'Shake' };
    const themeShort = { sunrise: 'Sunrise', daylight: 'Daylight', ember: 'Ember', ocean: 'Ocean Dawn' };

    sortedAlarms.forEach((alarm) => {
      const card = document.createElement('div');
      card.className = `alarm-card${alarm.enabled ? '' : ' disabled'}`;

      const soundLabel = formatSoundBadgeName(alarm.soundType);
      const fadeSec = alarm.fadeSeconds ?? 60;
      const fadeLabel = fadeSec <= 3 ? '' : fadeSec < 60 ? ` • ${fadeSec}s rise` : ` • ${Math.round(fadeSec / 60)}m rise`;

      let modeTag = '';
      if (alarm.action === 'silence') {
        const hasSafeguard = alarm.silenceFallback !== false;
        modeTag = hasSafeguard
          ? `<span class="alarm-tag tag-silence">Silence (+Backup ${escapeHtml(soundLabel)})</span>`
          : `<span class="alarm-tag tag-silence">Silence Noise Only</span>`;
      } else if (alarm.action === 'twostage') {
        modeTag = `<span class="alarm-tag tag-silence">Silence &rarr; ${alarm.stageDelayMin || 2}m &rarr; ${escapeHtml(soundLabel)}${fadeLabel}</span>`;
      } else {
        const stopsBg = (alarm.ambientHandling || 'stop') === 'stop' ? 'Stops Noise + ' : '';
        modeTag = `<span class="alarm-tag">${stopsBg}${escapeHtml(soundLabel)}${fadeLabel}</span>`;
      }

      const missionTag = alarm.challenge && alarm.challenge !== 'none'
        ? `<span class="alarm-tag tag-challenge">${challengeNames[alarm.challenge]}</span>`
        : '';

      const lightLead = alarm.lightLeadMin !== undefined ? alarm.lightLeadMin : (alarm.sunrise ? 15 : 0);
      const sunriseTag = lightLead > 0
        ? `<span class="alarm-tag">${lightLead}m ${themeShort[alarm.lightTheme || 'sunrise']} Light</span>`
        : '';

      // Warn only if this is a later enabled pure-silence alarm WITHOUT safeguard after an earlier noise-stopping alarm
      let chainWarning = '';
      if (alarm.enabled && alarm.action === 'silence' && alarm.silenceFallback === false && earlierAlarmStopsNoise) {
        chainWarning = `<div class="alarm-warning-note">Note: An earlier alarm already stops background noise. Tap to enable Smart Safeguard or choose Sound so this 2nd alarm is audible.</div>`;
      }

      if (alarm.enabled) {
        const stopsNoise = alarm.action === 'silence' || alarm.action === 'twostage' || (alarm.ambientHandling || 'stop') === 'stop';
        if (stopsNoise) earlierAlarmStopsNoise = true;
      }

      card.innerHTML = `
        <div class="alarm-info">
          <div class="alarm-time-row">
            <span class="alarm-time-text">${formatAlarmDisplayTime(alarm)}</span>
            ${alarm.label ? `<span class="alarm-label-text">${escapeHtml(alarm.label)}</span>` : ''}
          </div>
          <div class="alarm-tags-row">
            <span class="alarm-tag">${formatDaysSummary(alarm.days)}</span>
            ${modeTag}
            ${missionTag}
            ${sunriseTag}
          </div>
          ${chainWarning}
        </div>
        <div class="alarm-controls">
          <button type="button" class="btn-test-alarm" title="Test this alarm now">Test</button>
          <label class="switch" title="Enable or disable alarm">
            <input type="checkbox" class="chk-alarm-toggle" ${alarm.enabled ? 'checked' : ''}>
            <span class="switch-slider"></span>
          </label>
          <button type="button" class="btn-delete-alarm" title="Delete alarm">&times;</button>
        </div>
      `;

      // Clicking card edits alarm
      card.addEventListener('click', (e) => {
        if (e.target.closest('.alarm-controls')) return;
        openAlarmModal(alarm);
      });

      card.querySelector('.btn-test-alarm').addEventListener('click', (e) => {
        e.stopPropagation();
        triggerAlarm(alarm, true);
      });

      card.querySelector('.chk-alarm-toggle').addEventListener('change', (e) => {
        alarm.enabled = e.target.checked;
        alarm.snoozeUntil = null;
        saveAlarms();
        renderAlarms();
        NativeBridge.haptic(12);
        if (alarm.enabled) {
          const diffMs = getNextOccurrenceMs(alarm, new Date()) - Date.now();
          if (diffMs > 0 && diffMs < Infinity) {
            showToast(`Alarm set for ${formatDurationUntil(diffMs)} from now`);
          }
        }
      });

      card.querySelector('.btn-delete-alarm').addEventListener('click', (e) => {
        e.stopPropagation();
        state.alarms = state.alarms.filter((a) => a.id !== alarm.id);
        saveAlarms();
        renderAlarms();
        NativeBridge.haptic(18);
      });

      alarmsList.appendChild(card);
    });

    updateClockAndNextAlarm();
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  // --- CLOCK, SUNRISE PRE-WAKE & ALARM SCHEDULER ---
  function alarmTo24Hour(alarm) {
    let h = alarm.hour % 12;
    if (alarm.ampm === 'PM') h += 12;
    return { h, m: parseInt(alarm.minute, 10) };
  }

  function getNextOccurrenceMs(alarm, nowDate) {
    if (!alarm.enabled) return Infinity;
    if (alarm.snoozeUntil && alarm.snoozeUntil > nowDate.getTime()) {
      return alarm.snoozeUntil;
    }

    const { h, m } = alarmTo24Hour(alarm);
    for (let offset = 0; offset <= 7; offset++) {
      const candidate = new Date(nowDate);
      candidate.setDate(nowDate.getDate() + offset);
      candidate.setHours(h, m, 0, 0);

      if (candidate.getTime() <= nowDate.getTime()) continue;
      if (!alarm.days || alarm.days.length === 0 || alarm.days.includes(candidate.getDay())) {
        return candidate.getTime();
      }
    }
    return Infinity;
  }

  // --- LOCK SCREEN, DYNAMIC ISLAND & OZLO SMART CASE MEDIASESSION ---
  let mediaHandlersBound = false;
  function syncMediaSession(statusSummary = '') {
    if (!('mediaSession' in navigator)) return;
    try {
      let title = 'AURA Soundscape';
      let artist = statusSummary || 'Procedural Ambient & Smart Alarm';
      if (state.activeTriggeredAlarm) {
        const al = state.activeTriggeredAlarm.alarm;
        title = al && al.label ? `Alarm • ${al.label}` : 'AURA Wake Alarm';
        artist = 'Press case/headset button to Snooze';
      } else if (state.audioPlaying) {
        title = computeAutoPresetName();
      } else {
        const nextAl = getSoonestEnabledAlarm();
        if (nextAl) {
          title = `Alarm Armed • ${formatAlarmDisplayTime(nextAl)}`;
          artist = 'Overnight Standby Active';
        }
      }

      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album: 'AURA',
          artwork: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }

      navigator.mediaSession.playbackState = (state.audioPlaying || state.activeTriggeredAlarm) ? 'playing' : 'paused';

      if (!mediaHandlersBound) {
        mediaHandlersBound = true;
        const handleHardwareToggle = (wantPlay) => {
          // If an alarm is actively ringing, pressing Ozlo Smart Case button or Lock Screen button snoozes/dismisses!
          if (state.activeTriggeredAlarm) {
            const { alarm, isTest } = state.activeTriggeredAlarm;
            const snoozeMins = alarm ? (alarm.snoozeMinutes ?? 9) : 0;
            if (snoozeMins > 0 && !isTest) {
              btnOverlaySnooze.click();
            } else if ((alarm && (alarm.challenge || 'none') === 'none')) {
              dismissActiveAlarm();
            }
            return;
          }
          toggleAudioPlay(wantPlay);
        };

        navigator.mediaSession.setActionHandler('play', () => handleHardwareToggle(true));
        navigator.mediaSession.setActionHandler('pause', () => handleHardwareToggle(false));
        navigator.mediaSession.setActionHandler('stop', () => handleHardwareToggle(false));
      }
    } catch (_) {}
  }

  function syncNativeKeepAlive() {
    const now = new Date();
    const enabledAlarms = state.alarms.filter((a) => a.enabled);
    let summary = state.audioPlaying ? 'Ambient Soundscape Playing' : 'Idle';
    if (enabledAlarms.length > 0) {
      let bestAlarm = null;
      let bestMs = Infinity;
      enabledAlarms.forEach((a) => {
        const ms = getNextOccurrenceMs(a, now);
        if (ms < bestMs) {
          bestMs = ms;
          bestAlarm = a;
        }
      });
      if (bestAlarm) {
        const alarmStr = `${bestAlarm.hour}:${bestAlarm.minute} ${bestAlarm.ampm}`;
        summary = state.audioPlaying
          ? `Playing • Next alarm ${alarmStr}`
          : `Armed • Next alarm ${alarmStr}`;
      }
    }
    if (window.AudioEngine) {
      window.AudioEngine.setArmedAlarmKeepAlive(enabledAlarms.length > 0);
    }
    syncMediaSession(summary);
    NativeBridge.syncBackgroundState(state.audioPlaying, enabledAlarms.length > 0, summary);
  }

  function updateClockAndNextAlarm() {
    const now = new Date();
    const rawH = now.getHours();
    const ampm = rawH >= 12 ? 'PM' : 'AM';
    const h12 = rawH % 12 || 12;
    const h24Str = rawH < 10 ? `0${rawH}` : `${rawH}`;
    const minStr = now.getMinutes() < 10 ? `0${now.getMinutes()}` : `${now.getMinutes()}`;

    if (state.prefs.use24h) {
      headerClock.textContent = `${h24Str}:${minStr}`;
      nightstandTime.textContent = `${h24Str}:${minStr}`;
      nightstandAmpm.textContent = '';
    } else {
      headerClock.textContent = `${h12}:${minStr} ${ampm}`;
      nightstandTime.textContent = `${h12}:${minStr}`;
      nightstandAmpm.textContent = ampm;
    }
    nightstandDate.textContent = now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });

    // Determine soonest enabled alarm
    let nextAlarm = null;
    let nextMs = Infinity;
    state.alarms.forEach((a) => {
      if (!a.enabled) return;
      const ms = getNextOccurrenceMs(a, now);
      if (ms < nextMs) {
        nextMs = ms;
        nextAlarm = a;
      }
    });

    if (nextAlarm && nextMs < Infinity) {
      const labelTxt = formatAlarmDisplayTime(nextAlarm);
      const untilTxt = formatDurationUntil(nextMs - now.getTime());
      headerNextAlarm.textContent = `Next • ${labelTxt} (${untilTxt})`;
      nightstandAlarmPill.textContent = `Alarm ${labelTxt} • in ${untilTxt}`;
      if (alarmsCountdownLead) {
        alarmsCountdownLead.textContent = `Next alarm rings in ${untilTxt} (${labelTxt})`;
      }

      // Configurable Wake-Up Light Pre-Alarm Ramp (5m..30m before alarm)
      if (!isLightPreviewRunning && !state.activeTriggeredAlarm) {
        const leadMin = nextAlarm.lightLeadMin !== undefined ? nextAlarm.lightLeadMin : (nextAlarm.sunrise ? 15 : 0);
        const leadSec = leadMin * 60;
        const diffSec = (nextMs - now.getTime()) / 1000;
        if (leadSec > 0 && diffSec > 0 && diffSec <= leadSec) {
          const progress = 1 - diffSec / leadSec;
          const minsLeft = Math.ceil(diffSec / 60);
          setWakeLightLayer(
            true,
            nextAlarm.lightTheme || 'sunrise',
            progress,
            nextAlarm.lightBrightnessPct ?? 100,
            `Wake-Up Light • Alarm in ${minsLeft}m`,
            false
          );
        } else {
          setWakeLightLayer(false);
        }
      }
    } else {
      headerNextAlarm.textContent = 'No active alarm';
      nightstandAlarmPill.textContent = 'No Alarm Set';
      if (alarmsCountdownLead) {
        alarmsCountdownLead.textContent = 'Wake with rising melody, custom song, or ambient silence';
      }
      if (!state.activeTriggeredAlarm && !isLightPreviewRunning) {
        setWakeLightLayer(false);
      }
    }

    // Check exact alarm trigger once per minute (plus snooze timestamps)
    if (state.activeTriggeredAlarm) return;

    const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${rawH}-${now.getMinutes()}`;
    state.alarms.forEach((alarm) => {
      if (!alarm.enabled || state.activeTriggeredAlarm) return;

      if (alarm.snoozeUntil && now.getTime() >= alarm.snoozeUntil) {
        alarm.snoozeUntil = null;
        triggerAlarm(alarm, false);
        return;
      }

      const { h, m } = alarmTo24Hour(alarm);
      if (h === rawH && m === now.getMinutes() && state.lastTriggeredMinuteKey !== `${alarm.id}:${minuteKey}`) {
        const dayMatch = !alarm.days || alarm.days.length === 0 || alarm.days.includes(now.getDay());
        if (dayMatch) {
          state.lastTriggeredMinuteKey = `${alarm.id}:${minuteKey}`;
          if (!alarm.days || alarm.days.length === 0) {
            alarm.enabled = false;
            saveAlarms();
            renderAlarms();
          }
          triggerAlarm(alarm, false);
        }
      }
    });
  }

  // --- ALARM TRIGGER, 2-STAGE SILENCE, CUSTOM FILE & CRESCENDO ---
  let stageTwoCountdownInterval = null;
  let ambientWasDuckedByAlarm = false;

  async function startAlarmAudioWithCrescendo(alarm, isTest) {
    if (!window.AudioEngine) return;
    const rawSound = alarm.soundType || 'chime';
    let customBlob = null;
    let chimeType = rawSound;

    if (rawSound.startsWith('custom:')) {
      customBlob = await CustomAudioStore.getBlob(rawSound.slice(7));
      chimeType = 'chime';
    }

    const configuredFade = alarm.fadeSeconds ?? 60;
    // In Test mode, cap multi-minute crescendos to 20s so user can hear the full whisper->peak rise right away
    const effectiveFade = isTest && configuredFade > 25 ? 20 : configuredFade;
    const maxVolRatio = (alarm.maxVolumePct ?? 95) / 100;

    overlayCrescendoPill.style.display = 'inline-block';
    await window.AudioEngine.startAlarmMelody({
      chimeType,
      customBlob,
      fadeSeconds: effectiveFade,
      maxVolume: maxVolRatio,
      onProgress: (curPct, targetPct, done) => {
        if (!state.activeTriggeredAlarm) return;
        overlayCrescendoPill.textContent = done
          ? `Alarm Volume: ${targetPct}%`
          : `Volume rising: ${curPct}% → ${targetPct}%`;
      }
    });

    clearSequenceTimers();
    clearInterval(state.alarmVibrateInterval);
    state.alarmVibrateInterval = setInterval(() => {
      NativeBridge.haptic(180);
    }, 2400);
  }

  function stopOrDuckAmbientForAlarm(handlingMode) {
    ambientWasDuckedByAlarm = false;
    if (!state.audioPlaying) return;

    if (handlingMode === 'duck') {
      if (window.AudioEngine && window.AudioEngine.initialized) {
        window.AudioEngine.fadeAmbient(0.12, 1.5);
        ambientWasDuckedByAlarm = true;
      }
    } else if (handlingMode !== 'keep') {
      // Default 'stop': smoothly fade out ambient noise over 1.6s and stop transport so wake sound is crystal-clear
      if (window.AudioEngine && window.AudioEngine.initialized) {
        window.AudioEngine.fadeAmbient(0.0, 1.6);
      }
      setTimeout(() => {
        if (state.audioPlaying) toggleAudioPlay(false);
      }, 1650);
    }
  }

  async function triggerAlarm(alarm, isTest = false) {
    clearInterval(stageTwoCountdownInterval);
    stageTwoCountdownInterval = null;

    const wasAmbientPlaying = state.audioPlaying;
    state.activeTriggeredAlarm = { alarm, isTest };

    if (state.nightstandActive) {
      setNightstandMode(false);
    }

    NativeBridge.wakeScreenForAlarm();
    NativeBridge.setKeepScreenOn(true);

    const lightLead = alarm.lightLeadMin !== undefined ? alarm.lightLeadMin : (alarm.sunrise ? 15 : 0);
    if (lightLead > 0) {
      setWakeLightLayer(true, alarm.lightTheme || 'sunrise', 1.0, alarm.lightBrightnessPct ?? 100, '', false);
    }

    overlayCrescendoPill.style.display = 'none';
    clearSequenceTimers();
    clearInterval(state.alarmVibrateInterval);

    let statusMessage = 'Good morning! Tap Dismiss to stop alarm.';

    if (alarm.action === 'silence') {
      if (wasAmbientPlaying) {
        stopOrDuckAmbientForAlarm('stop');
        statusMessage = 'Ambient white noise silenced on schedule.';
      } else if (alarm.silenceFallback !== false) {
        // Noise was ALREADY off (e.g. 2nd alarm or earlier sleep timer!) -> Smart Safeguard plays backup sound!
        statusMessage = 'Noise was already off — Smart Safeguard playing backup wake sound.';
        await startAlarmAudioWithCrescendo(alarm, isTest);
      } else {
        statusMessage = 'Scheduled silence trigger reached (ambient noise was already off).';
      }
    } else if (alarm.action === 'twostage') {
      if (wasAmbientPlaying) {
        stopOrDuckAmbientForAlarm('stop');
        const waitSec = isTest ? 10 : (alarm.stageDelayMin || 2) * 60;
        let left = waitSec;
        overlayCrescendoPill.style.display = 'inline-block';
        overlayCrescendoPill.textContent = `Quiet Stage 1 • Backup sound in ${formatMMSS(left)}`;
        statusMessage = 'Ambient noise silenced. Tap Dismiss if awake, or backup sound will rise automatically.';

        stageTwoCountdownInterval = setInterval(async () => {
          left--;
          if (!state.activeTriggeredAlarm) {
            clearInterval(stageTwoCountdownInterval);
            return;
          }
          if (left > 0) {
            overlayCrescendoPill.textContent = `Quiet Stage 1 • Backup sound in ${formatMMSS(left)}`;
          } else {
            clearInterval(stageTwoCountdownInterval);
            stageTwoCountdownInterval = null;
            await startAlarmAudioWithCrescendo(alarm, isTest);
          }
        }, 1000);
      } else {
        // Noise was already off -> immediately jump to Stage 2 backup sound!
        statusMessage = 'Noise was already off — starting Stage 2 wake sound immediately.';
        await startAlarmAudioWithCrescendo(alarm, isTest);
      }
    } else {
      // Standard 'melody' ("Stop Noise + Sound")
      stopOrDuckAmbientForAlarm(alarm.ambientHandling || 'stop');
      await startAlarmAudioWithCrescendo(alarm, isTest);
    }

    // Populate Overlay UI
    overlayAlarmLabel.textContent = alarm.label ? alarm.label.toUpperCase() : (isTest ? 'TEST ALARM' : 'ALARM');
    overlayAlarmTime.textContent = `${alarm.hour}:${alarm.minute} ${alarm.ampm}`;

    const snoozeMins = alarm.snoozeMinutes ?? 9;
    if (snoozeMins > 0 && !isTest) {
      btnOverlaySnooze.style.display = 'block';
      btnOverlaySnooze.textContent = `Snooze (${snoozeMins}m)`;
    } else {
      btnOverlaySnooze.style.display = 'none';
    }

    // Reset challenge boxes
    challengeMath.classList.remove('active');
    challengeSequence.classList.remove('active');
    challengeShake.classList.remove('active');

    const mission = alarm.challenge || 'none';
    if (mission === 'none') {
      overlayInstruction.textContent = statusMessage;
      btnOverlayDismiss.style.display = 'block';
    } else {
      btnOverlayDismiss.style.display = 'none';
      if (mission === 'math') startMathChallenge();
      else if (mission === 'sequence') startSequenceChallenge();
      else if (mission === 'shake') startShakeChallenge();
    }

    alarmOverlay.classList.add('active');
    alarmOverlay.setAttribute('aria-hidden', 'false');
    syncMediaSession('Alarm Ringing');

    // Fire local notification if installed as an iOS 16.4+ / Desktop PWA and currently backgrounded
    try {
      if (!isTest && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(alarm.label ? `AURA • ${alarm.label}` : 'AURA Wake Alarm', {
          body: `${formatAlarmDisplayTime(alarm)} — Tap to open AURA`,
          icon: 'icons/icon-192.png',
          tag: 'aura-active-alarm',
          renotify: true
        });
      }
    } catch (_) {}
  }

  function unlockAlarmDismiss() {
    overlayInstruction.textContent = 'Mission complete! Tap Dismiss below.';
    challengeMath.classList.remove('active');
    challengeSequence.classList.remove('active');
    challengeShake.classList.remove('active');
    btnOverlayDismiss.style.display = 'block';
    NativeBridge.haptic(60);
  }

  function dismissActiveAlarm() {
    clearInterval(stageTwoCountdownInterval);
    stageTwoCountdownInterval = null;

    if (window.AudioEngine) {
      window.AudioEngine.stopAlarmMelody();
      if (ambientWasDuckedByAlarm && state.audioPlaying && window.AudioEngine.initialized) {
        window.AudioEngine.fadeAmbient(1.0, 1.2);
      }
    }
    ambientWasDuckedByAlarm = false;

    clearSequenceTimers();
    clearInterval(state.alarmVibrateInterval);
    state.alarmVibrateInterval = null;
    state.activeTriggeredAlarm = null;

    alarmOverlay.classList.remove('active');
    alarmOverlay.setAttribute('aria-hidden', 'true');
    overlayCrescendoPill.style.display = 'none';
    setWakeLightLayer(false);
    NativeBridge.setScreenBrightness(-1);
    NativeBridge.setKeepScreenOn(state.audioPlaying);
    syncNativeKeepAlive();
  }

  btnOverlayDismiss.addEventListener('click', () => {
    NativeBridge.haptic(20);
    dismissActiveAlarm();
  });

  btnOverlaySnooze.addEventListener('click', () => {
    if (!state.activeTriggeredAlarm) return;
    const { alarm } = state.activeTriggeredAlarm;
    const mins = alarm.snoozeMinutes || 9;
    alarm.enabled = true;
    alarm.snoozeUntil = Date.now() + mins * 60 * 1000;
    saveAlarms();
    renderAlarms();
    dismissActiveAlarm();
  });

  // --- MISSION 1: MENTAL MATH ---
  function startMathChallenge() {
    overlayInstruction.textContent = 'Solve 3 arithmetic problems to unlock Dismiss';
    challengeMath.classList.add('active');
    state.math.solved = 0;
    nextMathProblem();
  }

  function nextMathProblem() {
    state.math.currentAns = '';
    mathInputDisplay.textContent = '?';
    mathStatus.textContent = `Problem ${state.math.solved + 1} of ${state.math.target}`;

    const a = 12 + Math.floor(Math.random() * 38);
    const b = 11 + Math.floor(Math.random() * 29);
    const isAdd = Math.random() < 0.65;
    if (isAdd) {
      mathExpr.textContent = `${a} + ${b}`;
      state.math.answer = a + b;
    } else {
      const hi = Math.max(a, b) + 12;
      const lo = Math.min(a, b);
      mathExpr.textContent = `${hi} - ${lo}`;
      state.math.answer = hi - lo;
    }
  }

  document.querySelectorAll('.keypad .btn-key').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-val');
      NativeBridge.haptic(10);

      if (val === 'clear') {
        state.math.currentAns = '';
        mathInputDisplay.textContent = '?';
      } else if (val === 'enter') {
        if (parseInt(state.math.currentAns, 10) === state.math.answer) {
          state.math.solved++;
          if (state.math.solved >= state.math.target) {
            unlockAlarmDismiss();
          } else {
            nextMathProblem();
          }
        } else {
          state.math.currentAns = '';
          mathInputDisplay.textContent = 'Retry';
          NativeBridge.haptic(45);
        }
      } else if (state.math.currentAns.length < 4) {
        state.math.currentAns += val;
        mathInputDisplay.textContent = state.math.currentAns;
      }
    });
  });

  // --- MISSION 2: MEMORY SEQUENCE (WAITS FOR USER + ON-DEMAND REPLAY) ---
  function clearSequenceTimers() {
    if (Array.isArray(state.sequence.demoTimers)) {
      state.sequence.demoTimers.forEach((id) => clearTimeout(id));
    }
    state.sequence.demoTimers = [];
    seqPads.forEach((p) => p.classList.remove('lit'));
  }

  function startSequenceChallenge() {
    clearSequenceTimers();
    overlayInstruction.textContent = 'Tap Show Pattern when ready, then repeat the 4 glowing tiles';
    challengeSequence.classList.add('active');
    state.sequence.pattern = [];
    for (let i = 0; i < 4; i++) {
      state.sequence.pattern.push(Math.floor(Math.random() * 9));
    }
    state.sequence.userIndex = 0;
    state.sequence.playingDemo = false;
    state.sequence.hasShownDemo = false;
    sequenceStatus.textContent = 'Ready when you are';
    if (btnReplaySequence) {
      btnReplaySequence.disabled = false;
      btnReplaySequence.textContent = 'Show Pattern';
    }
  }

  function playSequenceDemo() {
    clearSequenceTimers();
    state.sequence.hasShownDemo = true;
    state.sequence.playingDemo = true;
    state.sequence.userIndex = 0;
    sequenceStatus.textContent = 'Watch the pattern...';
    if (btnReplaySequence) {
      btnReplaySequence.disabled = true;
      btnReplaySequence.textContent = 'Showing...';
    }

    state.sequence.pattern.forEach((padIdx, step) => {
      const t1 = setTimeout(() => {
        flashPad(padIdx, 420);
        if (step === state.sequence.pattern.length - 1) {
          const t2 = setTimeout(() => {
            state.sequence.playingDemo = false;
            sequenceStatus.textContent = 'Your turn! Tap 4 tiles';
            if (btnReplaySequence) {
              btnReplaySequence.disabled = false;
              btnReplaySequence.textContent = 'Replay Pattern';
            }
          }, 500);
          state.sequence.demoTimers.push(t2);
        }
      }, 320 + step * 620);
      state.sequence.demoTimers.push(t1);
    });
  }

  if (btnReplaySequence) {
    btnReplaySequence.addEventListener('click', () => {
      if (state.sequence.playingDemo || !challengeSequence.classList.contains('active')) return;
      NativeBridge.haptic(14);
      playSequenceDemo();
    });
  }

  function flashPad(idx, duration = 260) {
    const pad = seqPads[idx];
    if (!pad) return;
    pad.classList.add('lit');
    const t = setTimeout(() => pad.classList.remove('lit'), duration);
    state.sequence.demoTimers.push(t);
  }

  seqPads.forEach((pad) => {
    pad.addEventListener('click', () => {
      if (state.sequence.playingDemo || !challengeSequence.classList.contains('active')) return;
      // If user taps the grid before watching the pattern first, show the pattern instead of penalizing
      if (!state.sequence.hasShownDemo) {
        NativeBridge.haptic(14);
        playSequenceDemo();
        return;
      }

      const idx = parseInt(pad.getAttribute('data-idx'), 10);
      flashPad(idx, 240);
      NativeBridge.haptic(12);

      if (idx === state.sequence.pattern[state.sequence.userIndex]) {
        state.sequence.userIndex++;
        sequenceStatus.textContent = `${state.sequence.userIndex} / ${state.sequence.pattern.length} correct`;
        if (state.sequence.userIndex >= state.sequence.pattern.length) {
          setTimeout(unlockAlarmDismiss, 320);
        }
      } else {
        sequenceStatus.textContent = 'Missed! Watch again...';
        NativeBridge.haptic(50);
        state.sequence.playingDemo = true;
        const retryTimer = setTimeout(playSequenceDemo, 900);
        state.sequence.demoTimers.push(retryTimer);
      }
    });
  });

  // --- MISSION 3: SHAKE DEVICE (NATIVE BRIDGE + WEB DEVICEMOTION + DOCKED TAP FALLBACK) ---
  function startShakeChallenge() {
    overlayInstruction.textContent = 'Wake up your body to unlock Dismiss';
    challengeShake.classList.add('active');
    state.shake.count = 0;
    state.shake.lastX = null;
    updateShakeUI();
  }

  function registerShakeStep() {
    if (!challengeShake.classList.contains('active')) return;
    state.shake.count = Math.min(state.shake.target, state.shake.count + 1);
    shakeVisualizer.style.transform = 'scale(1.12)';
    setTimeout(() => {
      shakeVisualizer.style.transform = 'scale(1)';
    }, 90);
    NativeBridge.haptic(14);
    updateShakeUI();

    if (state.shake.count >= state.shake.target) {
      setTimeout(unlockAlarmDismiss, 250);
    }
  }

  function updateShakeUI() {
    shakeCountText.textContent = `${state.shake.count} / ${state.shake.target}`;
    const pct = (state.shake.count / state.shake.target) * 100;
    shakeProgress.style.width = `${pct.toFixed(1)}%`;
  }

  // Docked tablet tap fallback
  shakeVisualizer.addEventListener('click', () => {
    registerShakeStep();
  });

  // Native Android SensorManager callback
  window.onAuraNativeShake = () => {
    registerShakeStep();
  };

  // Standard Web DeviceMotion fallback
  window.addEventListener('devicemotion', (e) => {
    if (!challengeShake.classList.contains('active')) return;
    const acc = e.accelerationIncludingGravity;
    if (!acc || acc.x === null) return;

    const now = Date.now();
    if (now - state.shake.lastTime < 130) return;

    if (state.shake.lastX !== null) {
      const delta = Math.abs(acc.x - state.shake.lastX) +
                    Math.abs(acc.y - state.shake.lastY) +
                    Math.abs(acc.z - state.shake.lastZ);
      if (delta > 16) {
        state.shake.lastTime = now;
        registerShakeStep();
      }
    }

    state.shake.lastX = acc.x;
    state.shake.lastY = acc.y;
    state.shake.lastZ = acc.z;
  });

  // --- GENERATIVE DUAL-CANVAS VISUALIZERS ---
  const particles = {
    dust: Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1 + Math.random() * 2.4,
      vx: (Math.random() - 0.5) * 0.0004,
      vy: (Math.random() - 0.5) * 0.0004
    })),
    rain: Array.from({ length: 55 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 12 + Math.random() * 18,
      speed: 0.012 + Math.random() * 0.016
    })),
    wind: Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 45 + Math.random() * 80,
      speed: 0.004 + Math.random() * 0.006,
      phase: Math.random() * Math.PI * 2
    })),
    ripples: Array.from({ length: 5 }, (_, i) => ({
      x: 0.2 + Math.random() * 0.6,
      y: 0.25 + Math.random() * 0.5,
      progress: i / 5
    }))
  };

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bgCanvas.width = Math.floor(window.innerWidth * dpr);
    bgCanvas.height = Math.floor(window.innerHeight * dpr);
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rect = radialTrack.getBoundingClientRect();
    if (rect.width > 0) {
      mixerCanvas.width = Math.floor(rect.width * dpr);
      mixerCanvas.height = Math.floor(rect.height * dpr);
      mixerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      positionOrbDOM();
    }
  }

  window.addEventListener('resize', resizeCanvases);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvases, 120));

  function renderFrame(ts) {
    requestAnimationFrame(renderFrame);

    // Save battery & OLED pixels when in pure-black Nightstand mode
    if (state.nightstandActive) return;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const weights = window.AudioEngine ? window.AudioEngine.weights : [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];
    const themeMode = state.prefs.theme || 'dark';
    const isLight = themeMode === 'light';
    const isDim = themeMode === 'dim';
    const energyScale = (state.audioPlaying ? 1.0 : 0.35) * (isDim ? 0.38 : 1.0);

    // Compute blended RGB color
    let rMix = 0, gMix = 0, bMix = 0, wSum = 0;
    for (let i = 0; i < 6; i++) {
      const w = weights[i] || 0;
      const col = (isLight && i === 0) ? { r: 99, g: 102, b: 241 } : SOUND_COLORS[i];
      rMix += col.r * w;
      gMix += col.g * w;
      bMix += col.b * w;
      wSum += w;
    }
    if (wSum > 0) {
      rMix = Math.round(rMix / wSum);
      gMix = Math.round(gMix / wSum);
      bMix = Math.round(bMix / wSum);
    } else {
      rMix = 148; gMix = 163; bMix = 184;
    }
    if (isDim) {
      // Shift blue channel down in OLED Dim mode to keep night vision preserved
      rMix = Math.min(255, Math.round(rMix * 0.9 + 40));
      gMix = Math.round(gMix * 0.55);
      bMix = Math.round(bMix * 0.18);
    }

    // Update Orb dynamic glow color
    handle.style.boxShadow = isLight
      ? `0 0 ${state.audioPlaying ? 22 : 12}px rgba(${rMix}, ${gMix}, ${bMix}, 0.55), 0 4px 12px rgba(15,23,42,0.22)`
      : `0 0 ${state.audioPlaying ? 28 : 16}px rgba(${rMix}, ${gMix}, ${bMix}, ${isDim ? 0.45 : 0.9}), 0 6px 16px rgba(0,0,0,0.6)`;

    // 1. Background Generative Canvas
    bgCtx.clearRect(0, 0, W, H);

    const ambGrad = bgCtx.createRadialGradient(W * 0.5, H * 0.38, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    ambGrad.addColorStop(0, `rgba(${rMix}, ${gMix}, ${bMix}, ${(isLight ? 0.16 : 0.14) * energyScale})`);
    ambGrad.addColorStop(1, isLight ? 'rgba(238, 242, 249, 0)' : 'rgba(7, 9, 14, 0)');
    bgCtx.fillStyle = ambGrad;
    bgCtx.fillRect(0, 0, W, H);

    // Noise Star-Mist (White + Pink + Brown)
    const noiseW = Math.min(1, ((weights[0] || 0) + (weights[1] || 0) + (weights[2] || 0)) * 0.7) * energyScale;
    if (noiseW > 0.02) {
      bgCtx.fillStyle = `rgba(${rMix}, ${gMix}, ${bMix}, ${0.38 * noiseW})`;
      particles.dust.forEach((p) => {
        p.x = (p.x + p.vx + 1) % 1;
        p.y = (p.y + p.vy + 1) % 1;
        bgCtx.beginPath();
        bgCtx.arc(p.x * W, p.y * H, p.r, 0, Math.PI * 2);
        bgCtx.fill();
      });
    }

    // Rainfall Streaks
    const rainW = Math.min(1, weights[3] || 0) * energyScale;
    if (rainW > 0.03) {
      bgCtx.strokeStyle = `rgba(34, 211, 238, ${0.42 * rainW})`;
      bgCtx.lineWidth = 1.3;
      particles.rain.forEach((drop) => {
        drop.y += drop.speed;
        drop.x += drop.speed * 0.12;
        if (drop.y > 1) {
          drop.y = -0.05;
          drop.x = Math.random();
        }
        const x = (drop.x % 1) * W;
        const y = drop.y * H;
        bgCtx.beginPath();
        bgCtx.moveTo(x, y);
        bgCtx.lineTo(x + 3, y + drop.len);
        bgCtx.stroke();
      });
    }

    // Wind Ribbons
    const windW = Math.min(1, weights[4] || 0) * energyScale;
    if (windW > 0.03) {
      bgCtx.strokeStyle = `rgba(16, 185, 129, ${0.32 * windW})`;
      bgCtx.lineWidth = 1.6;
      particles.wind.forEach((ribbon) => {
        ribbon.x += ribbon.speed;
        if (ribbon.x > 1.15) {
          ribbon.x = -0.15;
          ribbon.y = Math.random();
        }
        const x = ribbon.x * W;
        const y = ribbon.y * H + Math.sin(ts * 0.0015 + ribbon.phase) * 18;
        bgCtx.beginPath();
        bgCtx.moveTo(x, y);
        bgCtx.quadraticCurveTo(x + ribbon.len * 0.5, y - 10, x + ribbon.len, y);
        bgCtx.stroke();
      });
    }

    // Ocean Swell Ripples
    const oceanW = Math.min(1, weights[5] || 0) * energyScale;
    if (oceanW > 0.03) {
      particles.ripples.forEach((rip) => {
        rip.progress += 0.0022;
        if (rip.progress >= 1) {
          rip.progress = 0;
          rip.x = 0.18 + Math.random() * 0.64;
          rip.y = 0.2 + Math.random() * 0.6;
        }
        const alpha = (1 - rip.progress) * 0.32 * oceanW;
        bgCtx.strokeStyle = `rgba(59, 130, 246, ${alpha})`;
        bgCtx.lineWidth = 2;
        bgCtx.beginPath();
        bgCtx.arc(rip.x * W, rip.y * H, rip.progress * Math.min(W, H) * 0.28, 0, Math.PI * 2);
        bgCtx.stroke();
      });
    }

    // 2. Radial Mixer Wheel Canvas
    const rect = radialTrack.getBoundingClientRect();
    const D = rect.width;
    if (D <= 0) return;

    mixerCtx.clearRect(0, 0, D, D);
    const R = D / 2;
    const usableR = R - 26;
    const ox = R + state.orbX * usableR;
    const oy = R + state.orbY * usableR;

    // Subtle concentric guide rings
    mixerCtx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.05)';
    mixerCtx.lineWidth = 1;
    [0.35, 0.68].forEach((ringFrac) => {
      mixerCtx.beginPath();
      mixerCtx.arc(R, R, R * ringFrac, 0, Math.PI * 2);
      mixerCtx.stroke();
    });

    // Draw glowing energy tethers from active perimeter nodes to the Orb
    const angles = [-Math.PI / 2, -Math.PI / 6, Math.PI / 6, Math.PI / 2, (5 * Math.PI) / 6, (-5 * Math.PI) / 6];
    for (let i = 0; i < 6; i++) {
      const w = weights[i] || 0;
      if (w < 0.06) continue;
      const nx = R + Math.cos(angles[i]) * (R - 8);
      const ny = R + Math.sin(angles[i]) * (R - 8);
      const col = SOUND_COLORS[i];

      const grad = mixerCtx.createLinearGradient(nx, ny, ox, oy);
      grad.addColorStop(0, `rgba(${col.r}, ${col.g}, ${col.b}, ${Math.min(0.75, w * 0.8)})`);
      grad.addColorStop(1, `rgba(${col.r}, ${col.g}, ${col.b}, 0.08)`);

      mixerCtx.strokeStyle = grad;
      mixerCtx.lineWidth = 1.5 + w * 4.5;
      mixerCtx.beginPath();
      mixerCtx.moveTo(nx, ny);
      mixerCtx.lineTo(ox, oy);
      mixerCtx.stroke();
    }

    // Soft aura bloom under Orb
    const pulse = 1 + Math.sin(ts * 0.0035) * (state.audioPlaying ? 0.12 : 0.04);
    const orbBloom = mixerCtx.createRadialGradient(ox, oy, 4, ox, oy, 56 * pulse);
    orbBloom.addColorStop(0, `rgba(${rMix}, ${gMix}, ${bMix}, ${state.audioPlaying ? 0.45 : 0.22})`);
    orbBloom.addColorStop(1, `rgba(${rMix}, ${gMix}, ${bMix}, 0)`);
    mixerCtx.fillStyle = orbBloom;
    mixerCtx.beginPath();
    mixerCtx.arc(ox, oy, 58 * pulse, 0, Math.PI * 2);
    mixerCtx.fill();
  }

  // Keyboard shortcuts for desktop & tablet keyboard docks
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (addAlarmSheet.classList.contains('active') || alarmOverlay.classList.contains('active')) return;

    if (e.code === 'Space') {
      e.preventDefault();
      toggleAudioPlay();
    } else if (e.key === 'n' || e.key === 'N') {
      setNightstandMode(!state.nightstandActive);
    }
  });

  // --- IOS SAFARI INSTALL BANNER & FIRST-GESTURE AUDIO UNLOCKER ---
  function initIOSHelpers() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = Boolean(
      window.navigator.standalone ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    );

    if (isIOS && !isStandalone && !NativeBridge.isAndroidApp() && iosInstallBanner) {
      let dismissed = false;
      try {
        dismissed = localStorage.getItem('aura_ios_banner_dismissed') === '1';
      } catch (_) {}
      if (!dismissed) {
        iosInstallBanner.style.display = 'flex';
      }
    }

    if (btnDismissIosBanner && iosInstallBanner) {
      btnDismissIosBanner.addEventListener('click', () => {
        iosInstallBanner.style.display = 'none';
        try {
          localStorage.setItem('aura_ios_banner_dismissed', '1');
        } catch (_) {}
      });
    }

    // Unlock Web Audio & iOS playback session on first touch anywhere (even if user only sets an alarm!)
    const unlockOnce = () => {
      if (window.AudioEngine) {
        window.AudioEngine.unlockOnUserGesture().then(() => {
          window.AudioEngine.setSleepbudsMode(Boolean(state.prefs.sleepbudsMode));
          syncNativeKeepAlive();
        });
      }
      window.removeEventListener('pointerdown', unlockOnce, true);
      window.removeEventListener('touchstart', unlockOnce, true);
      window.removeEventListener('keydown', unlockOnce, true);
    };
    window.addEventListener('pointerdown', unlockOnce, true);
    window.addEventListener('touchstart', unlockOnce, true);
    window.addEventListener('keydown', unlockOnce, true);

    // Recover immediately if iOS resumes from lock screen or background interruption
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (window.AudioEngine && window.AudioEngine.gestureUnlocked) {
          window.AudioEngine.unlockOnUserGesture();
        }
        updateClockAndNextAlarm();
      }
    });
  }

  // --- BOOTSTRAP ---
  initTimePickerOptions();
  loadPrefs();
  loadMixState();
  loadPresets();
  CustomAudioStore.refreshList().then(() => loadAlarms());
  applySlidersToEngine();

  initRadialPointerEvents();
  initRotaryDials();
  initIOSHelpers();

  resizeCanvases();
  syncEngineMix();
  updateClockAndNextAlarm();
  setInterval(updateClockAndNextAlarm, 1000);
  requestAnimationFrame(renderFrame);
});
