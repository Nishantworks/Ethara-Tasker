const state = {
  token: localStorage.getItem("token"),
  user: JSON.parse(localStorage.getItem("user") || "null"),
  mode: "login",
  projects: [],
  tasks: [],
  selectedProjectId: localStorage.getItem("selectedProjectId") || "",
  timeStatus: null
};

const STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"];
const STATUS_LABELS = {
  TODO: "Todo",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done"
};

const $ = (selector) => document.querySelector(selector);
let clockInterval;

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: "Request failed" }));
    const details = error.errors?.map((item) => item.message).join(", ");
    throw new Error(details || error.message || "Request failed");
  }

  if (response.status === 204) {
    return null;
  }
  return response.json();
}

function setSession(data) {
  state.token = data.token;
  state.user = data.user;
  localStorage.setItem("token", state.token);
  localStorage.setItem("user", JSON.stringify(state.user));
}

function clearSession() {
  state.token = null;
  state.user = null;
  state.projects = [];
  state.tasks = [];
  state.selectedProjectId = "";
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("selectedProjectId");
}

function showMessage(message, type = "error") {
  const banner = $("#app-message");
  if (!banner) return;
  banner.textContent = message;
  banner.classList.toggle("hidden", !message);
  banner.dataset.type = type;
}

function setBusy(form, busy) {
  form.querySelectorAll("button, input, select").forEach((element) => {
    element.disabled = busy;
  });
}

function setMode(mode) {
  state.mode = mode;
  $("#login-tab").classList.toggle("active", mode === "login");
  $("#signup-tab").classList.toggle("active", mode === "signup");
  $("#name-field").classList.toggle("hidden", mode === "login");
  $("#auth-submit").textContent = mode === "login" ? "Login" : "Create account";
  $("#auth-title").textContent = mode === "login" ? "Welcome back" : "Create your workspace";
  $("#password").autocomplete = mode === "login" ? "current-password" : "new-password";
  $("#auth-message").textContent = "";
}

function renderShell() {
  const authed = Boolean(state.token && state.user);
  $("#auth-panel").classList.toggle("hidden", authed);
  $("#workspace").classList.toggle("hidden", !authed);
  if (authed) {
    $("#welcome").textContent = `${state.user.name}'s workspace`;
  }
}

