"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const SCRATCH_ROOT = path.join(ROOT, ".workbuddy", "scratch");
const {
  isIndexLockError,
  isRefLockPath,
  extractLockPath,
  resolveGitDir,
  formatHolders,
  formatIndexLockHeldError,
  formatIndexLockUnknownError,
  probeIndexLock,
  recoverIndexLock
} = require("../src/index-lock");
const { gitAction } = require("../src/process");
const { runRepositoryAction } = require("../src/git-actions");

function git(repositoryPath, args) {
  const result = spawnSync("git", args, {
    cwd: repositoryPath,
    encoding: "utf8"
  });
  assert.equal(
    result.status,
    0,
    `git ${args.join(" ")} 失败：${result.stderr}`
  );
  return result.stdout;
}

function scratchBase(prefix) {
  return path.join(
    SCRATCH_ROOT,
    `${prefix}-${process.pid}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`
  );
}

function removeDir(target) {
  return fs.rm(target, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 150
  });
}

async function initRepository(repositoryPath) {
  await fs.mkdir(repositoryPath, { recursive: true });
  git(repositoryPath, ["init", "--template=", "-b", "main"]);
}

// 带一次提交、并留了一处未暂存修改的仓库：锁相关用例的通用起点。
async function makeRepository(context) {
  const base = scratchBase("index-lock");
  const repositoryPath = path.join(base, "repo");
  context.after(() => removeDir(base));
  await initRepository(repositoryPath);
  git(repositoryPath, ["config", "user.name", "GitDeck Test"]);
  git(repositoryPath, ["config", "user.email", "gitdeck@example.test"]);
  await fs.writeFile(path.join(repositoryPath, "a.txt"), "one\n", "utf8");
  git(repositoryPath, ["add", "."]);
  git(repositoryPath, ["commit", "-m", "init"]);
  await fs.writeFile(path.join(repositoryPath, "a.txt"), "two\n", "utf8");
  return { base, repositoryPath, lockPath: path.join(repositoryPath, ".git", "index.lock") };
}

// 「worktree 解析」和「工作树同名 index.lock 不被删」只读仓库结构、不需要提交历史，
// 共用同一个空仓库，省掉一次完整 fixture（init + 两次 config + add + commit）。
const plainBase = scratchBase("index-lock-plain");
const plainRepositoryPath = path.join(plainBase, "repo");
const plainRepository = initRepository(plainRepositoryPath).then(() => ({
  base: plainBase,
  repositoryPath: plainRepositoryPath
}));

test.after(() => removeDir(plainBase));

test("只把 Git 的 index.lock 冲突当成锁错误", () => {
  assert.equal(
    isIndexLockError(
      "fatal: Unable to create 'C:/repo/.git/index.lock': File exists."
    ),
    true
  );
  assert.equal(
    isIndexLockError(
      "fatal: Unable to create '/repo/.git/index.lock': Permission denied"
    ),
    true
  );
  assert.equal(
    isIndexLockError(
      "error: pathspec 'index.lock' did not match any file(s) known to git"
    ),
    false
  );
  assert.equal(isIndexLockError("nothing to commit, working tree clean"), false);
  assert.equal(isIndexLockError(null), false);

  assert.equal(
    extractLockPath(
      "fatal: Unable to create 'C:/repo/.git/index.lock': File exists."
    ),
    path.resolve("C:/repo/.git/index.lock")
  );
  assert.equal(
    extractLockPath("fatal: Unable to create '/repo/.git/other.lock': File exists."),
    null
  );
});

test("活锁错误里打印占用进程、PID、判据与原始错误", () => {
  const message = formatIndexLockHeldError(
    "fatal: Unable to create 'C:/repo/.git/index.lock': File exists.",
    {
      held: true,
      reason: "另一个进程正在使用此文件",
      holders: [
        {
          pid: 4321,
          name: "TortoiseGitProc.exe",
          command: '/command:log /path:"C:\\repo"',
          inRepo: true
        }
      ]
    }
  );
  assert.match(message, /TortoiseGitProc\.exe/);
  assert.match(message, /PID 4321/);
  assert.match(message, /不会删除/);
  assert.match(message, /可能持有该锁的进程/);
  assert.match(message, /独占方式打开锁文件失败/);
  assert.match(message, /Git 原始错误/);
  assert.match(formatHolders([]), /没有找到命令行包含该仓库路径的进程/);
  assert.match(formatIndexLockUnknownError("raw", null), /没有删除任何文件/);
});

