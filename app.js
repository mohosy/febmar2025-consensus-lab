const NODE_COUNT = 7;
const canvas = document.getElementById("clusterCanvas");
const ctx = canvas.getContext("2d");

const toggleBtn = document.getElementById("toggleBtn");
const electBtn = document.getElementById("electBtn");
const commandBtn = document.getElementById("commandBtn");
const randomFailBtn = document.getElementById("randomFailBtn");
const resetBtn = document.getElementById("resetBtn");

const termStat = document.getElementById("termStat");
const leaderStat = document.getElementById("leaderStat");
const healthyStat = document.getElementById("healthyStat");
const commitStat = document.getElementById("commitStat");
const eventLog = document.getElementById("eventLog");
const replicationTable = document.getElementById("replicationTable");

const state = {
  nodes: [],
  leaderId: null,
  term: 0,
  running: false,
  tickTimer: null,
  commandSeq: 1,
  maxCommitted: 0,
  events: []
};

function pushEvent(text) {
  const stamp = new Date().toLocaleTimeString();
  state.events.unshift(`[${stamp}] ${text}`);
  state.events = state.events.slice(0, 16);
}

function makeNode(id, x, y) {
  return {
    id,
    x,
    y,
    alive: true,
    role: "follower",
    currentTerm: 0,
    log: []
  };
}

function initCluster() {
  state.nodes = [];
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const r = Math.min(canvas.width, canvas.height) * 0.33;

  for (let i = 0; i < NODE_COUNT; i += 1) {
    const angle = (-Math.PI / 2) + (i / NODE_COUNT) * Math.PI * 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    state.nodes.push(makeNode(i + 1, x, y));
  }

  state.leaderId = null;
  state.term = 0;
  state.commandSeq = 1;
  state.maxCommitted = 0;
  state.events = [];
  pushEvent("Cluster initialized");
}

function aliveNodes() {
  return state.nodes.filter((n) => n.alive);
}

function nodeById(id) {
  return state.nodes.find((n) => n.id === id) || null;
}

function setLeader(nodeId) {
  state.leaderId = nodeId;
  state.nodes.forEach((node) => {
    if (!node.alive) {
      node.role = "down";
      return;
    }
    node.role = node.id === nodeId ? "leader" : "follower";
    node.currentTerm = state.term;
  });
}

function forceElection() {
  const alive = aliveNodes();
  if (alive.length < 3) {
    pushEvent("Election skipped: quorum unavailable");
    state.leaderId = null;
    state.nodes.forEach((n) => {
      n.role = n.alive ? "candidate" : "down";
    });
    return;
  }

  state.term += 1;
  const chosen = alive[Math.floor(Math.random() * alive.length)];
  setLeader(chosen.id);
  pushEvent(`Term ${state.term}: node-${chosen.id} elected leader`);
}

function replicateLogs() {
  const leader = nodeById(state.leaderId);
  if (!leader || !leader.alive || leader.role !== "leader") {
    return;
  }

  state.nodes.forEach((node) => {
    if (!node.alive || node.id === leader.id) {
      return;
    }

    if (node.log.length < leader.log.length) {
      const lag = Math.min(2, leader.log.length - node.log.length);
      for (let i = 0; i < lag; i += 1) {
        node.log.push(leader.log[node.log.length]);
      }
    }
  });

  const alive = aliveNodes();
  if (!alive.length) {
    return;
  }

  let committed = leader.log.length;
  for (let i = 0; i < leader.log.length; i += 1) {
    const replicated = alive.filter((n) => n.log.length > i).length;
    if (replicated < Math.floor(alive.length / 2) + 1) {
      committed = i;
      break;
    }
  }
  state.maxCommitted = committed;
}

function appendCommand() {
  const leader = nodeById(state.leaderId);
  if (!leader || !leader.alive) {
    pushEvent("Command rejected: no active leader");
    return;
  }

  const command = `set x=${state.commandSeq * 3}`;
  const entry = `t${state.term}:${command}`;
  leader.log.push(entry);
  state.commandSeq += 1;
  pushEvent(`Leader node-${leader.id} appended '${command}'`);
}

function randomFailureEvent() {
  const node = state.nodes[Math.floor(Math.random() * state.nodes.length)];
  node.alive = !node.alive;

  if (!node.alive) {
    node.role = "down";
    pushEvent(`node-${node.id} failed`);
    if (state.leaderId === node.id) {
      state.leaderId = null;
      pushEvent("Leader unavailable, election required");
    }
  } else {
    node.role = "follower";
    node.currentTerm = state.term;
    pushEvent(`node-${node.id} recovered`);
  }
}

