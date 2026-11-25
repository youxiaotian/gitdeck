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

// 直接从真实 app.js 抽出提交点选流程，避免测试复制品与线上实现漂移。
function loadFlow(appSource, env) {
  const start = appSource.indexOf("  // ---- 提交树点选");
  const end = appSource.indexOf("  function renderContextPanel()", start);
  assert.ok(start > 0 && end > start, "应能提取提交点选与详情流程");
  return new Function(
    "state",
    "elements",
    "icon",
    "escapeHtml",
    "formatDateTime",
    "api",
    "renderRepositoryView",
    "renderContextHistory",
    `${appSource.slice(
      start,
      end
    )}\nreturn { isSelectedCommit, commitDetailKey, renderCommitDetail, ensureCommitDetail, commitContextFromRow, selectCommitFromRow };`
  )(
    env.state,
    env.elements,
    (name) => `<svg data-icon="${name}"></svg>`,
    escapeHtml,
    () => "2026-11-25 10:00",
    env.api,
    () => {
      env.viewRenders += 1;
    },
    () => {
      env.contextRenders += 1;
    }
  );
}

function createEnv({ apiImpl = async () => ({}) } = {}) {
  const env = {
    requests: [],
    viewRenders: 0,
    contextRenders: 0,
    state: {
      selectedId: "repo1",
      selectedCommit: null,
      commitDetail: null,
      commitDetailLoading: false,
      commitDetailKey: "",
      commitDetailRequest: 0,
      contextHistory: {
        rows: [
          {
            hash: "a1".repeat(20),
            shortHash: "aaaaaaa",
            subject: "在提交树里的提交",
            author: "张三",
            date: "2026-11-25T10:00:00+08:00"
          }
        ]
      },
      detail: {
        commits: [
          {
            hash: "b2".repeat(20),
            shortHash: "bbbbbbb",
            subject: "在中栏历史里的提交",
            author: "李四",
            date: "2026-11-24T10:00:00+08:00"
          }
        ]
      }
    },
    elements: {
      commitDetailHash: { textContent: "", title: "" },
      commitDetailMeta: { textContent: "" },
      commitDetailBody: { innerHTML: "" }
    },
    api: async (url, options) => {
      env.requests.push({ url, options });
      return apiImpl(url, options);
    }
  };
  return env;
}

test("点选提交树行会锁定选区、切到提交详情并读取接口", async () => {
  const { app } = await readSources();
  const env = createEnv({
    apiImpl: async () => ({
      hash: "a1".repeat(20),
      parents: ["c3".repeat(20)],
      author: "张三",
      message: "在提交树里的提交\n\n详细说明",
      files: []
    })
  });
  const flow = loadFlow(app, env);
  const row = { dataset: { commitHash: "a1".repeat(20) } };

  flow.selectCommitFromRow(row);
  assert.equal(env.state.activeTab, "commit");
  assert.equal(env.state.selectedCommit.hash, "a1".repeat(20));
  assert.equal(env.viewRenders, 1, "切换页签需要重绘中栏");
  assert.equal(env.contextRenders, 1, "重绘提交树才能显示锁定高亮");
  assert.equal(flow.isSelectedCommit(env.state.contextHistory.rows[0]), true);
  assert.equal(flow.isSelectedCommit(env.state.detail.commits[0]), false);
  assert.equal(flow.commitDetailKey(), "repo1:" + "a1".repeat(20));

  await flow.ensureCommitDetail();
  assert.equal(env.requests.length, 1);
  assert.equal(
    env.requests[0].url,
    `/api/repositories/repo1/commit-detail?hash=${"a1".repeat(20)}`
  );
  assert.equal(env.state.commitDetail.author, "张三");

  await flow.ensureCommitDetail();
  assert.equal(env.requests.length, 1, "同一提交不能重复请求");
});

test("中栏提交历史行也能选中，且换仓库后旧选区失效", async () => {
  const { app } = await readSources();
  const env = createEnv();
  const flow = loadFlow(app, env);

  flow.selectCommitFromRow({ dataset: { commitHash: "b2".repeat(20) } });
  assert.equal(flow.isSelectedCommit(env.state.detail.commits[0]), true);
  env.state.selectedId = "repo2";
  assert.equal(
    flow.isSelectedCommit(env.state.detail.commits[0]),
    false,
    "选区绑定仓库，切仓库后不能误高亮"
  );
  assert.equal(flow.commitContextFromRow({ dataset: {} }), null);
});

test("详情页参考 TortoiseGit 展示提交信息与逐文件增删表格", async () => {
  const { app } = await readSources();
  const env = createEnv();
  const flow = loadFlow(app, env);
  flow.selectCommitFromRow({ dataset: { commitHash: "a1".repeat(20) } });
  env.state.commitDetail = {
    hash: "a1".repeat(20),
    parents: ["c3".repeat(20)],
    author: "张三",
    message: "在提交树里的提交\n\n详细说明",
    files: [
      {
        path: 'docs/<new>.md',
        extension: "md",
        status: "A",
        added: 12,
        removed: 0
      },
      {
        path: "image.bin",
        extension: "bin",
        status: "M",
        added: null,
        removed: null
      }
    ]
  };
  flow.renderCommitDetail();

  const html = env.elements.commitDetailBody.innerHTML;
  for (const heading of ["Path", "Extension", "Status", "Lines added", "Lines removed"]) {
    assert.match(html, new RegExp(`<th>${heading}</th>`));
  }
  assert.match(html, /docs\/&lt;new&gt;\.md/, "文件路径必须转义");
  assert.match(html, /新增/);
  assert.match(html, /修改/);
  assert.match(html, /<td class="commit-file-lines added">12<\/td>/);
  assert.match(html, /<td class="commit-file-lines removed">—<\/td>/);
  assert.match(html, /data-action="commit-detail-patch"/);
  assert.match(html, /详细说明/);
  assert.match(env.elements.commitDetailHash.textContent, /aaaaaaa/);
});

test("接口失败显示明确错误，不会伪装成空详情", async () => {
  const { app } = await readSources();
  const env = createEnv({
    apiImpl: async () => {
      throw new Error("502 后端未更新");
    }
  });
  const flow = loadFlow(app, env);
  flow.selectCommitFromRow({ dataset: { commitHash: "a1".repeat(20) } });

  await flow.ensureCommitDetail();
  flow.renderCommitDetail();
  assert.match(env.elements.commitDetailBody.innerHTML, /提交详情读取失败/);
  assert.match(env.elements.commitDetailBody.innerHTML, /502 后端未更新/);
});

async function readSources() {
  const [app, html, css] = await Promise.all([
    fs.readFile(path.join(ROOT, "public", "app.js"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "index.html"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "styles.css"), "utf8")
  ]);
  return { app, html, css };
}

test("页面结构和样式提供提交详情页签与锁定高亮", async () => {
  const { app, html, css } = await readSources();
  assert.match(html, /data-repo-tab="commit"/);
  assert.match(html, /id="commitDetailView"/);
  assert.match(html, /id="commitDetailBody"/);
  assert.match(app, /event\.target\.closest\("\[data-commit-hash\]"\)/);
  assert.match(css, /\.context-history-row\.selected/);
  assert.match(css, /\.commit-row\.selected/);
  assert.match(css, /\.commit-file-table/);
});
