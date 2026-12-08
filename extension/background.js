const PREDEFINED_SERVERS = [
  "http://localhost:3001",
  "http://localhost:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:3000",
];

async function detectLiveServer() {
  for (const baseUrl of PREDEFINED_SERVERS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${baseUrl}/api/health`, {
        signal: controller.signal,
        credentials: "include",
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        return { baseUrl, authenticated: Boolean(json.authenticated) };
      }
    } catch {
      // Try next port
    }
  }
  return null;
}

async function getServerStatus() {
  const { isEnabled } = await chrome.storage.local.get({ isEnabled: true });
  const live = await detectLiveServer();
  if (!live) {
    await chrome.action.setBadgeText({ text: "" });
    return {
      isEnabled: isEnabled !== false,
      serverOnline: false,
      authenticated: false,
      serverUrl: PREDEFINED_SERVERS[0],
      totalProblems: 0,
      totalRevisions: 0,
      dueToday: 0,
    };
  }

  if (!live.authenticated) {
    await chrome.action.setBadgeText({ text: "" });
    return {
      isEnabled: isEnabled !== false,
      serverOnline: true,
      authenticated: false,
      serverUrl: live.baseUrl,
      totalProblems: 0,
      totalRevisions: 0,
      dueToday: 0,
    };
  }

  try {
    const res = await fetch(`${live.baseUrl}/api/problems`, { credentials: "include" });
    if (res.status === 401) {
      return {
        isEnabled: isEnabled !== false,
        serverOnline: true,
        authenticated: false,
        serverUrl: live.baseUrl,
        totalProblems: 0,
        totalRevisions: 0,
        dueToday: 0,
      };
    }
    const data = await res.json();
    const summary = data?.summary || {};
    const totalProblems = Number(summary.totalProblems || 0);
    const totalRevisions = Number(summary.totalRevisions || 0);
    const dueToday = Number(summary.dueToday || 0);

    await chrome.action.setBadgeBackgroundColor({
      color: isEnabled !== false ? "#FFA116" : "#52525B",
    });
    await chrome.action.setBadgeText({
      text: totalProblems > 0 ? String(totalProblems) : "",
    });

    return {
      isEnabled: isEnabled !== false,
      serverOnline: true,
      authenticated: true,
      serverUrl: live.baseUrl,
      totalProblems,
      totalRevisions,
      dueToday,
    };
  } catch {
    return {
      isEnabled: isEnabled !== false,
      serverOnline: false,
      authenticated: false,
      serverUrl: live.baseUrl,
      totalProblems: 0,
      totalRevisions: 0,
      dueToday: 0,
    };
  }
}

async function postSubmission(payload) {
  const { isEnabled } = await chrome.storage.local.get({ isEnabled: true });
  if (isEnabled === false) {
    throw new Error("Extension tracking is OFF");
  }

  const live = await detectLiveServer();
  if (!live) {
    throw new Error("LeetReviser server is offline (checked ports 3001 & 3000)");
  }
  if (!live.authenticated) {
    throw new Error("Sign in at LeetReviser first");
  }

  const response = await fetch(`${live.baseUrl}/api/submissions`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }

  await getServerStatus();
  return { ...data, serverUrl: live.baseUrl };
}

async function injectIntoExistingLeetCodeTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: "https://leetcode.com/problems/*" });
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["page-hook.js"],
          world: "MAIN",
        });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content.js"],
          world: "ISOLATED",
        });
      } catch {
        // Ignore individual suspended or restricted tabs
      }
    }
  } catch {
    // Ignore tab query errors
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("leetreviser-status-sync", { periodInMinutes: 15 });
  injectIntoExistingLeetCodeTabs();
  getServerStatus();
});

chrome.runtime.onStartup.addListener(() => {
  getServerStatus();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "leetreviser-status-sync") {
    getServerStatus();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "RECORD_SUBMISSION") {
    postSubmission(message.payload)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === "GET_STATUS") {
    getServerStatus()
      .then((status) => sendResponse({ ok: true, ...status }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === "SET_ENABLED") {
    chrome.storage.local.set({ isEnabled: Boolean(message.enabled) }, () => {
      getServerStatus().then((status) => sendResponse({ ok: true, ...status }));
    });
    return true;
  }
});
