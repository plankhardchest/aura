// audio.js - AURA Procedural Audio Engine (v4 - Tablet & Native Android Edition)

class AuraAudioEngine {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.playing = false;

    this.soundOrder = ['white', 'pink', 'brown', 'rain', 'wind', 'ocean'];
    this.nodeAngles = [
      -Math.PI / 2,       // 0: White  (Top)
      -Math.PI / 6,       // 1: Pink   (Top-Right)
      Math.PI / 6,        // 2: Brown  (Bottom-Right)
      Math.PI / 2,        // 3: Rain   (Bottom)
      (5 * Math.PI) / 6,  // 4: Wind   (Bottom-Left)
      (-5 * Math.PI) / 6  // 5: Ocean  (Top-Left)
    ];

    this.buffers = {};
    this.sources = {};
    this.gains = {};
    this.nodes = {};

    this.masterGainNode = null;
    this.sleepFadeNode = null;
    this.alarmGainNode = null;
    this.compressor = null;
    this.bassFilter = null;
    this.trebleFilter = null;

    this.masterVolume = 0.75;

    // Psychoacoustically balanced base multipliers
    this.baseVolumes = {
      white: 0.042,  // Silky high-frequency air without harshness
      pink: 0.082,   // Balanced -3dB/oct warmth
      brown: 1.28,   // Deep, full-bodied low rumble
      rain: 0.68,    // Dual-layer stereo rain canopy + randomized shower patters
      wind: 0.62,    // Randomized dual-stream stereo gusts & foliage air
      ocean: 1.34    // Asymmetric randomized waves + receding shore foam
    };