function tick() {
  if (!state.leaderId || !nodeById(state.leaderId)?.alive) {
    forceElection();
  }

  replicateLogs();

  if (Math.random() > 0.62) {
    appendCommand();
  }

  if (Math.random() > 0.9) {
    randomFailureEvent();
  }

  render();
}

function toggleSimulation() {
  state.running = !state.running;
  toggleBtn.textContent = state.running ? "Pause" : "Start";

  if (state.running) {
    state.tickTimer = setInterval(tick, 900);
    pushEvent("Simulation started");
  } else {
    clearInterval(state.tickTimer);
    state.tickTimer = null;
    pushEvent("Simulation paused");
  }
}

function drawLinks() {
  for (let i = 0; i < state.nodes.length; i += 1) {
    for (let j = i + 1; j < state.nodes.length; j += 1) {
      const a = state.nodes[i];
      const b = state.nodes[j];
      ctx.strokeStyle = "rgba(159, 137, 221, 0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawLeaderPulses() {
  const leader = nodeById(state.leaderId);
  if (!leader || !leader.alive) {
    return;
  }

  state.nodes.forEach((node) => {
    if (!node.alive || node.id === leader.id) {
      return;
    }

    ctx.strokeStyle = "rgba(73, 220, 177, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(leader.x, leader.y);
    ctx.lineTo(node.x, node.y);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

function roleColor(node) {
  if (!node.alive) return "#5a5470";
  if (node.role === "leader") return "#49dcb1";
  if (node.role === "candidate") return "#f0b14b";
  return "#8f7bff";
}

function drawNodes() {
  state.nodes.forEach((node) => {
    ctx.beginPath();
    ctx.arc(node.x, node.y, 32, 0, Math.PI * 2);
    ctx.fillStyle = roleColor(node);
    ctx.fill();

    ctx.strokeStyle = "rgba(10, 11, 19, 0.8)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#090a11";
    ctx.font = "bold 13px Consolas, Monaco, monospace";
    const l1 = `N${node.id}`;
    const l2 = node.alive ? node.role : "down";
    ctx.fillText(l1, node.x - 12, node.y - 4);
    ctx.font = "11px Consolas, Monaco, monospace";
    ctx.fillText(l2, node.x - 20, node.y + 13);
  });
}

function renderStats() {
  const leader = nodeById(state.leaderId);
  termStat.textContent = String(state.term);
  leaderStat.textContent = leader && leader.alive ? `node-${leader.id}` : "-";
  healthyStat.textContent = String(aliveNodes().length);
  commitStat.textContent = String(state.maxCommitted);

  eventLog.innerHTML = "";
  state.events.forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = entry;
    eventLog.appendChild(li);
  });

  replicationTable.innerHTML = "";
  state.nodes.forEach((node) => {
    const row = document.createElement("div");
    row.className = "replication-row";
    row.innerHTML = `
      <strong>node-${node.id} (${node.alive ? node.role : "down"})</strong>
      <code>log[${node.log.length}] ${node.log.slice(-3).join(" | ") || "(empty)"}</code>
    `;
    replicationTable.appendChild(row);
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#100d1b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawLinks();
  drawLeaderPulses();
  drawNodes();
  renderStats();
}

function attachCanvasNodeToggle() {
  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;

    const hit = state.nodes.find((n) => Math.hypot(n.x - x, n.y - y) <= 32);
    if (!hit) {
      return;
    }

    hit.alive = !hit.alive;
    if (!hit.alive) {
      hit.role = "down";
      pushEvent(`node-${hit.id} manually failed`);
      if (state.leaderId === hit.id) {
        state.leaderId = null;
      }
    } else {
      hit.role = "follower";
      hit.currentTerm = state.term;
      pushEvent(`node-${hit.id} manually recovered`);
    }
    render();
  });
}

toggleBtn.addEventListener("click", () => {
  toggleSimulation();
  render();
});

electBtn.addEventListener("click", () => {
  forceElection();
  replicateLogs();
  render();
});

commandBtn.addEventListener("click", () => {
  appendCommand();
  replicateLogs();
  render();
});

randomFailBtn.addEventListener("click", () => {
  randomFailureEvent();
  render();
});

resetBtn.addEventListener("click", () => {
  if (state.tickTimer) {
    clearInterval(state.tickTimer);
    state.tickTimer = null;
  }
  state.running = false;
  toggleBtn.textContent = "Start";
  initCluster();
  render();
});

attachCanvasNodeToggle();
initCluster();
render();