test("worktree 的 .git 文件也能解析出真实 git 目录", async () => {
  const { base, repositoryPath } = await plainRepository;
  const linkedPath = path.join(base, "linked");
  await fs.mkdir(path.join(linkedPath, ".git", "worktrees", "wt"), {
    recursive: true
  });
  const worktreePath = path.join(base, "wt");
  await fs.mkdir(worktreePath, { recursive: true });
  await fs.writeFile(
    path.join(worktreePath, ".git"),
    `gitdir: ${path.join(linkedPath, ".git", "worktrees", "wt")}\n`,
    "utf8"
  );
  assert.equal(
    await resolveGitDir(worktreePath),
    path.resolve(linkedPath, ".git", "worktrees", "wt")
  );
  assert.equal(
    await resolveGitDir(repositoryPath),
    path.join(repositoryPath, ".git")
  );
});

test("无人持有的陈旧 index.lock 会被自动删除并重试成功", async (context) => {
  if (process.platform !== "win32") {
    return context.skip("锁占用探测依赖 Windows 独占打开语义");
  }
  const { repositoryPath, lockPath } = await makeRepository(context);
  await fs.writeFile(lockPath, "", "utf8"); // 模拟被强杀 git 进程留下的空锁

  const probe = await probeIndexLock(lockPath, repositoryPath);
  assert.ok(probe, "独占探测必须可用");
  assert.equal(probe.held, false, "无人打开的锁应判定为陈旧锁");

  const output = await gitAction(repositoryPath, ["add", "-A"]);
  assert.match(output, /已自动删除并重试成功/);
  assert.equal(
    await fs
      .stat(lockPath)
      .then(() => true)
      .catch(() => false),
    false,
    "陈旧锁必须已被删除"
  );
  assert.match(git(repositoryPath, ["status", "--porcelain"]), /^M /m);
});

test("仍被进程持有的 index.lock 绝不删除，错误里列出占用进程", async (context) => {
  if (process.platform !== "win32") {
    return context.skip("锁占用探测依赖 Windows 独占打开语义");
  }
  const { repositoryPath, lockPath } = await makeRepository(context);
  await fs.writeFile(lockPath, "", "utf8");
  // 持有句柄：此时 .NET 的 FileShare.None 独占打开必然失败 => 活锁。
  const handle = fsSync.openSync(lockPath, "r+");
  try {
    const probe = await probeIndexLock(lockPath, repositoryPath);
    assert.ok(probe, "独占探测必须可用");
    assert.equal(probe.held, true, "被进程打开时应判定为活锁");

    await assert.rejects(
      () => gitAction(repositoryPath, ["add", "-A"]),
      (error) => {
        assert.equal(error.statusCode, 423);
        assert.match(error.message, /不会删除正在使用的/);
        assert.match(error.message, /可能持有该锁的进程/);
        assert.match(error.message, /PID \d+/);
        return true;
      }
    );
    assert.equal(
      await fs
        .stat(lockPath)
        .then(() => true)
        .catch(() => false),
      true,
      "活锁绝不能被删除"
    );
    assert.equal(await fs.readFile(path.join(repositoryPath, "a.txt"), "utf8"), "two\n");
  } finally {
    fsSync.closeSync(handle);
  }
});

test("提交选中文件撞上陈旧锁时自动清理、成功提交并回报一次提示", async (context) => {
  if (process.platform !== "win32") {
    return context.skip("锁占用探测依赖 Windows 独占打开语义");
  }
  const { repositoryPath, lockPath } = await makeRepository(context);
  await fs.writeFile(lockPath, "", "utf8");

  const result = await runRepositoryAction(
    { id: `lock-test-${Date.now()}`, name: "repo", path: repositoryPath },
    {
      action: "commitSelected",
      paths: ["a.txt"],
      message: "chore: stale lock recovery"
    }
  );

  assert.match(result.output, /已自动删除并重试成功/);
  assert.equal(
    (result.output.match(/已自动删除并重试成功/g) || []).length,
    1,
    "恢复说明只能出现一次"
  );
  assert.equal(
    git(repositoryPath, ["log", "-1", "--pretty=%s"]).trim(),
    "chore: stale lock recovery"
  );
  assert.equal(git(repositoryPath, ["status", "--porcelain"]).trim(), "");
  assert.equal(
    await fs
      .stat(lockPath)
      .then(() => true)
      .catch(() => false),
    false
  );
});

test("恢复逻辑不会碰工作树里的同名 index.lock 文件", async () => {
  const { repositoryPath } = await plainRepository;
  const tracked = path.join(repositoryPath, "index.lock");
  await fs.writeFile(tracked, "user file, not a git lock\n", "utf8");

  await assert.rejects(
    () =>
      recoverIndexLock(
        repositoryPath,
        `fatal: Unable to create '${tracked}': File exists.`
      ),
    (error) => {
      assert.equal(error.statusCode, 423);
      assert.match(error.message, /没有删除/);
      return true;
    }
  );
  assert.equal(await fs.readFile(tracked, "utf8"), "user file, not a git lock\n");
});

// ---- git fetch --all --prune 的远端引用锁 ----

