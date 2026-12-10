const API_BASE = '/api/v1';

// DOM Elements
const taskListEl = document.getElementById('task-list');
const apiLogEl = document.getElementById('api-log');
const createTaskForm = document.getElementById('create-task-form');

const statTotalEl = document.getElementById('stat-total');
const statPendingEl = document.getElementById('stat-pending');
const statProgressEl = document.getElementById('stat-progress');
const statCompletedEl = document.getElementById('stat-completed');

const filterSearch = document.getElementById('filter-search');
const filterPriority = document.getElementById('filter-priority');
const filterStatus = document.getElementById('filter-status');
const btnApplyFilters = document.getElementById('btn-apply-filters');
const btnRefresh = document.getElementById('btn-refresh');
const btnClearLog = document.getElementById('btn-clear-log');

// Log Output Helper
function logApiCall(method, url, status, data) {
  const timestamp = new Date().toLocaleTimeString();
  const logMessage = `[${timestamp}] ${method} ${url} (Status: ${status})\n${JSON.stringify(data, null, 2)}\n\n`;
  apiLogEl.textContent = logMessage + apiLogEl.textContent;
}

// Fetch Stats
async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE}/stats`);
    const result = await res.json();
    
    if (result.success) {
      const { total, byStatus } = result.data;
      statTotalEl.textContent = total;
      statPendingEl.textContent = byStatus.PENDING || 0;
      statProgressEl.textContent = byStatus.IN_PROGRESS || 0;
      statCompletedEl.textContent = byStatus.COMPLETED || 0;
    }
  } catch (err) {
    console.error('Error fetching stats:', err);
  }
}

// Fetch Tasks
async function fetchTasks() {
  try {
    const params = new URLSearchParams();
    if (filterSearch.value.trim()) params.append('search', filterSearch.value.trim());
    if (filterPriority.value) params.append('priority', filterPriority.value);
    if (filterStatus.value) params.append('status', filterStatus.value);

    const url = `${API_BASE}/tasks?${params.toString()}`;
    const res = await fetch(url);
    const result = await res.json();

    logApiCall('GET', url, res.status, result);

    if (result.success) {
      renderTaskList(result.data);
    } else {
      taskListEl.innerHTML = `<div class="loading" style="color: var(--danger)">Error: ${result.message}</div>`;
    }
  } catch (err) {
    taskListEl.innerHTML = `<div class="loading" style="color: var(--danger)">Failed to connect to backend server.</div>`;
  }
}

// Render Task List DOM
function renderTaskList(tasks) {
  if (!tasks || tasks.length === 0) {
    taskListEl.innerHTML = '<div class="loading">No tasks found matching your criteria.</div>';
    return;
  }

  taskListEl.innerHTML = tasks.map(task => `
    <div class="task-item" id="task-${task.id}">
      <div class="task-info">
        <div class="task-title">#${task.id} - ${escapeHtml(task.title)}</div>
        ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
        <div class="task-meta">
          <span class="tag tag-${task.priority}">Priority: ${task.priority}</span>
          <span class="tag tag-${task.status}">Status: ${task.status}</span>
        </div>
      </div>
      <div class="task-actions">
        <select onchange="updateTaskStatus(${task.id}, this.value)">
          <option value="PENDING" ${task.status === 'PENDING' ? 'selected' : ''}>PENDING</option>
          <option value="IN_PROGRESS" ${task.status === 'IN_PROGRESS' ? 'selected' : ''}>IN_PROGRESS</option>
          <option value="COMPLETED" ${task.status === 'COMPLETED' ? 'selected' : ''}>COMPLETED</option>
        </select>
        <button class="btn btn-sm btn-danger" onclick="deleteTask(${task.id})">Delete</button>
      </div>
    </div>
  `).join('');
}

// Helper: Escape HTML
function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Create Task Handler
createTaskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('title').value;
  const description = document.getElementById('description').value;
  const priority = document.getElementById('priority').value;
  const status = document.getElementById('status').value;

  try {
    const res = await fetch(`${API_BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description, priority, status })
    });
    const result = await res.json();
    logApiCall('POST', `${API_BASE}/tasks`, res.status, result);

    if (result.success) {
      createTaskForm.reset();
      fetchTasks();
      fetchStats();
    } else {
      alert(`Error: ${result.message}\n${(result.errors || []).join('\n')}`);
    }
  } catch (err) {
    alert('Failed to create task.');
  }
});

// Update Status Handler
window.updateTaskStatus = async function(id, newStatus) {
  try {
    const res = await fetch(`${API_BASE}/tasks/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    const result = await res.json();
    logApiCall('PATCH', `${API_BASE}/tasks/${id}/status`, res.status, result);

    if (result.success) {
      fetchTasks();
      fetchStats();
    } else {
      alert(`Error: ${result.message}`);
    }
  } catch (err) {
    alert('Failed to update status.');
  }
};

// Delete Task Handler
window.deleteTask = async function(id) {
  if (!confirm(`Are you sure you want to delete task #${id}?`)) return;

  try {
    const res = await fetch(`${API_BASE}/tasks/${id}`, {
      method: 'DELETE'
    });
    const result = await res.json();
    logApiCall('DELETE', `${API_BASE}/tasks/${id}`, res.status, result);

    if (result.success) {
      fetchTasks();
      fetchStats();
    } else {
      alert(`Error: ${result.message}`);
    }
  } catch (err) {
    alert('Failed to delete task.');
  }
};

// Event Listeners
btnApplyFilters.addEventListener('click', () => { fetchTasks(); });
btnRefresh.addEventListener('click', () => { fetchTasks(); fetchStats(); });
btnClearLog.addEventListener('click', () => { apiLogEl.textContent = 'Log cleared.'; });

// Initial Load
fetchTasks();
fetchStats();
