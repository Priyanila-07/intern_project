/**
 * ZenFlow Kanban Board
 * Implements native HTML5 Drag and Drop API for managing focus tasks.
 * Includes modal control for creation/editing, and CRUD localStorage operations.
 */

class ZenFlowKanban {
  constructor() {
    this.tasks = [];
    this.draggedTaskId = null;
    
    // DOM Selectors
    this.modal = null;
    this.form = null;
    this.statusInput = null;
    this.editIdInput = null;
    
    // Column elements
    this.columns = {
      todo: null,
      progress: null,
      done: null
    };
  }

  init() {
    this.modal = document.getElementById('task-modal');
    this.form = document.getElementById('task-form');
    this.statusInput = document.getElementById('task-status-input');
    this.editIdInput = document.getElementById('task-edit-id');
    
    this.columns.todo = document.getElementById('tasks-todo');
    this.columns.progress = document.getElementById('tasks-progress');
    this.columns.done = document.getElementById('tasks-done');

    this.loadTasks();
    this.setupListeners();
    this.render();
  }

  setupListeners() {
    // Add task buttons on headers
    const addBtns = document.querySelectorAll('.btn-add-task');
    addBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const colStatus = e.currentTarget.dataset.status;
        this.openModal(colStatus);
      });
    });

    // Close modal actions
    document.getElementById('btn-close-modal').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-cancel-task').addEventListener('click', () => this.closeModal());
    
    // Form submit
    this.form.addEventListener('submit', (e) => this.handleFormSubmit(e));

    // Setup drag zones
    const colContainers = document.querySelectorAll('.kanban-column');
    colContainers.forEach(col => {
      const listEl = col.querySelector('.task-list');
      const status = col.querySelector('.btn-add-task').dataset.status;

      listEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        col.style.background = 'rgba(139, 92, 246, 0.05)';
      });

      listEl.addEventListener('dragenter', (e) => {
        e.preventDefault();
      });

      listEl.addEventListener('dragleave', () => {
        col.style.background = 'rgba(13, 20, 35, 0.35)';
      });

      listEl.addEventListener('drop', (e) => {
        e.preventDefault();
        col.style.background = 'rgba(13, 20, 35, 0.35)';
        
        if (this.draggedTaskId) {
          this.moveTask(this.draggedTaskId, status);
          this.draggedTaskId = null;
        }
      });
    });
  }

  openModal(status = 'todo', editId = '') {
    this.form.reset();
    this.statusInput.value = status;
    this.editIdInput.value = editId;
    
    const submitBtn = document.getElementById('btn-submit-task');
    const modalTitle = this.modal.querySelector('.modal-header h3');

    if (editId) {
      modalTitle.textContent = "Edit Task";
      submitBtn.textContent = "Save Changes";
      
      const task = this.tasks.find(t => t.id === editId);
      if (task) {
        document.getElementById('task-title').value = task.title;
        document.getElementById('task-desc').value = task.desc;
        document.getElementById('task-priority').value = task.priority;
      }
    } else {
      modalTitle.textContent = "Add New Task";
      submitBtn.textContent = "Create Task";
    }

    this.modal.classList.add('active');
  }

  closeModal() {
    this.modal.classList.remove('active');
  }

  handleFormSubmit(e) {
    e.preventDefault();
    
    const id = this.editIdInput.value;
    const title = document.getElementById('task-title').value.trim();
    const desc = document.getElementById('task-desc').value.trim();
    const priority = document.getElementById('task-priority').value;
    const status = this.statusInput.value;

    if (!title) return;

    if (id) {
      // Edit mode
      const idx = this.tasks.findIndex(t => t.id === id);
      if (idx !== -1) {
        this.tasks[idx].title = title;
        this.tasks[idx].desc = desc;
        this.tasks[idx].priority = priority;
      }
    } else {
      // Create mode
      const newTask = {
        id: this.generateUUID(),
        title,
        desc,
        priority,
        status
      };
      this.tasks.push(newTask);
    }

    this.saveTasks();
    this.closeModal();
    this.render();
  }

  deleteTask(id) {
    if (confirm("Are you sure you want to delete this task?")) {
      this.tasks = this.tasks.filter(t => t.id !== id);
      this.saveTasks();
      this.render();
    }
  }

  moveTask(id, targetStatus) {
    const idx = this.tasks.findIndex(t => t.id === id);
    if (idx !== -1 && this.tasks[idx].status !== targetStatus) {
      this.tasks[idx].status = targetStatus;
      this.saveTasks();
      this.render();
    }
  }

  render() {
    // Clear list elements
    Object.keys(this.columns).forEach(key => {
      this.columns[key].innerHTML = '';
    });

    const counters = { todo: 0, progress: 0, done: 0 };

    this.tasks.forEach(task => {
      const col = this.columns[task.status];
      if (!col) return;

      counters[task.status]++;

      // Create card structure
      const card = document.createElement('div');
      card.className = 'task-card';
      card.draggable = true;
      card.dataset.id = task.id;
      
      card.innerHTML = `
        <div class="task-header">
          <span class="task-priority-badge badge-${task.priority}">${task.priority}</span>
          <div class="task-actions">
            <button class="task-act-btn edit-task" title="Edit task">
              <i data-lucide="edit-3"></i>
            </button>
            <button class="task-act-btn delete-task" title="Delete task">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>
        <h4>${this.escapeHTML(task.title)}</h4>
        ${task.desc ? `<p>${this.escapeHTML(task.desc)}</p>` : ''}
      `;

      // Event listeners for dragging
      card.addEventListener('dragstart', (e) => {
        this.draggedTaskId = task.id;
        card.classList.add('dragging');
        e.dataTransfer.setData('text/plain', task.id);
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });

      // Actions inside card
      card.querySelector('.edit-task').addEventListener('click', (e) => {
        e.stopPropagation();
        this.openModal(task.status, task.id);
      });

      card.querySelector('.delete-task').addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteTask(task.id);
      });

      col.appendChild(card);
    });

    // Update headers counters
    document.getElementById('count-todo').textContent = counters.todo;
    document.getElementById('count-progress').textContent = counters.progress;
    document.getElementById('count-done').textContent = counters.done;

    // Refresh lucide icons
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  generateUUID() {
    return 'task-' + Math.random().toString(36).substr(2, 9);
  }

  escapeHTML(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  saveTasks() {
    localStorage.setItem('zenflow_tasks', JSON.stringify(this.tasks));
  }

  loadTasks() {
    const data = localStorage.getItem('zenflow_tasks');
    if (data) {
      this.tasks = JSON.parse(data);
    } else {
      // Default placeholder tasks
      this.tasks = [
        {
          id: 'def-1',
          title: 'Explore the Spatial Audio Canvas',
          desc: 'Drag the sound source circles around the headphone avatar at the center to change depth, panning, and volume.',
          priority: 'medium',
          status: 'todo'
        },
        {
          id: 'def-2',
          title: 'Start a Pomodoro interval',
          desc: 'Switch to Focus Timer, set it to work, and study with custom soundscapes.',
          priority: 'high',
          status: 'progress'
        },
        {
          id: 'def-3',
          title: 'Finish ZenFlow setup',
          desc: 'Initialize the application code base on XAMPP server.',
          priority: 'low',
          status: 'done'
        }
      ];
      this.saveTasks();
    }
  }
}

// Assign to window context
window.kanbanEngine = new ZenFlowKanban();
