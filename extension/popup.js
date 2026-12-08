const toggleBtn = document.getElementById("toggle-btn");
const solvedCountEl = document.getElementById("solved-count");
const dueCountEl = document.getElementById("due-count");
const serverDot = document.getElementById("server-dot");
const serverStatusEl = document.getElementById("server-status");
const openAppLink = document.getElementById("open-app");

let currentEnabled = true;

function sendToBackground(message, callback) {
  try {
    if (typeof chrome !== "undefined" && chrome?.runtime?.sendMessage) {
      chrome.runtime.sendMessage(message, (res) => {
        if (chrome.runtime.lastError) return;
        callback?.(res);
      });
    }
  } catch {
    // Ignore if popup closes mid-message
  }
}

function render(status) {
  currentEnabled = status.isEnabled !== false;
  toggleBtn.textContent = currentEnabled ? "ON" : "OFF";
  toggleBtn.className = `toggle-btn ${currentEnabled ? "toggle-on" : "toggle-off"}`;

  solvedCountEl.textContent = String(status.totalProblems ?? 0);
  dueCountEl.textContent = String(status.dueToday ?? 0);

  if (status.serverOnline) {
    openAppLink.href = status.serverUrl;
    if (!status.authenticated) {
      serverDot.className = "dot dot-offline";
      serverStatusEl.textContent = "Sign in at LeetReviser to sync";
    } else {
      serverDot.className = "dot dot-online";
      serverStatusEl.textContent = currentEnabled
        ? "Auto-capture active"
        : "Auto-capture paused (OFF)";
    }
  } else {
    serverDot.className = "dot dot-offline";
    serverStatusEl.textContent = "Server offline (start npm run dev)";
  }
}

toggleBtn.addEventListener("click", () => {
  sendToBackground({ type: "SET_ENABLED", enabled: !currentEnabled }, (res) => {
    if (res?.ok) render(res);
  });
});

sendToBackground({ type: "GET_STATUS" }, (res) => {
  if (res?.ok) render(res);
});
