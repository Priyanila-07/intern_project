/**
 * ZenFlow Pomodoro Focus Timer
 * Manages timer intervals, SVG radial progress updates, and stats accumulation.
 * Integrates directly with Audio Engine to play chimes on interval end.
 */

class ZenFlowPomodoro {
  constructor() {
    this.timerId = null;
    this.isRunning = false;
    
    // Modes in seconds
    this.modes = {
      work: 25 * 60,
      short: 5 * 60,
      long: 15 * 60
    };
    
    this.currentMode = 'work';
    this.totalDuration = this.modes.work;
    this.timeLeft = this.modes.work;
    
    // Stats tracking
    this.stats = {
      pomodoros: 0,
      focusMinutes: 0
    };

    // SVG radial circumference
    this.circumference = 2 * Math.PI * 95; // 596.9

    // Focus Quotes
    this.quotes = [
      "Binaural beats can enhance alpha waves (8-12 Hz) in the brain, improving concentration.",
      "The Pomodoro Technique helps maintain constant focus and avoids fatigue.",
      "Taking short breaks lets your brain consolidate information and increases mental stamina.",
      "Spatial sound separation mimics actual nature acoustics, lowering heart rate and anxiety.",
      "A clean environment leads to a clean mind. Customize your ZenFlow stage."
    ];
  }

  init() {
    this.loadStats();
    this.updateDisplay();
    this.updateStatsDisplay();
    this.setupListeners();
  }

  setupListeners() {
    const btnToggle = document.getElementById('btn-timer-toggle');
    const btnReset = document.getElementById('btn-timer-reset');
    const modeButtons = document.querySelectorAll('.timer-mode-btn');

    btnToggle.addEventListener('click', () => this.toggle());
    btnReset.addEventListener('click', () => this.reset());

    modeButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const mode = e.target.dataset.mode;
        
        modeButtons.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        
        this.switchMode(mode);
      });
    });
  }

  toggle() {
    if (this.isRunning) {
      this.pause();
    } else {
      this.start();
    }
  }

  start() {
    if (this.isRunning) return;
    
    // Resume audio context just in case
    if (window.audioEngine) {
      window.audioEngine.resume();
    }

    this.isRunning = true;
    this.updateToggleIcon();
    
    this.timerId = setInterval(() => {
      this.timeLeft--;
      
      // Update statistics
      if (this.currentMode === 'work') {
        // Accumulate active seconds
        this.stats.focusMinutes += 1 / 60;
        this.updateStatsDisplay();
        if (Math.floor(this.stats.focusMinutes) % 5 === 0 && this.timeLeft % 60 === 0) {
          this.saveStats();
        }
      }

      if (this.timeLeft <= 0) {
        this.completeInterval();
      } else {
        this.updateDisplay();
      }
    }, 1000);
  }

  pause() {
    if (!this.isRunning) return;
    this.isRunning = false;
    this.updateToggleIcon();
    clearInterval(this.timerId);
  }

  reset() {
    this.pause();
    this.timeLeft = this.modes[this.currentMode];
    this.totalDuration = this.timeLeft;
    this.updateDisplay();
  }

  switchMode(mode) {
    this.pause();
    this.currentMode = mode;
    this.timeLeft = this.modes[mode];
    this.totalDuration = this.timeLeft;
    
    const modeLabel = document.getElementById('timer-mode');
    if (mode === 'work') modeLabel.textContent = 'FOCUS TIME';
    else if (mode === 'short') modeLabel.textContent = 'SHORT BREAK';
    else if (mode === 'long') modeLabel.textContent = 'LONG BREAK';

    this.updateDisplay();
  }

  completeInterval() {
    this.pause();
    
    // Play alert chime
    this.playSynthesizedChime();

    if (this.currentMode === 'work') {
      this.stats.pomodoros++;
      this.saveStats();
      this.updateStatsDisplay();
      
      // Rotate tips quotes
      this.rotateTip();
      
      alert("Great job! Your focus interval is complete. Take a short break!");
      this.switchMode('short');
      // Update toggle class inside main modes selection DOM
      this.updateActiveModeTabDOM('short');
    } else {
      alert("Break is over! Time to get back to flow state.");
      this.switchMode('work');
      this.updateActiveModeTabDOM('work');
    }
  }

  updateActiveModeTabDOM(mode) {
    const modeButtons = document.querySelectorAll('.timer-mode-btn');
    modeButtons.forEach(btn => {
      if (btn.dataset.mode === mode) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  updateDisplay() {
    // Timer Text
    const minutes = Math.floor(this.timeLeft / 60);
    const seconds = this.timeLeft % 60;
    document.getElementById('timer-time').textContent = 
      `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

    // SVG Circle progress
    const circle = document.getElementById('timer-progress-circle');
    if (circle) {
      const progress = this.timeLeft / this.totalDuration;
      const offset = this.circumference * (1 - progress);
      circle.style.strokeDashoffset = offset;
    }
  }

  updateToggleIcon() {
    const playIcon = document.getElementById('timer-play-icon');
    if (this.isRunning) {
      playIcon.setAttribute('data-lucide', 'pause');
    } else {
      playIcon.setAttribute('data-lucide', 'play');
    }
    // Re-trigger lucide icons render
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  rotateTip() {
    const idx = Math.floor(Math.random() * this.quotes.length);
    document.getElementById('focus-tip-text').textContent = this.quotes[idx];
  }

  updateStatsDisplay() {
    document.getElementById('stats-pomodoros').textContent = this.stats.pomodoros;
    document.getElementById('stats-focus-minutes').textContent = `${Math.floor(this.stats.focusMinutes)}m`;
  }

  saveStats() {
    localStorage.setItem('zenflow_pomodoros', this.stats.pomodoros);
    localStorage.setItem('zenflow_focus_minutes', this.stats.focusMinutes);
  }

  loadStats() {
    const p = localStorage.getItem('zenflow_pomodoros');
    const f = localStorage.getItem('zenflow_focus_minutes');
    
    if (p) this.stats.pomodoros = parseInt(p, 10);
    if (f) this.stats.focusMinutes = parseFloat(f);
  }

  /**
   * Synthesize a premium chime sounds using Web Audio API on end event
   */
  playSynthesizedChime() {
    if (!window.audioEngine || !window.audioEngine.initialized) return;

    const ctx = window.audioEngine.ctx;
    const now = ctx.currentTime;

    // Chime Chord notes frequencies (C5, E5, G5)
    const chord = [523.25, 659.25, 783.99];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      // Delay onset slightly for arpeggio effect
      const onset = idx * 0.12;

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.25, now + onset + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + onset + 2.5);

      osc.connect(gain);
      gain.connect(window.audioEngine.masterGain);

      osc.start(now + onset);
      osc.stop(now + onset + 3.0);
    });
  }
}

// Assign to window context
window.pomodoroEngine = new ZenFlowPomodoro();
