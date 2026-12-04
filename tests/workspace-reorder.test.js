"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");

async function loadSources() {
  const [app, css] = await Promise.all([
    fs.readFile(path.join(ROOT, "public", "app.js"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "styles.css"), "utf8")
  ]);
  return { app, css };
}

// 从真实 app.js 抽出下拉行渲染器，测的是线上函数而不是复制品。
function loadRowRenderer(appSource) {
  const start = appSource.indexOf("  function workspacePickerRowHtml(");
  const end = appSource.indexOf("  function renderWorkspacePicker(", start);
  assert.ok(start > 0 && end > start, "应能提取 workspacePickerRowHtml");
  return new Function(
    "icon",
    "escapeHtml",
    `${appSource.slice(start, end)}\nreturn workspacePickerRowHtml;`
  )(
    (name) => `<svg data-icon="${name}"></svg>`,
    (value) =>
      String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char])
  );
}

// 抽取保存链路，用 stub 替换 api / toast / 重绘。
function loadMoveFlow(appSource, env) {
  const start = appSource.indexOf("  async function moveWorkspaceOrder(");
  const end = appSource.indexOf("  function refreshWorkspacePicker(", start);
  assert.ok(start > 0 && end > start, "应能提取 moveWorkspaceOrder");
  return new Function(
    "state",
    "api",
    "showToast",
    "refreshWorkspacePicker",
    `${appSource.slice(
      start,
      end
    )}\nreturn { moveWorkspaceOrder };`
  )(env.state, env.api, env.showToast, env.refreshWorkspacePicker);
}

function createEnv({ order = ["ws1", "ws2", "ws3"], apiImpl } = {}) {
  const env = {
    requests: [],
    toasts: [],
    renders: 0,
    state: {
      workspaces: order.map((id) => ({ id, name: id }))
    },
    api: async (url, options) => {
      env.requests.push({ url, options });
      if (apiImpl) {
        return apiImpl(url, options);
      }
      return { workspaces: options.body.ids.map((id) => ({ id, name: id })) };
    },
    showToast: (title, detail, kind) =>
      env.toasts.push({ title, detail, kind }),
    refreshWorkspacePicker: () => {
      env.renders += 1;
    }
  };
  env.ids = () => env.state.workspaces.map((workspace) => workspace.id);
  return env;
}

test("普通行可拖拽并带独立拖拽手柄，编辑态不渲染手柄", async () => {
  const renderRow = loadRowRenderer((await loadSources()).app);

  const plain = renderRow({ id: "ws1", name: "默认工作区" }, 3, false, false);
  assert.match(plain, /draggable="true"/);
  assert.match(plain, /data-workspace-drag="ws1"/);
  assert.match(plain, /class="workspace-drag-handle"/);
  // 行内切换按钮自己也标 draggable：浏览器对内嵌 button 的祖先拖拽支持不一致，
  // 只标在行上会导致「按住名称起拖」在部分环境失效。
  assert.match(
    plain,
    /<button[^>]*data-workspace-switch="ws1"[^>]*draggable="true"/
  );

  const editing = renderRow({ id: "ws1", name: "默认工作区" }, 3, false, true);
  assert.doesNotMatch(editing, /draggable="true"/);
  assert.doesNotMatch(editing, /data-workspace-drag=/);
  assert.doesNotMatch(editing, /workspace-drag-handle/);
});

test("前移、后移都按落点插入，并把完整顺序提交给后端", async () => {
  const { app } = await loadSources();

  const forward = createEnv();
  forward.flow = loadMoveFlow(app, forward);
  await forward.flow.moveWorkspaceOrder("ws3", "ws1", "before");
  assert.deepEqual(forward.ids(), ["ws3", "ws1", "ws2"]);

  const backward = createEnv();
  backward.flow = loadMoveFlow(app, backward);
  await backward.flow.moveWorkspaceOrder("ws1", "ws3", "after");
  assert.deepEqual(backward.ids(), ["ws2", "ws3", "ws1"]);

  const request = backward.requests[0];
  assert.equal(request.url, "/api/workspaces/reorder");
  assert.equal(request.options.method, "POST");
  assert.deepEqual(request.options.body, { ids: ["ws2", "ws3", "ws1"] });
  assert.ok(backward.renders >= 1, "排序后必须重绘下拉");
  assert.deepEqual(backward.toasts, []);
});

test("没有落点时排到末尾，未知来源 id 不发请求", async () => {
  const { app } = await loadSources();

  const tail = createEnv();
  tail.flow = loadMoveFlow(app, tail);
  await tail.flow.moveWorkspaceOrder("ws1", "", "");
  assert.deepEqual(tail.ids(), ["ws2", "ws3", "ws1"]);

  const missing = createEnv();
  missing.flow = loadMoveFlow(app, missing);
  await missing.flow.moveWorkspaceOrder("ws_missing", "ws2", "after");
  assert.deepEqual(missing.ids(), ["ws1", "ws2", "ws3"]);
  assert.equal(missing.requests.length, 0, "来源不在列表中时不能落盘");
});

test("后端返回的顺序覆盖本地猜测；保存失败整体回滚并提示", async () => {
  const { app } = await loadSources();

  const authoritative = createEnv({
    apiImpl: async () => ({
      workspaces: [{ id: "ws2" }, { id: "ws1" }, { id: "ws3" }]
    })
  });
  authoritative.flow = loadMoveFlow(app, authoritative);
  await authoritative.flow.moveWorkspaceOrder("ws1", "ws3", "after");
  assert.deepEqual(
    authoritative.ids(),
    ["ws2", "ws1", "ws3"],
    "必须以服务端顺序为准"
  );

  const failing = createEnv({
    apiImpl: async () => {
      throw new Error("工作区顺序与当前列表不匹配。");
    }
  });
  failing.flow = loadMoveFlow(app, failing);
  await failing.flow.moveWorkspaceOrder("ws3", "ws1", "before");
  assert.deepEqual(failing.ids(), ["ws1", "ws2", "ws3"], "失败必须回滚顺序");
  assert.deepEqual(failing.toasts, [
    {
      title: "工作区排序保存失败",
      detail: "工作区顺序与当前列表不匹配。",
      kind: "error"
    }
  ]);
});

test("源码约束：拖拽事件齐全，松手后的补发 click 不切换工作区", async () => {
  const { app, css } = await loadSources();

  for (const eventName of ["dragstart", "dragover", "drop", "dragend"]) {
    assert.match(
      app,
      new RegExp(
        `elements\\.workspaceDropdownList\\.addEventListener\\(\\s*"${eventName}"`
      ),
      `下拉列表必须监听 ${eventName}`
    );
  }
  assert.match(app, /suppressWorkspaceClickUntil/);
  assert.match(app, /state\.workspaceEditingId\) {\s*event\.preventDefault\(\);/);

  for (const selector of [
    ".workspace-drag-handle",
    ".workspace-dropdown-row.dragging",
    ".workspace-dropdown-row.drag-over-before",
    ".workspace-dropdown-row.drag-over-after"
  ]) {
    assert.ok(css.includes(selector), `缺少样式 ${selector}`);
  }
});