function formatDuration(totalSeconds = 0) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${secs}`;
}

function getTaskSeconds(task) {
  const activeSeconds = task.timerStartedAt ? Math.floor((Date.now() - new Date(task.timerStartedAt).getTime()) / 1000) : 0;
  return (task.timeSpentSeconds || 0) + Math.max(0, activeSeconds);
}

function metric(label, value) {
  return `<article class="metric"><span>${label}</span><strong>${value}</strong></article>`;
}

function renderDashboard(data) {
  $("#metrics").innerHTML = [
    metric("Projects", data.summary.projects),
    metric("Tasks", data.summary.totalTasks),
    metric("Overdue", data.summary.overdueTasks),
    metric("Assigned to me", data.summary.assignedToMe),
    metric("Tracked", formatDuration(data.summary.trackedSeconds)),
    metric("Avg Complete", formatDuration(data.summary.averageCompletionSeconds))
  ].join("");
  $("#avg-task-time").textContent = formatDuration(data.summary.averageCompletionSeconds);
}

function renderTimeConsole() {
  const active = state.timeStatus?.activeSession;
  const activeSeconds = active ? Math.floor((Date.now() - new Date(active.punchedInAt).getTime()) / 1000) : 0;
  $("#session-state").textContent = active ? "Punched in and tracking" : "Not punched in";
  $("#session-clock").textContent = formatDuration(activeSeconds);
  $("#today-time").textContent = formatDuration((state.timeStatus?.todaySeconds || 0) + activeSeconds);
  $("#punch-in").disabled = Boolean(active);
  $("#punch-out").disabled = !active;
}

function startClock() {
  clearInterval(clockInterval);
  clockInterval = setInterval(() => {
    if (state.token) {
      renderTimeConsole();
      renderTasks();
    }
  }, 1000);
}

function activeProject() {
  return state.projects.find((project) => project.id === state.selectedProjectId) || state.projects[0] || null;
}

function setSelectedProject(projectId) {
  state.selectedProjectId = projectId || state.projects[0]?.id || "";
  if (state.selectedProjectId) {
    localStorage.setItem("selectedProjectId", state.selectedProjectId);
  }
}

function renderProjectOptions() {
  const options = state.projects
    .map((project) => `<option value="${project.id}">${escapeHtml(project.name)}</option>`)
    .join("");
  $("#task-project").innerHTML = options;
  $("#member-project").innerHTML = options;
  $("#task-project").disabled = state.projects.length === 0;
  $("#member-project").disabled = state.projects.length === 0;

  if (state.selectedProjectId) {
    $("#task-project").value = state.selectedProjectId;
    $("#member-project").value = state.selectedProjectId;
  }
}

function renderAssignees() {
  const project = activeProject();
  const members = project?.members || [];
  $("#task-assignee").innerHTML =
    `<option value="">Unassigned</option>` +
    members
      .map((member) => `<option value="${member.user.id}">${escapeHtml(member.user.name)}</option>`)
      .join("");
  $("#task-assignee").disabled = members.length === 0;
}

function renderProjects() {
  $("#project-count").textContent = state.projects.length;
  renderProjectOptions();
  renderAssignees();

  $("#projects").innerHTML =
    state.projects
      .map((project) => {
        const active = project.id === state.selectedProjectId;
        return `
          <article class="item">
            <div class="item-head">
              <p class="item-title">${escapeHtml(project.name)}</p>
              <span class="pill">${project.status}</span>
            </div>
            <p class="item-meta">${escapeHtml(project.description || "No description")} | ${project.members.length} members | ${project._count.tasks} tasks</p>
            <div class="item-actions">
              <button type="button" class="${active ? "active" : ""}" data-project="${project.id}">
                ${active ? "Selected" : "Select"}
              </button>
            </div>
          </article>
        `;
      })
      .join("") ||
    `<div class="empty-state"><strong>No projects yet</strong>Create your first project, then invite teammates and add tasks.</div>`;
}

function isOverdue(task) {
  return task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "DONE";
}

function renderTasks() {
  $("#task-count").textContent = state.tasks.length;
  $("#tasks").innerHTML =
    state.tasks
      .map((task) => {
        const dueText = task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "No due date";
        const pillClass = task.status === "DONE" ? "done" : isOverdue(task) ? "danger" : "";
        const assignee = task.assignee ? task.assignee.name : "Unassigned";
        const running = Boolean(task.timerStartedAt);
        const timerButton = task.status === "DONE"
          ? `<button type="button" disabled>Completed</button>`
          : `<button type="button" class="${running ? "active" : ""}" data-task-timer="${task.id}" data-action="${running ? "stop" : "start"}">
              ${running ? "Stop timer" : "Start timer"}
            </button>`;
        return `
          <article class="item">
            <div class="item-head">
              <p class="item-title">${escapeHtml(task.title)}</p>
              <span class="pill ${pillClass}">${STATUS_LABELS[task.status]}</span>
            </div>
            <p class="item-meta">${escapeHtml(task.project.name)} | ${task.priority} priority | ${dueText} | ${escapeHtml(assignee)}</p>
            <div class="task-time">
              <span>${running ? "Timer running" : "Task time"}</span>
              <strong>${formatDuration(getTaskSeconds(task))}</strong>
            </div>
            <div class="item-actions">
              ${timerButton}
              ${STATUSES.map(
                (status) =>
                  `<button type="button" class="${task.status === status ? "active" : ""}" data-task="${task.id}" data-status="${status}">${STATUS_LABELS[status]}</button>`
              ).join("")}
            </div>
          </article>
        `;
      })
      .join("") ||
    `<div class="empty-state"><strong>No tasks yet</strong>Add a task with a priority, status, and due date to start tracking work.</div>`;
}

function renderMembers() {
  const project = activeProject();
  const members = project?.members || [];
  $("#member-count").textContent = members.length;
  $("#members").innerHTML =
    members
      .map(
        (member) => `
          <article class="member-row">
            <div>
              <p class="member-name">${escapeHtml(member.user.name)}</p>
              <p class="member-email">${escapeHtml(member.user.email)}</p>
            </div>
            <span class="pill">${member.role}</span>
            <span class="item-meta">${member.user.role}</span>
          </article>
        `
      )
      .join("") ||
    `<div class="empty-state"><strong>No members selected</strong>Select a project to view and manage its team.</div>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function loadWorkspace() {
  if (!state.token) {
    renderShell();
    return;
  }

  renderShell();
  showMessage("");
  const [dashboard, projectData, taskData, timeData] = await Promise.all([
    api("/api/dashboard"),
    api("/api/projects"),
    api("/api/tasks"),
    api("/api/time/status")
  ]);
  state.projects = projectData.projects;
  state.tasks = taskData.tasks;
  state.timeStatus = timeData;

  if (!state.projects.some((project) => project.id === state.selectedProjectId)) {
    setSelectedProject(state.projects[0]?.id || "");
  }

  renderDashboard(dashboard);
  renderTimeConsole();
  startClock();
  renderProjects();
  renderTasks();
  renderMembers();
}

