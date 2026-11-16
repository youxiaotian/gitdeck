"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");

async function loadSources() {
  const [app, css, html] = await Promise.all([
    fs.readFile(path.join(ROOT, "public", "app.js"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "styles.css"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "index.html"), "utf8")
  ]);
  return { app, css, html };
}

// 从真实 app.js 里抽出确认层的两个纯 UI 函数执行，而不是复制一份逻辑到测试里。
function loadConfirmHelpers(appSource, favorites) {
  const start = appSource.indexOf(
    "  function closeDirectoryFavoriteConfirm("
  );
  const end = appSource.indexOf(
    "  async function removeDirectoryFavorite(",
    start
  );
  assert.ok(start > 0 && end > start, "应能从 app.js 提取常用目录确认层函数");

  const focusCalls = [];
  const cancelButton = { focus: () => focusCalls.push("cancel") };
  const state = {
    directoryFavoriteBusy: false,
    directoryFavoriteRemovePath: "",
    directoryListing: { favorites }
  };
  const elements = {
    directoryConfirmBackdrop: {
      hidden: true,
      querySelector: (selector) =>
        selector.includes("favorite-remove-cancel") ? cancelButton : null
    },
    directoryConfirmMessage: { innerHTML: "" }
  };
  const windowStub = { requestAnimationFrame: (callback) => callback() };
  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  const directoryFavoritesUnavailable = () =>
    !Array.isArray(state.directoryListing?.favorites);
  const directoryFavoriteKey = (value) =>
    String(value || "")
      .trim()
      .replace(/[\\/]+$/, "")
      .toLowerCase();
  // 若确认层代码偷偷直接发删除请求，这里会立刻抛错，防止「点 × 就删」回归。
  const removeDirectoryFavorite = () => {
    throw new Error("打开确认层时不应发起删除请求");
  };

  const factory = new Function(
    "state",
    "elements",
    "window",
    "escapeHtml",
    "directoryFavoritesUnavailable",
    "directoryFavoriteKey",
    "removeDirectoryFavorite",
    `${appSource.slice(start, end)}
     return { closeDirectoryFavoriteConfirm, requestRemoveDirectoryFavorite };`
  );
  return {
    helpers: factory(
      state,
      elements,
      windowStub,
      escapeHtml,
      directoryFavoritesUnavailable,
      directoryFavoriteKey,
      removeDirectoryFavorite
    ),
    state,
    elements,
    focusCalls
  };
}

const FAVORITES = [{ label: "work", path: "demo/work" }];

test("点 × 只打开确认层并展示目标路径，绝不直接删除", async () => {
  const { app } = await loadSources();
  const { helpers, state, elements, focusCalls } = loadConfirmHelpers(
    app,
    FAVORITES
  );

  helpers.requestRemoveDirectoryFavorite("demo/work/");

  assert.equal(elements.directoryConfirmBackdrop.hidden, false);
  assert.equal(state.directoryFavoriteRemovePath, "demo/work");
  assert.match(elements.directoryConfirmMessage.innerHTML, /work/);
  assert.match(elements.directoryConfirmMessage.innerHTML, /demo\/work/);
  // 默认焦点在「取消」，连按 Enter 也不会误删。
  assert.deepEqual(focusCalls, ["cancel"]);
});

test("确认层已打开、目录不存在或列表未就绪时不再重复弹出", async () => {
  const { app } = await loadSources();
  const { helpers, state, elements } = loadConfirmHelpers(app, FAVORITES);

  helpers.requestRemoveDirectoryFavorite("demo/missing");
  assert.equal(elements.directoryConfirmBackdrop.hidden, true);
  assert.equal(state.directoryFavoriteRemovePath, "");

  helpers.requestRemoveDirectoryFavorite("demo/work");
  assert.equal(elements.directoryConfirmBackdrop.hidden, false);
  elements.directoryConfirmMessage.innerHTML = "keep";
  helpers.requestRemoveDirectoryFavorite("demo/work");
  assert.equal(elements.directoryConfirmMessage.innerHTML, "keep");

  helpers.closeDirectoryFavoriteConfirm();
  assert.equal(elements.directoryConfirmBackdrop.hidden, true);
  assert.equal(state.directoryFavoriteRemovePath, "");

  const noFavorites = loadConfirmHelpers(app, undefined);
  noFavorites.helpers.requestRemoveDirectoryFavorite("demo/work");
  assert.equal(noFavorites.elements.directoryConfirmBackdrop.hidden, true);
});

test("删除请求只挂在「确认移除」分支上，取消与 Esc 都优先收起确认层", async () => {
  const { app, html } = await loadSources();

  const removeBranch = app.indexOf('if (action === "favorite-remove") {');
  const confirmBranch = app.indexOf(
    'if (action === "favorite-remove-confirm") {'
  );
  assert.ok(removeBranch > 0 && confirmBranch > removeBranch);
  const removeBody = app.slice(
    removeBranch,
    app.indexOf("\n    }", removeBranch)
  );
  assert.match(removeBody, /requestRemoveDirectoryFavorite\(/);
  assert.doesNotMatch(removeBody, /removeDirectoryFavorite\(/);

  const confirmBody = app.slice(
    confirmBranch,
    app.indexOf("\n    }", confirmBranch)
  );
  assert.match(confirmBody, /closeDirectoryFavoriteConfirm\(\)/);
  assert.match(confirmBody, /removeDirectoryFavorite\(pendingPath\)/);

  const escapeIndex = app.indexOf('if (event.key === "Escape") {');
  const escapeBody = app.slice(escapeIndex, escapeIndex + 400);
  assert.ok(
    escapeBody.indexOf("directoryConfirmBackdrop.hidden") <
      escapeBody.indexOf("directoryPickerBackdrop.hidden"),
    "Esc 必须先关确认层，不能顺手关掉目录选择器"
  );
  assert.match(app, /function closeDirectoryPicker\(\) \{\s*\n\s*closeDirectoryFavoriteConfirm\(\);/);

  assert.match(html, /data-directory-action="favorite-remove-cancel"/);
  assert.match(html, /data-directory-action="favorite-remove-confirm"/);
  assert.match(html, /role="alertdialog"/);
});

test("确认层是目录选择器自己的一层，不复用 #modalBackdrop", async () => {
  const { app, css, html } = await loadSources();

  const backdrop = html.indexOf('id="directoryPickerBackdrop"');
  const confirm = html.indexOf('id="directoryConfirmBackdrop"');
  const toast = html.indexOf('id="toastRegion"');
  assert.ok(backdrop > 0 && confirm > backdrop && toast > confirm);
  assert.match(css, /\.directory-confirm-backdrop \{[\s\S]*?position: absolute;/);
  assert.match(css, /\[hidden\] \{\s*\n\s*display: none !important;/);

  // 目录选择器常从「添加仓库」弹窗里叠上来；复用全局弹窗会冲掉底下的表单。
  assert.doesNotMatch(app, /requestRemoveDirectoryFavorite[\s\S]{0,600}showConfirm\(/);
  const start = app.indexOf("  function closeDirectoryFavoriteConfirm(");
  const end = app.indexOf("  async function removeDirectoryFavorite(", start);
  assert.doesNotMatch(app.slice(start, end), /modalBackdrop|showConfirm|openModal/);
});
