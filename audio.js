export class AudioDirector {
  constructor(onChange = () => {}) {
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.buses = {};
    this.buffers = new Map();
    this.active = new Map();
    this.voice = null;
    this.noiseBuffer = null;
    this.whiteTestSource = null;
    this.cameraNoiseSource = null;
    this.cameraNoiseGain = null;
    this.cameraNoiseNodes = null;
    this.cameraMode = false;
    this.blackoutMultiplier = 1;
    this.settings = {};
    this.onChange = onChange;
    this.nextId = 1;
    this.errors = [];
    this.screamHandle = null;
    this.screamPending = false;
    this.screamToken = 0;
  }

  async unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain();
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -8;
      this.limiter.knee.value = 4;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.004;
      this.limiter.release.value = 0.16;
      this.master.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);
      for (const name of ["voice", "sfx", "ambient"]) {
        this.buses[name] = this.ctx.createGain();
        this.buses[name].connect(this.master);
      }
      this.noiseBuffer = this.makeNoise(2.4);
      this.startAmbient();
      this.setSettings(this.settings);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  makeNoise(seconds) {
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * seconds), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.38;
    return buffer;
  }

  startAmbient() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1550;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.04;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.buses.ambient);
    source.start();
  }

  setSettings(value) {
    this.settings = value || {};
    if (!this.ctx) return;
    const time = this.ctx.currentTime;
    this.master.gain.setTargetAtTime((this.settings.master ?? 0.8) * this.blackoutMultiplier, time, 0.08);
    this.buses.voice.gain.setTargetAtTime(this.settings.voice ?? 0.78, time, 0.08);
    this.buses.sfx.gain.setTargetAtTime(this.settings.sfx ?? 0.76, time, 0.08);
    this.buses.ambient.gain.setTargetAtTime(this.settings.ambient ?? 0.22, time, 0.08);
  }

  setBlackoutMultiplier(multiplier) {
    this.blackoutMultiplier = Math.max(1, Math.min(1.5, multiplier));
    if (this.ctx) this.master.gain.setTargetAtTime((this.settings.master ?? 0.8) * this.blackoutMultiplier, this.ctx.currentTime, 0.04);
  }

  setCameraMode(enabled) {
    const next = Boolean(enabled);
    if (this.cameraMode === next || !this.ctx) return;
    this.cameraMode = next;
    const time = this.ctx.currentTime;
    if (next) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 2600;
      filter.Q.value = .55;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(.0001, time);
      gain.gain.linearRampToValueAtTime(.023, time + .24);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.buses.sfx);
      source.start();
      this.cameraNoiseSource = source;
      this.cameraNoiseGain = gain;
      this.cameraNoiseNodes = [source, filter, gain];
    } else if (this.cameraNoiseSource) {
      const source = this.cameraNoiseSource;
      const gain = this.cameraNoiseGain;
      const nodes = this.cameraNoiseNodes || [source];
      gain.gain.setTargetAtTime(.0001, time, .035);
      this.cameraNoiseSource = null;
      this.cameraNoiseGain = null;
      this.cameraNoiseNodes = null;
      setTimeout(() => { try { source.stop(); } catch {} nodes.forEach(node => { try { node.disconnect(); } catch {} }); }, 200);
    }
  }

  async preload(files) {
    await this.unlock();
    await Promise.all([...new Set(files)].map(file => this.getBuffer(file).catch(() => null)));
  }

  async getBuffer(file) {
    if (!this.buffers.has(file)) {
      const embedded = window.__TCLARK_AUDIO_DATA__?.[file];
      const bytes = embedded
        ? Promise.resolve(this.decodeBase64(embedded))
        : fetch("assets/audio/" + encodeURIComponent(file)).then(response => {
            if (!response.ok) throw Error("Missing audio " + file);
            return response.arrayBuffer();
          });
      this.buffers.set(file, bytes.then(data => this.ctx.decodeAudioData(data)));
    }
    try {
      return await this.buffers.get(file);
    } catch (error) {
      this.buffers.delete(file);
      this.errors.push("Audio load failed: " + file + " — " + (error?.message || error));
      throw error;
    }
  }

  decodeBase64(encoded) {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  async play(file, options = {}) {
    await this.unlock();
    if (!this.ctx) return null;
    const category = options.category || "voice";
    const priority = options.priority || 1;
    const allowOverlap = options.allowOverlap === true;
    if (category === "voice" && !allowOverlap && this.voice) {
      if (priority < this.voice.priority) return null;
      this.stopVoice();
    }

    let buffer;
    try {
      buffer = await this.getBuffer(file);
    } catch (error) {
      console.warn(error);
      return null;
    }
    if (options.guard && !options.guard()) return null;
    if (category === "voice" && !allowOverlap && this.voice && priority < this.voice.priority) return null;

    const volume = Math.max(0, Math.min(1, options.volume ?? 0.65));
    const echo = Math.max(0, Math.min(1, options.echo ?? 0.42));
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    let input = source;
    let voiceFilter = null;
    if (category === "voice") {
      voiceFilter = this.ctx.createBiquadFilter();
      voiceFilter.type = "lowpass";
      voiceFilter.frequency.value = options.cutoff ?? 14000;
      voiceFilter.Q.value = 0.7;
      source.connect(voiceFilter);
      input = voiceFilter;
    }

    const dry = this.ctx.createGain();
    dry.gain.value = volume;
    const hasClipDuration = Number.isFinite(options.duration) && options.duration > 0 && options.duration < buffer.duration;
    const playbackDuration = hasClipDuration ? Math.max(.2, Math.min(options.duration, buffer.duration)) : buffer.duration;
    const playbackOffset = hasClipDuration ? Math.random() * Math.max(0, buffer.duration - playbackDuration) : 0;
    const startTime = this.ctx.currentTime;
    if (hasClipDuration) {
      dry.gain.setValueAtTime(volume, startTime);
      dry.gain.setTargetAtTime(.0001, startTime + Math.max(0, playbackDuration - .35), .08);
    }
    input.connect(dry);
    dry.connect(this.buses[category] || this.buses.sfx);
    const nodes = [source, dry];
    if (voiceFilter) nodes.push(voiceFilter);

    let delay = null;
    let feedback = null;
    let wetGain = null;
    if (echo > 0) {
      delay = this.ctx.createDelay(1);
      delay.delayTime.value = 0.18 + echo * 0.12;
      feedback = this.ctx.createGain();
      feedback.gain.value = Math.min(0.38, echo * 0.34);
      wetGain = this.ctx.createGain();
      wetGain.gain.value = echo * 0.28 * volume;
      input.connect(delay);
      delay.connect(wetGain);
      wetGain.connect(this.buses[category] || this.buses.sfx);
      delay.connect(feedback);
      feedback.connect(delay);
      nodes.push(delay, feedback, wetGain);
    }

    const handle = {
      id: this.nextId++, file, category, priority, source, nodes, feedback, dry, wetGain, voiceFilter,
      volume, echo, mixToken: options.token || "", cancelled: false
    };
    this.active.set(handle.id, handle);
    if (category === "voice" && !allowOverlap) this.voice = handle;
    source.onended = () => {
      if (feedback) feedback.gain.setTargetAtTime(0, this.ctx.currentTime, 0.18);
      this.active.delete(handle.id);
      if (this.voice === handle) this.voice = null;
      setTimeout(() => nodes.forEach(node => { try { node.disconnect(); } catch {} }), 800);
      this.report();
      if (!handle.cancelled) options.onEnded?.();
    };
    if (hasClipDuration) source.start(startTime, playbackOffset, playbackDuration);
    else source.start();
    this.report();
    return handle.id;
  }

  updateVoiceMix(mix) {
    const handle = this.voice;
    if (!handle || handle.category !== "voice" || handle.mixToken === mix.token) return;
    handle.mixToken = mix.token;
    handle.volume = mix.volume;
    handle.echo = mix.echo;
    const time = this.ctx.currentTime;
    handle.dry.gain.setTargetAtTime(mix.volume, time, 0.32);
    if (handle.wetGain) handle.wetGain.gain.setTargetAtTime(mix.echo * 0.28 * mix.volume, time, 0.32);
    if (handle.feedback) handle.feedback.gain.setTargetAtTime(Math.min(0.38, mix.echo * 0.34), time, 0.32);
    if (handle.voiceFilter) handle.voiceFilter.frequency.setTargetAtTime(mix.cutoff, time, 0.38);
  }

  stopVoice() {
    if (!this.voice) return;
    const handle = this.voice;
    handle.cancelled = true;
    this.voice = null;
    try {
      if (handle.feedback) handle.feedback.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
      handle.source.stop();
    } catch {}
  }

  stopVoices() {
    for (const handle of [...this.active.values()]) {
      if (handle.category === "voice") {
        handle.cancelled = true;
        try { handle.source.stop(); } catch {}
      }
    }
    this.voice = null;
    this.report();
  }

  report() {
    this.onChange([...this.active.values()].map(handle => handle.file));
  }

  playStatic({ volume = .075 } = {}) {
    if (!this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2100;
    const gain = this.ctx.createGain();
    const time = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(Math.max(.008, Math.min(.12, volume)), time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.23);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.buses.sfx);
    source.start(time, Math.random() * 1.5, 0.24);
    source.stop(time + 0.25);
  }

  playJumpscare(id = "tclark", onScreamEnded = () => {}) {
    if (!this.ctx) return null;
    if (this.screamPending || this.screamHandle !== null) return this.screamToken;
    const presets = {
      tclark: { type: "sawtooth", start: 190, end: 48, length: .78, peak: .17, noise: .15, filter: 620 },
      tack: { type: "square", start: 360, end: 58, length: .56, peak: .16, noise: .17, filter: 1150 },
      kelly: { type: "triangle", start: 250, end: 72, length: .7, peak: .16, noise: .14, filter: 840 },
      bonomi: { type: "sawtooth", start: 440, end: 82, length: .5, peak: .18, noise: .18, filter: 1450 }
    };
    const voice = presets[id] || presets.tclark;
    const time = this.ctx.currentTime;
    const oscillator = this.ctx.createOscillator();
    oscillator.type = voice.type;
    oscillator.frequency.setValueAtTime(voice.start, time);
    oscillator.frequency.exponentialRampToValueAtTime(voice.end, time + voice.length * .84);
    const tone = this.ctx.createGain();
    tone.gain.setValueAtTime(.0001, time);
    tone.gain.linearRampToValueAtTime(voice.peak, time + .018);
    tone.gain.exponentialRampToValueAtTime(.0001, time + voice.length);
    oscillator.connect(tone); tone.connect(this.buses.sfx);
    oscillator.start(time); oscillator.stop(time + voice.length + .01);

    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = voice.filter;
    const noise = this.ctx.createGain();
    noise.gain.setValueAtTime(.0001, time);
    noise.gain.linearRampToValueAtTime(voice.noise, time + .018);
    noise.gain.exponentialRampToValueAtTime(.0001, time + voice.length * .88);
    source.connect(filter); filter.connect(noise); noise.connect(this.buses.sfx);
    source.start(time, Math.random(), voice.length * .9);
    source.stop(time + voice.length * .92);
    const token = ++this.screamToken;
    this.screamPending = true;
    this.play("scream.mp3", { category: "sfx", volume: .88, echo: 0, priority: 100, allowOverlap: true,
      guard: () => token === this.screamToken,
      onEnded: () => { if (token === this.screamToken) { this.screamHandle = null; this.screamPending = false; onScreamEnded(); } } })
      .then(handle => {
        if (token !== this.screamToken) { if (handle !== null) this.stopHandle(handle); return; }
        this.screamHandle = handle;
        this.screamPending = false;
      });
    return token;
  }

  stopHandle(id) {
    const handle = this.active.get(id);
    if (!handle) return;
    handle.cancelled = true;
    try { if (handle.feedback) handle.feedback.gain.setTargetAtTime(0, this.ctx.currentTime, .01); handle.source.stop(); } catch {}
    this.active.delete(id);
    if (this.voice === handle) this.voice = null;
    this.report();
  }

  stopAll() {
    this.screamToken += 1;
    this.screamHandle = null;
    this.screamPending = false;
    for (const id of [...this.active.keys()]) this.stopHandle(id);
    this.voice = null;
    if (this.whiteTestSource) { try { this.whiteTestSource.stop(); } catch {} this.whiteTestSource = null; }
  }

  playWhiteNoiseTest() {
    if (!this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    if (this.whiteTestSource) { try { this.whiteTestSource.stop(); } catch {} }
    this.whiteTestSource = source;
    source.onended = () => { if (this.whiteTestSource === source) this.whiteTestSource = null; };
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 1550;
    const gain = this.ctx.createGain();
    const time = this.ctx.currentTime;
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.linearRampToValueAtTime(.07, time + .08);
    gain.gain.setTargetAtTime(.0001, time + 1.8, .08);
    source.connect(filter); filter.connect(gain); gain.connect(this.buses.ambient);
    source.start(time); source.stop(time + 2.2);
  }

  hasAmbientRecording() {
    return [...this.active.values()].some(handle => handle.category === "ambient");
  }

  playAmbientEvent(kind = "distant", intensity = .4) {
    if (!this.ctx) return;
    const time = this.ctx.currentTime;
    const level = Math.max(.03, Math.min(.72, intensity));
    const presets = {
      pipe: { type: "triangle", from: 150, to: 96, length: .65, gain: .16, filter: 560 },
      distant: { type: "sine", from: 210, to: 145, length: .8, gain: .11, filter: 900 }
    };
    if (presets[kind]) {
      const preset = presets[kind];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = preset.type;
      osc.frequency.setValueAtTime(preset.from * (.9 + Math.random() * .2), time);
      osc.frequency.exponentialRampToValueAtTime(preset.to * (.9 + Math.random() * .2), time + preset.length);
      filter.type = "lowpass";
      filter.frequency.value = preset.filter;
      gain.gain.setValueAtTime(.0001, time);
      gain.gain.linearRampToValueAtTime(preset.gain * level, time + .08);
      gain.gain.exponentialRampToValueAtTime(.0001, time + preset.length + .08);
      osc.connect(filter); filter.connect(gain); gain.connect(this.buses.ambient);
      osc.start(time); osc.stop(time + preset.length + .1);
      return;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const length = kind === "wind" ? 1.6 : kind === "scrape" ? .42 : .22;
    filter.type = kind === "wind" ? "lowpass" : "bandpass";
    filter.frequency.setValueAtTime(kind === "wind" ? 420 : kind === "scrape" ? 1150 : 2200, time);
    if (kind === "scrape") filter.frequency.exponentialRampToValueAtTime(3100, time + length);
    filter.Q.value = kind === "metal" ? 1.8 : .45;
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.linearRampToValueAtTime((kind === "wind" ? .07 : kind === "scrape" ? .15 : .18) * level, time + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, time + length);
    source.connect(filter); filter.connect(gain); gain.connect(this.buses.ambient);
    source.start(time, Math.random() * 1.3, length); source.stop(time + length + .02);
  }

  playFootstep(intensity = .5) {
    if (!this.ctx) return;
    const time = this.ctx.currentTime;
    const level = Math.max(.05, Math.min(.9, intensity));
    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(105 + Math.random() * 35, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + .12);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 520;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.linearRampToValueAtTime(.19 * level, time + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .17);
    osc.connect(filter); filter.connect(gain); gain.connect(this.buses.sfx);
    osc.start(time); osc.stop(time + .18);
  }

  playDoorBang(intensity = .72) {
    if (!this.ctx) return;
    const time = this.ctx.currentTime;
    const level = Math.max(.2, Math.min(.9, intensity));
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(118 + Math.random() * 35, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + .19);
    filter.type = "lowpass"; filter.frequency.value = 680;
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.linearRampToValueAtTime(.22 * level, time + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .24);
    osc.connect(filter); filter.connect(gain); gain.connect(this.buses.sfx);
    osc.start(time); osc.stop(time + .25);
    const knock = this.ctx.createBufferSource();
    knock.buffer = this.noiseBuffer;
    const knockFilter = this.ctx.createBiquadFilter();
    knockFilter.type = "bandpass"; knockFilter.frequency.value = 520;
    const knockGain = this.ctx.createGain();
    knockGain.gain.setValueAtTime(.0001, time);
    knockGain.gain.linearRampToValueAtTime(.13 * level, time + .006);
    knockGain.gain.exponentialRampToValueAtTime(.0001, time + .105);
    knock.connect(knockFilter); knockFilter.connect(knockGain); knockGain.connect(this.buses.sfx);
    knock.start(time, Math.random(), .12); knock.stop(time + .13);
  }

}
