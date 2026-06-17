/**
 * ZenFlow Audio Engine
 * Uses the Web Audio API to synthesize focus sounds locally without external assets.
 * Handles spatial positioning (stereo panning & volume falloff).
 */

class ZenFlowAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.isMuted = false;
    this.initialized = false;
    
    // Config for nodes
    this.nodes = {
      rain: { active: false, gain: 0.5, x: -0.6, y: -0.4, synth: null },
      ocean: { active: false, gain: 0.5, x: 0.6, y: -0.5, synth: null },
      lofi: { active: false, gain: 0.4, x: -0.5, y: 0.5, synth: null },
      binaural: { active: false, gain: 0.3, x: 0.5, y: 0.6, synth: null }
    };
  }

  /**
   * Initialize Audio Context & Master Nodes
   */
  async init() {
    if (this.initialized) return;
    
    // Create Audio Context
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();
    
    // Master Gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
    
    // Analyser Node for bottom visualizer
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 64; // 32 frequency bins
    
    // Connect Master to Output
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    
    this.initialized = true;
    console.log("ZenFlow Audio Engine Initialized");
  }

  /**
   * Resume context if suspended (browser security autoplay policy)
   */
  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  /**
   * Toggle master mute
   */
  toggleMute() {
    if (!this.initialized) return;
    this.isMuted = !this.isMuted;
    const targetGain = this.isMuted ? 0 : 0.8;
    this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
    return this.isMuted;
  }

  /**
   * Start / Stop individual node synthesis
   */
  toggleNode(nodeId, isPlaying) {
    if (!this.initialized) return;
    
    const node = this.nodes[nodeId];
    if (!node) return;
    
    node.active = isPlaying;
    
    if (isPlaying) {
      this.resume();
      this.startSynth(nodeId);
    } else {
      this.stopSynth(nodeId);
    }
  }

  /**
   * Start Synthesis Chain for a specific node type
   */
  startSynth(nodeId) {
    const node = this.nodes[nodeId];
    if (node.synth) return; // Already running

    const synth = {
      sources: [],
      gainNode: this.ctx.createGain(),
      pannerNode: this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null
    };

    // Calculate initial spatial audio parameters
    const spatial = this.calculateSpatialParams(node.x, node.y);
    synth.gainNode.gain.setValueAtTime(spatial.volume * node.gain, this.ctx.currentTime);
    
    if (synth.pannerNode) {
      synth.pannerNode.pan.setValueAtTime(spatial.pan, this.ctx.currentTime);
      synth.gainNode.connect(synth.pannerNode);
      synth.pannerNode.connect(this.masterGain);
    } else {
      // Fallback if StereoPanner is not supported
      synth.gainNode.connect(this.masterGain);
    }

    // Initialize specific synthesis engines
    switch (nodeId) {
      case 'rain':
        this.createRainSynth(synth);
        break;
      case 'ocean':
        this.createOceanSynth(synth);
        break;
      case 'lofi':
        this.createLofiSynth(synth);
        break;
      case 'binaural':
        this.createBinauralSynth(synth);
        break;
    }

    node.synth = synth;
  }

  /**
   * Stop Synthesis Chain
   */
  stopSynth(nodeId) {
    const node = this.nodes[nodeId];
    if (!node || !node.synth) return;

    const synth = node.synth;
    
    // Smoothly fade out before stopping to prevent clicking sound
    const fadeOutTime = 0.3;
    synth.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);

    setTimeout(() => {
      // Stop all active sources
      synth.sources.forEach(src => {
        try { src.stop(); } catch(e) {}
        try { src.disconnect(); } catch(e) {}
      });
      // Disconnect routing
      try { synth.gainNode.disconnect(); } catch(e) {}
      if (synth.pannerNode) {
        try { synth.pannerNode.disconnect(); } catch(e) {}
      }
      node.synth = null;
    }, fadeOutTime * 1000);
  }

  /**
   * Updates the volume (gain) and stereo panning based on node coordinate displacement.
   * Coordinate range: x in [-1.0, 1.0], y in [-1.0, 1.0] relative to central listener.
   */
  updateNodeSpatial(nodeId, x, y) {
    const node = this.nodes[nodeId];
    if (!node) return;

    node.x = x;
    node.y = y;

    if (node.synth) {
      const spatial = this.calculateSpatialParams(x, y);
      const targetGain = spatial.volume * node.gain;
      
      // Smooth parameter transitions
      node.synth.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
      
      if (node.synth.pannerNode) {
        node.synth.pannerNode.pan.setTargetAtTime(spatial.pan, this.ctx.currentTime, 0.1);
      }
    }
  }

  /**
   * Calculates volume attenuation (using inverse square law approximation) and panning
   */
  calculateSpatialParams(x, y) {
    // Distance from center (0, 0)
    const distance = Math.sqrt(x * x + y * y);
    
    // Volume attenuation: 1 at center, drops off as distance increases. Max distance is approx 1.41 (corners).
    // Minimum volume at boundary corners is 0.05.
    const maxDist = 1.2;
    let volume = 1 - (distance / maxDist);
    volume = Math.max(0.02, Math.min(1.0, volume));
    
    // Pan: simple left/right based on x value (panned between -1.0 and 1.0)
    // We clip it at -0.85 and 0.85 so sounds don't disappear completely in one ear.
    const pan = Math.max(-0.85, Math.min(0.85, x));
    
    return { volume, pan };
  }

  /* ==========================================================================
     SYNTHESIS ENGINES
     ========================================================================== */

  /**
   * Heavy Rain Synthesis
   * White noise filtered through a Bandpass filter and modulated with a light LFO.
   */
  createRainSynth(synth) {
    // Create White Noise Buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    // Bandpass filter to make it sound like falling rain/hiss
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, this.ctx.currentTime);
    filter.Q.setValueAtTime(0.8, this.ctx.currentTime);

    // Lowpass filter to dampen high pitch metallic hiss
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(2200, this.ctx.currentTime);

    // Modulator LFO to simulate moving water drop density
    const lfo = this.ctx.createOscillator();
    lfo.frequency.setValueAtTime(0.2, this.ctx.currentTime); // very slow oscillation
    
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(150, this.ctx.currentTime); // frequency variation range

    // Connections
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency); // Modulate filter frequency for organic feel
    
    noiseSource.connect(filter);
    filter.connect(lowpass);
    lowpass.connect(synth.gainNode);

    // Start sources
    noiseSource.start(0);
    lfo.start(0);

    synth.sources.push(noiseSource, lfo);
  }

  /**
   * Ocean Waves Synthesis
   * Synthesized Brown Noise modulated by a slow LFO to create washing ocean surges.
   */
  createOceanSynth(synth) {
    // Create Brown Noise Buffer (White noise integrated/accumulated)
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = output[i];
      output[i] *= 3.5; // Gain compensation
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    // Lowpass filter to create deep ocean water feel
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(350, this.ctx.currentTime);

    // Wave swell LFO
    const waveLfo = this.ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.setValueAtTime(0.09, this.ctx.currentTime); // ~11s cycles

    // Wave volume depth modulation
    const swellGain = this.ctx.createGain();
    swellGain.gain.setValueAtTime(0.3, this.ctx.currentTime); // depth offset
    
    // Offsetting the LFO to avoid negative values
    const dcOffset = this.ctx.createConstantSource ? this.ctx.createConstantSource() : null;
    let waveVolNode;

    if (dcOffset) {
      dcOffset.offset.setValueAtTime(0.5, this.ctx.currentTime);
      waveVolNode = this.ctx.createGain();
      waveVolNode.gain.setValueAtTime(0.0, this.ctx.currentTime);
      
      waveLfo.connect(swellGain);
      swellGain.connect(waveVolNode.gain);
      dcOffset.connect(waveVolNode.gain);
      
      dcOffset.start(0);
      synth.sources.push(dcOffset);
    } else {
      // Fallback basic modulation without constant source offset
      waveVolNode = this.ctx.createGain();
      waveVolNode.gain.setValueAtTime(0.4, this.ctx.currentTime);
    }

    // Connections
    noiseSource.connect(filter);
    filter.connect(waveVolNode);
    waveVolNode.connect(synth.gainNode);

    noiseSource.start(0);
    waveLfo.start(0);

    synth.sources.push(noiseSource, waveLfo);
  }

  /**
   * Cosmic Ambient Drone Synthesis
   * Synthesizes warm polyphonic drone chords that drift in frequency.
   */
  createLofiSynth(synth) {
    const freqs = [130.81, 164.81, 196.00, 261.63]; // C3, E3, G3, C4 chord
    const oscillators = [];

    // Filter node for sweeping effects
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, this.ctx.currentTime);
    filter.Q.setValueAtTime(3.0, this.ctx.currentTime);

    // Filter sweep LFO
    const filterLfo = this.ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.setValueAtTime(0.05, this.ctx.currentTime); // 20s sweep cycle

    const filterLfoGain = this.ctx.createGain();
    filterLfoGain.gain.setValueAtTime(250, this.ctx.currentTime); // sweep range (150Hz - 650Hz)

    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(filter.frequency);

    // Summing node for polyphony
    const sumGain = this.ctx.createGain();
    sumGain.gain.setValueAtTime(0.18 / freqs.length, this.ctx.currentTime); // scale notes down to avoid clipping

    freqs.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine'; // mixed shapes for warmth
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      
      // detune oscillators slightly for chorus effect
      osc.detune.setValueAtTime((Math.random() - 0.5) * 8, this.ctx.currentTime);
      
      osc.connect(sumGain);
      osc.start(0);
      oscillators.push(osc);
    });

    sumGain.connect(filter);
    filter.connect(synth.gainNode);
    filterLfo.start(0);

    synth.sources.push(...oscillators, filterLfo);
  }

  /**
   * Binaural Beats Synthesis
   * Focus frequency generator: Left ear 140Hz, Right ear 150Hz (Alpha wave binaural beat of 10Hz)
   */
  createBinauralSynth(synth) {
    const oscL = this.ctx.createOscillator();
    const oscR = this.ctx.createOscillator();
    
    oscL.type = 'sine';
    oscL.frequency.setValueAtTime(140, this.ctx.currentTime); // Carrier 1
    
    oscR.type = 'sine';
    oscR.frequency.setValueAtTime(150, this.ctx.currentTime); // Carrier 2 (+10Hz Alpha differential)

    // Spatial split using channel merger
    const merger = this.ctx.createChannelMerger(2);
    const gainL = this.ctx.createGain();
    const gainR = this.ctx.createGain();
    
    gainL.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gainR.gain.setValueAtTime(0.5, this.ctx.currentTime);

    // Connect oscillators to respective stereo channel gains
    oscL.connect(gainL);
    oscR.connect(gainR);
    
    // Connect gains to left (0) and right (1) channel merger inputs
    gainL.connect(merger, 0, 0);
    gainR.connect(merger, 0, 1);
    
    merger.connect(synth.gainNode);

    oscL.start(0);
    oscR.start(0);

    synth.sources.push(oscL, oscR);
  }
}

// Assign to window context
window.audioEngine = new ZenFlowAudioEngine();
