"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const SCRATCH_ROOT = path.join(ROOT, ".workbuddy", "scratch");
const {
  isCaseCollisionError,
  extractRefName,
  findCaseCollision,
  recoverRefCaseCollision
} = require("../src/ref-collision");
const { gitAction } = require("../src/process");

function git(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(
    result.status,
    0,
    `git ${args.join(" ")} 失败：${result.stderr}`
  );
  return result.stdout;
}

const COLLISION_ERROR =
  "error: could not delete references: cannot lock ref 'refs/remotes/origin/yjg_keyhelper': " +
  "Unable to create 'C:/repo/.git/refs/remotes/origin/yjg_keyhelper.lock': File exists.";

async function makeCollisionRepository(context) {
  const base = path.join(
    SCRATCH_ROOT,
    `ref-collision-${process.pid}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`
  );
  context.after(async () => {
    await fs.rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
  });
  const remotePath = path.join(base, "remote.git");
  const repositoryPath = path.join(base, "work");
  await fs.mkdir(remotePath, { recursive: true });
  await fs.mkdir(repositoryPath, { recursive: true });
  git(remotePath, ["init", "--bare", "--template=", "-b", "main"]);
  git(repositoryPath, ["init", "--template=", "-b", "main"]);
  git(repositoryPath, ["config", "user.name", "GitDeck Test"]);
  git(repositoryPath, ["config", "user.email", "gitdeck@example.test"]);
  await fs.writeFile(path.join(repositoryPath, "a.txt"), "one\n", "utf8");
  git(repositoryPath, ["add", "."]);
  git(repositoryPath, ["commit", "-m", "init"]);
  git(repositoryPath, ["remote", "add", "origin", remotePath]);
  git(repositoryPath, ["push", "-u", "origin", "main"]);
  git(repositoryPath, ["branch", "keyHelper"]);
  git(repositoryPath, ["push", "origin", "keyHelper"]);
  git(repositoryPath, ["fetch", "origin"]);
  git(repositoryPath, ["pack-refs", "--all"]);

  // 在 packed-refs 里人为塞进一个仅大小写不同的副本。
  const packedPath = path.join(repositoryPath, ".git", "packed-refs");
  const packed = await fs.readFile(packedPath, "utf8");
  const match = packed.match(
    /^(\w+) refs\/remotes\/origin\/keyHelper$/m
  );
  assert.ok(match, "packed-refs 里应有 origin/keyHelper");
  await fs.writeFile(
    packedPath,
    packed.replace(
      match[0],
      `${match[0]}\n${match[1]} refs/remotes/origin/keyhelper`
    )
  );
  // 远端删除分支，让 prune 有东西要删。
  git(remotePath, ["branch", "-D", "keyHelper"]);
  return { base, remotePath, repositoryPath, packedPath };
}

test("只识别远端跟踪引用的大小写冲突错误", () => {
  assert.equal(isCaseCollisionError(COLLISION_ERROR), true);
  assert.equal(
    extractRefName(COLLISION_ERROR),
    "refs/remotes/origin/yjg_keyhelper"
  );
  assert.equal(
    isCaseCollisionError(
      "error: cannot lock ref 'refs/heads/main': Unable to create 'x.lock': File exists."
    ),
    false,
    "本地分支不算"
  );
  assert.equal(
    isCaseCollisionError("fatal: Unable to create 'index.lock': File exists."),
    false,
    "索引锁不算"
  );
  assert.equal(isCaseCollisionError(null), false);
});

test("无大小写副本时不介入", async (context) => {
  const { repositoryPath } = await makeCollisionRepository(context);
  // 先删掉人为塞入的副本，只留一个引用。
  const packedPath = path.join(repositoryPath, ".git", "packed-refs");
  const packed = await fs.readFile(packedPath, "utf8");
  await fs.writeFile(
    packedPath,
    packed.replace(/\n\w+ refs\/remotes\/origin\/keyhelper\n?/, "\n")
  );
  const other = await findCaseCollision(
    repositoryPath,
    "refs/remotes/origin/keyHelper"
  );
  assert.equal(other, null);
  assert.equal(
    await recoverRefCaseCollision(repositoryPath, COLLISION_ERROR),
    null
  );
});

test("确认大小写副本后精确删除冲突引用，prune 重试成功", async (context) => {
  if (process.platform !== "win32") {
    return context.skip("大小写冲突依赖 Windows 文件系统语义");
  }
  const { repositoryPath, packedPath } = await makeCollisionRepository(context);
  const refs = git(repositoryPath, ["for-each-ref", "--format=%(refname)"]);
  assert.match(refs, /refs\/remotes\/origin\/keyHelper/);
  assert.match(refs, /refs\/remotes\/origin\/keyhelper/);

  const other = await findCaseCollision(
    repositoryPath,
    "refs/remotes/origin/keyhelper"
  );
  assert.equal(other, "refs/remotes/origin/keyHelper");

  // 直接验证端到端：fetch 失败后自动清理并重试，输出带恢复说明且 prune 生效。
  const output = await gitAction(repositoryPath, ["fetch", "--all", "--prune"]);
  assert.match(output, /已删除陈旧的/);
  assert.match(output, /自动重试/);
  const after = git(repositoryPath, ["for-each-ref", "--format=%(refname)"]);
  assert.doesNotMatch(after, /refs\/remotes\/origin\/keyHelper/i);
  assert.match(after, /refs\/heads\/keyHelper/, "本地分支不能被动到");
  const packedAfter = await fs.readFile(packedPath, "utf8");
  assert.doesNotMatch(packedAfter, /refs\/remotes\/origin\/keyHelper/i);
});
