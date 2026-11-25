"use strict";

// @module ref-collision
// 只在用户主动触发的 git 命令失败后介入，不注册任何后台巡检。
//
// 场景：packed-refs 里同时存在仅大小写不同的两个远端跟踪引用（如
// refs/remotes/origin/Foo 与 refs/remotes/origin/foo）。Windows 文件系统
// 不区分大小写，git fetch --all --prune 批量删除时两个 .lock 路径其实是
// 同一个文件，于是报 "cannot lock ref ... Unable to create ... File exists"。
// 此时 .lock 文件并不存在，单纯清理锁再重试永远失败。
//
// 判据：错误含 "cannot lock ref" + "File exists"，且 for-each-ref 里确实
// 同时存在错误点名的引用和另一个仅大小写不同的副本。缺一不可。
// 处理：用 git update-ref -d 精确删除错误点名的那个引用（它本就在 prune
// 的删除清单里），单引用事务不会撞另一个 lock，然后由 runGit 重试一次。

const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { httpError } = require("./http");

const execFileAsync = promisify(execFile);
const REF_TIMEOUT_MS = 15000;
const MAX_REFS = 20000;

function isCaseCollisionError(message) {
  if (typeof message !== "string") {
    return false;
  }
  return (
    /cannot lock ref/i.test(message) &&
    /file exists/i.test(message) &&
    Boolean(extractRefName(message))
  );
}

function extractRefName(message) {
  const match = String(message || "").match(
    /cannot lock ref ['"]([^'"\r\n]+)['"]/i
  );
  if (!match) {
    return null;
  }
  const ref = match[1];
  // 只处理远端跟踪引用，绝不碰本地分支 / 标签 / HEAD。
  return /^refs\/remotes\//i.test(ref) ? ref : null;
}

function toGitPath(value) {
  return String(value).replace(/\\/g, "/");
}

async function runRefGit(repositoryPath, args) {
  return execFileAsync(
    "git",
    [
      "-c",
      "color.ui=false",
      "-c",
      `safe.directory=${toGitPath(repositoryPath)}`,
      "-C",
      repositoryPath,
      ...args
    ],
    {
      timeout: REF_TIMEOUT_MS,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
      encoding: "utf8"
    }
  );
}

// 返回另一个仅大小写不同的引用；没有则返回 null。
async function findCaseCollision(repositoryPath, refName) {
  const { stdout } = await runRefGit(repositoryPath, [
    "for-each-ref",
    "--format=%(refname)"
  ]);
  const target = refName.toLowerCase();
  const matches = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((ref) => ref.toLowerCase() === target)
    .slice(0, MAX_REFS);
  if (!matches.includes(refName)) {
    return null;
  }
  return matches.find((ref) => ref !== refName) || null;
}

// 返回 null 表示与大小写冲突无关；返回 { note, deleted } 表示可以安全重试；
// 删除失败时抛 423，绝不静默继续。
async function recoverRefCaseCollision(repositoryPath, rawMessage) {
  if (process.platform !== "win32" || !isCaseCollisionError(rawMessage)) {
    return null;
  }
  const refName = extractRefName(rawMessage);
  let other;
  try {
    other = await findCaseCollision(repositoryPath, refName);
  } catch {
    return null; // 探测失败：交回原有锁逻辑，不删任何东西。
  }
  if (!other) {
    return null;
  }

  try {
    await runRefGit(repositoryPath, ["update-ref", "-d", refName]);
  } catch (error) {
    throw httpError(
      423,
      [
        `检测到 ${refName} 与 ${other} 仅大小写不同，但自动删除失败，为安全起见没有继续。`,
        `Git 原始错误：${error.stderr || error.message || rawMessage}`
      ].join("\n")
    );
  }
  console.warn(
    `[ref-collision] 已删除大小写冲突的陈旧远端引用：${refName}（另有 ${other}）`
  );
  return {
    note: `检测到 ${refName} 与 ${other} 仅大小写不同导致 prune 冲突，已删除陈旧的 ${refName} 并自动重试。`,
    deleted: true
  };
}

module.exports = {
  isCaseCollisionError,
  extractRefName,
  findCaseCollision,
  recoverRefCaseCollision,
  runRefGit
};
