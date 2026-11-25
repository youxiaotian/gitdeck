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

// 从真实 app.js 抽出下拉行渲染器，测试的是线上函数而不是复制品。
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

// 抽取保存链路的真实函数，用 stub 替换 api / toast / 重绘。
function loadRenameFlow(appSource, env) {
  const start = appSource.indexOf("  function refreshWorkspacePicker()");
  const end = appSource.indexOf("  function openWorkspaceDropdown()", start);
  assert.ok(start > 0 && end > start, "应能提取工作区行内重命名流程");
  return new Function(
    "state",
    "elements",
    "api",
    "showToast",
    "renderWorkspacePicker",
    "getActiveRepositories",
    `${appSource.slice(
      start,
      end
    )}\nreturn { startInlineWorkspaceRename, cancelInlineWorkspaceRename, commitInlineWorkspaceRename };`
  )(
    env.state,
    env.elements,
    env.api,
    env.showToast,
    env.renderWorkspacePicker,
    env.getActiveRepositories
  );
}

function createEnv({ inputValue = "原名", apiImpl = async () => ({}) } = {}) {
  const env = {
    calls: [],
    toasts: [],
    renders: 0,
    focused: 0,
    state: {
      workspaces: [
        { id: "ws1", name: "原名" },
        { id: "ws2", name: "另一个" }
      ],
      workspaceEditingId: "",
      workspaceRenameBusy: false,
      workspaceSelectSignature: "old"
    },
    elements: {
      workspaceDropdownList: {
        querySelector: (selector) => {
          env.calls.push({ selector });
          return {
            value: inputValue,
            focus: () => {
              env.focused += 1;
            }
          };
        }
      }
    },
    api: async (url, options) => {
      env.calls.push({ url, options });
      return apiImpl(url, options);
    },
    showToast: (title, detail, kind) =>
      env.toasts.push({ title, detail, kind }),
    renderWorkspacePicker: () => {
      env.renders += 1;
    },
    getActiveRepositories: () => []
  };
  return env;
}

