const API_PATH = "/api/v1/content-analysis";
const STORAGE_KEY = "truthdesk.apiBaseUrl";

const form = document.querySelector("#analysis-form");
const settingsForm = document.querySelector("#settings-form");
const apiUrlInput = document.querySelector("#api-url");
const urlInput = document.querySelector("#content-url");
const notice = document.querySelector("#notice");
const result = document.querySelector("#result");
const analyzeButton = document.querySelector("#analyze-button");

apiUrlInput.value = window.localStorage.getItem(STORAGE_KEY) || "";

settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = apiUrlInput.value.trim();
  if (!value) {
    window.localStorage.removeItem(STORAGE_KEY);
    setNotice("已清除 API 地址；分析功能仍需等待后端上线。", "info");
    return;
  }

  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("unsupported protocol");
    }
    window.localStorage.setItem(STORAGE_KEY, parsed.origin);
    apiUrlInput.value = parsed.origin;
    setNotice("API 地址已保存。后端分析接口尚未接入，保存地址不会产生分析结果。", "info");
  } catch {
    setNotice("请输入有效的 HTTP 或 HTTPS API 地址。", "error");
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();
  if (!isPublicWebUrl(url)) {
    setNotice("请输入以 http:// 或 https:// 开头的有效公开网页链接。", "error");
    return;
  }

  const apiBaseUrl = window.localStorage.getItem(STORAGE_KEY);
  if (!apiBaseUrl) {
    setNotice("分析 API 尚未接入。请勿把此页面的内容当作事实核验结果。", "info");
    return;
  }

  analyzeButton.disabled = true;
  setNotice("正在请求你配置的分析服务……", "info");
  try {
    const response = await fetch(`${apiBaseUrl}${API_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.detail || `分析服务返回 HTTP ${response.status}`);
    }
    if (payload.status !== "success") {
      throw new Error(payload.message || "分析服务尚未提供可用结果");
    }
    renderResult(payload);
    setNotice("分析结果已返回。请继续核对原始来源与证据。", "success");
  } catch (error) {
    setNotice(`无法完成分析：${error.message}`, "error");
  } finally {
    analyzeButton.disabled = false;
  }
});

function isPublicWebUrl(value) {
  try {
    const parsed = new URL(value);
    return ["http:", "https:"].includes(parsed.protocol) &&
      parsed.hostname.includes(".") &&
      !["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

function setNotice(message, tone) {
  notice.textContent = message;
  notice.className = `notice notice-${tone}`;
}

function renderResult(payload) {
  result.replaceChildren();
  result.className = "analysis-result";

  const summary = document.createElement("section");
  summary.className = "result-summary";
  addTextBlock(summary, "核验摘要", payload.summary || payload.verdict || "服务未提供摘要。");
  if (payload.confidence !== undefined) {
    addTextBlock(summary, "证据置信度", String(payload.confidence));
  }
  result.append(summary);

  const timelineItems = Array.isArray(payload.timeline) ? payload.timeline : [];
  if (timelineItems.length) {
    const timeline = document.createElement("section");
    timeline.className = "result-block";
    addHeading(timeline, "事件时间线");
    const list = document.createElement("div");
    list.className = "timeline";
    for (const item of timelineItems) {
      const entry = document.createElement("article");
      entry.className = "timeline-item";
      const time = document.createElement("div");
      time.className = "timeline-date";
      time.textContent = item.time || "时间未明确";
      entry.append(time);
      addTextBlock(entry, "", item.event || item.description || "缺少事件描述。");
      appendSources(entry, item.sources);
      list.append(entry);
    }
    timeline.append(list);
    result.append(timeline);
  }

  const perspectives = payload.perspectives || {};
  const perspectiveLabels = [
    ["official_policy", "官方政策"],
    ["commercial_incentives", "商业逐利"],
    ["public_fairness", "民生公正"],
    ["unverified_inferences", "待证推断（不等于事实）"],
  ];
  for (const [key, label] of perspectiveLabels) {
    const item = perspectives[key];
    if (!item) continue;
    const section = document.createElement("section");
    section.className = "result-block";
    addHeading(section, label);
    addTextBlock(section, "", typeof item === "string" ? item : item.summary || "未提供说明。");
    appendSources(section, item.sources);
    result.append(section);
  }

  appendSources(result, payload.sources);
}

function addHeading(parent, text) {
  const heading = document.createElement("h3");
  heading.textContent = text;
  parent.append(heading);
}

function addTextBlock(parent, headingText, text) {
  if (headingText) addHeading(parent, headingText);
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  parent.append(paragraph);
}

function appendSources(parent, sources) {
  if (!Array.isArray(sources) || !sources.length) return;
  const list = document.createElement("ul");
  for (const source of sources) {
    const url = typeof source === "string" ? source : source.url;
    if (!url) continue;
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = safeSourceUrl(url);
    link.textContent = typeof source === "string" ? source : source.title || url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "source-link";
    item.append(link);
    list.append(item);
  }
  if (list.childElementCount) parent.append(list);
}

function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}