    // Orb-derived weights (0..1)
    this.orbWeights = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];

    // Individual Rotary Dial layer boosts (0..1) for blending opposite sounds (e.g. Ocean + Brown)
    this.dialBoosts = {
      white: 0,
      pink: 0,
      brown: 0,
      rain: 0,
      wind: 0,
      ocean: 0
    };

    // Per-channel mute states
    this.muted = {
      white: false,
      pink: false,
      brown: false,
      rain: false,
      wind: false,
      ocean: false
    };

    // Effective final weights (0..1+) exposed for UI & generative canvas
    this.weights = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];

    // Normalized orb position
    this.orbX = 0;
    this.orbY = 0;

    // Atmosphere & per-sound character parameters
    this.customParams = {
      whiteSoftness: 0.75,
      pinkWarmth: 0.75,
      brownRumble: 0.75,
      rainIntensity: 0.75,
      windGustiness: 0.75,
      oceanSpeed: 0.65
    };

    // Alarm sequencer state
    this.alarmActive = false;
    this.alarmTimer = null;
    this.alarmRampInterval = null;
    this.alarmChimeType = 'chime';
    this.customBufferSource = null;
    this.customFallbackAudio = null;
    this.previewStopTimer = null;

    // Organic non-repeating nature modulation timers
    this.oceanWaveTimer = null;
    this.windGustTimer = null;
    this.rainSwellTimer = null;

    // iOS Safari / Home Screen PWA background survival & Ozlo / In-Ear comfort filter
    this.earbudFilter = null;
    this.sleepbudsMode = false;
    this.keepAliveAudio = null;
    this.keepAliveBlobUrl = null;
    this.armedAlarmKeepAlive = false;
    this.gestureUnlocked = false;
  }

  // Switch iOS Safari / PWA from 'ambient' (muted by iPhone Silent switch) to 'playback' (ignores Silent switch & plays locked)
  configureIOSAudioSession() {
    try {
      if (typeof navigator !== 'undefined' && 'audioSession' in navigator && navigator.audioSession) {
        if (navigator.audioSession.type !== 'playback') {
          navigator.audioSession.type = 'playback';
        }
      }
    } catch (_) {}
  }

  // Build tiny 1.5s 8kHz 16-bit WAV with -84 dBFS micro-dither so iOS never suspends locked PWA when an alarm is armed
  ensureKeepAliveElement() {
    if (this.keepAliveAudio || typeof window === 'undefined' || typeof window.AuraNative !== 'undefined') {
      return this.keepAliveAudio;
    }
    try {
      const sampleRate = 8000;
      const numSamples = 12000; // 1.5 seconds
      const dataBytes = numSamples * 2;
      const buf = new ArrayBuffer(44 + dataBytes);
      const view = new DataView(buf);
      const writeStr = (offset, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataBytes, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, 1, true); // Mono
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataBytes, true);
      for (let i = 0; i < numSamples; i++) {
        // +/-2 LSB (-84 dBFS): completely inaudible in earbuds, non-zero so iOS never kills the playback session
        view.setInt16(44 + i * 2, (i & 1) ? 2 : -2, true);
      }

      const blob = new Blob([buf], { type: 'audio/wav' });
      this.keepAliveBlobUrl = URL.createObjectURL(blob);
      const el = document.createElement('audio');
      el.src = this.keepAliveBlobUrl;
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.05;
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      this.keepAliveAudio = el;
    } catch (_) {}
    return this.keepAliveAudio;
  }

  syncKeepAliveStream() {
    if (typeof window !== 'undefined' && typeof window.AuraNative !== 'undefined') return;
    const shouldHold = Boolean(this.playing || this.alarmActive || this.armedAlarmKeepAlive);
    const el = this.ensureKeepAliveElement();
    if (!el) return;

    if (shouldHold) {
      this.configureIOSAudioSession();
      if (el.paused) {
        el.play().catch(() => {});
      }
    } else if (!el.paused) {
      try {
        el.pause();
      } catch (_) {}
    }
  }

  setArmedAlarmKeepAlive(shouldKeepAlive) {
    this.armedAlarmKeepAlive = Boolean(shouldKeepAlive);
    if (this.gestureUnlocked) {
      this.syncKeepAliveStream();
    }
  }

  async unlockOnUserGesture() {
    this.gestureUnlocked = true;
    this.configureIOSAudioSession();
    try {
      if (!this.initialized) {
        await this.init();
      } else if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        await this.ctx.resume();
      }
    } catch (_) {}
    this.syncKeepAliveStream();
  }

  async init() {
    this.configureIOSAudioSession();
    if (this.initialized) {
      if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        await this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'playback' });

    // Auto-recover from iOS interruption states (incoming notifications / Siri / route changes)
    this.ctx.addEventListener('statechange', () => {
      if (!this.ctx) return;
      const st = this.ctx.state;
      if ((st === 'suspended' || st === 'interrupted') && (this.playing || this.alarmActive || this.armedAlarmKeepAlive)) {
        this.ctx.resume().catch(() => {});
      }
    });

    // Master dynamics compressor prevents clipping when multiple dials are boosted
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-10, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.01, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.25, this.ctx.currentTime);
    this.compressor.connect(this.ctx.destination);

    // Master ambient bus: EQ -> Sleep Fade -> Master Volume -> Compressor
    this.bassFilter = this.ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 135;
    this.bassFilter.gain.value = 0;

    this.trebleFilter = this.ctx.createBiquadFilter();
    this.trebleFilter.type = 'highshelf';
    this.trebleFilter.frequency.value = 3400;
    this.trebleFilter.gain.value = 0;

    // Ozlo Sleepbuds / In-Ear comfort roll-off filter (>5.8 kHz canal hiss softener when enabled)
    this.earbudFilter = this.ctx.createBiquadFilter();
    this.earbudFilter.type = 'lowpass';
    this.earbudFilter.frequency.value = this.sleepbudsMode ? 5800 : 18500;
    this.earbudFilter.Q.value = 0.55;

    this.sleepFadeNode = this.ctx.createGain();
    this.sleepFadeNode.gain.value = 1.0;

    this.masterGainNode = this.ctx.createGain();
    this.masterGainNode.gain.value = 0.0; // Ramps up smoothly on start()

    this.bassFilter.connect(this.trebleFilter);
    this.trebleFilter.connect(this.earbudFilter);
    this.earbudFilter.connect(this.sleepFadeNode);
    this.sleepFadeNode.connect(this.masterGainNode);
    this.masterGainNode.connect(this.compressor);

    // Alarm bus bypasses ambient master volume & sleep fade so alarms always ring clearly
    this.alarmGainNode = this.ctx.createGain();
    this.alarmGainNode.gain.value = 0.0;
    this.alarmGainNode.connect(this.compressor);

    // Generate seamless crossfaded procedural buffers
    this.generateBuffers();
    this.buildSoundGraph();

    this.initialized = true;
    this.recomputeWeights();
  }

  // Equal-power loop seam crossfade to eliminate any boundary click
  makeSeamlessStereoBuffer(durationSec, generatorFn) {
    const sr = this.ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const fadeLen = Math.floor(sr * 0.18);
    const totalGen = length + fadeLen;

    const rawL = new Float32Array(totalGen);
    const rawR = new Float32Array(totalGen);
    generatorFn(rawL, rawR, totalGen, sr);

    const buffer = this.ctx.createBuffer(2, length, sr);
    const outL = buffer.getChannelData(0);
    const outR = buffer.getChannelData(1);

    for (let i = 0; i < length; i++) {
      outL[i] = rawL[i];
      outR[i] = rawR[i];
    }

    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      outL[i] = outL[i] * fadeIn + rawL[length + i] * fadeOut;
      outR[i] = outR[i] * fadeIn + rawR[length + i] * fadeOut;
    }

    return buffer;
  }

  generateBuffers() {
    // 1. White Noise (stereo decorrelated)
    this.buffers.white = this.makeSeamlessStereoBuffer(6.0, (L, R, N) => {
      for (let i = 0; i < N; i++) {
        L[i] = Math.random() * 2 - 1;
        R[i] = Math.random() * 2 - 1;
      }
    });

    // 2. Pink Noise (Paul Kellet 7-state filter, stereo decorrelated)
    this.buffers.pink = this.makeSeamlessStereoBuffer(7.0, (L, R, N) => {
      const fillPink = (arr) => {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < N; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          arr[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
      };
      fillPink(L);
      fillPink(R);
    });

    // 3. Brown Noise (leaky integrator with DC blocker for deep, warm rumble)
    this.buffers.brown = this.makeSeamlessStereoBuffer(8.0, (L, R, N) => {
      const fillBrown = (arr) => {
        let last = 0;
        for (let i = 0; i < N; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.022 * w) / 1.022;
          arr[i] = last * 3.4;
        }
      };
      fillBrown(L);
      fillBrown(R);
    });

    // 4a. Stereo Rain Canopy (11.3s seamless diffuse rain bed + fine mid-field droplets)
    this.buffers.rainCanopy = this.makeSeamlessStereoBuffer(11.3, (L, R, N, sr) => {
      let b0L = 0, b1L = 0, b2L = 0, b0R = 0, b1R = 0, b2R = 0;
      for (let i = 0; i < N; i++) {
        const wL = Math.random() * 2 - 1;
        const wR = Math.random() * 2 - 1;
        b0L = 0.996 * b0L + wL * 0.038;
        b1L = 0.978 * b1L + wL * 0.088;
        b2L = 0.845 * b2L + wL * 0.21;
        b0R = 0.996 * b0R + wR * 0.038;
        b1R = 0.978 * b1R + wR * 0.088;
        b2R = 0.845 * b2R + wR * 0.21;
        L[i] = (b0L + b1L + b2L + wL * 0.14) * 0.20;
        R[i] = (b0R + b1R + b2R + wR * 0.14) * 0.20;
      }

      // Fine distant & mid-field soft patter (~1,750 micro-droplets)
      const fineDrops = 1750;
      for (let d = 0; d < fineDrops; d++) {
        const start = Math.floor(Math.random() * (N - 800));
        const dur = Math.floor(sr * (0.002 + Math.random() * 0.006));
        const pan = Math.random();
        const amp = 0.035 + Math.random() * 0.11;
        const f0 = 1100 + Math.random() * 2600;
        const gL = Math.cos(pan * Math.PI * 0.5) * amp;
        const gR = Math.sin(pan * Math.PI * 0.5) * amp;

        for (let k = 0; k < dur && start + k < N; k++) {
          const env = Math.sin((Math.PI * Math.min(k, sr * 0.0008)) / (sr * 0.0016)) * Math.exp((-4.8 * k) / dur);
          const splash = (Math.random() * 2 - 1) * 0.72 + Math.sin((2 * Math.PI * f0 * k) / sr) * 0.28;
          L[start + k] += splash * env * gL;
          R[start + k] += splash * env * gR;
        }
      }
    });

    // 4b. Textured Close Raindrops (14.7s coprime loop so combined 11.3s + 14.7s pattern won't repeat for ~166s)
    this.buffers.rainDrops = this.makeSeamlessStereoBuffer(14.7, (L, R, N, sr) => {
      // Natural irregular clusters of water impacts with subtle upward bubble-chirp + damp splash
      const dropCount = 1350;
      for (let d = 0; d < dropCount; d++) {
        const start = Math.floor(Math.random() * (N - 1200));
        const isBubbleDrop = Math.random() < 0.38;
        const dur = Math.floor(sr * (isBubbleDrop ? (0.004 + Math.random() * 0.011) : (0.0025 + Math.random() * 0.008)));
        const pan = 0.08 + Math.random() * 0.84;
        const amp = (0.05 + Math.pow(Math.random(), 1.6) * 0.24);
        const baseFreq = isBubbleDrop ? (750 + Math.random() * 1950) : (1400 + Math.random() * 3200);
        const gainL = Math.cos(pan * Math.PI * 0.5) * amp;
        const gainR = Math.sin(pan * Math.PI * 0.5) * amp;
        let phase = 0;

        for (let k = 0; k < dur && start + k < N; k++) {
          const prog = k / dur;
          const attack = Math.min(1, k / Math.max(1, sr * 0.0006));
          const env = attack * Math.exp(-5.2 * prog);
          // Subtle upward Minnaert water-bubble pitch chirp on droplet impact
          const instFreq = isBubbleDrop ? baseFreq * (1 + 0.34 * prog) : baseFreq;
          phase += (2 * Math.PI * instFreq) / sr;
          const toneMix = isBubbleDrop ? 0.44 : 0.22;
          const burst = (Math.sin(phase) * toneMix + (Math.random() * 2 - 1) * (1 - toneMix)) * env;
          L[start + k] += burst * gainL;
          R[start + k] += burst * gainR;
        }
      }
    });
  }

  buildSoundGraph() {
    const now = this.ctx.currentTime;

    // Create channel gain nodes connected to master EQ input
    this.soundOrder.forEach((sound) => {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.connect(this.bassFilter);
      this.gains[sound] = g;
    });

    // 1. White Noise -> Dynamic silk lowpass (controlled by whiteSoftness)
    const whiteSrc = this.ctx.createBufferSource();
    whiteSrc.buffer = this.buffers.white;
    whiteSrc.loop = true;
    const whiteLP = this.ctx.createBiquadFilter();
    whiteLP.type = 'lowpass';
    whiteLP.frequency.value = 10500;
    whiteSrc.connect(whiteLP);
    whiteLP.connect(this.gains.white);
    whiteSrc.start(0);
    this.sources.white = whiteSrc;
    this.nodes.whiteLP = whiteLP;

    // 2. Pink Noise -> Warm high-shelf tilt filter (controlled by pinkWarmth)
    const pinkSrc = this.ctx.createBufferSource();
    pinkSrc.buffer = this.buffers.pink;
    pinkSrc.loop = true;
    const pinkTone = this.ctx.createBiquadFilter();
    pinkTone.type = 'highshelf';
    pinkTone.frequency.value = 1800;
    pinkTone.gain.value = 0;
    pinkSrc.connect(pinkTone);
    pinkTone.connect(this.gains.pink);
    pinkSrc.start(0);
    this.sources.pink = pinkSrc;
    this.nodes.pinkTone = pinkTone;

    // 3. Brown Noise -> Warm low-shelf body boost at 95Hz (controlled by brownRumble)
    const brownSrc = this.ctx.createBufferSource();
    brownSrc.buffer = this.buffers.brown;
    brownSrc.loop = true;
    const brownBody = this.ctx.createBiquadFilter();
    brownBody.type = 'lowshelf';
    brownBody.frequency.value = 95;
    brownBody.gain.value = 3.5;
    brownSrc.connect(brownBody);
    brownBody.connect(this.gains.brown);
    brownSrc.start(0);
    this.sources.brown = brownSrc;
    this.nodes.brownBody = brownBody;

    // 4. Rain -> Coprime dual-layer stereo canopy + close droplets with randomized shower swells
    const rainCanopySrc = this.ctx.createBufferSource();
    rainCanopySrc.buffer = this.buffers.rainCanopy;
    rainCanopySrc.loop = true;

    const rainDropsSrc = this.ctx.createBufferSource();
    rainDropsSrc.buffer = this.buffers.rainDrops;
    rainDropsSrc.loop = true;
    rainDropsSrc.playbackRate.value = 1.0;

    const rainCanopyGain = this.ctx.createGain();
    rainCanopyGain.gain.value = 0.82;

    const rainDropsGain = this.ctx.createGain();
    rainDropsGain.gain.value = 0.72;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 4200;
    rainFilter.Q.value = 0.45;

    rainCanopySrc.connect(rainCanopyGain);
    rainDropsSrc.connect(rainDropsGain);
    rainCanopyGain.connect(rainFilter);
    rainDropsGain.connect(rainFilter);
    rainFilter.connect(this.gains.rain);

    rainCanopySrc.start(0);
    rainDropsSrc.start(0, 2.3);
    this.sources.rain = rainCanopySrc;
    this.nodes.rainFilter = rainFilter;
    this.nodes.rainCanopyGain = rainCanopyGain;
    this.nodes.rainDropsGain = rainDropsGain;
    this.nodes.rainDropsSrc = rainDropsSrc;

    // 5. Wind -> Open-air base + dual independent stereo resonant gust streams + foliage shimmer
    const windBaseSrc = this.ctx.createBufferSource();
    windBaseSrc.buffer = this.buffers.pink;
    windBaseSrc.loop = true;

    const windGustLSrc = this.ctx.createBufferSource();
    windGustLSrc.buffer = this.buffers.pink;
    windGustLSrc.loop = true;

    const windGustRSrc = this.ctx.createBufferSource();
    windGustRSrc.buffer = this.buffers.white;
    windGustRSrc.loop = true;

    // Steady soft outdoor air bed
    const windBaseBP = this.ctx.createBiquadFilter();
    windBaseBP.type = 'bandpass';
    windBaseBP.frequency.value = 230;
    windBaseBP.Q.value = 0.65;
    const windBaseGain = this.ctx.createGain();
    windBaseGain.gain.value = 0.34;

    // Left-drifting warm canyon/tree gust stream
    const windBPL = this.ctx.createBiquadFilter();
    windBPL.type = 'bandpass';
    windBPL.frequency.value = 340;
    windBPL.Q.value = 1.75;
    const windGainL = this.ctx.createGain();
    windGainL.gain.value = 0.48;
    const windPanL = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (windPanL) windPanL.pan.value = -0.42;

    // Right-drifting higher air & leaf rustle gust stream
    const windBPR = this.ctx.createBiquadFilter();
    windBPR.type = 'bandpass';
    windBPR.frequency.value = 560;
    windBPR.Q.value = 1.95;
    const windHighLP = this.ctx.createBiquadFilter();
    windHighLP.type = 'lowpass';
    windHighLP.frequency.value = 1900;
    const windGainR = this.ctx.createGain();
    windGainR.gain.value = 0.24;
    const windPanR = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (windPanR) windPanR.pan.value = 0.42;

    windBaseSrc.connect(windBaseBP);
    windBaseBP.connect(windBaseGain);
    windBaseGain.connect(this.gains.wind);

    windGustLSrc.connect(windBPL);
    windBPL.connect(windGainL);
    if (windPanL) {
      windGainL.connect(windPanL);
      windPanL.connect(this.gains.wind);
    } else {
      windGainL.connect(this.gains.wind);
    }

    windGustRSrc.connect(windBPR);
    windBPR.connect(windHighLP);
    windHighLP.connect(windGainR);
    if (windPanR) {
      windGainR.connect(windPanR);
      windPanR.connect(this.gains.wind);
    } else {
      windGainR.connect(this.gains.wind);
    }

    windBaseSrc.start(0);
    windGustLSrc.start(0, 1.9);
    windGustRSrc.start(0, 3.1);

    this.sources.wind = windBaseSrc;
    this.nodes.windBPL = windBPL;
    this.nodes.windBPR = windBPR;
    this.nodes.windGainL = windGainL;
    this.nodes.windGainR = windGainR;
    this.nodes.windPanL = windPanL;
    this.nodes.windPanR = windPanR;

    // 6. Ocean Waves -> Horizon surf bed + asymmetric randomized breaking swells + trailing shore foam wash
    const oceanBedSrc = this.ctx.createBufferSource();
    oceanBedSrc.buffer = this.buffers.brown;
    oceanBedSrc.loop = true;

    const oceanSwellSrc = this.ctx.createBufferSource();
    oceanSwellSrc.buffer = this.buffers.brown;
    oceanSwellSrc.loop = true;

    const oceanCrestSrc = this.ctx.createBufferSource();
    oceanCrestSrc.buffer = this.buffers.pink;
    oceanCrestSrc.loop = true;

    const oceanFoamSrc = this.ctx.createBufferSource();
    oceanFoamSrc.buffer = this.buffers.white;
    oceanFoamSrc.loop = true;

    // Layer A: Distant deep horizon rumble (never drops to dead silence between waves)
    const oceanBedLP = this.ctx.createBiquadFilter();
    oceanBedLP.type = 'lowpass';
    oceanBedLP.frequency.value = 185;
    const oceanBedGain = this.ctx.createGain();
    oceanBedGain.gain.value = 0.28;
    oceanBedSrc.connect(oceanBedLP);
    oceanBedLP.connect(oceanBedGain);
    oceanBedGain.connect(this.gains.ocean);

    // Layer B: Asymmetric rolling wave body + breaking crest sweep
    const oceanBodyGain = this.ctx.createGain();
    oceanBodyGain.gain.value = 0.72;
    const oceanCrestMix = this.ctx.createGain();
    oceanCrestMix.gain.value = 0.24;

    const oceanWaveFilter = this.ctx.createBiquadFilter();
    oceanWaveFilter.type = 'lowpass';
    oceanWaveFilter.frequency.value = 340;
    oceanWaveFilter.Q.value = 0.65;

    const oceanWaveVCA = this.ctx.createGain();
    oceanWaveVCA.gain.value = 0.42;

    const oceanWavePan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    oceanSwellSrc.connect(oceanBodyGain);
    oceanCrestSrc.connect(oceanCrestMix);
    oceanBodyGain.connect(oceanWaveFilter);
    oceanCrestMix.connect(oceanWaveFilter);
    oceanWaveFilter.connect(oceanWaveVCA);
    if (oceanWavePan) {
      oceanWaveVCA.connect(oceanWavePan);
      oceanWavePan.connect(this.gains.ocean);
    } else {
      oceanWaveVCA.connect(this.gains.ocean);
    }

    // Layer C: Effervescent fizzing shore foam & pebble drawback (blooms right after wave breaks)
    const oceanFoamBP = this.ctx.createBiquadFilter();
    oceanFoamBP.type = 'bandpass';
    oceanFoamBP.frequency.value = 1150;
    oceanFoamBP.Q.value = 0.65;
    const oceanFoamLP = this.ctx.createBiquadFilter();
    oceanFoamLP.type = 'lowpass';
    oceanFoamLP.frequency.value = 2600;
    const oceanFoamVCA = this.ctx.createGain();
    oceanFoamVCA.gain.value = 0.02;

    oceanFoamSrc.connect(oceanFoamBP);
    oceanFoamBP.connect(oceanFoamLP);
    oceanFoamLP.connect(oceanFoamVCA);
    oceanFoamVCA.connect(this.gains.ocean);

    oceanBedSrc.start(0);
    oceanSwellSrc.start(0, 2.7);
    oceanCrestSrc.start(0, 1.4);
    oceanFoamSrc.start(0, 0.9);

    this.sources.ocean = oceanBedSrc;
    this.nodes.oceanWaveFilter = oceanWaveFilter;
    this.nodes.oceanWaveVCA = oceanWaveVCA;
    this.nodes.oceanWavePan = oceanWavePan;
    this.nodes.oceanFoamVCA = oceanFoamVCA;
    this.nodes.oceanFoamLP = oceanFoamLP;
  }

  // --- RANDOMIZED NON-REPEATING NATURE MODULATION SCHEDULERS ---

  startOrganicSchedulers() {
    this.stopOrganicSchedulers();
    if (!this.initialized || !this.playing) return;
    this.scheduleNextOceanWave();
    this.scheduleNextWindGust();
    this.scheduleNextRainSwell();
  }

  stopOrganicSchedulers() {
    if (this.oceanWaveTimer) {
      clearTimeout(this.oceanWaveTimer);
      this.oceanWaveTimer = null;
    }
    if (this.windGustTimer) {
      clearTimeout(this.windGustTimer);
      this.windGustTimer = null;
    }
    if (this.rainSwellTimer) {
      clearTimeout(this.rainSwellTimer);
      this.rainSwellTimer = null;
    }
  }

  scheduleNextOceanWave() {
    if (!this.playing || !this.initialized || !this.nodes.oceanWaveVCA) return;
    const now = this.ctx.currentTime;
    const speed = Math.max(0.1, Math.min(1.5, this.customParams.oceanSpeed ?? 0.65));

    // Randomized wave period (occasional close wave sets + longer calm ocean lulls)
    const meanPeriod = Math.max(3.6, 11.4 - speed * 5.0);
    const jitter = 0.68 + Math.random() * 0.68; // 0.68x .. 1.36x natural variation
    const totalDur = meanPeriod * jitter;

    // Randomized wave height/intensity (gentle lap vs. full rolling breaker)
    const waveSize = 0.42 + Math.pow(Math.random(), 0.85) * 0.58; // 0.42 .. 1.0
    const swellBuild = totalDur * (0.24 + Math.random() * 0.10);  // Brisk swell buildup (~24-34%)
    const foamLag = 0.25 + Math.random() * 0.35;                  // Foam wash peaks just after crest
    const recedeTau = Math.max(0.75, (totalDur - swellBuild) * 0.32);

    const vca = this.nodes.oceanWaveVCA.gain;
    const filt = this.nodes.oceanWaveFilter.frequency;
    const foam = this.nodes.oceanFoamVCA.gain;
    const foamLP = this.nodes.oceanFoamLP.frequency;

    const peakGain = 0.46 + waveSize * 0.58;
    const troughGain = 0.14 + Math.random() * 0.08;
    const crestCutoff = 540 + waveSize * 1150; // Larger waves break brighter; gentle swells stay warm
    const troughCutoff = 165 + Math.random() * 65;

    vca.cancelScheduledValues(now);
    vca.setValueAtTime(vca.value, now);
    vca.linearRampToValueAtTime(peakGain, now + swellBuild);
    vca.setTargetAtTime(troughGain, now + swellBuild + 0.08, recedeTau);

    filt.cancelScheduledValues(now);
    filt.setValueAtTime(filt.value, now);
    filt.linearRampToValueAtTime(crestCutoff, now + swellBuild * 0.94);
    filt.setTargetAtTime(troughCutoff, now + swellBuild + 0.05, recedeTau * 0.88);

    // Effervescent whitewater wash blooms as the wave breaks and hisses across the sand
    const foamPeak = (0.025 + Math.pow(waveSize, 1.5) * 0.095);
    foam.cancelScheduledValues(now);
    foam.setValueAtTime(foam.value, now);
    foam.linearRampToValueAtTime(foamPeak, now + swellBuild + foamLag);
    foam.setTargetAtTime(0.008, now + swellBuild + foamLag + 0.15, recedeTau * 0.95);

    foamLP.cancelScheduledValues(now);
    foamLP.setValueAtTime(foamLP.value, now);
    foamLP.linearRampToValueAtTime(1600 + waveSize * 1800, now + swellBuild + foamLag * 0.7);
    foamLP.setTargetAtTime(950, now + swellBuild + foamLag + 0.1, recedeTau * 0.85);

    // Subtle left/right shoreline angle variation per wave
    if (this.nodes.oceanWavePan) {
      const pan = this.nodes.oceanWavePan.pan;
      const targetPan = (Math.random() - 0.5) * 0.52;
      pan.cancelScheduledValues(now);
      pan.setValueAtTime(pan.value, now);
      pan.setTargetAtTime(targetPan, now, swellBuild * 0.7);
    }

    this.oceanWaveTimer = setTimeout(() => this.scheduleNextOceanWave(), Math.round(totalDur * 1000));
  }

  scheduleNextWindGust() {
    if (!this.playing || !this.initialized || !this.nodes.windBPL) return;
    const now = this.ctx.currentTime;
    const gustiness = Math.max(0.1, Math.min(1.5, this.customParams.windGustiness ?? 0.75));

    // Randomized interval between air shifts (1.6s .. 5.0s)
    const stepDur = (2.1 + Math.random() * 2.8) / (0.65 + gustiness * 0.45);
    const tau = stepDur * 0.42;

    // Independently randomized gusts and calm lulls for left & right streams
    const isLull = Math.random() < 0.26;
    const strengthL = isLull ? (0.14 + Math.random() * 0.18) : (0.28 + Math.random() * (0.42 + gustiness * 0.34));
    const strengthR = isLull ? (0.06 + Math.random() * 0.10) : (0.10 + Math.random() * (0.22 + gustiness * 0.24));

    const freqL = 210 + strengthL * (240 + gustiness * 170) + (Math.random() - 0.5) * 70;
    const freqR = 410 + strengthR * (580 + gustiness * 380) + (Math.random() - 0.5) * 110;

    this.nodes.windBPL.frequency.cancelScheduledValues(now);
    this.nodes.windBPL.frequency.setValueAtTime(this.nodes.windBPL.frequency.value, now);
    this.nodes.windBPL.frequency.setTargetAtTime(Math.max(170, Math.min(820, freqL)), now, tau);

    this.nodes.windBPR.frequency.cancelScheduledValues(now);
    this.nodes.windBPR.frequency.setValueAtTime(this.nodes.windBPR.frequency.value, now);
    this.nodes.windBPR.frequency.setTargetAtTime(Math.max(320, Math.min(1450, freqR)), now, tau * 0.9);

    this.nodes.windGainL.gain.cancelScheduledValues(now);
    this.nodes.windGainL.gain.setValueAtTime(this.nodes.windGainL.gain.value, now);
    this.nodes.windGainL.gain.setTargetAtTime(strengthL, now, tau);

    this.nodes.windGainR.gain.cancelScheduledValues(now);
    this.nodes.windGainR.gain.setValueAtTime(this.nodes.windGainR.gain.value, now);
    this.nodes.windGainR.gain.setTargetAtTime(strengthR, now, tau * 0.85);

    // Gentle spatial breeze drift across left/right stereo field
    if (this.nodes.windPanL && this.nodes.windPanR) {
      const drift = (Math.random() - 0.5) * 0.5;
      this.nodes.windPanL.pan.setTargetAtTime(-0.38 + drift, now, tau);
      this.nodes.windPanR.pan.setTargetAtTime(0.38 + drift, now, tau);
    }

    this.windGustTimer = setTimeout(() => this.scheduleNextWindGust(), Math.round(stepDur * 1000));
  }

  scheduleNextRainSwell() {
    if (!this.playing || !this.initialized || !this.nodes.rainFilter) return;
    const now = this.ctx.currentTime;
    const intensity = Math.max(0.1, Math.min(1.5, this.customParams.rainIntensity ?? 0.75));

    // Natural passing rain shower variations every 2.4s .. 6.2s
    const stepDur = 2.4 + Math.random() * 3.8;
    const tau = stepDur * 0.45;
    const showerWave = 0.82 + Math.random() * 0.38; // 0.82x .. 1.20x organic shower swell

    const baseCutoff = 1650 + intensity * 3650;
    const targetCutoff = Math.max(1400, Math.min(8800, baseCutoff * showerWave));
    const targetDrops = (0.32 + intensity * 0.56) * (0.78 + Math.random() * 0.44);
    const targetCanopy = 0.72 + Math.min(0.28, intensity * 0.16) * showerWave;

    this.nodes.rainFilter.frequency.cancelScheduledValues(now);
    this.nodes.rainFilter.frequency.setValueAtTime(this.nodes.rainFilter.frequency.value, now);
    this.nodes.rainFilter.frequency.setTargetAtTime(targetCutoff, now, tau);

    this.nodes.rainDropsGain.gain.cancelScheduledValues(now);
    this.nodes.rainDropsGain.gain.setValueAtTime(this.nodes.rainDropsGain.gain.value, now);
    this.nodes.rainDropsGain.gain.setTargetAtTime(targetDrops, now, tau);

    this.nodes.rainCanopyGain.gain.cancelScheduledValues(now);
    this.nodes.rainCanopyGain.gain.setValueAtTime(this.nodes.rainCanopyGain.gain.value, now);
    this.nodes.rainCanopyGain.gain.setTargetAtTime(targetCanopy, now, tau);

    // Tiny +/-3% playback rate drift on close droplets further breaks any temporal memory
    if (this.nodes.rainDropsSrc) {
      const rate = 0.97 + Math.random() * 0.06;
      this.nodes.rainDropsSrc.playbackRate.setTargetAtTime(rate, now, tau);
    }

    this.rainSwellTimer = setTimeout(() => this.scheduleNextRainSwell(), Math.round(stepDur * 1000));
  }

  async start() {
    this.gestureUnlocked = true;
    this.configureIOSAudioSession();
    if (!this.initialized) {
      await this.init();
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      await this.ctx.resume();
    }

    this.playing = true;
    this.syncKeepAliveStream();
    const now = this.ctx.currentTime;
    this.sleepFadeNode.gain.cancelScheduledValues(now);
    this.sleepFadeNode.gain.setValueAtTime(1.0, now);

    this.applyBlendGains(0.18);

    this.masterGainNode.gain.cancelScheduledValues(now);
    this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, now);
    this.masterGainNode.gain.setTargetAtTime(this.masterVolume, now, 0.25);

    this.startOrganicSchedulers();
  }

  stop() {
    if (!this.initialized) return;
    this.playing = false;
    this.stopOrganicSchedulers();
    this.syncKeepAliveStream();
    const now = this.ctx.currentTime;
    this.masterGainNode.gain.cancelScheduledValues(now);
    this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, now);
    this.masterGainNode.gain.setTargetAtTime(0.0, now, 0.15);
  }

  // Compute orb proximity weights + combine with individual Rotary Dial boosts & mutes
  setBlend(nx, ny) {
    this.orbX = nx;
    this.orbY = ny;
    this.recomputeWeights();
    if (this.playing) {
      this.applyBlendGains(0.08);
    }
  }

  setDialBoost(sound, ratio) {
    this.dialBoosts[sound] = Math.max(0, Math.min(1, ratio));
    this.recomputeWeights();
    if (this.playing) {
      this.applyBlendGains(0.08);
    }
  }

  setChannelMute(sound, isMuted) {
    this.muted[sound] = Boolean(isMuted);
    this.recomputeWeights();
    if (this.playing) {
      this.applyBlendGains(0.08);
    }
  }

  recomputeWeights() {
    const rawW = [];
    let totalW = 0;

    for (let i = 0; i < 6; i++) {
      const sound = this.soundOrder[i];
      if (this.muted[sound]) {
        rawW.push(0);
        continue;
      }
      const angle = this.nodeAngles[i];
      const nodeX = Math.cos(angle);
      const nodeY = Math.sin(angle);
      const dist = Math.hypot(this.orbX - nodeX, this.orbY - nodeY);
      let w = Math.max(0, 1.34 - dist);
      w = Math.pow(w, 2.25);
      rawW.push(w);
      totalW += w;
    }

    for (let i = 0; i < 6; i++) {
      const sound = this.soundOrder[i];
      this.orbWeights[i] = totalW > 0 ? rawW[i] / totalW : 0;

      if (this.muted[sound]) {
        this.weights[i] = 0;
      } else {
        const orbW = this.orbWeights[i];
        const boost = this.dialBoosts[sound] || 0;
        // Additive rotary layer boost lets you dial in ANY opposite sound (e.g. Ocean + Brown)
        this.weights[i] = Math.min(1.15, orbW + boost * (1 - 0.55 * orbW));
      }
    }
  }

  applyBlendGains(fadeDuration = 0.08) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;

    this.soundOrder.forEach((sound, i) => {
      const targetGain = this.weights[i] * this.baseVolumes[sound];
      const gainNode = this.gains[sound];
      if (!gainNode) return;

      gainNode.gain.cancelScheduledValues(now);
      if (fadeDuration > 0) {
        gainNode.gain.setTargetAtTime(targetGain, now, fadeDuration / 3);
      } else {
        gainNode.gain.setValueAtTime(targetGain, now);
      }
    });
  }

  setMasterVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (!this.initialized) return;
    if (this.playing) {
      this.masterGainNode.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  setBassGain(dbVal) {
    if (!this.initialized) return;
    this.bassFilter.gain.setTargetAtTime(dbVal, this.ctx.currentTime, 0.08);
  }

  setTrebleGain(dbVal) {
    if (!this.initialized) return;
    this.trebleFilter.gain.setTargetAtTime(dbVal, this.ctx.currentTime, 0.08);
  }

  setSleepbudsMode(enabled) {
    this.sleepbudsMode = Boolean(enabled);
    if (!this.initialized || !this.earbudFilter) return;
    const targetCutoff = this.sleepbudsMode ? 5800 : 18500;
    this.earbudFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.12);
  }

  fadeAmbient(targetVolume, durationSeconds) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    this.sleepFadeNode.gain.cancelScheduledValues(now);
    this.sleepFadeNode.gain.setValueAtTime(this.sleepFadeNode.gain.value, now);
    this.sleepFadeNode.gain.linearRampToValueAtTime(targetVolume, now + durationSeconds);
  }

  updateCustomParam(param, normVal) {
    this.customParams[param] = normVal;
    if (!this.initialized) return;
    const now = this.ctx.currentTime;

    if (param === 'whiteSoftness' && this.nodes.whiteLP) {
      // 0.1..1.5 -> 2400Hz warm silky fan air up to 14500Hz crisp white air
      const cutoff = 2000 + normVal * 8400;
      this.nodes.whiteLP.frequency.setTargetAtTime(cutoff, now, 0.12);
    } else if (param === 'pinkWarmth' && this.nodes.pinkTone) {
      // 0.1..1.5 -> -8dB velvet warmth up to +5dB airy shimmer
      const gainDb = -9 + normVal * 9.5;
      this.nodes.pinkTone.gain.setTargetAtTime(gainDb, now, 0.12);
    } else if (param === 'brownRumble' && this.nodes.brownBody) {
      // 0.1..1.5 -> -2dB gentle hum up to +10dB deep low rumble
      const gainDb = -3 + normVal * 8.8;
      this.nodes.brownBody.gain.setTargetAtTime(gainDb, now, 0.12);
    } else if (param === 'rainIntensity' && this.nodes.rainFilter) {
      // 0.1..1.5 -> 1650Hz gentle drizzle up to 7200Hz heavy downpour + close drop density
      const cutoff = 1650 + normVal * 3650;
      this.nodes.rainFilter.frequency.setTargetAtTime(cutoff, now, 0.15);
      if (this.nodes.rainDropsGain) {
        this.nodes.rainDropsGain.gain.setTargetAtTime(0.32 + normVal * 0.56, now, 0.15);
      }
    } else if (param === 'windGustiness' && this.nodes.windBPL) {
      if (this.playing) {
        this.scheduleNextWindGust();
      }
    } else if (param === 'oceanSpeed' && this.nodes.oceanWaveVCA) {
      // Re-trigger wave cadence smoothly when user drags Wave Tempo slider
      if (this.playing) {
        this.scheduleNextOceanWave();
      }
    }
  }

  // --- Synthesized Alarm Instruments ---

  playChime(freq = 523.25, duration = 3.2, gainScale = 0.52) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;

    const partials = [
      { mult: 1.0, amp: 1.0, decay: duration },
      { mult: 2.0, amp: 0.35, decay: duration * 0.65 },
      { mult: 2.76, amp: 0.16, decay: duration * 0.42 }
    ];

    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.mult, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gainScale * p.amp, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

      osc.connect(env);
      env.connect(this.alarmActive ? this.alarmGainNode : this.compressor);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    });
  }

  playMarimbaNote(freq, delaySec = 0, duration = 0.48) {
    if (!this.initialized) return;
    const start = this.ctx.currentTime + delaySec;

    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    sub.frequency.setValueAtTime(freq * 2, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.54, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    sub.connect(env);
    env.connect(this.alarmActive ? this.alarmGainNode : this.compressor);

    osc.start(start);
    sub.start(start);
    osc.stop(start + duration + 0.04);
    sub.stop(start + duration + 0.04);
  }

  playHarpCascade(delayOffset = 0) {
    if (!this.initialized) return;
    const notes = [392.00, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((f, idx) => {
      const start = this.ctx.currentTime + delayOffset + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, start);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(f * 3.5, start);
      filter.frequency.exponentialRampToValueAtTime(f * 1.1, start + 1.8);

      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.34, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 2.2);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.alarmActive ? this.alarmGainNode : this.compressor);

      osc.start(start);
      osc.stop(start + 2.25);
    });
  }

  playClassicBeep() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    for (let b = 0; b < 3; b++) {
      const t = now + b * 0.18;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.42, t + 0.01);
      env.gain.setValueAtTime(0.42, t + 0.09);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      osc.connect(env);
      env.connect(this.alarmActive ? this.alarmGainNode : this.compressor);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  }

  stopPreview() {
    if (this.previewStopTimer) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    this.stopCustomSources();
  }

  stopCustomSources() {
    if (this.customBufferSource) {
      try {
        this.customBufferSource.stop();
        this.customBufferSource.disconnect();
      } catch (_) {}
      this.customBufferSource = null;
    }
    if (this.customFallbackAudio) {
      try {
        this.customFallbackAudio.pause();
        if (this.customFallbackAudio._blobUrl) {
          URL.revokeObjectURL(this.customFallbackAudio._blobUrl);
        }
      } catch (_) {}
      this.customFallbackAudio = null;
    }
  }

  async playCustomBlob(blob, loop = true, connectToAlarmBus = true, initialFallbackVol = 0.8) {
    this.stopCustomSources();
    if (!blob) return false;

    // Primary path: Web Audio decodeAudioData (immune to file:// WebView CORS restrictions)
    if (blob.size <= 18 * 1024 * 1024) {
      try {
        const arrBuf = await blob.arrayBuffer();
        const audioBuf = await this.ctx.decodeAudioData(arrBuf.slice(0));
        const src = this.ctx.createBufferSource();
        src.buffer = audioBuf;
        src.loop = loop;
        const outGain = this.ctx.createGain();
        outGain.gain.value = connectToAlarmBus ? 0.95 : initialFallbackVol;
        src.connect(outGain);
        outGain.connect(connectToAlarmBus ? this.alarmGainNode : this.compressor);
        src.start(0);
        this.customBufferSource = src;
        return 'webaudio';
      } catch (_) {
        // Fall through to HTMLAudioElement
      }
    }

    // Fallback path for very large tracks or codecs handled only by media element
    try {
      const url = URL.createObjectURL(blob);
      const el = new Audio(url);
      el._blobUrl = url;
      el.loop = loop;
      el.volume = Math.max(0.02, Math.min(1, initialFallbackVol));
      await el.play();
      this.customFallbackAudio = el;
      return 'htmlaudio';
    } catch (_) {
      return false;
    }
  }

  async previewAlarmSound(chimeType = 'chime', customBlob = null) {
    if (!this.initialized) {
      await this.init();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.stopPreview();

    if (customBlob) {
      await this.playCustomBlob(customBlob, false, false, 0.75);
      this.previewStopTimer = setTimeout(() => this.stopPreview(), 6500);
      return;
    }

    if (chimeType === 'beep') {
      this.playClassicBeep();
    } else if (chimeType === 'marimba') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.playMarimbaNote(f, i * 0.11, 0.45));
    } else if (chimeType === 'harp') {
      this.playHarpCascade(0);
    } else {
      this.playChime(587.33, 2.4, 0.2);
    }
  }

  async startAlarmMelody(options = {}) {
    // Backward-compatible signature or rich options object
    const opts = typeof options === 'boolean'
      ? { fadeSeconds: options ? 60 : 2, chimeType: arguments[1] || 'chime', maxVolume: 0.9 }
      : options;

    const chimeType = opts.chimeType || 'chime';
    const customBlob = opts.customBlob || null;
    const fadeSeconds = typeof opts.fadeSeconds === 'number' ? opts.fadeSeconds : 60;
    const rawMax = Math.max(0.15, Math.min(1.0, typeof opts.maxVolume === 'number' ? opts.maxVolume : 0.9));
    // Cap abrupt high-SPL ear-canal transients slightly when Sleepbuds / In-Ear mode is active
    const maxVolume = this.sleepbudsMode ? Math.min(0.84, rawMax) : rawMax;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;

    this.configureIOSAudioSession();
    if (!this.initialized) {
      await this.init();
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      await this.ctx.resume();
    }

    this.stopAlarmMelody();
    this.alarmActive = true;
    this.syncKeepAliveStream();
    this.alarmChimeType = chimeType;

    const startGain = fadeSeconds <= 3 ? maxVolume : Math.min(0.05, maxVolume * 0.08);
    const now = this.ctx.currentTime;
    this.alarmGainNode.gain.cancelScheduledValues(now);
    this.alarmGainNode.gain.setValueAtTime(startGain, now);

    // Perceptual exponential-feel crescendo ramp (whisper-soft -> target maxVolume)
    const rampStartMs = performance.now();
    const durationMs = Math.max(500, fadeSeconds * 1000);

    const updateRamp = () => {
      if (!this.alarmActive) return;
      const elapsed = performance.now() - rampStartMs;
      const progress = Math.min(1, elapsed / durationMs);
      // Exponent 1.85 gives a natural human-ear loudness crescendo
      const curved = fadeSeconds <= 3 ? 1 : Math.pow(progress, 1.85);
      const currentGain = startGain + (maxVolume - startGain) * curved;

      if (this.ctx) {
        this.alarmGainNode.gain.setTargetAtTime(currentGain, this.ctx.currentTime, 0.12);
      }
      if (this.customFallbackAudio) {
        this.customFallbackAudio.volume = Math.max(0.02, Math.min(1, currentGain));
      }
      if (onProgress) {
        onProgress(Math.round(currentGain * 100), Math.round(maxVolume * 100), progress >= 1);
      }
    };

    updateRamp();
    this.alarmRampInterval = setInterval(updateRamp, 250);

    // Custom audio file from phone/tablet
    if (customBlob) {
      const mode = await this.playCustomBlob(customBlob, true, true, startGain);
      if (mode) return;
      // If custom file couldn't decode/play, fall back gracefully to Zen Chime so alarm NEVER fails!
      this.alarmChimeType = 'chime';
    }

    const loop = () => {
      if (!this.alarmActive) return;

      if (this.alarmChimeType === 'beep') {
        this.playClassicBeep();
        this.alarmTimer = setTimeout(loop, 1400);
      } else if (this.alarmChimeType === 'marimba') {
        const notes = [523.25, 659.25, 783.99, 880.0, 1046.5];
        notes.forEach((f, idx) => this.playMarimbaNote(f, idx * 0.12, 0.45));
        this.alarmTimer = setTimeout(loop, 2200);
      } else if (this.alarmChimeType === 'harp') {
        this.playHarpCascade(0);
        this.alarmTimer = setTimeout(loop, 3000);
      } else {
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
        const base = scale[Math.floor(Math.random() * scale.length)];
        this.playChime(base, 3.8, 0.56);
        if (Math.random() < 0.55) {
          setTimeout(() => {
            if (this.alarmActive) this.playChime(base * 1.5, 2.6, 0.36);
          }, 750);
        }
        this.alarmTimer = setTimeout(loop, 3200);
      }
    };

    loop();
  }

  stopAlarmMelody() {
    this.alarmActive = false;
    if (this.alarmTimer) {
      clearTimeout(this.alarmTimer);
      this.alarmTimer = null;
    }
    if (this.alarmRampInterval) {
      clearInterval(this.alarmRampInterval);
      this.alarmRampInterval = null;
    }
    this.stopCustomSources();
    this.syncKeepAliveStream();
    if (this.ctx && this.alarmGainNode) {
      const now = this.ctx.currentTime;
      this.alarmGainNode.gain.cancelScheduledValues(now);
      this.alarmGainNode.gain.setValueAtTime(this.alarmGainNode.gain.value, now);
      this.alarmGainNode.gain.linearRampToValueAtTime(0.0, now + 0.3);
    }
  }
}

window.AudioEngine = new AuraAudioEngine();