test("工作区下拉普通行带独立重命名按钮，不与切换工作区混在一起", async () => {
  const renderRow = loadRowRenderer((await loadSources()).app);
  const html = renderRow({ id: "ws1", name: 'A & "B"' }, 3, true, false);

  assert.match(html, /data-workspace-switch="ws1"/);
  assert.match(html, /data-workspace-inline-rename="ws1"/);
  assert.match(html, /A &amp; &quot;B&quot;/, "名称必须转义，避免注入");
  assert.match(html, /workspace-dropdown-item-count">3/);
  assert.doesNotMatch(html, /data-workspace-name-input/);
  // 与原「管理工作区」弹窗的 data-workspace-rename 区分开，避免误开弹窗。
  assert.doesNotMatch(html, /data-workspace-rename="/);
});

test("编辑态渲染输入框和确认按钮，不再嵌套 button", async () => {
  const renderRow = loadRowRenderer((await loadSources()).app);
  const html = renderRow({ id: "ws1", name: "<脚本>" }, 3, true, true);

  assert.match(html, /data-workspace-name-input="ws1"/);
  assert.match(html, /value="&lt;脚本&gt;"/);
  assert.match(html, /data-workspace-rename-confirm="ws1"/);
  assert.doesNotMatch(html, /data-workspace-switch=/);
  assert.doesNotMatch(html, /<button[^>]*>\s*<input/);
});

test("点铅笔进入编辑，Esc 取消后立即重绘且不发请求", async () => {
  const { app } = await loadSources();
  const env = createEnv();
  env.flow = loadRenameFlow(app, env);

  env.flow.startInlineWorkspaceRename("ws1");
  assert.equal(env.state.workspaceEditingId, "ws1");
  assert.ok(env.renders > 0, "进入编辑需要重绘下拉以显示输入框");

  env.flow.cancelInlineWorkspaceRename();
  assert.equal(env.state.workspaceEditingId, "");
  assert.equal(
    env.calls.filter((call) => call.url).length,
    0,
    "取消不能改名"
  );
  env.flow.cancelInlineWorkspaceRename();
  assert.equal(env.renders, 2, "重复取消不应重复重绘");
});

test("Enter / 失焦保存走 PATCH，成功回写名称并给出提示", async () => {
  const { app } = await loadSources();
  const env = createEnv({
    inputValue: "新名称",
    apiImpl: async (url, options) => ({
      workspace: { id: "ws1", name: options.body.name }
    })
  });
  env.flow = loadRenameFlow(app, env);

  env.flow.startInlineWorkspaceRename("ws1");
  await env.flow.commitInlineWorkspaceRename("ws1");

  const request = env.calls.find((call) => call.url);
  assert.equal(request.url, "/api/workspaces/ws1");
  assert.equal(request.options.method, "PATCH");
  assert.deepEqual(request.options.body, { name: "新名称" });
  assert.equal(env.state.workspaces[0].name, "新名称");
  assert.equal(env.state.workspaceEditingId, "");
  assert.equal(env.state.workspaceRenameBusy, false);
  assert.deepEqual(env.toasts, [
    { title: "工作区已重命名", detail: "新名称", kind: "success" }
  ]);
});

test("空名称、同名、重名失败都不误改数据，且失败有明确提示", async () => {
  const { app } = await loadSources();

  const empty = createEnv({ inputValue: "   " });
  empty.flow = loadRenameFlow(app, empty);
  empty.flow.startInlineWorkspaceRename("ws1");
  await empty.flow.commitInlineWorkspaceRename("ws1");
  assert.equal(empty.calls.filter((call) => call.url).length, 0);
  assert.equal(empty.toasts[0].title, "请输入工作区名称");
  assert.equal(empty.focused, 1);

  const same = createEnv({ inputValue: "原名" });
  same.flow = loadRenameFlow(app, same);
  same.flow.startInlineWorkspaceRename("ws1");
  await same.flow.commitInlineWorkspaceRename("ws1");
  assert.equal(same.calls.filter((call) => call.url).length, 0);
  assert.equal(same.state.workspaces[0].name, "原名");

  const duplicate = createEnv({
    inputValue: "另一个",
    apiImpl: async () => {
      throw new Error("已存在同名工作区。");
    }
  });
  duplicate.flow = loadRenameFlow(app, duplicate);
  duplicate.flow.startInlineWorkspaceRename("ws1");
  await duplicate.flow.commitInlineWorkspaceRename("ws1");
  assert.equal(duplicate.state.workspaces[0].name, "原名");
  assert.deepEqual(duplicate.toasts, [
    { title: "工作区重命名失败", detail: "已存在同名工作区。", kind: "error" }
  ]);
});

test("保存中重复触发不会并发改同一工作区", async () => {
  const { app } = await loadSources();
  const env = createEnv({ inputValue: "新名称" });
  env.flow = loadRenameFlow(app, env);
  env.state.workspaceEditingId = "ws1";
  env.state.workspaceRenameBusy = true;

  await env.flow.commitInlineWorkspaceRename("ws1");
  assert.equal(env.calls.filter((call) => call.url).length, 0);
  assert.equal(env.state.workspaces[0].name, "原名");
});

test("源码约束：失焦 / Enter / Esc 与样式齐备，原弹窗重命名保留", async () => {
  const { app, css } = await loadSources();

  assert.match(
    app,
    /elements\.workspaceDropdownList\.addEventListener\("focusout"/,
    "失焦必须自动保存"
  );
  assert.match(app, /\[data-workspace-inline-rename\]/);
  assert.match(app, /\[data-workspace-rename-confirm\]/);
  assert.equal(
    (app.match(/target\.matches\("\[data-workspace-name-input\]"\)/g) || [])
      .length,
    2,
    "Enter 保存与 Esc 取消都要识别行内输入框"
  );
  assert.match(app, /openWorkspaceNameModal\("rename", workspace\)/);
  assert.match(app, /data-workspace-rename="\$\{workspace\.id\}"/);

  for (const selector of [
    ".workspace-dropdown-row",
    ".workspace-dropdown-rename",
    ".workspace-name-input"
  ]) {
    assert.ok(css.includes(selector), `缺少样式 ${selector}`);
  }
});
