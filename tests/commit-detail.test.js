"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const SCRATCH_ROOT = path.join(PROJECT_ROOT, ".workbuddy", "scratch");
const {
  getCommitDetail,
  getCommitFileContent
} = require("../src/git-actions");

function runGit(cwd, args) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true
  });
  assert.equal(
    result.status,
    0,
    `git ${args.join(" ")} 失败: ${result.stderr || ""}`
  );
  return result.stdout.trim();
}

async function createFixture() {
  const root = path.join(
    SCRATCH_ROOT,
    `commit-detail-test-${process.pid}-${Date.now()}`
  );
  const repoPath = path.join(root, "repo");
  await fs.mkdir(repoPath, { recursive: true });
  runGit(repoPath, ["init", "--template=", "-b", "main"]);
  runGit(repoPath, ["config", "user.name", "Commit Detail Test"]);
  runGit(repoPath, ["config", "user.email", "commit-detail@example.test"]);
  await fs.writeFile(path.join(repoPath, "README.md"), "line 1\n", "utf8");
  await fs.writeFile(path.join(repoPath, "old.txt"), "to be removed\n", "utf8");
  runGit(repoPath, ["add", "."]);
  runGit(repoPath, ["commit", "-m", "Initial commit"]);
  const rootHash = runGit(repoPath, ["rev-parse", "HEAD"]);

  await fs.writeFile(
    path.join(repoPath, "README.md"),
    "line 1\nline 2\nline 3\n",
    "utf8"
  );
  await fs.unlink(path.join(repoPath, "old.txt"));
  await fs.mkdir(path.join(repoPath, "docs"), { recursive: true });
  await fs.writeFile(path.join(repoPath, "docs", "new.md"), "new doc\n", "utf8");
  runGit(repoPath, ["add", "."]);
  runGit(repoPath, [
    "commit",
    "-m",
    "feat: 修改与新增",
    "-m",
    "第二行说明"
  ]);
  const secondHash = runGit(repoPath, ["rev-parse", "HEAD"]);

  await fs.writeFile(
    path.join(repoPath, "image.bin"),
    Buffer.from([0, 1, 2, 3, 4, 255, 254, 253])
  );
  runGit(repoPath, ["add", "."]);
  runGit(repoPath, ["commit", "-m", "add binary"]);
  const binaryHash = runGit(repoPath, ["rev-parse", "HEAD"]);

  return {
    root,
    repository: { id: "a".repeat(12), name: "fixture", path: repoPath },
    rootHash,
    secondHash,
    binaryHash
  };
}

// 下面四个用例都只读同一段提交历史，共用一份 fixture：
// 建一份 fixture 需要 12 次 git 调用（init / 两次 config / 三次提交 / 三次 rev-parse），
// 每个用例各建一份只是把测试时间和沙盒删除量乘上四倍。
let fixturePromise = null;

function sharedFixture() {
  if (!fixturePromise) {
    fixturePromise = createFixture();
  }
  return fixturePromise;
}

test.after(async () => {
  if (!fixturePromise) {
    return;
  }
  const created = await fixturePromise.catch(() => null);
  if (created) {
    await fs.rm(created.root, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200
    });
  }
});

test("提交详情返回元信息、逐文件状态和增删行数", async () => {
  const fixture = await sharedFixture();

  const detail = await getCommitDetail(fixture.repository, fixture.secondHash);
  assert.equal(detail.hash, fixture.secondHash);
  assert.equal(detail.shortHash, fixture.secondHash.slice(0, 7));
  assert.deepEqual(detail.parents, [fixture.rootHash]);
  assert.equal(detail.subject, "feat: 修改与新增");
  assert.equal(detail.body, "第二行说明");
  assert.equal(detail.message, "feat: 修改与新增\n\n第二行说明");

  const byPath = new Map(detail.files.map((file) => [file.path, file]));
  assert.deepEqual([...byPath.keys()].sort(), [
    "README.md",
    "docs/new.md",
    "old.txt"
  ]);
  assert.deepEqual(byPath.get("README.md"), {
    path: "README.md",
    extension: "md",
    status: "M",
    added: 2,
    removed: 0
  });
  assert.deepEqual(byPath.get("docs/new.md"), {
    path: "docs/new.md",
    extension: "md",
    status: "A",
    added: 1,
    removed: 0
  });
  assert.deepEqual(byPath.get("old.txt"), {
    path: "old.txt",
    extension: "txt",
    status: "D",
    added: 0,
    removed: 1
  });
});

test("根提交无父提交，二进制文件的增删行数记为 null", async () => {
  const fixture = await sharedFixture();

  const root = await getCommitDetail(fixture.repository, fixture.rootHash);
  assert.deepEqual(root.parents, []);
  assert.equal(root.files.length, 2);

  const binary = await getCommitDetail(fixture.repository, fixture.binaryHash);
  const image = binary.files.find((file) => file.path === "image.bin");
  assert.equal(image.status, "A");
  assert.equal(image.added, null);
  assert.equal(image.removed, null);
});

test("无效哈希在读取 git 之前就被拒绝", async () => {
  await assert.rejects(
    getCommitDetail({ path: PROJECT_ROOT, id: "b".repeat(12) }, "bad hash"),
    (error) => error.statusCode === 400 && /哈希无效/.test(error.message)
  );
});

test("提交前后文件接口覆盖新增、删除、修改与根提交", async () => {
  const fixture = await sharedFixture();

  const modified = await getCommitFileContent(
    fixture.repository,
    fixture.secondHash,
    "README.md"
  );
  assert.equal(modified.path, "README.md");
  assert.equal(modified.before.exists, true);
  assert.equal(modified.before.text, "line 1\n");
  assert.equal(modified.after.exists, true);
  assert.equal(modified.after.text, "line 1\nline 2\nline 3\n");

  const deleted = await getCommitFileContent(
    fixture.repository,
    fixture.secondHash,
    "old.txt"
  );
  assert.equal(deleted.before.exists, true);
  assert.equal(deleted.after.exists, false);
  assert.equal(deleted.after.text, "");

  const added = await getCommitFileContent(
    fixture.repository,
    fixture.secondHash,
    "docs/new.md"
  );
  assert.equal(added.before.exists, false);
  assert.equal(added.after.exists, true);
  assert.equal(added.after.text, "new doc\n");

  const root = await getCommitFileContent(
    fixture.repository,
    fixture.rootHash,
    "README.md"
  );
  assert.equal(root.before.exists, false, "根提交没有父版本");
  assert.equal(root.after.exists, true);
});

test("提交文件接口拒绝越界路径与二进制文件", async () => {
  const fixture = await sharedFixture();

  await assert.rejects(
    getCommitFileContent(fixture.repository, fixture.secondHash, "../secret.txt"),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    getCommitFileContent(fixture.repository, fixture.binaryHash, "image.bin"),
    (error) => error.statusCode === 415
  );
});

test("仓库级 commit-detail 与 commit-file 路由已登记", async () => {
  const routes = await fs.readFile(path.join(PROJECT_ROOT, "src", "routes.js"), "utf8");
  assert.match(routes, /commit\|commit-detail\|commit-file/);
  assert.match(routes, /route === "commit-detail"/);
  assert.match(routes, /route === "commit-file"/);
});