$("#login-tab").addEventListener("click", () => setMode("login"));
$("#signup-tab").addEventListener("click", () => setMode("signup"));

$("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#auth-message").textContent = "";
  setBusy(event.target, true);

  const body = {
    email: $("#email").value,
    password: $("#password").value
  };
  if (state.mode === "signup") {
    body.name = $("#name").value;
  }

  try {
    const data = await api(`/api/auth/${state.mode === "login" ? "login" : "signup"}`, {
      method: "POST",
      body: JSON.stringify(body)
    });
    setSession(data);
    await loadWorkspace();
  } catch (error) {
    $("#auth-message").textContent = error.message;
  } finally {
    setBusy(event.target, false);
  }
});

$("#logout").addEventListener("click", () => {
  clearSession();
  clearInterval(clockInterval);
  renderShell();
});

$("#punch-in").addEventListener("click", async () => {
  try {
    await api("/api/time/punch-in", { method: "POST" });
    await loadWorkspace();
  } catch (error) {
    showMessage(error.message);
  }
});

$("#punch-out").addEventListener("click", async () => {
  try {
    await api("/api/time/punch-out", { method: "POST" });
    await loadWorkspace();
  } catch (error) {
    showMessage(error.message);
  }
});

$("#project-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(event.target, true);
  try {
    const data = await api("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        name: $("#project-name").value,
        description: $("#project-description").value
      })
    });
    setSelectedProject(data.project.id);
    event.target.reset();
    await loadWorkspace();
  } catch (error) {
    showMessage(error.message);
  } finally {
    setBusy(event.target, false);
  }
});

$("#task-project").addEventListener("change", (event) => {
  setSelectedProject(event.target.value);
  $("#member-project").value = state.selectedProjectId;
  renderAssignees();
  renderMembers();
});

$("#member-project").addEventListener("change", (event) => {
  setSelectedProject(event.target.value);
  $("#task-project").value = state.selectedProjectId;
  renderAssignees();
  renderMembers();
});

$("#projects").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-project]");
  if (!button) return;
  setSelectedProject(button.dataset.project);
  renderProjects();
  renderMembers();
});

$("#task-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!$("#task-project").value) {
    showMessage("Create a project before adding tasks.");
    return;
  }

  setBusy(event.target, true);
  const due = $("#task-due").value;
  try {
    await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        projectId: $("#task-project").value,
        title: $("#task-title").value,
        assigneeId: $("#task-assignee").value || null,
        status: $("#task-status").value,
        priority: $("#task-priority").value,
        dueDate: due ? new Date(`${due}T00:00:00.000Z`).toISOString() : null
      })
    });
    event.target.reset();
    $("#task-project").value = state.selectedProjectId;
    await loadWorkspace();
  } catch (error) {
    showMessage(error.message);
  } finally {
    setBusy(event.target, false);
  }
});

$("#member-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!$("#member-project").value) {
    showMessage("Create a project before adding members.");
    return;
  }

  setBusy(event.target, true);
  try {
    await api(`/api/projects/${$("#member-project").value}/members`, {
      method: "POST",
      body: JSON.stringify({
        email: $("#member-email").value,
        role: $("#member-role").value
      })
    });
    event.target.reset();
    $("#member-project").value = state.selectedProjectId;
    await loadWorkspace();
  } catch (error) {
    showMessage(error.message);
  } finally {
    setBusy(event.target, false);
  }
});

$("#tasks").addEventListener("click", async (event) => {
  const timerButton = event.target.closest("button[data-task-timer]");
  if (timerButton) {
    try {
      await api(`/api/tasks/${timerButton.dataset.taskTimer}/timer/${timerButton.dataset.action}`, {
        method: "POST"
      });
      await loadWorkspace();
    } catch (error) {
      showMessage(error.message);
    }
    return;
  }

  const button = event.target.closest("button[data-task]");
  if (!button) return;
  try {
    await api(`/api/tasks/${button.dataset.task}`, {
      method: "PATCH",
      body: JSON.stringify({ status: button.dataset.status })
    });
    await loadWorkspace();
  } catch (error) {
    showMessage(error.message);
  }
});

setMode("login");
loadWorkspace().catch((error) => {
  clearSession();
  renderShell();
  $("#auth-message").textContent = error.message;
});
