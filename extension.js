// Roam Plugin Suite 0.1.0 | tasks | ca4cf7d8870a91d786026c009efaa778cc8586d3

// packages/core/src/roam.ts
var value = (x, name) => x[name] ?? x[`:${name}`] ?? x[name.split("/").at(-1)];
function normalizeBlock(raw) {
  const page = value(raw, "block/page");
  const parents = value(raw, "block/parents");
  const directParents = value(raw, "block/_children");
  return {
    uid: String(value(raw, "block/uid") ?? ""),
    text: String(value(raw, "block/string") ?? ""),
    pageUid: page ? value(page, "block/uid") : void 0,
    pageTitle: page ? value(page, "node/title") : void 0,
    created: value(raw, "create/time"),
    edited: value(raw, "edit/time"),
    order: value(raw, "block/order"),
    parents: Array.isArray(parents) ? parents.map((p) => value(p, "block/uid")) : [],
    parentUid: Array.isArray(directParents) && directParents[0] ? value(directParents[0], "block/uid") : void 0,
    children: Array.isArray(value(raw, "block/children")) ? value(raw, "block/children").map(normalizeBlock).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : void 0
  };
}
function normalizePage(raw) {
  return {
    uid: value(raw, "block/uid"),
    title: value(raw, "node/title"),
    created: value(raw, "create/time"),
    edited: value(raw, "edit/time")
  };
}
var blockPattern = "[:block/uid :block/string :block/order :create/time :edit/time {:block/page [:block/uid :node/title]} {:block/parents [:block/uid]} {:block/_children [:block/uid]} {:block/children ...}]";
var flatPattern = "[:block/uid :block/string :block/order :create/time :edit/time {:block/page [:block/uid :node/title]} {:block/parents [:block/uid]} {:block/_children [:block/uid]} {:block/children [:block/uid :block/string :block/order]}]";
var pagePattern = "[:block/uid :node/title :create/time :edit/time]";
function currentGraph() {
  const match = globalThis.location?.hash.match(/^#\/(app|offline)\/([^/?#]+)/);
  if (!match) return void 0;
  try {
    return `${match[1]}:${decodeURIComponent(match[2])}`;
  } catch {
    return `${match[1]}:${match[2]}`;
  }
}
function makeRoamClient(api, isActive = () => true) {
  if (!api?.q || !api?.pull) throw new Error("Roam API is unavailable");
  let graph = currentGraph();
  const checkGraph = () => {
    if (!isActive()) throw new Error("Roam extension is no longer active");
    const current = currentGraph();
    if (typeof window !== "undefined" && !current) throw new Error("Roam graph is not ready");
    if (graph === void 0) graph = current;
    else if (current !== graph) throw new Error("Roam graph changed; reopen the extension before continuing");
  };
  const client = {
    async allPages() {
      checkGraph();
      const rows = await api.q(`[:find (pull ?p ${pagePattern}) :where [?p :node/title]]`);
      checkGraph();
      return rows.map(([p]) => normalizePage(p));
    },
    async allBlocks() {
      checkGraph();
      const rows = await api.q(`[:find (pull ?b ${flatPattern}) :where [?b :block/string]]`);
      checkGraph();
      return rows.map(([b]) => normalizeBlock(b));
    },
    async getBlock(uid) {
      checkGraph();
      const b = await api.pull(blockPattern, [":block/uid", uid]);
      checkGraph();
      return b ? normalizeBlock(b) : void 0;
    },
    async getPage(title) {
      checkGraph();
      const p = await api.pull(pagePattern, [":node/title", title]);
      checkGraph();
      return p ? normalizePage(p) : void 0;
    },
    async ensurePage(title) {
      const existing = await client.getPage(title);
      if (existing) return existing;
      const uid = client.uid();
      checkGraph();
      await api.createPage({ page: { title, uid } });
      const actual = await client.getPage(title);
      if (!actual) throw new Error("Page creation was not confirmed");
      return actual;
    },
    async createBlock(parentUid, text, order = "last") {
      checkGraph();
      const uid = client.uid();
      await api.createBlock({ location: { "parent-uid": parentUid, order }, block: { uid, string: text } });
      const actual = await client.getBlock(uid);
      if (!actual || actual.text !== text) throw new Error("Block creation was not confirmed");
      return uid;
    },
    async updateBlock(uid, text) {
      checkGraph();
      await api.updateBlock({ block: { uid, string: text } });
      const actual = await client.getBlock(uid);
      if (!actual || actual.text !== text) throw new Error("Block update was not confirmed");
    },
    async deleteBlock(uid) {
      checkGraph();
      await api.deleteBlock({ block: { uid } });
      if (await client.getBlock(uid)) throw new Error("Block deletion was not confirmed");
    },
    async moveBlock(uid, parentUid, order = "last") {
      checkGraph();
      await api.moveBlock({ location: { "parent-uid": parentUid, order }, block: { uid } });
      const actual = await client.getBlock(uid);
      if (!actual || actual.parentUid !== parentUid || typeof order === "number" && actual.order !== order) throw new Error("Block move was not confirmed");
    },
    async open(uid, sidebar = false) {
      checkGraph();
      if (sidebar) await api.ui.rightSidebar.addWindow({ window: { type: "block", "block-uid": uid } });
      else {
        const page = await api.pull("[:node/title]", [":block/uid", uid]);
        checkGraph();
        if (page && value(page, "node/title")) await api.ui.mainWindow.openPage({ page: { uid } });
        else await api.ui.mainWindow.openBlock({ block: { uid } });
      }
    },
    todayTitle(date = /* @__PURE__ */ new Date()) {
      if (api.util?.dateToPageTitle) return api.util.dateToPageTitle(date);
      const d = date.getDate();
      const suffix = d % 100 >= 11 && d % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[d % 10] ?? "th";
      return `${date.toLocaleString("en-US", { month: "long" })} ${d}${suffix}, ${date.getFullYear()}`;
    },
    uid() {
      return api.util?.generateUID?.() ?? crypto.randomUUID().replaceAll("-", "").slice(0, 9);
    }
  };
  return client;
}

// packages/core/src/index.ts
var baseCss = `
.rr-suite-backdrop{position:fixed;inset:0;background:#0005;z-index:10000;display:grid;place-items:center;padding:24px}
.rr-suite-panel{color:var(--rr-suite-fg,#243333);background:var(--rr-suite-bg,#fff);width:min(1080px,96vw);max-height:90vh;border-radius:12px;box-shadow:0 20px 80px #0004;display:flex;flex-direction:column;border:1px solid #8a9b9b55;font:14px/1.6 system-ui,sans-serif}
.rr-suite-panel header{display:flex;align-items:center;justify-content:space-between;padding:15px 22px;border-bottom:1px solid #8a9b9b55}
.rr-suite-panel h2{font-size:20px;margin:0}.rr-suite-panel h3{font-size:16px;margin:12px 0}
.rr-suite-body{overflow:auto;padding:20px;min-height:100px}.rr-suite-body input,.rr-suite-body textarea,.rr-suite-body select{font:inherit;border:1px solid #8a9b9b99;border-radius:6px;padding:7px 9px;background:inherit;color:inherit;max-width:100%}
.rr-suite-body textarea{width:100%;min-height:100px}.rr-suite-panel button{font:inherit;padding:6px 12px;border:1px solid #8a9b9b88;border-radius:6px;background:transparent;color:inherit;cursor:pointer;margin:3px}.rr-suite-panel button:disabled{opacity:.45;cursor:default}
.rr-suite-panel button:hover{background:#8a9b9b22}.rr-suite-panel :focus-visible{outline:2px solid #3a9779;outline-offset:2px}
.rr-suite-panel table{width:100%;border-collapse:collapse}.rr-suite-panel th,.rr-suite-panel td{text-align:left;border-bottom:1px solid #8a9b9b55;padding:8px;vertical-align:top}
.rr-suite-panel label{display:inline-flex;align-items:center;gap:8px;margin:7px}.rr-suite-panel .error{color:#bd3131}.rr-suite-panel .muted{opacity:.72}.rr-suite-panel .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.rr-suite-notice{position:fixed;bottom:25px;right:25px;max-width:450px;z-index:10010;background:#203c32;color:#fff;padding:12px 18px;border-radius:8px}
@media(prefers-color-scheme:dark){.rr-suite-panel{--rr-suite-bg:#202a2a;--rr-suite-fg:#e5eeee}}`;
function definePlugin(definition) {
  let disposers = /* @__PURE__ */ new Set();
  let alive = false;
  let generation = 0;
  const unload = () => {
    generation++;
    alive = false;
    const previous = disposers;
    disposers = /* @__PURE__ */ new Set();
    for (const fn of [...previous].reverse()) {
      try {
        fn();
      } catch {
      }
    }
    previous.clear();
  };
  return {
    async onload({ extensionAPI }) {
      unload();
      alive = true;
      const loadGeneration = generation, localDisposers = disposers;
      const isActive = () => alive && generation === loadGeneration;
      let currentPanel;
      const api = globalThis.roamAlphaAPI;
      const cleanup = (fn) => {
        if (isActive()) localDisposers.add(fn);
        else {
          try {
            fn();
          } catch {
          }
        }
        return () => {
          localDisposers.delete(fn);
        };
      };
      const storage = {
        get(key, fallback) {
          const v = extensionAPI.settings.get(key);
          return v == null ? fallback : v;
        },
        async set(key, value2) {
          if (!isActive()) throw new Error("Roam extension is no longer active");
          await extensionAPI.settings.set(key, value2);
          if (!isActive()) throw new Error("Roam extension is no longer active");
          if (JSON.stringify(extensionAPI.settings.get(key)) !== JSON.stringify(value2)) throw new Error("Roam settings save was not confirmed");
        }
      };
      const t = (zh, en) => storage.get("language", navigator.language.startsWith("zh") ? "zh" : "en") === "zh" ? zh : en;
      const otherPanel = (event) => {
        if (event.detail !== definition.id) currentPanel?.();
      };
      document.addEventListener("roam-suite:open-panel", otherPanel);
      cleanup(() => document.removeEventListener("roam-suite:open-panel", otherPanel));
      extensionAPI.settings.panel?.create({ tabTitle: definition.title[1], settings: [{ id: "language", name: "\u8BED\u8A00 / Language", action: { type: "select", items: ["zh", "en"], onChange: (value2) => storage.set("language", value2) } }] });
      const style = document.createElement("style");
      style.dataset.roamSuite = definition.id;
      style.textContent = baseCss;
      document.head.append(style);
      cleanup(() => style.remove());
      const ctx = {
        id: definition.id,
        t,
        storage,
        roam: makeRoamClient(api, isActive),
        cleanup,
        command(zh, en, callback) {
          if (!isActive()) return;
          const label = `[Roam Suite] ${t(zh, en)}`;
          const wrapped = async () => {
            if (!isActive()) return;
            try {
              await callback();
            } catch (e) {
              ctx.notice("\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u8F93\u5165\u6216\u8FDE\u63A5\u3002", `Operation failed: ${e instanceof Error ? e.message : "unknown error"}`, true);
            }
          };
          api.ui.commandPalette.addCommand({ label, callback: wrapped });
          cleanup(() => api.ui.commandPalette.removeCommand({ label }));
        },
        openPanel(zh, en, render) {
          if (!isActive()) return () => {
          };
          document.dispatchEvent(new CustomEvent("roam-suite:open-panel", { detail: definition.id }));
          currentPanel?.();
          const overlay = document.createElement("div");
          overlay.className = "rr-suite-backdrop";
          overlay.dataset.rrSuitePanel = definition.id;
          const dialog = document.createElement("section");
          dialog.className = "rr-suite-panel";
          dialog.setAttribute("role", "dialog");
          dialog.setAttribute("aria-modal", "true");
          const headingId = `rr-suite-${definition.id}-heading`;
          dialog.setAttribute("aria-labelledby", headingId);
          const header = document.createElement("header");
          const heading = document.createElement("h2");
          heading.id = headingId;
          heading.textContent = t(zh, en);
          const button2 = document.createElement("button");
          button2.textContent = t("\u5173\u95ED", "Close");
          button2.setAttribute("aria-label", t("\u5173\u95ED\u5BF9\u8BDD\u6846", "Close dialog"));
          const body = document.createElement("div");
          body.className = "rr-suite-body";
          header.append(heading, button2);
          dialog.append(header, body);
          overlay.append(dialog);
          const prior = document.activeElement;
          let renderCleanup;
          let closed = false;
          let unregisterClose = () => {
          };
          const close = () => {
            if (closed) return;
            closed = true;
            try {
              renderCleanup?.();
            } finally {
              renderCleanup = void 0;
              unregisterClose();
              overlay.remove();
              if (prior?.isConnected) prior.focus();
              if (currentPanel === close) currentPanel = void 0;
            }
          };
          currentPanel = close;
          button2.onclick = close;
          overlay.addEventListener("mousedown", (e) => {
            if (e.target === overlay) close();
          });
          overlay.addEventListener("keydown", (e) => {
            if (e.key === "Escape") close();
            if (e.key === "Tab") {
              const nodes = [...dialog.querySelectorAll('button:not(:disabled),input,select,textarea,a[href],[tabindex="0"]')].filter((x) => !x.hidden);
              if (!nodes.length) return;
              const first = nodes[0], last = nodes[nodes.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }
          });
          document.body.append(overlay);
          unregisterClose = cleanup(close);
          renderCleanup = render(body, close);
          if (closed) {
            renderCleanup?.();
            renderCleanup = void 0;
          } else button2.focus();
          return close;
        },
        listen(target, event, handler, options) {
          if (!isActive()) return;
          target.addEventListener(event, handler, options);
          cleanup(() => target.removeEventListener(event, handler, options));
        },
        interval(fn, ms) {
          if (!isActive()) return 0;
          const timer = window.setInterval(() => {
            if (isActive()) fn();
          }, ms);
          cleanup(() => clearInterval(timer));
          return timer;
        },
        notice(zh, en, isError = false) {
          if (!isActive()) return;
          const el2 = document.createElement("div");
          el2.className = "rr-suite-notice";
          el2.role = isError ? "alert" : "status";
          el2.textContent = t(zh, en);
          document.body.append(el2);
          let unregister = () => {
          };
          const timer = window.setTimeout(() => {
            el2.remove();
            unregister();
          }, 6500);
          unregister = cleanup(() => {
            clearTimeout(timer);
            el2.remove();
          });
        }
      };
      try {
        await definition.setup(ctx);
      } catch (error) {
        if (isActive()) unload();
        throw error;
      }
    },
    onunload: unload
  };
}

// packages/knowledge/src/references.ts
function maskNonReferences(text) {
  const out = text.split("");
  const mask = (start, end) => {
    for (let i = start; i < end; i++) if (out[i] !== "\n") out[i] = " ";
  };
  const fences = /(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n/g;
  let fence;
  while (fence = fences.exec(text)) {
    const start = fence.index + fence[1].length;
    const marker2 = fence[2];
    const closing = new RegExp(`^\\s*${marker2[0]}{${marker2.length},}\\s*$`, "gm");
    closing.lastIndex = fences.lastIndex;
    const end = closing.exec(text);
    mask(start, end ? closing.lastIndex : text.length);
    fences.lastIndex = end ? closing.lastIndex : text.length;
  }
  let visible = out.join("");
  const inline = /(`+)([^\n]*?)\1/g;
  let match;
  while (match = inline.exec(visible)) mask(match.index, inline.lastIndex);
  visible = out.join("");
  for (let i = 0; i < visible.length - 1; i++) if (visible[i] === "\\") {
    mask(i, i + 2);
    i++;
  }
  visible = out.join("");
  const targets = /\]\((?:\\.|[^)\n])*\)/g;
  while (match = targets.exec(visible)) mask(match.index + 2, targets.lastIndex - 1);
  return out.join("");
}
function extractReferences(text) {
  const visible = maskNonReferences(text);
  const refs = [];
  for (let i = 0; i < visible.length; ) {
    const hash = visible[i] === "#" && (i === 0 || /[\s([{"',;:]/.test(visible[i - 1]));
    const begin = hash ? i + 1 : i;
    if (visible.startsWith("[[", begin)) {
      let depth = 1, cursor = begin + 2;
      for (; cursor < visible.length && depth; cursor++) {
        if (visible.startsWith("[[", cursor)) {
          depth++;
          cursor++;
        } else if (visible.startsWith("]]", cursor)) {
          depth--;
          cursor++;
        }
      }
      if (depth === 0) {
        const value2 = text.slice(begin + 2, cursor - 2).trim();
        if (value2) refs.push({ kind: hash ? "tag" : "page", value: value2, start: i, end: cursor });
        i = cursor;
        continue;
      }
    }
    if (visible.startsWith("((", i)) {
      const end = visible.indexOf("))", i + 2);
      if (end >= 0) {
        const value2 = visible.slice(i + 2, end).trim();
        if (/^[a-zA-Z0-9_-]{9}$/.test(value2) || /^[0-9a-fA-F-]{36}$/.test(value2)) {
          refs.push({ kind: "block", value: value2, start: i, end: end + 2 });
          i = end + 2;
          continue;
        }
      }
    }
    if (hash) {
      const tag = visible.slice(i + 1).match(/^[^\s#\[\](){}<>"'`,.;:!?，。；：！？]+/u)?.[0];
      if (tag) {
        refs.push({ kind: "tag", value: tag, start: i, end: i + 1 + tag.length });
        i += tag.length + 1;
        continue;
      }
    }
    i++;
  }
  return refs;
}

