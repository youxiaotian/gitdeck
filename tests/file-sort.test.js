"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");

// 从真实 app.js 里抽出状态排序的纯函数执行，避免测试里复制一份会走样的逻辑。
async function loadSortHelpers(sortMode, direction = "asc") {
  const source = await fs.readFile(path.join(ROOT, "public", "app.js"), "utf8");
  const start = source.indexOf("  function fileStatus(");
  const end = source.indexOf("  function updateComposerState(");
  assert.ok(
    start > 0 && end > start,
    "应能从 app.js 提取 fileStatus / fileStatusRank / compareFileEntries"
  );
  const body = source.slice(start, end);
  const factory = new Function(
    "state",
    `${body}\nreturn { fileStatus, fileStatusRank, compareFileEntries };`
  );
  return factory({ fileSortMode: sortMode, fileSortDirection: direction });
}

// 构造与 collectChangedEntries() 产出结构一致的条目（只保留排序用得到的字段）。
function makeEntry(filePath, letter, group = "unstaged") {
  return {
    path: filePath,
    primaryGroup: group,
    groups: new Set([group]),
    file: {
      path: filePath,
      indexStatus: group === "staged" ? letter : ".",
      worktreeStatus: group === "staged" ? "." : letter
    }
  };
}

const SAMPLE = [
  makeEntry("Web/Admin/B.cs", "M"),
  makeEntry("Web/Admin/A.cs", "A", "staged"),
  makeEntry("Web/Admin/D.cs", "D", "staged"),
  makeEntry("Web/Admin/C.cs", "R", "staged"),
  makeEntry("Docs/E.txt", "U", "untracked")
];

function sortedPaths(entries, compare) {
  return [...entries].sort(compare).map((entry) => entry.path);
}

test("路径排序保持历史行为：只按完整路径比较", async () => {
  const { compareFileEntries } = await loadSortHelpers("path");
  assert.deepEqual(sortedPaths(SAMPLE, compareFileEntries), [
    "Docs/E.txt",
    "Web/Admin/A.cs",
    "Web/Admin/B.cs",
    "Web/Admin/C.cs",
    "Web/Admin/D.cs"
  ]);
});

test("状态排序把新增/未跟踪、修改、重命名、删除各自归并到一起", async () => {
  const { compareFileEntries } = await loadSortHelpers("status");
  assert.deepEqual(sortedPaths(SAMPLE, compareFileEntries), [
    "Docs/E.txt",
    "Web/Admin/A.cs",
    "Web/Admin/B.cs",
    "Web/Admin/C.cs",
    "Web/Admin/D.cs"
  ]);
});

test("状态排序内同状态仍按路径，结果稳定可预期", async () => {
  const { compareFileEntries } = await loadSortHelpers("status");
  const entries = [
    makeEntry("b/x.cs", "M"),
    makeEntry("a/y.cs", "M"),
    makeEntry("c/z.cs", "M")
  ];
  assert.deepEqual(sortedPaths(entries, compareFileEntries), [
    "a/y.cs",
    "b/x.cs",
    "c/z.cs"
  ]);
});

test("冲突排在最前，未知状态垫底", async () => {
  const { fileStatusRank } = await loadSortHelpers("status");
  const conflict = makeEntry("conflict.cs", "!", "unmerged");
  const added = makeEntry("added.cs", "A", "staged");
  const modified = makeEntry("modified.cs", "M");
  const deleted = makeEntry("deleted.cs", "D", "staged");
  const weird = makeEntry("weird.cs", "X");

  assert.deepEqual(
    [weird, deleted, modified, added, conflict]
      .sort((left, right) => fileStatusRank(left) - fileStatusRank(right))
      .map((entry) => entry.path),
    ["conflict.cs", "added.cs", "modified.cs", "deleted.cs", "weird.cs"]
  );
});

test("未跟踪与新增同组，不拆成两段", async () => {
  const { fileStatusRank } = await loadSortHelpers("status");
  assert.equal(
    fileStatusRank(makeEntry("new.txt", "U", "untracked")),
    fileStatusRank(makeEntry("new.cs", "A", "staged"))
  );
});

test("路径倒序是正序结果的整体反转", async () => {
  const { compareFileEntries } = await loadSortHelpers("path", "desc");
  assert.deepEqual(sortedPaths(SAMPLE, compareFileEntries), [
    "Web/Admin/D.cs",
    "Web/Admin/C.cs",
    "Web/Admin/B.cs",
    "Web/Admin/A.cs",
    "Docs/E.txt"
  ]);
});

test("状态倒序：状态组翻转、组内路径也倒序", async () => {
  const { compareFileEntries } = await loadSortHelpers("status", "desc");
  assert.deepEqual(sortedPaths(SAMPLE, compareFileEntries), [
    "Web/Admin/D.cs",
    "Web/Admin/C.cs",
    "Web/Admin/B.cs",
    "Web/Admin/A.cs",
    "Docs/E.txt"
  ]);
});

test("排序控件与 localStorage 偏好都在，刷新后能记住选择", async () => {
  const [html, css, app] = await Promise.all([
    fs.readFile(path.join(ROOT, "public", "index.html"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "styles.css"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "app.js"), "utf8")
  ]);

  assert.match(html, /data-file-sort="path"/, "缺少「路径」排序按钮");
  assert.match(html, /data-file-sort="status"/, "缺少「状态」排序按钮");
  assert.doesNotMatch(
    html,
    /data-file-sort-direction/,
    "方向不再单独占一个按钮，应合并进「路径 / 状态」按钮"
  );
  assert.match(
    html,
    /class="file-sort-arrow"/,
    "排序按钮上缺少正序 / 倒序箭头标记"
  );
  assert.match(css, /\.file-sort-group\s*\{/, "缺少排序控件样式");
  assert.match(
    css,
    /\.file-sort-group button\.active \.file-sort-arrow\s*\{/,
    "箭头应只在当前排序方式的按钮上显示"
  );
  assert.match(
    app,
    /localStorage\.setItem\("gitdeck\.fileSortMode"/,
    "排序偏好没有持久化，刷新会回到默认"
  );
  assert.match(
    app,
    /localStorage\.setItem\(\s*"gitdeck\.fileSortDirection"/,
    "排序方向没有持久化，刷新会丢掉正序 / 倒序选择"
  );
  assert.match(
    app,
    /closest\("\[data-file-sort\]"\)/,
    "缺少排序按钮的点击委托"
  );
  // 再点一次当前排序方式就翻转方向，不需要额外的方向按钮。
  assert.match(
    app,
    /mode !== state\.fileSortMode[\s\S]{0,400}fileSortDirection === "desc" \? "asc" : "desc"/,
    "缺少「再点一次当前排序按钮翻转正序/倒序」的逻辑"
  );
  assert.doesNotMatch(
    app,
    /data-file-sort-direction/,
    "不应再保留独立方向按钮的点击委托"
  );
});
