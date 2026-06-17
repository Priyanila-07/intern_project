/**
 * ZenFlow Master Coordinator
 * Handles tab transitions, UI greetings, presets mapping,
 * checkbox events, and coordinates engine initiations.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize widgets and sub-systems
  initApplication();
});

function initApplication() {
  // 1. Clock and Greeting initialization
  startClock();
  updateGreeting();
  setInterval(updateGreeting, 60000); // Check greeting every minute

  // 2. Tab Navigation logic
  setupTabs();

  // 3. Audio Initializer button binding
  const initBtn = document.getElementById('btn-init-audio');
  const overlay = document.getElementById('canvas-overlay');
  const masterMute = document.getElementById('master-mute');
  const statusLabel = document.getElementById('audio-status');

  initBtn.addEventListener('click', async () => {
    initBtn.disabled = true;
    initBtn.innerHTML = `<i class="animate-pulse" data-lucide="loader"></i> Starting...`;
    if (window.lucide) window.lucide.createIcons();

    try {
      // Start Web Audio Context
      await window.audioEngine.init();
      
      // Update UI Status
      statusLabel.textContent = "Online";
      statusLabel.className = "widget-status online";
      masterMute.disabled = false;
      
      // Hide canvas cover block
      overlay.style.opacity = 0;
      setTimeout(() => overlay.style.display = 'none', 500);

      // Replace Init button with running message
      initBtn.className = "btn btn-secondary";
      initBtn.innerHTML = `<i data-lucide="check-circle-2" style="color:var(--success)"></i> Engine Active`;
      if (window.lucide) window.lucide.createIcons();
      
    } catch(err) {
      console.error("Audio Context initialization failed:", err);
      initBtn.disabled = false;
      initBtn.innerHTML = `<i data-lucide="alert-circle"></i> Try Again`;
      if (window.lucide) window.lucide.createIcons();
    }
  });

  // 4. Bind master volume mute toggle button
  masterMute.addEventListener('click', () => {
    const isMuted = window.audioEngine.toggleMute();
    const muteIcon = masterMute.querySelector('i');
    
    if (isMuted) {
      muteIcon.setAttribute('data-lucide', 'volume-x');
      statusLabel.textContent = "Muted";
      statusLabel.className = "widget-status offline";
    } else {
      muteIcon.setAttribute('data-lucide', 'volume-2');
      statusLabel.textContent = "Online";
      statusLabel.className = "widget-status online";
    }
    
    if (window.lucide) window.lucide.createIcons();
  });

  // 5. Checkboxes bindings (toggling individual synthesisers)
  const nodeCheckboxes = {
    rain: document.getElementById('toggle-rain'),
    ocean: document.getElementById('toggle-ocean'),
    lofi: document.getElementById('toggle-lofi'),
    binaural: document.getElementById('toggle-binaural')
  };

  Object.keys(nodeCheckboxes).forEach(id => {
    nodeCheckboxes[id].addEventListener('change', (e) => {
      const active = e.target.checked;
      
      // Auto-init audio context on toggle if user didn't click engine start first
      if (active && window.audioEngine && !window.audioEngine.initialized) {
        initBtn.click();
      }

      window.audioEngine.toggleNode(id, active);
    });
  });

  // 6. Focus presets selection buttons
  const presetBtns = document.querySelectorAll('.preset-btn');
  presetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.preset;
      
      // Auto init if click preset
      if (preset !== 'mute-all' && window.audioEngine && !window.audioEngine.initialized) {
        initBtn.click();
      }

      applyPreset(preset, nodeCheckboxes);
    });
  });

  // 7. Fire up child interfaces (Canvas, Pomodoro, Kanban)
  window.canvasEngine.init();
  window.pomodoroEngine.init();
  window.kanbanEngine.init();

  // 8. Render Lucide Icon SVGs initially
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

/**
 * Handle Focus preset toggling
 */
function applyPreset(presetName, checkboxMap) {
  // Preset settings: [rain, ocean, lofi, binaural]
  const configurations = {
    stormy: { rain: true, ocean: false, lofi: false, binaural: false },
    deepfocus: { rain: false, ocean: false, lofi: false, binaural: true },
    coastline: { rain: false, ocean: true, lofi: false, binaural: false },
    'mute-all': { rain: false, ocean: false, lofi: false, binaural: false }
  };

  const config = configurations[presetName];
  if (!config) return;

  Object.keys(config).forEach(id => {
    const shouldPlay = config[id];
    checkboxMap[id].checked = shouldPlay;
    window.audioEngine.toggleNode(id, shouldPlay);
  });
}

/**
 * Tab view switching management
 */
function setupTabs() {
  const tabs = document.querySelectorAll('.nav-item');
  const panes = document.querySelectorAll('.tab-pane');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = tab.dataset.tab;
      
      tabs.forEach(t => t.classList.remove('active'));
      panes.forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      const targetPane = document.getElementById(`tab-${targetId}`);
      if (targetPane) targetPane.classList.add('active');

      // Trigger canvas resize recalculations if we toggle to soundstage
      if (targetId === 'soundstage') {
        window.canvasEngine.resize();
      }
    });
  });
}

/**
 * Update Header Greeting based on local system hour
 */
function updateGreeting() {
  const hour = new Date().getHours();
  const greetingEl = document.getElementById('dynamic-greeting');
  const subtitleEl = document.getElementById('dynamic-subtitle');
  
  let greeting = "Welcome to ZenFlow";
  let subtitle = "Craft your focus environment with spatial audio.";

  if (hour < 12) {
    greeting = "Good Morning!";
    subtitle = "Begin your morning with clean sounds and calm goals.";
  } else if (hour < 17) {
    greeting = "Good Afternoon!";
    subtitle = "Beat the midday slump. Stay locked in flow state.";
  } else {
    greeting = "Good Evening!";
    subtitle = "Unwind your thoughts and wrap up your daily tasks.";
  }

  greetingEl.textContent = greeting;
  subtitleEl.textContent = subtitle;
}

/**
 * Sidebar live clock display
 */
function startClock() {
  const clockEl = document.getElementById('current-time');
  const updateTime = () => {
    const now = new Date();
    let hours = now.getHours();
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    
    hours = hours % 12;
    hours = hours ? hours : 12; // The hour '0' should be '12'
    
    clockEl.innerHTML = `<i data-lucide="clock"></i> ${hours}:${minutes} ${ampm}`;
    
    // Refresh the single clock icon dynamically
    if (window.lucide) {
      window.lucide.createIcons();
    }
  };
  
  updateTime();
  setInterval(updateTime, 30000); // update every 30 seconds
}