// packages/tasks/src/model.ts
var marker = /^(\s*)(?:\{\{\s*\[\[(TODO|DONE)\]\]\s*\}\}|\{\{\s*(TODO|DONE)\s*\}\}|(TODO|DONE|DOING|NOW|LATER|WAITING)\b)\s*/;
var months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function dateKey(date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
var civilDate = (year, month, day) => {
  const date = new Date(2e3, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
};
function parseDate(value2) {
  if (!value2) return void 0;
  const raw = value2.trim().replace(/^\[\[|\]\]$/g, "");
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(raw);
  let year, month, day;
  if (match) [, year, month, day] = match.map(Number);
  else {
    match = /^([A-Za-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(raw);
    if (!match) return void 0;
    month = months.indexOf(match[1].toLowerCase()) + 1;
    if (!month) month = months.findIndex((item) => item.slice(0, 3) === match[1].toLowerCase()) + 1;
    day = Number(match[2]);
    year = Number(match[3]);
  }
  const date = civilDate(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? dateKey(date) : void 0;
}
function localDate(key) {
  const parsed = parseDate(key);
  if (!parsed) throw new Error(`Invalid date: ${key}`);
  const [y, m, d] = parsed.split("-").map(Number);
  return civilDate(y, m - 1, d);
}
function addDays(key, count) {
  const date = localDate(key);
  date.setDate(date.getDate() + count);
  return dateKey(date);
}
function weekStart(key, firstDay = 1) {
  return addDays(key, -((localDate(key).getDay() - firstDay + 7) % 7));
}
function datesBetween(start, end) {
  if (!parseDate(start) || !parseDate(end) || start > end) return [];
  const result = [];
  for (let key = start; key <= end; key = addDays(key, 1)) {
    if (result.length >= 3660) throw new Error("Date range exceeds ten years");
    result.push(key);
  }
  return result;
}
function attributeEntries(text) {
  const original = text.split("\n");
  return maskNonReferences(text).split("\n").flatMap((line, index) => {
    const match = /^\s*([\w-]+)::/.exec(line);
    return match ? [{ key: match[1].toLowerCase(), value: original[index].slice(match[0].length).trim(), line: index }] : [];
  });
}
function attributeLines(text) {
  const attrs = /* @__PURE__ */ new Map();
  for (const entry of attributeEntries(text)) if (!attrs.has(entry.key)) attrs.set(entry.key, entry.value);
  return attrs;
}
function blockAttributes(block, blocks = []) {
  const children = /* @__PURE__ */ new Map();
  for (const child of block.children ?? []) children.set(child.uid, child);
  for (const child of blocks) if (child.parentUid === block.uid) children.set(child.uid, child);
  const attrs = attributeLines(block.text);
  for (const child of [...children.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
    if (!/^\s*[\w-]+::[^\n]*\s*$/.test(maskNonReferences(child.text))) continue;
    for (const [key, value2] of attributeLines(child.text)) if (!attrs.has(key)) attrs.set(key, value2);
  }
  return attrs;
}
function indexChildren(blocks) {
  const map = new Map(blocks.map((block) => [block.uid, { ...block, children: [...block.children ?? []] }]));
  for (const block of map.values()) block.children = block.children.map((child) => map.get(child.uid) ?? child);
  for (const block of map.values()) {
    const parent = block.parentUid ? map.get(block.parentUid) : void 0;
    if (parent && !parent.children.some((child) => child.uid === block.uid)) parent.children.push(block);
  }
  return [...map.values()];
}
function extractTags(text) {
  return [...new Set(extractReferences(text).filter((ref) => ref.kind === "tag").map((ref) => ref.value))];
}
function taskState(text) {
  const match = marker.exec(maskNonReferences(text).split("\n")[0]);
  return match?.[2] ?? match?.[3] ?? match?.[4];
}
function readTask(block, blocks = []) {
  const state = taskState(block.text);
  if (!state) return void 0;
  const attrs = blockAttributes(block, blocks);
  let date, dateSource;
  const schedule = attrs.get("scheduled");
  const deadline = attrs.get("deadline");
  const visible = maskNonReferences(block.text);
  const imported = /(?:SCHEDULED|DEADLINE):\s*<(\d{4}-\d{2}-\d{2})/.exec(visible);
  if (schedule !== void 0) {
    date = parseDate(schedule);
    dateSource = date ? "scheduled" : void 0;
  } else if (deadline !== void 0) {
    date = parseDate(deadline);
    dateSource = date ? "deadline" : void 0;
  } else if (imported) {
    date = parseDate(imported[1]);
    dateSource = date ? imported[0].startsWith("SCHEDULED") ? "scheduled" : "deadline" : void 0;
  } else {
    date = parseDate(block.pageTitle);
    dateSource = date ? "page" : void 0;
  }
  const completed = attrs.get("completed");
  const completedAt = completionTimestamp(completed);
  return {
    uid: block.uid,
    title: block.text.split("\n")[0].replace(marker, "").trim(),
    raw: block.text,
    state,
    done: state === "DONE",
    pageUid: block.pageUid,
    pageTitle: block.pageTitle,
    date,
    dateSource,
    completedAt,
    created: block.created,
    edited: block.edited,
    priority: /\[#([ABC])\]/.exec(visible)?.[1] ?? attrs.get("priority") ?? "",
    tags: extractTags(block.text)
  };
}
function completionTimestamp(value2) {
  if (!value2) return;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(value2);
  if (!match || parseDate(match[1]) !== match[1] || Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59) return;
  const parsed = Date.parse(value2);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function readTasks(blocks) {
  return indexChildren(blocks).map((block) => readTask(block)).filter((task) => Boolean(task));
}
function filterTasks(tasks, filter) {
  const query = filter.query?.trim().toLocaleLowerCase();
  return tasks.filter((task) => {
    if (filter.state === "open" && task.done || filter.state === "done" && !task.done) return false;
    if (query && !`${task.title}
${task.pageTitle ?? ""}`.toLocaleLowerCase().includes(query)) return false;
    if (filter.page && task.pageTitle !== filter.page) return false;
    if (filter.tag && !task.tags.includes(filter.tag)) return false;
    if (filter.priority && task.priority !== filter.priority) return false;
    if (filter.unscheduled && task.date) return false;
    if (filter.start && (!task.date || task.date < filter.start)) return false;
    if (filter.end && (!task.date || task.date > filter.end)) return false;
    return true;
  }).sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || (a.priority || "Z").localeCompare(b.priority || "Z") || a.title.localeCompare(b.title));
}
function upsertAttribute(text, key, value2) {
  if (!/^[\w-]+$/.test(key) || /[\r\n]/.test(value2)) throw new Error("Invalid attribute");
  const lines = text.split("\n");
  const matches = attributeEntries(text).filter((entry) => entry.key === key.toLowerCase()).map((entry) => entry.line);
  if (matches.length > 1) throw new Error(`Duplicate ${key} attributes; resolve them in the source block first`);
  if (matches.length) lines[matches[0]] = `${key}:: ${value2}`;
  else {
    if (!maskNonReferences(`${text}
${key}:: ${value2}`).split("\n").at(-1)?.trim()) throw new Error("Close the code fence before adding task metadata");
    lines.push(`${key}:: ${value2}`);
  }
  return lines.join("\n");
}
function completeTaskText(text, done, now) {
  const state = taskState(text);
  if (!state) throw new Error("The source is no longer a task");
  if (state === "DONE" === done) return text;
  const marked = text.replace(marker, `$1{{[[${done ? "DONE" : "TODO"}]]}} `);
  if (done) return upsertAttribute(marked, "completed", now.toISOString());
  const lines = attributeEntries(marked).filter((entry) => entry.key === "completed").map((entry) => entry.line);
  if (lines.length > 1) throw new Error("Duplicate completed attributes; resolve them in the source block first");
  return lines.length ? marked.split("\n").filter((_, index) => index !== lines[0]).join("\n") : marked;
}
async function completeTask(roam, uid, done) {
  const block = await roam.getBlock(uid);
  if (!block) throw new Error("The source task no longer exists");
  const next = completeTaskText(block.text, done, /* @__PURE__ */ new Date());
  if (next !== block.text) await roam.updateBlock(uid, next);
}
async function scheduleTask(roam, uid, date) {
  if (date && parseDate(date) !== date) throw new Error("Invalid schedule date");
  const block = await roam.getBlock(uid);
  if (!block || !taskState(block.text)) throw new Error("The source task no longer exists");
  const next = upsertAttribute(block.text, "scheduled", date ? `[[${roam.todayTitle(localDate(date))}]]` : "none");
  if (next !== block.text) await roam.updateBlock(uid, next);
}
function activityDays(blocks, mode, start, end) {
  const days = datesBetween(start, end).map((date) => ({ date, count: 0, sources: [] }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  let missingTimestamps = 0;
  for (const block of indexChildren(blocks)) {
    if (!block.text.trim()) continue;
    const task = mode === "completed" ? readTask(block) : void 0;
    if (mode === "completed" && !task?.done) continue;
    const timestamp = mode === "completed" ? task?.completedAt : block[mode];
    if (timestamp === void 0 || !Number.isFinite(timestamp)) {
      missingTimestamps++;
      continue;
    }
    const day = byDate.get(dateKey(new Date(timestamp)));
    if (day) {
      day.sources.push(block);
      day.count++;
    }
  }
  return { days, missingTimestamps };
}

// packages/tasks/src/index.ts
var el = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== void 0) node.textContent = text;
  return node;
};
function button(label, action) {
  const node = el("button", label);
  node.type = "button";
  node.onclick = action;
  return node;
}
function field(label, control) {
  const node = el("label", label);
  node.append(control);
  return node;
}
function select(items, value2) {
  const node = el("select");
  for (const [key, label] of items) {
    const option = el("option", label);
    option.value = key;
    node.append(option);
  }
  node.value = value2;
  return node;
}
function openTaskPanel(ctx, initial = "tasks") {
  const t = ctx.t;
  ctx.openPanel("\u4EFB\u52A1\u3001\u65E5\u7A0B\u4E0E\u70ED\u529B\u56FE", "Tasks, agenda and activity", (body, close) => {
    let active = true, loading = false, generation = 0;
    let blocks = [], tasks = [], view = initial;
    let date = dateKey(/* @__PURE__ */ new Date()), period = "week", firstDay = ctx.storage.get("weekStart", 1);
    let mode = "created", range = 90, end = date, selectedDay = date, limit = 100;
    const filter = { state: "open" };
    const nav = el("div");
    nav.className = "row";
    const status = el("p");
    status.role = "status";
    status.setAttribute("aria-live", "polite");
    const surface = el("div");
    surface.dataset.testid = "task-surface";
    body.append(nav, status, surface);
    function fail(error) {
      const detail = error instanceof Error ? error.message : String(error);
      const known = {
        "The source is no longer a task": ["\u6765\u6E90\u5757\u5DF2\u4E0D\u518D\u662F\u4EFB\u52A1\u3002", "The source is no longer a task."],
        "The source task no longer exists": ["\u6765\u6E90\u4EFB\u52A1\u5DF2\u4E0D\u5B58\u5728\u3002", "The source task no longer exists."],
        "Invalid schedule date": ["\u6392\u7A0B\u65E5\u671F\u65E0\u6548\u3002", "Invalid schedule date."],
        "Invalid attribute": ["\u4EFB\u52A1\u5C5E\u6027\u683C\u5F0F\u65E0\u6548\u3002", "Invalid task attribute."],
        "Close the code fence before adding task metadata": ["\u8BF7\u5148\u95ED\u5408\u4EE3\u7801\u5757\uFF0C\u518D\u4FEE\u6539\u4EFB\u52A1\u5C5E\u6027\u3002", "Close the code fence before editing task metadata."]
      };
      const duplicate = /^Duplicate ([\w-]+) attributes/.exec(detail);
      const message = known[detail] ? t(...known[detail]) : duplicate ? t(`\u5C5E\u6027 ${duplicate[1]} \u91CD\u590D\uFF0C\u8BF7\u5148\u5728\u6765\u6E90\u5757\u4E2D\u5904\u7406\u3002`, `Duplicate ${duplicate[1]} attributes; resolve them in the source block first.`) : typeof error === "string" ? error : t("\u8BF7\u68C0\u67E5\u6765\u6E90\u6570\u636E\u3001\u6743\u9650\u4E0E\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002", "Check source data, permissions and connectivity, then retry.");
      status.className = "error";
      status.textContent = `${t("\u64CD\u4F5C\u5931\u8D25\uFF1A", "Action failed: ")}${message}`;
    }
    async function reload() {
      const mine = ++generation;
      status.className = "";
      status.textContent = t("\u8BFB\u53D6 Roam \u4EFB\u52A1\u2026", "Reading Roam tasks\u2026");
      loading = true;
      try {
        const fetched = await ctx.roam.allBlocks();
        if (!active || mine !== generation) return;
        blocks = fetched;
        tasks = readTasks(blocks);
        loading = false;
        status.textContent = t(`\u5DF2\u8BFB\u53D6 ${tasks.length} \u9879\u4EFB\u52A1\u3002`, `Loaded ${tasks.length} tasks.`);
        render();
      } catch (error) {
        if (active && mine === generation) {
          loading = false;
          fail(error);
        }
      }
    }
    async function run(action) {
      if (loading) return;
      loading = true;
      surface.setAttribute("aria-busy", "true");
      try {
        await action();
        if (active) {
          loading = false;
          await reload();
        }
      } catch (error) {
        if (active) {
          loading = false;
          fail(error);
        }
      } finally {
        surface.removeAttribute("aria-busy");
      }
    }
    function source(uid, sidebar = false) {
      close();
      void ctx.roam.open(uid, sidebar).catch((error) => ctx.notice("\u65E0\u6CD5\u6253\u5F00\u6765\u6E90\u5757\u3002", String(error), true));
    }
    function renderNav() {
      nav.replaceChildren();
      for (const [key, zh, en] of [["tasks", "\u4EFB\u52A1", "Tasks"], ["agenda", "\u65E5\u7A0B", "Agenda"], ["heatmap", "\u70ED\u529B\u56FE", "Heatmap"]]) {
        const tab = button(t(zh, en), () => {
          view = key;
          render();
        });
        tab.setAttribute("aria-pressed", String(view === key));
        nav.append(tab);
      }
      nav.append(button(t("\u5237\u65B0\u56FE\u8C31\u6570\u636E", "Refresh graph data"), () => {
        void reload();
      }));
    }
    function taskRow(task, draggable = false) {
      const row = el("div");
      row.className = "row";
      row.dataset.taskUid = task.uid;
      row.style.cssText = "border-bottom:1px solid #8a9b9b44;padding:8px 0;align-items:start";
      const done = el("input");
      done.type = "checkbox";
      done.checked = task.done;
      done.setAttribute("aria-label", task.done ? t(`\u91CD\u65B0\u6253\u5F00 ${task.title}`, `Reopen ${task.title}`) : t(`\u5B8C\u6210 ${task.title}`, `Complete ${task.title}`));
      done.onchange = () => {
        const checked = done.checked;
        done.disabled = true;
        void run(() => completeTask(ctx.roam, task.uid, checked)).finally(() => {
          done.disabled = false;
          done.checked = task.done;
        });
      };
      const main = el("div");
      main.style.cssText = "flex:1;min-width:150px;overflow-wrap:anywhere";
      const title = button(task.title || t("\u65E0\u6807\u9898\u4EFB\u52A1", "Untitled task"), () => source(task.uid));
      title.style.textAlign = "left";
      if (task.done) title.style.textDecoration = "line-through";
      const meta = el("div", `${task.state} \xB7 ${task.pageTitle ?? task.uid}${task.priority ? ` \xB7 ${task.priority}` : ""}`);
      meta.className = "muted";
      main.append(title, meta);
      const day = el("input");
      day.type = "date";
      day.value = task.date ?? "";
      day.setAttribute("aria-label", t("\u5B89\u6392\u65E5\u671F", "Schedule date"));
      const setDate = button(t("\u6392\u7A0B", "Schedule"), () => {
        if (day.value && !parseDate(day.value)) {
          fail(t("\u65E5\u671F\u65E0\u6548", "Invalid date"));
          return;
        }
        void run(() => scheduleTask(ctx.roam, task.uid, day.value || void 0));
      });
      const sidebar = button(t("\u4FA7\u680F", "Sidebar"), () => source(task.uid, true));
      row.append(done, main, day, setDate, sidebar);
      if (draggable) {
        row.draggable = true;
        row.ondragstart = (event) => {
          event.dataTransfer?.setData("application/x-roam-suite-task", task.uid);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        };
      }
      return row;
    }
    function creationForm(defaultDate) {
      const form = el("form");
      form.className = "row";
      const text = el("input");
      text.required = true;
      text.placeholder = t("\u65B0\u589E\u4EFB\u52A1\u5185\u5BB9", "New task");
      text.setAttribute("aria-label", t("\u65B0\u589E\u4EFB\u52A1\u5185\u5BB9", "New task"));
      text.style.flex = "2";
      text.maxLength = 1e4;
      const page = el("input");
      page.value = ctx.roam.todayTitle();
      page.required = true;
      page.setAttribute("aria-label", t("\u76EE\u6807\u9875\u9762", "Destination page"));
      const scheduled = el("input");
      scheduled.type = "date";
      scheduled.value = defaultDate ?? "";
      scheduled.setAttribute("aria-label", t("\u65B0\u4EFB\u52A1\u65E5\u671F", "New task date"));
      const submit = el("button", t("\u65B0\u589E\u4EFB\u52A1", "Add task"));
      submit.type = "submit";
      form.append(text, field(t("\u9875\u9762", "Page"), page), scheduled, submit);
      form.onsubmit = (event) => {
        event.preventDefault();
        const content = text.value.trim(), destination = page.value.trim(), value2 = scheduled.value;
        if (!content || !destination || value2 && !parseDate(value2)) {
          fail(t("\u8BF7\u586B\u5199\u4EFB\u52A1\u3001\u9875\u9762\u548C\u6709\u6548\u65E5\u671F\u3002", "Enter a task, page and valid date."));
          return;
        }
        submit.disabled = true;
        void run(async () => {
          const target = await ctx.roam.ensurePage(destination);
          const schedule = value2 ? `
scheduled:: [[${ctx.roam.todayTitle(localDate(value2))}]]` : "";
          await ctx.roam.createBlock(target.uid, `{{[[TODO]]}} ${content}${schedule}`);
        }).finally(() => {
          submit.disabled = false;
        });
      };
      return form;
    }
    function renderTasks() {
      const controls = el("div");
      controls.className = "row";
      const state = select([["open", t("\u672A\u5B8C\u6210", "Open")], ["done", t("\u5DF2\u5B8C\u6210", "Done")], ["all", t("\u5168\u90E8\u72B6\u6001", "All states")]], filter.state ?? "open");
      const query = el("input");
      query.type = "search";
      query.placeholder = t("\u641C\u7D22\u4EFB\u52A1\u6216\u9875\u9762", "Search tasks or pages");
      query.setAttribute("aria-label", query.placeholder);
      query.value = filter.query ?? "";
      const pages = [...new Set(tasks.map((task) => task.pageTitle).filter((name) => Boolean(name)))].sort();
      const page = select([["", t("\u5168\u90E8\u9875\u9762", "All pages")], ...pages.map((name) => [name, name])], filter.page ?? "");
      const tags = [...new Set(tasks.flatMap((task) => task.tags))].sort();
      const tag = select([["", t("\u5168\u90E8\u6807\u7B7E", "All tags")], ...tags.map((name) => [name, name])], filter.tag ?? "");
      const priority = select([["", t("\u5168\u90E8\u4F18\u5148\u7EA7", "All priorities")], ["A", "A"], ["B", "B"], ["C", "C"]], filter.priority ?? "");
      const unscheduled = el("input");
      unscheduled.type = "checkbox";
      unscheduled.checked = Boolean(filter.unscheduled);
      controls.append(state, query, page, tag, priority, field(t("\u672A\u6392\u7A0B", "Unscheduled"), unscheduled));
      const list = el("div");
      list.dataset.testid = "task-list";
      function draw() {
        const result = filterTasks(tasks, filter);
        list.replaceChildren(el("p", t(`${result.length} \u9879\u4EFB\u52A1`, `${result.length} tasks`)));
        for (const task of result.slice(0, limit)) list.append(taskRow(task));
        if (!result.length) list.append(el("p", t("\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u6761\u4EF6\u7684\u4EFB\u52A1\u3002", "No tasks match the filters.")));
        if (result.length > limit) list.append(button(t("\u518D\u663E\u793A 100 \u9879", "Show 100 more"), () => {
          limit += 100;
          draw();
        }));
      }
      state.onchange = () => {
        filter.state = state.value;
        limit = 100;
        draw();
      };
      query.oninput = () => {
        filter.query = query.value;
        limit = 100;
        draw();
      };
      page.onchange = () => {
        filter.page = page.value;
        limit = 100;
        draw();
      };
      tag.onchange = () => {
        filter.tag = tag.value;
        limit = 100;
        draw();
      };
      priority.onchange = () => {
        filter.priority = priority.value;
        draw();
      };
      unscheduled.onchange = () => {
        filter.unscheduled = unscheduled.checked;
        draw();
      };
      surface.append(creationForm(), controls, list);
      draw();
    }
    function renderAgenda() {
      const controls = el("div");
      controls.className = "row";
      const picker = el("input");
      picker.type = "date";
      picker.value = date;
      picker.setAttribute("aria-label", t("\u65E5\u7A0B\u65E5\u671F", "Agenda date"));
      picker.onchange = () => {
        if (parseDate(picker.value)) {
          date = picker.value;
          render();
        }
      };
      const periodControl = select([["day", t("\u65E5\u89C6\u56FE", "Day")], ["week", t("\u5468\u89C6\u56FE", "Week")]], period);
      periodControl.onchange = () => {
        period = periodControl.value;
        render();
      };
      const weekControl = select([["1", t("\u5468\u4E00\u5F00\u59CB", "Monday first")], ["0", t("\u5468\u65E5\u5F00\u59CB", "Sunday first")]], String(firstDay));
      weekControl.onchange = () => {
        firstDay = Number(weekControl.value);
        void ctx.storage.set("weekStart", firstDay).catch(fail);
        render();
      };
      controls.append(
        button(t("\u4E0A\u4E00\u6BB5", "Previous"), () => {
          date = addDays(date, period === "week" ? -7 : -1);
          render();
        }),
        picker,
        button(t("\u4ECA\u5929", "Today"), () => {
          date = dateKey(/* @__PURE__ */ new Date());
          render();
        }),
        button(t("\u4E0B\u4E00\u6BB5", "Next"), () => {
          date = addDays(date, period === "week" ? 7 : 1);
          render();
        }),
        periodControl,
        weekControl
      );
      const hint = el("p", t("\u5C06\u4EFB\u52A1\u62D6\u5230\u76EE\u6807\u65E5\u671F\uFF0C\u6216\u7528\u4EFB\u52A1\u65C1\u7684\u65E5\u671F\u4E0E\u201C\u6392\u7A0B\u201D\u6309\u94AE\u3002\u6E05\u7A7A\u65E5\u671F\u540E\u6392\u7A0B\u4F1A\u6807\u4E3A\u672A\u6392\u7A0B\u3002", "Drag a task to a date, or choose a date and press Schedule. Scheduling an empty date makes a task unscheduled."));
      const grid = el("div");
      grid.style.cssText = "display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))";
      const start = period === "week" ? weekStart(date, firstDay) : date;
      const count = period === "week" ? 7 : 1;
      for (let i = 0; i < count; i++) {
        const day = addDays(start, i), column = el("section");
        column.dataset.date = day;
        column.style.cssText = "border:1px solid #8a9b9b66;border-radius:8px;padding:8px;min-height:110px";
        column.append(el("h3", localDate(day).toLocaleDateString(t("zh-CN", "en-US"), { weekday: "short", month: "short", day: "numeric" })));
        column.ondragover = (event) => {
          if (event.dataTransfer?.types.includes("application/x-roam-suite-task")) event.preventDefault();
        };
        column.ondrop = (event) => {
          event.preventDefault();
          const uid = event.dataTransfer?.getData("application/x-roam-suite-task");
          if (uid && tasks.some((task) => task.uid === uid)) void run(() => scheduleTask(ctx.roam, uid, day));
        };
        const scheduled = filterTasks(tasks, { start: day, end: day });
        for (const task of scheduled) column.append(taskRow(task, true));
        if (!scheduled.length) column.append(el("p", t("\u6682\u65E0\u4EFB\u52A1", "No tasks")));
        grid.append(column);
      }
      const backlog = el("section");
      backlog.append(el("h3", t("\u672A\u6392\u7A0B\u4EFB\u52A1", "Unscheduled tasks")));
      for (const task of filterTasks(tasks, { state: "open", unscheduled: true })) backlog.append(taskRow(task, true));
      surface.append(controls, creationForm(date), hint, grid, backlog);
    }
    function renderHeatmap() {
      const controls = el("div");
      controls.className = "row";
      const modeControl = select([["created", t("\u65B0\u589E\u5757", "Created blocks")], ["edited", t("\u6700\u8FD1\u7F16\u8F91", "Last edited blocks")], ["completed", t("\u5B8C\u6210\u4EFB\u52A1", "Completed tasks")]], mode);
      modeControl.onchange = () => {
        mode = modeControl.value;
        render();
      };
      const rangeControl = select([["30", t("30 \u5929", "30 days")], ["90", t("90 \u5929", "90 days")], ["365", t("365 \u5929", "365 days")]], String(range));
      rangeControl.onchange = () => {
        range = Number(rangeControl.value);
        render();
      };
      const endControl = el("input");
      endControl.type = "date";
      endControl.value = end;
      endControl.setAttribute("aria-label", t("\u8303\u56F4\u622A\u6B62\u65E5\u671F", "Range end date"));
      endControl.onchange = () => {
        if (parseDate(endControl.value)) {
          end = endControl.value;
          selectedDay = end;
          render();
        }
      };
      controls.append(modeControl, rangeControl, field(t("\u622A\u6B62", "Through"), endControl));
      const start = addDays(end, 1 - range), activity = activityDays(blocks, mode, start, end);
      const note = el("p", t("\u65B0\u589E\u4E0E\u7F16\u8F91\u4F7F\u7528 Roam \u65F6\u95F4\u6233\uFF1B\u7F16\u8F91\u8868\u793A\u6BCF\u4E2A\u5757\u7684\u6700\u8FD1\u4E00\u6B21\u7F16\u8F91\uFF0C\u4E0D\u662F\u7F16\u8F91\u6B21\u6570\u3002\u5B8C\u6210\u91CF\u4EC5\u7EDF\u8BA1\u5DF2\u8BB0\u5F55 completed \u65F6\u95F4\u7684\u5F53\u524D DONE \u4EFB\u52A1\u3002", "Created/edited modes use Roam timestamps. Edited means each block\u2019s last edit, not edit events. Completed counts current DONE tasks with a recorded completed timestamp."));
      const caption = el("p", `${start} \u2014 ${end} \xB7 ${t("\u7F3A\u5C11\u65F6\u95F4\u6233", "Missing timestamps")}: ${activity.missingTimestamps}`);
      const scroll = el("div");
      scroll.style.overflowX = "auto";
      const grid = el("div");
      grid.style.cssText = "display:grid;grid-template-rows:repeat(7,27px);grid-auto-flow:column;grid-auto-columns:27px;gap:5px;width:max-content;padding:5px";
      const max = Math.max(1, ...activity.days.map((day) => day.count));
      for (let i = 0; i < localDate(start).getDay(); i++) grid.append(el("span"));
      const detail = el("div");
      detail.dataset.testid = "activity-sources";
      function detailDay(key) {
        selectedDay = key;
        detail.replaceChildren(el("h3", key));
        const day = activity.days.find((item) => item.date === key);
        const toPage = button(t("\u6253\u5F00\u6BCF\u65E5\u7B14\u8BB0", "Open daily note"), () => {
          void ctx.roam.getPage(ctx.roam.todayTitle(localDate(key))).then((page) => {
            if (page) source(page.uid);
            else {
              status.textContent = t("\u8FD9\u4E00\u5929\u6CA1\u6709\u6BCF\u65E5\u7B14\u8BB0\u9875\u9762\u3002", "No daily note exists for this date.");
            }
          }).catch(fail);
        });
        detail.append(toPage);
        if (!day?.sources.length) detail.append(el("p", t("\u8FD9\u4E00\u5929\u6CA1\u6709\u53EF\u7EDF\u8BA1\u7684\u6D3B\u52A8\u3002", "No counted activity on this date.")));
        for (const block of day?.sources ?? []) {
          const link = button(`${block.pageTitle ?? ""} \xB7 ${block.text.split("\n")[0]}`, () => source(block.uid));
          link.style.cssText = "display:block;text-align:left;max-width:100%;overflow-wrap:anywhere";
          detail.append(link);
        }
      }
      for (const day of activity.days) {
        const cell = button("", () => detailDay(day.date));
        cell.dataset.date = day.date;
        cell.dataset.count = String(day.count);
        cell.title = `${day.date}: ${day.count}`;
        cell.setAttribute("aria-label", `${day.date}: ${day.count} ${t("\u9879\u6D3B\u52A8", "activities")}`);
        cell.style.cssText = `padding:0;margin:0;border:1px solid #568d7b66;border-radius:4px;background:${day.count ? `rgba(41,155,105,${0.2 + day.count / max * 0.8})` : "#8a9b9b18"}`;
        grid.append(cell);
      }
      scroll.append(grid);
      surface.append(controls, note, caption, scroll, detail);
      detailDay(selectedDay >= start && selectedDay <= end ? selectedDay : end);
    }
    function render() {
      if (!active) return;
      renderNav();
      surface.replaceChildren();
      if (view === "tasks") renderTasks();
      else if (view === "agenda") renderAgenda();
      else renderHeatmap();
    }
    renderNav();
    void reload();
    return () => {
      active = false;
      generation++;
    };
  });
}
var index_default = definePlugin({
  id: "tasks",
  title: ["\u4EFB\u52A1\u4E0E\u65E5\u7A0B", "Tasks and Agenda"],
  setup(ctx) {
    ctx.command("\u4EFB\u52A1\u5217\u8868", "Task list", () => openTaskPanel(ctx, "tasks"));
    ctx.command("\u65E5\u7A0B\u65E5\u5386", "Agenda calendar", () => openTaskPanel(ctx, "agenda"));
    ctx.command("\u6D3B\u52A8\u70ED\u529B\u56FE", "Activity heatmap", () => openTaskPanel(ctx, "heatmap"));
  }
});
export {
  index_default as default,
  openTaskPanel
};
//# sourceMappingURL=extension.js.map
