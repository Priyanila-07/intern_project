/**
 * ZenFlow Soundstage Canvas
 * Handles drawing the 2D spatial interface, drag & drop node physics,
 * visual particle waves, and linking to the Audio Engine.
 */

class ZenFlowCanvas {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.dpr = 1;
    this.width = 0;
    this.height = 0;
    
    // Drag and drop state
    this.draggedNodeId = null;
    this.mouse = { x: 0, y: 0 };
    
    // Visual settings
    this.listenerRadius = 16;
    this.nodeRadius = 22;
    this.hoveredNodeId = null;
    
    // Animation properties
    this.particles = [];
    this.animationId = null;
    this.pulseTime = 0;

    // Node configurations (will sync with audio.js normalized positions)
    this.canvasNodes = {
      rain: { label: "Heavy Rain", color: "#3b82f6", icon: "🌧️" },
      ocean: { label: "Ocean Waves", color: "#06b6d4", icon: "🌊" },
      lofi: { label: "Cosmic Drone", color: "#ec4899", icon: "✨" },
      binaural: { label: "Binaural Beats", color: "#8b5cf6", icon: "🧠" }
    };
  }

  init() {
    this.canvas = document.getElementById('soundstage-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    // Set size
    this.resize();
    window.addEventListener('resize', () => this.resize());
    
    // Setup inputs
    this.setupInteractions();
    
    // Setup Visualizer ribbon bars
    this.setupVisualizerRibbon();
    
    // Start loop
    this.tick();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    
    this.width = rect.width;
    this.height = rect.height;
    
    // Adjust canvas resolution for high-DPI displays
    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    
    this.ctx.scale(this.dpr, this.dpr);
  }

  setupVisualizerRibbon() {
    const container = document.getElementById('visualizer-bars');
    if (!container) return;
    
    container.innerHTML = '';
    for (let i = 0; i < 32; i++) {
      const bar = document.createElement('div');
      bar.className = 'vis-bar';
      container.appendChild(bar);
    }
  }

  /**
   * Translate Normalized Coordinates (-1.0 to 1.0) to Canvas Pixels
   */
  normalizedToPixels(nx, ny) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    
    // Fit spatial plane in a circle spanning 80% of shortest canvas dimension
    const scale = Math.min(this.width, this.height) * 0.38;
    
    return {
      x: cx + nx * scale,
      y: cy + ny * scale
    };
  }

  /**
   * Translate Canvas Pixels to Normalized Coordinates (-1.0 to 1.0)
   */
  pixelsToNormalized(px, py) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const scale = Math.min(this.width, this.height) * 0.38;
    
    return {
      x: Math.max(-1.0, Math.min(1.0, (px - cx) / scale)),
      y: Math.max(-1.0, Math.min(1.0, (py - cy) / scale))
    };
  }

  setupInteractions() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    };

    const handleStart = (pos) => {
      // Find if clicked on any node
      for (const id in this.canvasNodes) {
        const audioNode = window.audioEngine.nodes[id];
        if (!audioNode) continue;
        
        const pixelPos = this.normalizedToPixels(audioNode.x, audioNode.y);
        const dist = Math.hypot(pos.x - pixelPos.x, pos.y - pixelPos.y);
        
        if (dist <= this.nodeRadius + 10) {
          this.draggedNodeId = id;
          this.canvas.style.cursor = 'grabbing';
          
          // Trigger audio context initialization if not already done
          if (window.audioEngine && !window.audioEngine.initialized) {
            document.getElementById('btn-init-audio').click();
          }
          break;
        }
      }
    };

    const handleMove = (pos) => {
      this.mouse = pos;
      
      if (this.draggedNodeId) {
        const norm = this.pixelsToNormalized(pos.x, pos.y);
        window.audioEngine.updateNodeSpatial(this.draggedNodeId, norm.x, norm.y);
      } else {
        // Hover state check
        let hovered = null;
        for (const id in this.canvasNodes) {
          const audioNode = window.audioEngine.nodes[id];
          if (!audioNode) continue;
          
          const pixelPos = this.normalizedToPixels(audioNode.x, audioNode.y);
          const dist = Math.hypot(pos.x - pixelPos.x, pos.y - pixelPos.y);
          
          if (dist <= this.nodeRadius + 10) {
            hovered = id;
            break;
          }
        }
        this.hoveredNodeId = hovered;
        this.canvas.style.cursor = hovered ? 'grab' : 'default';
      }
    };

    const handleEnd = () => {
      this.draggedNodeId = null;
      this.canvas.style.cursor = this.hoveredNodeId ? 'grab' : 'default';
    };

    // Mouse Listeners
    this.canvas.addEventListener('mousedown', (e) => handleStart(getPos(e)));
    window.addEventListener('mousemove', (e) => handleMove(getPos(e)));
    window.addEventListener('mouseup', handleEnd);

    // Touch Listeners
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      handleStart(getPos(e));
    });
    this.canvas.addEventListener('touchmove', (e) => {
      handleMove(getPos(e));
    });
    this.canvas.addEventListener('touchend', handleEnd);
  }

  /**
   * Main Canvas Render Tick Loop
   */
  tick() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.pulseTime += 0.035;
    
    const cx = this.width / 2;
    const cy = this.height / 2;

    this.drawBackgroundRings(cx, cy);
    this.drawNodeLines(cx, cy);
    this.drawListener(cx, cy);
    this.drawNodes();
    
    // Render Audio Frequency Ribbon
    this.drawAudioVisualizerBars();

    this.animationId = requestAnimationFrame(() => this.tick());
  }

  drawBackgroundRings(cx, cy) {
    const scale = Math.min(this.width, this.height) * 0.38;
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
    this.ctx.lineWidth = 1.5;

    // Sub-grids
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, scale, 0, Math.PI * 2);
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.arc(cx, cy, scale * 0.65, 0, Math.PI * 2);
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.arc(cx, cy, scale * 0.3, 0, Math.PI * 2);
    this.ctx.stroke();

    // Axis lines
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.015)';
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy - scale);
    this.ctx.lineTo(cx, cy + scale);
    this.ctx.moveTo(cx - scale, cy);
    this.ctx.lineTo(cx + scale, cy);
    this.ctx.stroke();
  }

  drawNodeLines(cx, cy) {
    for (const id in this.canvasNodes) {
      const audioNode = window.audioEngine.nodes[id];
      if (!audioNode || !audioNode.active) continue;

      const p = this.normalizedToPixels(audioNode.x, audioNode.y);
      
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      this.ctx.lineWidth = 1;
      this.ctx.setLineDash([4, 6]);
      this.ctx.beginPath();
      this.ctx.moveTo(cx, cy);
      this.ctx.lineTo(p.x, p.y);
      this.ctx.stroke();
      this.ctx.setLineDash([]);
    }
  }

  drawListener(cx, cy) {
    // Pulse rings
    const ringPulse = (Math.sin(this.pulseTime) + 1) / 2;
    this.ctx.fillStyle = 'rgba(139, 92, 246, 0.04)';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, this.listenerRadius + (12 * ringPulse), 0, Math.PI * 2);
    this.ctx.fill();

    // Core body
    const grad = this.ctx.createRadialGradient(cx, cy, 0, cx, cy, this.listenerRadius);
    grad.addColorStop(0, '#a78bfa');
    grad.addColorStop(1, '#8b5cf6');

    this.ctx.fillStyle = grad;
    this.ctx.shadowBlur = 15;
    this.ctx.shadowColor = '#8b5cf6';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, this.listenerRadius, 0, Math.PI * 2);
    this.ctx.fill();
    
    // Reset shadow
    this.ctx.shadowBlur = 0;
  }

  drawNodes() {
    for (const id in this.canvasNodes) {
      const audioNode = window.audioEngine.nodes[id];
      if (!audioNode) continue;

      const visualNode = this.canvasNodes[id];
      const p = this.normalizedToPixels(audioNode.x, audioNode.y);
      
      const isActive = audioNode.active;
      const isHovered = this.hoveredNodeId === id || this.draggedNodeId === id;

      // Draw active orbital rings
      if (isActive) {
        this.drawActiveOrbit(p.x, p.y, visualNode.color);
      }

      // Border and Shadow
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, this.nodeRadius + 4, 0, Math.PI * 2);
      this.ctx.fillStyle = isActive ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.01)';
      this.ctx.strokeStyle = isActive ? visualNode.color : 'rgba(255,255,255,0.08)';
      this.ctx.lineWidth = isHovered ? 2.5 : 1.5;
      this.ctx.fill();
      this.ctx.stroke();

      // Draw Center Node
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, this.nodeRadius, 0, Math.PI * 2);
      this.ctx.fillStyle = isHovered ? 'rgba(13, 20, 35, 0.95)' : 'rgba(10, 15, 26, 0.85)';
      this.ctx.fill();

      // Text icon inside node
      this.ctx.font = '20px Arial';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(visualNode.icon, p.x, p.y);

      // Label text
      this.ctx.font = '11px Inter';
      this.ctx.fillStyle = isHovered || isActive ? '#ffffff' : 'rgba(255, 255, 255, 0.5)';
      this.ctx.fillText(visualNode.label, p.x, p.y + this.nodeRadius + 20);
    }
  }

  drawActiveOrbit(x, y, color) {
    this.ctx.strokeStyle = color;
    this.ctx.globalAlpha = 0.25;
    
    // Wave ripple pulse
    const rippleCount = 2;
    for (let i = 0; i < rippleCount; i++) {
      const t = (this.pulseTime * 0.6 + i / rippleCount) % 1;
      const r = this.nodeRadius + 6 + (t * 22);
      
      this.ctx.lineWidth = 1.5 * (1 - t);
      this.ctx.beginPath();
      this.ctx.arc(x, y, r, 0, Math.PI * 2);
      this.ctx.stroke();
    }
    
    this.ctx.globalAlpha = 1.0;
  }

  /**
   * Draw bottom visualizer panel frequency bars dynamically
   */
  drawAudioVisualizerBars() {
    const bars = document.querySelectorAll('.vis-bar');
    if (!bars || bars.length === 0) return;

    const engine = window.audioEngine;
    
    if (engine && engine.initialized && !engine.isMuted) {
      const dataArray = new Uint8Array(engine.analyser.frequencyBinCount);
      engine.analyser.getByteFrequencyData(dataArray);

      // Scale and map to the 32 div bars
      for (let i = 0; i < bars.length; i++) {
        // Average frequency mapping
        const val = dataArray[i * 2] || 0;
        const percentHeight = Math.max(10, (val / 255) * 100);
        bars[i].style.height = `${percentHeight}%`;
      }
    } else {
      // Idle wave state if music not initialized/playing
      for (let i = 0; i < bars.length; i++) {
        const timeOffset = this.pulseTime * 2 + i * 0.25;
        const waveHeight = (Math.sin(timeOffset) + 1) / 2 * 25 + 10;
        bars[i].style.height = `${waveHeight}%`;
      }
    }
  }
}

// Assign to window context
window.canvasEngine = new ZenFlowCanvas();
