(() => {
  if (window.__leetReviserHookInstalled) return;
  window.__leetReviserHookInstalled = true;

  const submittedPayloadById = new Map();
  const dispatchedSubmissionIds = new Set();

  function getSlugFromUrl(urlStr) {
    const m = String(urlStr || window.location.pathname).match(/\/problems\/([a-z0-9-]+)/i);
    return m ? m[1].toLowerCase() : null;
  }

  function handleCheckResponse(submissionId, json) {
    if (!json || typeof json !== "object") return;
    const isSuccess = json.state === "SUCCESS" || json.run_success === true;
    const isAccepted =
      json.status_msg === "Accepted" || Number(json.status_code) === 10;
    const allTestcasesPassed =
      json.total_testcases == null ||
      json.total_correct == null ||
      Number(json.total_correct) === Number(json.total_testcases);

    if (!isSuccess || !isAccepted || !allTestcasesPassed) return;

    const idKey = String(submissionId || json.submission_id || Date.now());
    if (dispatchedSubmissionIds.has(idKey)) return;
    dispatchedSubmissionIds.add(idKey);

    const submitInfo = submittedPayloadById.get(idKey) || {};
    let monacoCode = "";
    try {
      const models = window.monaco?.editor?.getModels?.();
      if (Array.isArray(models) && models.length > 0) {
        monacoCode = models[0].getValue() || "";
      }
    } catch {
      monacoCode = "";
    }

    window.postMessage(
      {
        source: "LEETREVISER_PAGE",
        type: "SUBMISSION_ACCEPTED",
        payload: {
          submissionId: idKey,
          slug: submitInfo.slug || getSlugFromUrl(window.location.pathname),
          lang: submitInfo.lang || json.pretty_lang || json.lang || "",
          code: submitInfo.code || monacoCode || "",
          runtime: json.status_runtime || "",
          memory: json.status_memory || "",
          runtimePercentile:
            typeof json.runtime_percentile === "number" ? json.runtime_percentile : null,
          memoryPercentile:
            typeof json.memory_percentile === "number" ? json.memory_percentile : null,
        },
      },
      "*"
    );
  }

  // 1. Intercept window.fetch
  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const requestInfo = args[0];
    const requestInit = args[1] || {};
    const url =
      typeof requestInfo === "string"
        ? requestInfo
        : requestInfo?.url
        ? requestInfo.url
        : String(requestInfo || "");
    const method = (
      requestInit.method ||
      (typeof requestInfo !== "string" ? requestInfo?.method : "GET") ||
      "GET"
    ).toUpperCase();

    let submitBody = null;
    if (method === "POST" && /\/problems\/[a-z0-9-]+\/submit\/?/i.test(url)) {
      try {
        if (typeof requestInit.body === "string") {
          submitBody = JSON.parse(requestInit.body);
        } else if (requestInfo && typeof requestInfo.clone === "function") {
          const text = await requestInfo.clone().text();
          if (text) submitBody = JSON.parse(text);
        }
      } catch {
        submitBody = null;
      }
    }

    const response = await originalFetch.apply(this, args);

    try {
      if (method === "POST" && /\/problems\/[a-z0-9-]+\/submit\/?/i.test(url) && response.ok) {
        const json = await response.clone().json();
        if (json && json.submission_id) {
          submittedPayloadById.set(String(json.submission_id), {
            slug: getSlugFromUrl(url),
            lang: submitBody?.lang || "",
            code: submitBody?.typed_code || "",
          });
        }
      }

      const checkMatch = url.match(/\/submissions\/detail\/(\d+)\/check\/?/i);
      if (checkMatch && response.ok) {
        const json = await response.clone().json();
        handleCheckResponse(checkMatch[1], json);
      }
    } catch {
      // Never disrupt LeetCode's fetch responses
    }

    return response;
  };

  // 2. Intercept XMLHttpRequest (fallback if LeetCode uses XHR)
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__lrMethod = String(method || "GET").toUpperCase();
    this.__lrUrl = String(url || "");
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    const method = this.__lrMethod;
    const url = this.__lrUrl || "";

    let parsedBody = null;
    if (method === "POST" && /\/problems\/[a-z0-9-]+\/submit\/?/i.test(url) && typeof body === "string") {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        parsedBody = null;
      }
    }

    this.addEventListener("load", () => {
      try {
        if (this.status >= 200 && this.status < 300) {
          if (method === "POST" && /\/problems\/[a-z0-9-]+\/submit\/?/i.test(url)) {
            const json = JSON.parse(this.responseText || "{}");
            if (json?.submission_id) {
              submittedPayloadById.set(String(json.submission_id), {
                slug: getSlugFromUrl(url),
                lang: parsedBody?.lang || "",
                code: parsedBody?.typed_code || "",
              });
            }
          }
          const checkMatch = url.match(/\/submissions\/detail\/(\d+)\/check\/?/i);
          if (checkMatch) {
            const json = JSON.parse(this.responseText || "{}");
            handleCheckResponse(checkMatch[1], json);
          }
        }
      } catch {
        // Ignore parse errors
      }
    });

    return originalSend.call(this, body);
  };
})();
