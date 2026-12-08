(() => {
  if (typeof window.__leetReviserCleanup === "function") {
    try {
      window.__leetReviserCleanup();
    } catch {
      // Ignore cleanup errors from previously invalidated script
    }
  }

  let active = true;
  const handledSubmissions = new Set();
  let lastSyncedKey = "";
  let lastSyncedAt = 0;
  let lastSubmitClickAt = 0;
  let isEnabled = true;

  function hasValidRuntime() {
    try {
      return (
        active &&
        typeof chrome !== "undefined" &&
        Boolean(chrome?.runtime?.id && chrome?.runtime?.sendMessage)
      );
    } catch {
      return false;
    }
  }

  function safeCleanup() {
    active = false;
    document.removeEventListener("click", onDocumentClick, true);
    document.removeEventListener("keydown", onDocumentKeydown, true);
    window.removeEventListener("message", onWindowMessage);
    observer.disconnect();
    try {
      if (typeof chrome !== "undefined" && chrome?.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(onStorageChanged);
      }
    } catch {
      // Context already invalidated
    }
  }

  window.__leetReviserCleanup = safeCleanup;

  function onStorageChanged(changes, area) {
    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }
    if (area === "local" && changes.isEnabled) {
      isEnabled = changes.isEnabled.newValue !== false;
    }
  }

  try {
    if (hasValidRuntime() && chrome?.storage?.local) {
      chrome.storage.local.get({ isEnabled: true }, (data) => {
        if (hasValidRuntime()) {
          isEnabled = data?.isEnabled !== false;
        }
      });
      chrome.storage.onChanged.addListener(onStorageChanged);
    }
  } catch {
    safeCleanup();
    return;
  }

  function getSlugFromPath() {
    const match = window.location.pathname.match(/\/problems\/([a-z0-9-]+)/i);
    return match ? match[1].toLowerCase() : null;
  }

  function stripHtml(html) {
    const div = document.createElement("div");
    const formattedHtml = (html || "")
      .replace(/<sup>(.*?)<\/sup>/gi, "^$1")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|pre|h[1-6])>/gi, "\n");
    div.innerHTML = formattedHtml;
    return (div.textContent || div.innerText || "")
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, 8000);
  }

  async function fetchLeetCodeQuestionMeta(slug) {
    try {
      const res = await fetch("https://leetcode.com/graphql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: `
            query questionData($titleSlug: String!) {
              question(titleSlug: $titleSlug) {
                questionFrontendId
                title
                difficulty
                content
                topicTags { name }
              }
            }
          `,
          variables: { titleSlug: slug },
        }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const q = json?.data?.question;
      if (!q) return null;
      return {
        leetcodeNumber: q.questionFrontendId ? Number(q.questionFrontendId) : null,
        title: q.title,
        difficulty: q.difficulty,
        description: stripHtml(q.content),
        topics: Array.isArray(q.topicTags) ? q.topicTags.map((t) => t.name) : [],
      };
    } catch {
      return null;
    }
  }

  async function fetchSubmissionDetails(submissionId) {
    const numericId = Number(submissionId);
    if (!Number.isInteger(numericId) || numericId <= 0) return null;
    try {
      const res = await fetch("https://leetcode.com/graphql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: `
            query submissionDetails($submissionId: Int!) {
              submissionDetails(submissionId: $submissionId) {
                code
                runtimeDisplay
                memoryDisplay
                runtimePercentile
                memoryPercentile
                lang {
                  name
                  verboseName
                }
              }
            }
          `,
          variables: { submissionId: numericId },
        }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const details = json?.data?.submissionDetails;
      if (!details?.code) return null;
      return {
        code: details.code,
        lang: details.lang?.verboseName || details.lang?.name || "",
        runtime: details.runtimeDisplay || "",
        memory: details.memoryDisplay || "",
        runtimePercentile:
          typeof details.runtimePercentile === "number" ? details.runtimePercentile : null,
        memoryPercentile:
          typeof details.memoryPercentile === "number" ? details.memoryPercentile : null,
      };
    } catch {
      return null;
    }
  }

  function extractDomFallback(slug) {
    const heading =
      document.querySelector('[data-cy="question-title"]')?.textContent ||
      document.querySelector("div.text-title-large a")?.textContent ||
      document.title.replace(" - LeetCode", "");

    const numMatch = (heading || "").match(/^(\d+)\.\s*(.+)$/);
    const leetcodeNumber = numMatch ? Number(numMatch[1]) : null;
    const title = numMatch ? numMatch[2].trim() : (heading || slug).trim();

    const pageText = (document.body.innerText || "").slice(0, 2500);
    let difficulty = "Medium";
    if (/\bEasy\b/.test(pageText)) difficulty = "Easy";
    else if (/\bHard\b/.test(pageText)) difficulty = "Hard";

    const codeLines = Array.from(document.querySelectorAll(".view-line")).map((el) =>
      (el.textContent || "").replace(/\u00a0/g, " ")
    );

    const langBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      /^(C\+\+|Python3?|Java|JavaScript|TypeScript|Go|Rust|C#|C|Swift|Kotlin|Dart|Ruby|Scala|PHP)$/i.test(
        (b.textContent || "").trim()
      )
    );

    return {
      leetcodeNumber,
      title,
      difficulty,
      description: "",
      topics: [],
      language: langBtn ? langBtn.textContent.trim() : "",
      code: codeLines.join("\n").slice(0, 20000),
    };
  }

  function showToast(text, problemUrl, isError = false) {
    const existing = document.getElementById("leetreviser-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "leetreviser-toast";
    toast.style.cssText = [
      "position:fixed",
      "bottom:20px",
      "right:20px",
      "z-index:999999",
      "max-width:360px",
      "padding:12px 16px",
      "border-radius:12px",
      `background:${isError ? "#2E161C" : "#282828"}`,
      `border:1px solid ${isError ? "#4F212B" : "#FFA116"}`,
      `color:${isError ? "#FF375F" : "#EFF1F6"}`,
      "font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif",
      "font-size:13px",
      "line-height:1.4",
      "box-shadow:0 12px 30px rgba(0,0,0,0.45)",
    ].join(";");

    const msgSpan = document.createElement("div");
    msgSpan.style.fontWeight = "600";
    msgSpan.textContent = text;
    toast.appendChild(msgSpan);

    if (problemUrl && !isError) {
      const link = document.createElement("a");
      link.href = problemUrl;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = "Open in LeetReviser →";
      link.style.cssText =
        "display:inline-block;margin-top:6px;font-size:12px;font-weight:700;color:#FFA116;text-decoration:none;";
      toast.appendChild(link);
    }

    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 6000);
  }

  async function syncProblem({
    submissionId,
    slugOverride,
    lang,
    code,
    runtime,
    memory,
    runtimePercentile,
    memoryPercentile,
    note,
  }) {
    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }
    if (!isEnabled) return;

    const slug = slugOverride || getSlugFromPath();
    if (!slug) return;

    const [meta, subDetails] = await Promise.all([
      fetchLeetCodeQuestionMeta(slug),
      fetchSubmissionDetails(submissionId),
    ]);
    const dom = extractDomFallback(slug);

    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }

    const exactCode = subDetails?.code || code || dom.code || "";
    const exactLang = subDetails?.lang || lang || dom.language || "";
    const exactRuntime = subDetails?.runtime || runtime || "";
    const exactMemory = subDetails?.memory || memory || "";
    const exactRtPct = subDetails?.runtimePercentile ?? runtimePercentile ?? null;
    const exactMemPct = subDetails?.memoryPercentile ?? memoryPercentile ?? null;

    const now = Date.now();
    const dedupeKey = submissionId ? `${slug}:${submissionId}` : `${slug}:${exactLang}`;
    if (dedupeKey === lastSyncedKey && now - lastSyncedAt < 8000) {
      return;
    }
    lastSyncedKey = dedupeKey;
    lastSyncedAt = now;

    const payload = {
      slug,
      leetcodeNumber: meta?.leetcodeNumber ?? dom.leetcodeNumber,
      title: meta?.title || dom.title,
      url: `https://leetcode.com/problems/${slug}/`,
      difficulty: meta?.difficulty || dom.difficulty,
      topics: meta?.topics && meta.topics.length > 0 ? meta.topics : dom.topics,
      description: meta?.description || dom.description,
      language: exactLang,
      code: exactCode,
      accepted: true,
      runtime: exactRuntime,
      memory: exactMemory,
      runtimePercentile: exactRtPct,
      memoryPercentile: exactMemPct,
      confidence: "medium",
      note: note || "Accepted on LeetCode",
      source: "manual",
    };

    try {
      chrome.runtime.sendMessage({ type: "RECORD_SUBMISSION", payload }, (response) => {
        if (!hasValidRuntime()) return;
        if (chrome.runtime.lastError) {
          showToast("LeetReviser: Extension disconnected. Reload LeetCode tab.", null, true);
          return;
        }
        if (response?.ok) {
          const serverUrl = response.result?.serverUrl || "http://localhost:3001";
          const savedProblem = response.result?.problem;
          const problemSlug = savedProblem?.slug;
          const problemTitle = savedProblem?.title || payload.title || "Question";
          const isFirst = response.result?.isFirstSolve;
          const revIncremented = response.result?.revisionIncremented;
          const revCount = savedProblem?.revisionCount || 1;
          const toastText = isFirst
            ? `${problemTitle} (${exactLang || "Code"}) added`
            : revIncremented
            ? `${problemTitle} (${exactLang || "Code"}) revised · #${revCount}`
            : response.result?.message || `${problemTitle} updated`;
          const openUrl = problemSlug ? `${serverUrl}/${problemSlug}` : serverUrl;
          showToast(toastText, openUrl, false);
        } else {
          showToast(
            `LeetReviser: ${response?.error || "Local server is offline"}`,
            null,
            true
          );
        }
      });
    } catch {
      safeCleanup();
    }
  }

  function onDocumentClick(e) {
    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }
    const btn = e.target?.closest?.("button");
    if (!btn) return;
    const locator = btn.getAttribute("data-e2e-locator") || "";
    const text = (btn.textContent || "").trim();
    if (locator === "console-submit-button" || /^submit$/i.test(text)) {
      lastSubmitClickAt = Date.now();
    }
  }

  function onDocumentKeydown(e) {
    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      lastSubmitClickAt = Date.now();
    }
  }

  function onWindowMessage(event) {
    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== "LEETREVISER_PAGE" || data.type !== "SUBMISSION_ACCEPTED") {
      return;
    }

    const {
      submissionId,
      slug,
      lang,
      code,
      runtime,
      memory,
      runtimePercentile,
      memoryPercentile,
    } = data.payload || {};
    const dedupeId = String(submissionId || `${slug}:${Date.now()}`);
    if (handledSubmissions.has(dedupeId)) return;
    handledSubmissions.add(dedupeId);

    const metricsNote = [
      "Accepted on LeetCode",
      runtime ? `Runtime: ${runtime}` : "",
      memory ? `Memory: ${memory}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    syncProblem({
      submissionId,
      slugOverride: slug,
      lang,
      code,
      runtime,
      memory,
      runtimePercentile,
      memoryPercentile,
      note: metricsNote,
    });
  }

  const observer = new MutationObserver(() => {
    if (!hasValidRuntime()) {
      safeCleanup();
      return;
    }
    if (!isEnabled) return;
    if (Date.now() - lastSubmitClickAt > 90000) return;

    const resultEl =
      document.querySelector('[data-e2e-locator="submission-result"]') ||
      document.querySelector('[data-cy="submission-result"]');

    const resultText = resultEl?.textContent || "";
    if (
      resultEl &&
      /\bAccepted\b/i.test(resultText) &&
      !/wrong answer|time limit|runtime error|compile error|memory limit|output limit/i.test(
        resultText
      )
    ) {
      syncProblem({ note: "Accepted on LeetCode" });
    }
  });

  document.addEventListener("click", onDocumentClick, true);
  document.addEventListener("keydown", onDocumentKeydown, true);
  window.addEventListener("message", onWindowMessage);

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
