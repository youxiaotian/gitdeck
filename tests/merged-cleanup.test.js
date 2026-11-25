"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const SCRATCH_ROOT = path.join(PROJECT_ROOT, ".workbuddy", "scratch");
const {
  formatCreatorLabel,
  identityMatches,
  previewMergedBranchCleanup,
  cleanMergedBranches
} = require("../src/branch-cleanup");

function git(cwd, args, env) {
  const result = spawnSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: env || process.env
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} 失败：${(result.stderr || result.stdout).trim()}`
    );
  }
  return result.stdout.trim();
}

async function makeFixture(label) {
  const base = path.join(
    SCRATCH_ROOT,
    `merged-cleanup-${label}-${process.pid}-${Date.now()}`
  );
  const remote = path.join(base, "remote.git");
  const repo = path.join(base, "work");
  await fs.mkdir(remote, { recursive: true });
  await fs.mkdir(repo, { recursive: true });
  git(remote, ["init", "--bare", "--template=", "-b", "master"]);
  git(repo, ["init", "--template=", "-b", "master"]);
  git(repo, ["config", "user.name", "Owner"]);
  git(repo, ["config", "user.email", "owner@test.dev"]);
  await fs.writeFile(path.join(repo, "a.txt"), "a\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "init"]);
  git(repo, ["remote", "add", "origin", remote]);
  git(repo, ["push", "-u", "origin", "master"]);
  return { base, remote, repo };
}

async function cleanupFixture(fixture) {
  await fs.rm(fixture.base, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200
  });
}

const otherEnv = () => ({
  ...process.env,
  GIT_AUTHOR_NAME: "Other",
  GIT_AUTHOR_EMAIL: "other@test.dev",
  GIT_COMMITTER_NAME: "Other",
  GIT_COMMITTER_EMAIL: "other@test.dev"
});

test("分支创建者时间换算成北京时间，不再显示 Unix 时间戳", () => {
  assert.equal(
    formatCreatorLabel("fangqibin <1216577660@qq.com> 1763429765 +0800"),
    "fangqibin <1216577660@qq.com> · 2025-11-18 09:36:05 北京时间"
  );
  assert.equal(
    formatCreatorLabel("Owner <owner@test.dev> 1736414444 +0000"),
    "Owner <owner@test.dev> · 2025-01-09 17:20:44 北京时间"
  );
  assert.equal(formatCreatorLabel(""), "");
  assert.equal(
    formatCreatorLabel("Owner <owner@test.dev>"),
    "Owner <owner@test.dev>"
  );
});

test("身份判定：优先不区分大小写比较邮箱，未配邮箱才比较姓名", () => {
  assert.equal(
    identityMatches("owner@test.dev", "Owner", {
      name: "Owner",
      email: "owner@test.dev"
    }),
    true
  );
  assert.equal(
    identityMatches("OWNER@TEST.DEV", "Other", {
      name: "Owner",
      email: "owner@test.dev"
    }),
    true,
    "配了邮箱时只比较邮箱，不比较姓名"
  );
  assert.equal(
    identityMatches("other@test.dev", "Owner", {
      name: "Owner",
      email: "owner@test.dev"
    }),
    false
  );
  assert.equal(
    identityMatches("other@test.dev", "Other", { name: "Owner", email: "" }),
    false,
    "未配邮箱时姓名不同也不能算匹配"
  );
  assert.equal(
    identityMatches("other@test.dev", "OWNER", { name: "Owner", email: "" }),
    true,
    "未配邮箱时不区分大小写比较姓名"
  );
});

test("没有本地 master 分支时整仓跳过，不删除任何分支", async (t) => {
  const base = path.join(
    SCRATCH_ROOT,
    `merged-cleanup-nomaster-${process.pid}-${Date.now()}`
  );
  const repo = path.join(base, "work");
  await fs.mkdir(repo, { recursive: true });
  // 只需要一个 HEAD 指向 main 的空仓库，提交历史与身份配置都不参与这条判定。
  git(repo, ["init", "--template=", "-b", "main"]);
  t.after(() => cleanupFixture({ base }));

  const preview = await previewMergedBranchCleanup(repo);
  assert.equal(preview.masterExists, false);
  assert.deepEqual(preview.candidates, []);
  assert.match(preview.output, /没有本地 master/);

  await assert.rejects(() => cleanMergedBranches(repo), /没有本地 master/);
  assert.equal(git(repo, ["branch", "--show-current"]), "main");
});

test("只删真正合并到 master 的分支；当前分支与 master 保留", async (t) => {
  const fixture = await makeFixture("safe");
  t.after(() => cleanupFixture(fixture));
  const { repo, remote } = fixture;

  // 已合并分支（owner 创建，身份匹配）
  git(repo, ["checkout", "-b", "owner-merged"]);
  await fs.writeFile(path.join(repo, "o.txt"), "o\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "owner"]);
  git(repo, ["push", "-u", "origin", "owner-merged"]);
  git(repo, ["checkout", "master"]);
  git(repo, ["merge", "--no-ff", "-m", "merge owner", "owner-merged"]);

  // 未合并分支：必须保留
  git(repo, ["checkout", "-b", "unmerged"]);
  await fs.writeFile(path.join(repo, "u.txt"), "u\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "unmerged"]);
  git(repo, ["checkout", "master"]);

  const preview = await previewMergedBranchCleanup(repo);
  assert.deepEqual(
    preview.candidates.map((item) => item.name),
    ["owner-merged"],
    "预览只列出已合并分支，且排除 master / 当前分支"
  );
  assert.equal(preview.candidates[0].identityMatch, true);
  assert.match(
    preview.candidates[0].creatorLabel,
    /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} 北京时间/,
    "预览里的创建者时间应是可读北京时间"
  );
  assert.doesNotMatch(
    preview.candidates[0].creatorLabel,
    /\s\d{9,10}\s[+-]\d{4}/,
    "预览里不应再出现 Unix 时间戳与原始时区"
  );

  const result = await cleanMergedBranches(repo);
  assert.match(result.output, /已删除本地分支 owner-merged|1 个本地分支/);
  assert.deepEqual(
    git(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split(/\r?\n/),
    ["master", "unmerged"]
  );
  assert.deepEqual(
    git(remote, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split(/\r?\n/),
    ["master", "owner-merged"],
    "远端没有推送合并后的 master，owner-merged 不应被判为已合并"
  );
});

test("squash / cherry-pick 合并的分支：补丁已在 master 时按 -D 清理", async (t) => {
  const fixture = await makeFixture("equivalent");
  t.after(() => cleanupFixture(fixture));
  const { repo, remote } = fixture;

  // squash/cherry-pick 合并：master 上是同补丁的新提交，分支提交不是 master 的祖先。
  // 用 -n + 换提交信息落一个不同 hash 的提交，避免同一秒提交被 Git 算出相同对象而退化成祖先。
  git(repo, ["checkout", "-b", "codex/squashed"]);
  await fs.writeFile(path.join(repo, "s.txt"), "s\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "squashed work"]);
  const branchTip = git(repo, ["rev-parse", "HEAD"]);
  git(repo, ["checkout", "master"]);
  git(repo, ["cherry-pick", "-n", branchTip]);
  git(repo, ["commit", "-m", "squash merge: squashed work"]);
  const cherryLine = git(repo, ["cherry", "master", "codex/squashed"]);
  assert.match(cherryLine, /^- /, "前置条件：补丁在 master 中已存在等价提交");
  const ancestorCheck = spawnSync(
    "git",
    ["-C", repo, "merge-base", "--is-ancestor", "codex/squashed", "master"],
    { encoding: "utf8" }
  );
  assert.equal(ancestorCheck.status, 1, "前置条件：等价合并的分支不是 master 的祖先");

  // 真正未合并的分支仍不能进入候选。
  git(repo, ["checkout", "-b", "feature/unmerged"]);
  await fs.writeFile(path.join(repo, "u.txt"), "u\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "unmerged"]);
  git(repo, ["checkout", "master"]);

  const preview = await previewMergedBranchCleanup(repo);
  assert.deepEqual(
    preview.candidates.map((item) => item.name),
    ["codex/squashed"],
    "等价合并的分支要进入候选，未合并分支不出现"
  );
  const candidate = preview.candidates[0];
  assert.equal(candidate.mergedBy, "equivalent");
  assert.equal(candidate.forceDelete, true, "只有等价合并才允许 -D");
  assert.match(preview.output, /squash \/ cherry-pick 等价合并/);

  const result = await cleanMergedBranches(repo);
  assert.match(result.output, /已删除本地分支 codex\/squashed/);
  assert.match(result.output, /1 个为 squash \/ cherry-pick 等价合并/);
  assert.deepEqual(
    git(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])
      .split(/\r?\n/)
      .sort(),
    ["feature/unmerged", "master"],
    "等价合并分支被删除，未合并分支保留"
  );
  assert.deepEqual(
    git(remote, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split(/\r?\n/),
    ["master"],
    "没有推送过的远端分支不应受影响"
  );
});

test("只清理勾选的分支，未勾选与伪造的分支名都不会被删除", async (t) => {
  const base = path.join(
    SCRATCH_ROOT,
    `merged-cleanup-selection-${process.pid}-${Date.now()}`
  );
  const repo = path.join(base, "work");
  await fs.mkdir(repo, { recursive: true });
  // 不需要远端：这条用例只验证「前端回传的分支名只当排除名单」。
  git(repo, ["init", "--template=", "-b", "master"]);
  git(repo, ["config", "user.name", "Owner"]);
  git(repo, ["config", "user.email", "owner@test.dev"]);
  t.after(() => cleanupFixture({ base }));

  await fs.writeFile(path.join(repo, "a.txt"), "a\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "init"]);
  for (const name of ["keep-me", "drop-me"]) {
    git(repo, ["checkout", "-b", name, "master"]);
    await fs.writeFile(path.join(repo, `${name}.txt`), "x\n", "utf8");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-m", name]);
  }
  git(repo, ["checkout", "master"]);
  git(repo, ["merge", "--no-ff", "-m", "merge keep", "keep-me"]);
  git(repo, ["merge", "--no-ff", "-m", "merge drop", "drop-me"]);

  const preview = await previewMergedBranchCleanup(repo);
  assert.deepEqual(
    preview.candidates.map((item) => item.name).sort(),
    ["drop-me", "keep-me"],
    "前置条件：两个分支都已合并"
  );

  // 只勾 drop-me；不在候选里的名字（伪造 / 非字符串 / 空串）必须被忽略。
  const result = await cleanMergedBranches(repo, {
    branches: ["drop-me", "master", "origin/not-exist", 42, ""]
  });
  assert.deepEqual(
    result.deletedLocal.map((item) => item.name),
    ["drop-me"],
    "只删除勾选的分支"
  );
  assert.deepEqual(
    git(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])
      .split(/\r?\n/)
      .sort(),
    ["keep-me", "master"],
    "未勾选的分支与 master 必须保留"
  );

  // 什么都不勾：不删除任何分支，也不当成错误。
  const empty = await cleanMergedBranches(repo, { branches: [] });
  assert.match(empty.output, /没有勾选/);
  assert.equal(empty.deletedLocal, undefined);
  assert.deepEqual(
    git(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])
      .split(/\r?\n/)
      .sort(),
    ["keep-me", "master"]
  );
});

test("upstream 指向 master 的分支只删本地，绝不下发 push --delete master", async (t) => {
  const fixture = await makeFixture("upstream-base");
  t.after(() => cleanupFixture(fixture));
  const { repo, remote } = fixture;

  git(repo, ["checkout", "-b", "codex/tracks-master"]);
  await fs.writeFile(path.join(repo, "t.txt"), "t\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "track master work"]);
  const tip = git(repo, ["rev-parse", "HEAD"]);
  // 真实仓库里出现过 upstream 被配成 origin/master 的分支，这里复现该配置。
  git(repo, ["branch", "--set-upstream-to=origin/master", "codex/tracks-master"]);
  git(repo, ["checkout", "master"]);
  git(repo, ["cherry-pick", "-n", tip]);
  git(repo, ["commit", "-m", "squash merge: track master work"]);

  const preview = await previewMergedBranchCleanup(repo);
  const candidate = preview.candidates.find(
    (item) => item.name === "codex/tracks-master"
  );
  assert.ok(candidate, "等价合并的分支应在候选里");
  assert.equal(candidate.upstream, "origin/master");
  assert.equal(candidate.upstreamIsBase, true);
  assert.equal(candidate.remoteTarget, null, "master 不能作为远端删除目标");
  assert.equal(candidate.deleteRemote, false);

  await cleanMergedBranches(repo);
  assert.deepEqual(
    git(remote, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])
      .split(/\r?\n/)
      .sort(),
    ["master"],
    "远端 master 必须仍然存在"
  );
});

test("远端清理只针对「创建者身份一致且远端已合并」的分支", async (t) => {
  const fixture = await makeFixture("remote-identity");
  t.after(() => cleanupFixture(fixture));
  const { repo, remote } = fixture;

  // 身份一致：远端 master 已包含该分支，本地和远端都应清掉。
  git(repo, ["checkout", "-b", "owner-merged"]);
  await fs.writeFile(path.join(repo, "o.txt"), "o\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "owner"]);
  git(repo, ["push", "-u", "origin", "owner-merged"]);

  // 身份不一致：同样已合并到 master，但只能删本地，远端分支必须保留。
  git(repo, ["checkout", "-b", "other-merged"], otherEnv());
  await fs.writeFile(path.join(repo, "x.txt"), "x\n", "utf8");
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", "other"], otherEnv());
  // 远端分支用 owner 身份推送，但 reflog 创建者仍是 other
  git(repo, ["push", "-u", "origin", "other-merged"]);

  git(repo, ["checkout", "master"]);
  git(repo, ["merge", "--no-ff", "-m", "merge owner", "owner-merged"]);
  git(repo, ["merge", "--no-ff", "-m", "merge other", "other-merged"]);
  git(repo, ["push", "origin", "master"]);
  git(repo, ["fetch", "origin"]);

  const preview = await previewMergedBranchCleanup(repo);
  const owner = preview.candidates.find((item) => item.name === "owner-merged");
  assert.equal(owner.identityMatch, true);
  assert.equal(owner.remoteMerged, true);
  assert.equal(owner.deleteRemote, true);

  const other = preview.candidates.find((item) => item.name === "other-merged");
  assert.equal(other.identityMatch, false);
  assert.equal(other.remoteMerged, true, "分支本身确实已合并到远端 master");
  assert.equal(other.deleteRemote, false);

  const result = await cleanMergedBranches(repo);
  assert.equal(result.deletedRemote, 1, "只清理身份一致的那个远端分支");
  assert.match(result.warnings.join("\n"), /身份不一致|远端分支未删除/);
  assert.deepEqual(
    git(remote, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split(/\r?\n/).sort(),
    ["master", "other-merged"],
    "身份不一致的远端分支必须保留"
  );
  assert.deepEqual(
    git(repo, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).split(/\r?\n/),
    ["master"],
    "两个已合并的本地分支都应删除"
  );
});

test("前端顶栏按钮、预览确认与批量执行链路齐备", async () => {
  const [html, app, css] = await Promise.all([
    fs.readFile(path.join(PROJECT_ROOT, "public", "index.html"), "utf8"),
    fs.readFile(path.join(PROJECT_ROOT, "public", "app.js"), "utf8"),
    fs.readFile(path.join(PROJECT_ROOT, "public", "styles.css"), "utf8")
  ]);
  assert.match(html, /id="cleanMergedButton"/);
  assert.match(html, /一键清理已合并到 master 的分支/);
  assert.match(
    html,
    /id="cleanMergedButton"[\s\S]{0,300}id="refreshAllButton"/,
    "按钮位于抓取全部左侧"
  );
  assert.match(
    app,
    /cleanMergedButton\.addEventListener\("click"[\s\S]{0,120}openMergedCleanupModal\(\)/
  );
  assert.match(app, /async function openMergedCleanupModal\(\)/);
  assert.match(app, /action: "previewMergedCleanup"/);
  assert.match(
    app,
    /executeBulkAction\("cleanMergedBranches", selection\.ids/,
    "确认后只提交勾选的仓库"
  );
  assert.match(app, /item\.creatorLabel \|\| item\.creator/);
  assert.match(app, /cleanup\.identity\?\.name/);
  assert.match(app, /当前 Git 身份/);
  assert.match(app, /user\.email[\s\S]{0,300}不区分大小写比较/);
  assert.match(app, /danger: true[\s\S]{0,200}bodyExtra/);
  assert.match(
    app,
    /\$\{identityBlock\}\s*<div class="cleanup-preview">/,
    "身份块必须放在滚动容器之外，滚动仓库列表时保持固定"
  );
  assert.match(css, /\.cleanup-preview/);
  assert.match(css, /\.cleanup-identity-note/);
  assert.match(
    css,
    /\.cleanup-identity \{[\s\S]{0,120}position: sticky/,
    "身份块应使用 sticky 固定在弹窗可视区顶部"
  );
  // 候选列表按「分支 / 创建者·时间 / 合并判定 / 远端处理」四列对照，
  // 列标题与每个仓库的候选行必须共用同一套栅格，否则跨仓库比对会错位。
  assert.match(app, /class="cleanup-legend"/, "候选列表应有列标题");
  assert.match(app, /class="cleanup-row"/, "每个候选应渲染成一行");
  assert.match(
    css,
    /\.cleanup-legend,\s*\.cleanup-row \{[\s\S]{0,200}grid-template-columns/,
    "列标题与候选行必须共用同一套栅格"
  );
  assert.match(
    css,
    /\.cleanup-legend \{[\s\S]{0,160}position: sticky/,
    "列标题应随列表滚动固定，便于对照长列表"
  );
  // 四列需要横向空间，清理弹窗用比 .modal-wide 更宽的一档。
  assert.match(
    app,
    /function showConfirm\(\{[\s\S]{0,600}extraWide = false[\s\S]{0,400}extraWide,/,
    "showConfirm 应把 extraWide 透传给 openModal"
  );
  assert.match(
    app,
    /confirmLabel: `确认清理[^`]*`[\s\S]{0,300}extraWide: true/,
    "清理确认框应使用更宽的一档弹窗"
  );
  assert.match(css, /\.modal-panel\.modal-extra-wide \{[\s\S]{0,80}min\(1120px, 100%\)/);
  // 每个候选带默认勾选的复选框；取消勾选的不会进入删除请求。
  assert.match(app, /class="cleanup-check" checked/, "候选行必须有默认选中的勾选框");
  assert.match(app, /class="cleanup-check-all"/, "列标题应有全选框");
  assert.match(
    app,
    /function updateCleanupSelectionUI[\s\S]{0,1200}indeterminate/,
    "全选框应支持半选状态"
  );
  assert.match(
    app,
    /function collectCleanupSelection[\s\S]{0,900}\.cleanup-check:checked/,
    "确认时必须读取勾选结果"
  );
  assert.match(
    app,
    /executeBulkAction\("cleanMergedBranches", selection\.ids, \{[\s\S]{0,400}branches: selection\.byRepo\.get/,
    "每个仓库只提交勾选的分支名"
  );
  assert.match(
    app,
    /\.\.\.\(payload \? payload\(id\) : \{\}\)/,
    "批量动作要支持逐仓库追加参数"
  );
  assert.match(
    css,
    /\.cleanup-legend,\s*\.cleanup-row \{[\s\S]{0,120}15px/,
    "栅格第一列是勾选框"
  );
  assert.doesNotMatch(app, /branch",\s*-D/);
});

test("后端动作登记在白名单，且 -D 只对通过等价校验的分支生效", async () => {
  const actions = await fs.readFile(
    path.join(PROJECT_ROOT, "src", "git-actions.js"),
    "utf8"
  );
  const cleanup = await fs.readFile(
    path.join(PROJECT_ROOT, "src", "branch-cleanup.js"),
    "utf8"
  );
  assert.match(actions, /case "previewMergedCleanup":/);
  assert.match(actions, /case "cleanMergedBranches":/);
  assert.match(
    actions,
    /cleanMergedBranches\(repository\.path, \{\s*branches: body\.branches/,
    "前端勾选的分支名要透传给清理函数（服务端仍会重新扫描取交集）"
  );
  assert.match(actions, /cleanup \? \{ cleanup \} : \{\}/);
  assert.match(cleanup, /--merged=\$\{BASE_BRANCH\}/);
  assert.match(cleanup, /"cherry",\s*BASE_BRANCH/);
  assert.match(cleanup, /merge-base", "--is-ancestor"/);
  // 删除只有两种入口：-d 给祖先合并；-D 的名单必须来自 forceDelete（等价校验结果）。
  assert.match(
    cleanup,
    /flag: "-d",[\s\S]{0,120}!item\.forceDelete/,
    "祖先合并的分支必须走 git branch -d"
  );
  assert.match(
    cleanup,
    /flag: "-D",[\s\S]{0,120}item\.forceDelete/,
    "-D 只能用于 forceDelete=true 的等价合并分支"
  );
  assert.doesNotMatch(
    cleanup,
    /"branch",\s*"-D",\s*"--",\s*\.\.\.names/,
    "不得对全部候选统一使用 -D"
  );
});
