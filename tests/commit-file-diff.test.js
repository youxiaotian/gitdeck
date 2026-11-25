"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function diffLineSimilarity(left, right) {
  const a = new Set(String(left).split(/\s+/).filter(Boolean));
  const b = new Set(String(right).split(/\s+/).filter(Boolean));
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared += 1;
  }
  return shared / Math.max(a.size, b.size, 1);
}

function inlineDiffSegments(before, after) {
  return {
    left: [{ text: before, changed: before !== after }],
    right: [{ text: after, changed: before !== after }]
  };
}

function loadFlow(appSource, env) {
  const start = appSource.indexOf("  // ---- 提交文件并排对照");
  const end = appSource.indexOf("  async function handleModalAction(button)", start);
  assert.ok(start > 0 && end > start, "应能提取提交文件并排对照流程");
  return new Function(
    "state",
    "elements",
    "api",
    "openModal",
    "withModalButton",
    "showToast",
    "renderGlobalSummary",
    "renderRepoList",
    "escapeHtml",
    "diffLineSimilarity",
    "MIN_INLINE_SIMILARITY",
    "inlineDiffSegments",
    "MAX_INLINE_PAIRS",
    "COMMIT_FILE_STATUS_LABELS",
    `${appSource.slice(
      start,
      end
    )}\nreturn { buildSideBySideRows, renderSideDiffColumn, renderCommitFileModal, handleCommitFileEditorInput, openCommitFileDiff, saveCommitFileFromModal, revertCommitFileFromModal };`
  )(
    env.state,
    env.elements,
    env.api,
    env.openModal,
    env.withModalButton,
    env.showToast,
    () => {
      env.renders += 1;
    },
    () => {
      env.renders += 1;
    },
    escapeHtml,
    diffLineSimilarity,
    0.3,
    inlineDiffSegments,
    200,
    { M: "修改", A: "新增", D: "删除" }
  );
}

function createEnv({ versions, latest, postResult } = {}) {
  const env = {
    requests: [],
    toasts: [],
    renders: 0,
    state: {
      selectedId: "repo1",
      detail: { summary: { counts: { total: 0 } } },
      summaries: new Map(),
      selectedCommit: {
        repoId: "repo1",
        hash: "a1".repeat(20),
        shortHash: "aaaaaaa",
        subject: "测试提交"
      },
      modalType: "",
      commitFileModal: null,
      commitFileRequest: 0,
      commitFileOpenedAt: 0
    },
    elements: {
      modalBody: { innerHTML: "", querySelector: () => null },
      modalFooter: { innerHTML: "", querySelector: () => null },
      modalBackdrop: { hidden: true }
    },
    api: async (url, options) => {
      env.requests.push({ url, options });
      if (url.includes("/commit-file")) {
        return versions || {
          before: { exists: true, text: "old line\n" },
          after: { exists: true, text: "new line\n" }
        };
      }
      if (options?.method === "POST") {
        return postResult || { hash: "h2", summary: { counts: { total: 1 } } };
      }
      if (latest?.error) {
        throw new Error(latest.error);
      }
      return latest || { content: "latest\n", hash: "h1", lineEnding: "\n" };
    },
    openModal: () => {
      env.elements.modalBackdrop.hidden = false;
    },
    withModalButton: async (button, callback) => callback(),
    showToast: (title, detail, kind) => env.toasts.push({ title, detail, kind })
  };
  return env;
}

test("并排行对齐：相同行同排，相邻改写配对，纯增删单侧显示", async () => {
  const { app } = await readSources();
  const flow = loadFlow(app, createEnv());

  const equal = flow.buildSideBySideRows("a\nb\n", "a\nb\n");
  assert.equal(equal.truncated, false);
  assert.deepEqual(
    equal.rows.map((row) => row.kind),
    ["equal", "equal"]
  );

  const modified = flow.buildSideBySideRows("const x = 1;\n", "const x = 2;\n");
  assert.equal(modified.rows.length, 1);
  assert.equal(modified.rows[0].kind, "modified");
  assert.ok(modified.rows[0].left.segments.length > 0);
  assert.ok(modified.rows[0].right.segments.length > 0);

  const added = flow.buildSideBySideRows("", "new\n");
  assert.equal(added.rows[0].kind, "added");
  assert.equal(added.rows[0].left, null);

  const removed = flow.buildSideBySideRows("gone\n", "");
  assert.equal(removed.rows[0].kind, "removed");
  assert.equal(removed.rows[0].right, null);
});