const PRUNE_LOCK_ERROR =
  "error: could not delete references: cannot lock ref 'refs/remotes/origin/yjg_keyhelper': " +
  "Unable to create 'C:/repo/.git/refs/remotes/origin/yjg_keyhelper.lock': File exists.";

function exists(target) {
  return fs
    .stat(target)
    .then(() => true)
    .catch(() => false);
}

// 两个 fetch --prune 用例共用同一份「远端已删 gone、本地仍跟踪」的环境：
// 裸远端 + 工作仓库的搭建要 10 次 git 调用，没必要每个用例各搭一遍。
const fetchFixture = (async () => {
  const base = scratchBase("ref-lock");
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
  // 远端先有 gone 分支并被本地跟踪，随后远端删除它，留下待 prune 的引用。
  git(repositoryPath, ["branch", "gone"]);
  git(repositoryPath, ["push", "origin", "gone"]);
  git(repositoryPath, ["fetch", "origin"]);
  // 直接删远端裸仓库的分支：若用 push --delete，Git 会连带删掉本地跟踪
  // 引用，就没有 prune 需要清理的东西了。
  git(remotePath, ["branch", "-D", "gone"]);
  return { base, remotePath, repositoryPath };
})();

test.after(() =>
  fetchFixture.then(
    (fixture) => removeDir(fixture.base),
    () => {}
  )
);

// 造一个「远端不存在、本地仍有」的远端跟踪引用，让下一次 prune 必然尝试删除它。
// 用新的引用名而不是复用 gone：前一个用例可能已经把 gone 修剪掉，
// 这样两个用例互不依赖执行顺序。
function preparePrunableRef(repositoryPath, name) {
  const head = git(repositoryPath, ["rev-parse", "main"]).trim();
  git(repositoryPath, ["update-ref", `refs/remotes/origin/${name}`, head]);
  return path.join(repositoryPath, ".git", "refs", "remotes", "origin", name);
}

test("fetch --prune 的远端引用锁错误被识别，refs 之外的 .lock 不认", () => {
  assert.equal(isIndexLockError(PRUNE_LOCK_ERROR), true);
  assert.equal(
    extractLockPath(PRUNE_LOCK_ERROR),
    path.resolve("C:/repo/.git/refs/remotes/origin/yjg_keyhelper.lock")
  );
  assert.equal(
    isRefLockPath("C:\\repo\\.git\\refs\\remotes\\origin\\x.lock"),
    true
  );
  const unrelated =
    "fatal: Unable to create 'C:/repo/.git/hooks/pre-push.lock': File exists.";
  assert.equal(isIndexLockError(unrelated), false);
  assert.equal(extractLockPath(unrelated), null);
});

test("fetch --prune 撞上陈旧远端引用锁时自动清理并成功修剪", async (context) => {
  if (process.platform !== "win32") {
    return context.skip("锁占用探测依赖 Windows 独占打开语义");
  }
  const { repositoryPath } = await fetchFixture;
  const refPath = path.join(
    repositoryPath,
    ".git",
    "refs",
    "remotes",
    "origin",
    "gone"
  );
  assert.equal(await exists(refPath), true, "本地应先有 origin/gone");
  const lockPath = `${refPath}.lock`;
  await fs.writeFile(lockPath, "", "utf8");

  const output = await gitAction(repositoryPath, ["fetch", "--all", "--prune"]);
  assert.match(output, /已自动删除并重试成功/);
  assert.match(output, /远端引用锁/);
  assert.match(output, /pruned|gone/);
  assert.equal(await exists(lockPath), false, "陈旧 ref 锁必须已删除");
  assert.equal(await exists(refPath), false, "远端已删除的引用应被修剪");
});

test("远端引用锁仍被占用时绝不删除，错误里列出占用进程", async (context) => {
  if (process.platform !== "win32") {
    return context.skip("锁占用探测依赖 Windows 独占打开语义");
  }
  const { repositoryPath } = await fetchFixture;
  // 用一个上游不存在的引用，避免依赖上一个用例是否已经修剪掉 gone。
  const refPath = preparePrunableRef(repositoryPath, "gone-held");
  const lockPath = `${refPath}.lock`;
  await fs.writeFile(lockPath, "", "utf8");
  const handle = fsSync.openSync(lockPath, "r+");
  try {
    await assert.rejects(
      () => gitAction(repositoryPath, ["fetch", "--all", "--prune"]),
      (error) => {
        assert.equal(error.statusCode, 423);
        assert.match(error.message, /远端引用锁/);
        assert.match(error.message, /不会删除正在使用的/);
        assert.match(error.message, /PID \d+/);
        return true;
      }
    );
    assert.equal(await exists(lockPath), true, "活锁绝不能被删除");
  } finally {
    fsSync.closeSync(handle);
    await fs.rm(lockPath, { force: true });
  }
});