test("并排渲染转义 HTML，并对超长文件只截断显示", async () => {
  const { app } = await readSources();
  const flow = loadFlow(app, createEnv());
  const html = flow.renderSideDiffColumn(
    [
      {
        kind: "modified",
        left: {
          no: 1,
          text: "<script>alert(1)</script>",
          segments: [{ text: "<script>alert(1)</script>", changed: true }]
        }
      }
    ],
    "left"
  );
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /diff-inline-del/);

  const huge = Array.from({ length: 1201 }, (_, index) => `line ${index}`).join("\n");
  const aligned = flow.buildSideBySideRows(huge, huge);
  assert.equal(aligned.truncated, true);
  assert.equal(aligned.rows.length, 1200);
});

test("双击文件弹窗：取提交前后版本与工作区最新文本", async () => {
  const { app } = await readSources();
  const env = createEnv();
  const flow = loadFlow(app, env);

  flow.openCommitFileDiff(env.state.selectedCommit, "README.md", "M");
  assert.equal(env.state.modalType, "commit-file-diff");
  assert.equal(env.state.commitFileModal.loading, true);
  assert.match(env.elements.modalBody.innerHTML, /正在读取提交前后版本/);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(env.requests.length, 2);
  assert.match(env.requests[0].url, /\/commit-file\?hash=(?:a1){20}&path=README\.md/);
  assert.match(env.requests[1].url, /\/file\?path=README\.md/);
  assert.equal(env.state.commitFileModal.content, "latest\n");
  assert.equal(env.state.commitFileModal.latestHash, "h1");
  assert.match(env.elements.modalBody.innerHTML, /父提交（旧）/);
  assert.match(env.elements.modalBody.innerHTML, /当前提交（新）/);
  assert.match(env.elements.modalBody.innerHTML, /最新文件内容（工作区）/);
  assert.match(env.elements.modalBody.innerHTML, /diff-line|side-diff-row/);
});

test("底部编辑器：修改后保存带原 hash，放弃修改恢复原文", async () => {
  const { app } = await readSources();
  const env = createEnv();
  const flow = loadFlow(app, env);
  flow.openCommitFileDiff(env.state.selectedCommit, "README.md", "M");
  await new Promise((resolve) => setImmediate(resolve));

  flow.handleCommitFileEditorInput({
    target: { id: "commitFileEditorInput", value: "edited\n" }
  });
  assert.equal(env.state.commitFileModal.dirty, true);

  await flow.saveCommitFileFromModal({});
  const save = env.requests.find((request) => request.options?.method === "POST");
  assert.ok(save, "保存应走 POST /file");
  assert.equal(save.options.body.path, "README.md");
  assert.equal(save.options.body.content, "edited\n");
  assert.equal(save.options.body.expectedHash, "h1", "冲突检测必须用磁盘当前 hash");
  assert.equal(env.state.commitFileModal.dirty, false);
  assert.match(env.toasts.at(-1).title, /文件已保存/);

  flow.handleCommitFileEditorInput({
    target: { id: "commitFileEditorInput", value: "again\n" }
  });
  flow.revertCommitFileFromModal();
  assert.equal(env.state.commitFileModal.content, "edited\n");
  assert.equal(env.state.commitFileModal.dirty, false);
});

test("工作区文件不可编辑时显示原因，不给出可点的保存按钮", async () => {
  const { app } = await readSources();
  const env = createEnv({ latest: { error: "文件已被删除" } });
  const flow = loadFlow(app, env);
  flow.openCommitFileDiff(env.state.selectedCommit, "README.md", "D");
  await new Promise((resolve) => setImmediate(resolve));

  assert.match(env.elements.modalBody.innerHTML, /工作区文件不可编辑/);
  assert.match(env.elements.modalBody.innerHTML, /文件已被删除/);
  await flow.saveCommitFileFromModal({});
  assert.equal(
    env.requests.some((request) => request.options?.method === "POST"),
    false
  );
});

async function readSources() {
  const [app, html, css, routes] = await Promise.all([
    fs.readFile(path.join(ROOT, "public", "app.js"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "index.html"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "styles.css"), "utf8"),
    fs.readFile(path.join(ROOT, "src", "routes.js"), "utf8")
  ]);
  return { app, html, css, routes };
}

test("页面与样式接入双击入口、弹窗动作与快捷键", async () => {
  const { app, css, routes } = await readSources();
  assert.match(app, /data-commit-file-path=/);
  assert.match(app, /elements\.commitDetailBody\.addEventListener\("dblclick"/);
  assert.match(app, /event\.detail >= 2 && state\.selectedCommit/);
  assert.match(app, /data-modal-action="commit-file-save"/);
  assert.match(app, /data-modal-action="commit-file-revert"/);
  assert.match(app, /state\.modalType === "commit-file-diff"/);
  assert.match(app, /target\.id === "commitFileEditorInput"/);
  assert.match(routes, /route === "commit-file"/);
  assert.match(css, /\.side-diff-panes/);
  assert.match(css, /\.side-diff-row-modified/);
  assert.match(css, /\.commit-file-textarea/);
  assert.match(css, /tr\[data-commit-file-path\]/);
});
