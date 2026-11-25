"use strict";

// @module branch-cleanup
// 「一键清理已合并分支」的只读预览与安全删除。
//
// 安全边界（改动前务必读）：
// 1. 只认 master：仓库没有本地 master 分支时整仓跳过，绝不用 main 顶替。
// 2. 候选只有两类，且 master 本身与当前检出分支永不进入候选：
//    - ancestor：`git for-each-ref --merged=master` 判定为 master 的祖先，走 `git branch -d`；
//    - equivalent：不是祖先，但 `git cherry master <branch>` 证明该分支每个独有提交的
//      补丁都已经以别的提交身份进入 master（squash / cherry-pick / rebase 合并），
//      这类分支 Git 的 -d 会拒绝，只有通过上面的等价校验后才允许 `-D`。
//    两条都不满足的分支（真正未合并）不会出现在预览里。
// 3. 远端删除需要「当前 Git 身份 == 分支创建者」且该分支有 upstream 命中
//    远端跟踪引用，并且远端跟踪引用的 tip 也是远端 master 的祖先。
//    身份判定：仓库配置了 user.email 时，比较 %(creator) 的邮箱（reflog 被清理
//    时回退 tip 作者邮箱）；没有 user.email 时才比较创建者姓名与 user.name。
//    识别不出创建者时只删本地，不碰远端。
// 4. 预览与执行各自独立重算候选，绝不信任前端回传的分支名。

const { httpError } = require("./http");
const { runGit, gitAction } = require("./process");
const { getRemotes, resolveRemoteTarget } = require("./git-summary");

const BASE_BRANCH = "master";
const MAX_CANDIDATES = 100;
// 等价合并校验要逐分支跑 rev-list + cherry，给个上限避免几十个分支时预览过慢。
const MAX_EQUIVALENT_CHECKS = 40;
const MAX_EQUIVALENT_COMMITS = 200;
const SEP = "\0";
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

async function hasLocalBranch(repositoryPath, name) {
  const result = await runGit(
    repositoryPath,
    ["show-ref", "--verify", "--quiet", `refs/heads/${name}`]
  ).catch(() => null);
  return Boolean(result && result.code === 0);
}

async function getIdentity(repositoryPath) {
  const [nameResult, emailResult] = await Promise.all([
    runGit(repositoryPath, ["config", "user.name"]).catch(() => null),
    runGit(repositoryPath, ["config", "user.email"]).catch(() => null)
  ]);
  return {
    name: (nameResult?.stdout || "").trim(),
    email: (emailResult?.stdout || "").trim()
  };
}

// creator 形如 "youxiaojun <664105020@qq.com> 1795492539 +0800"；
// reflog 被清理时该字段为空，此时回退到分支 tip 的作者信息。
function parseCreatorEmail(raw, authorEmail) {
  const match = String(raw || "").match(/<([^>]+)>/);
  return (match ? match[1] : authorEmail || "").trim().toLowerCase();
}

function parseCreatorName(raw, authorName) {
  const match = String(raw || "").match(/^(.*?)\s*<[^>]*>/);
  return (match ? match[1] : authorName || "").trim().toLowerCase();
}

// %(creator) 形如 "Name <email> 1763429765 +0800"。界面只展示北京时间，
// 固定按 UTC+8 换算，不受运行机器时区影响；无法解析时原样返回。
function formatCreatorLabel(raw) {
  const text = String(raw || "").trim();
  if (!text) {
    return "";
  }
  const match = text.match(/^(.*<[^>]+>)\s+(-?\d+)\s+([+-]\d{4})$/);
  if (!match) {
    return text;
  }
  const timestamp = Number(match[2]);
  if (!Number.isSafeInteger(timestamp)) {
    return text;
  }
  try {
    const date = new Date(timestamp * 1000 + BEIJING_OFFSET_MS);
    return `${match[1]} · ${date.toISOString().slice(0, 19).replace("T", " ")} 北京时间`;
  } catch {
    return text;
  }
}

function identityMatches(creatorEmail, creatorName, identity) {
  if (identity.email) {
    return Boolean(
      creatorEmail && creatorEmail.toLowerCase() === identity.email.toLowerCase()
    );
  }
  // 只有仓库完全没配 email 时才比较姓名，且两边都必须存在。
  const normalizedName = String(creatorName || "").toLowerCase();
  return Boolean(
    identity.name && normalizedName && identity.name.toLowerCase() === normalizedName
  );
}

async function isAncestor(repositoryPath, ancestor, descendant) {
  const result = await runGit(
    repositoryPath,
    ["merge-base", "--is-ancestor", ancestor, descendant]
  ).catch(() => null);
  return Boolean(result && result.code === 0);
}

// squash / cherry-pick / rebase 合并后，分支提交不会被 master 的祖先链包含，
// 但补丁本身已经以另一个提交身份进入 master。判定必须是「全部等价」：
// `git cherry` 每行都以 '-' 开头（该提交的 patch-id 在 master 中已存在），
// 且条数覆盖分支相对 master 的全部独有非合并提交。任何一条不满足就当作未合并。
async function isContentMerged(repositoryPath, name) {
  const countResult = await runGit(repositoryPath, [
    "rev-list",
    "--count",
    "--no-merges",
    `${BASE_BRANCH}..${name}`
  ]).catch(() => null);
  const total = Number((countResult?.stdout || "").trim());
  if (
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    total > MAX_EQUIVALENT_COMMITS
  ) {
    return false;
  }
  const cherry = await runGit(repositoryPath, [
    "cherry",
    BASE_BRANCH,
    name
  ]).catch(() => null);
  if (!cherry || cherry.code !== 0) {
    return false;
  }
  const lines = cherry.stdout.split(/\r?\n/).filter(Boolean);
  if (lines.length < total) {
    return false;
  }
  return lines.every((line) => line.startsWith("-"));
}

async function scan(repositoryPath) {
  const masterExists = await hasLocalBranch(repositoryPath, BASE_BRANCH);
  if (!masterExists) {
    return {
      base: BASE_BRANCH,
      masterExists: false,
      identity: await getIdentity(repositoryPath),
      candidates: [],
      skipped: []
    };
  }

  const currentResult = await runGit(repositoryPath, [
    "branch",
    "--show-current"
  ]);
  const currentBranch = currentResult.stdout.trim();

  const format = [
    "%(refname:short)",
    "%(objectname:short)",
    "%(creator)",
    "%(upstream:short)",
    "%(authorname)",
    "%(authoremail)"
  ].join("%00");
  const [mergedResult, headResult] = await Promise.all([
    runGit(repositoryPath, [
      "for-each-ref",
      `--merged=${BASE_BRANCH}`,
      "--format=%(refname:short)",
      "refs/heads"
    ]),
    runGit(repositoryPath, ["for-each-ref", `--format=${format}`, "refs/heads"])
  ]);
  const mergedNames = new Set(
    mergedResult.stdout.split(/\r?\n/).filter(Boolean)
  );

  const [identity, remotes, remoteRefResult] = await Promise.all([
    getIdentity(repositoryPath),
    getRemotes(repositoryPath),
    runGit(repositoryPath, [
      "for-each-ref",
      "--format=%(refname:short)",
      "refs/remotes"
    ]).catch(() => ({ stdout: "" }))
  ]);
  const remoteNames = [
    ...new Set(
      remotes
        .filter((remote) => remote.type === "fetch")
        .map((remote) => remote.name)
    )
  ];
  const remoteBranches = new Set(
    remoteRefResult.stdout
      .split(/\r?\n/)
      .filter((line) => line && !line.endsWith("/HEAD"))
  );

  const candidates = [];
  const skipped = [];
  let equivalentChecks = 0;
  const rows = headResult.stdout.split(/\r?\n/).filter(Boolean);
  for (const row of rows) {
    const fields = row.split(SEP);
    const name = (fields[0] || "").trim();
    if (!name || name === BASE_BRANCH || name === currentBranch) {
      continue;
    }
    if (candidates.length >= MAX_CANDIDATES) {
      skipped.push({ name, reason: `单次最多清理 ${MAX_CANDIDATES} 个分支` });
      continue;
    }

    let mergedBy = "ancestor";
    if (!mergedNames.has(name)) {
      if (equivalentChecks >= MAX_EQUIVALENT_CHECKS) {
        skipped.push({
          name,
          reason: `单次最多校验 ${MAX_EQUIVALENT_CHECKS} 个分支的等价合并状态`
        });
        continue;
      }
      equivalentChecks += 1;
      if (!(await isContentMerged(repositoryPath, name))) {
        // 真正未合并（或补丁没有全部进入 master）：不进入候选。
        continue;
      }
      mergedBy = "equivalent";
    }

    const creatorRaw = fields[2] || "";
    const authorName = fields[4] || "";
    const authorEmail = fields[5] || "";
    const creatorEmail = parseCreatorEmail(creatorRaw, authorEmail);
    const creatorName = parseCreatorName(creatorRaw, authorName);
    const identityMatch = identityMatches(creatorEmail, creatorName, identity);
    const upstream = (fields[3] || "").trim();
    const upstreamTarget = resolveRemoteTarget(upstream, remoteNames);
    const remoteRef = upstreamTarget
      ? `${upstreamTarget.remote}/${upstreamTarget.branch}`
      : "";
    // upstream 指向 base 分支（例如误配成 origin/master）时绝不能作为远端删除目标，
    // 否则会 push --delete master。这类分支只删本地。
    const upstreamIsBase = Boolean(
      upstreamTarget && upstreamTarget.branch === BASE_BRANCH
    );
    const remoteExists = Boolean(
      remoteRef && !upstreamIsBase && remoteBranches.has(remoteRef)
    );
    const remoteMasterRef = remoteNames
      .map((remote) => `refs/remotes/${remote}/${BASE_BRANCH}`)
      .find((ref) => remoteBranches.has(ref.replace(/^refs\/remotes\//, "")));
    const remoteMerged = Boolean(
      remoteExists &&
        remoteMasterRef &&
        (await isAncestor(repositoryPath, `refs/remotes/${remoteRef}`, remoteMasterRef))
    );

    candidates.push({
      name,
      hash: (fields[1] || "").trim(),
      mergedBy,
      // 等价合并的分支不是 master 的祖先，Git 的 -d 会拒绝，只有这类才允许 -D。
      forceDelete: mergedBy === "equivalent",
      creator: creatorRaw.trim(),
      creatorLabel: formatCreatorLabel(creatorRaw),
      creatorEmail,
      identityMatch,
      upstream,
      upstreamIsBase,
      remoteTarget: remoteExists ? upstreamTarget : null,
      remoteMerged,
      deleteRemote: identityMatch && remoteExists && remoteMerged
    });
  }

  return {
    base: BASE_BRANCH,
    masterExists: true,
    currentBranch,
    identity,
    candidates,
    skipped
  };
}

async function previewMergedBranchCleanup(repositoryPath) {
  const result = await scan(repositoryPath);
  const remoteCount = result.candidates.filter((item) => item.deleteRemote).length;
  const equivalentCount = result.candidates.filter(
    (item) => item.mergedBy === "equivalent"
  ).length;
  const equivalentNote = equivalentCount
    ? `，其中 ${equivalentCount} 个为 squash / cherry-pick 等价合并（补丁已在 ${BASE_BRANCH}，按 -D 删除）`
    : "";
  let output;
  if (!result.masterExists) {
    output = `仓库没有本地 ${BASE_BRANCH} 分支，已跳过清理。`;
  } else if (!result.candidates.length) {
    output = `没有已合并到 ${BASE_BRANCH} 的可清理本地分支。`;
  } else {
    output = `发现 ${result.candidates.length} 个已合并到 ${BASE_BRANCH} 的本地分支${equivalentNote}，其中 ${remoteCount} 个可同时清理远端。`;
  }
  return { ...result, output };
}

// 前端预览里可以取消勾选部分候选。这里只把回传的分支名当作「排除名单」使用：
// 先重新扫描，再与扫描结果取交集；名字不在本次扫描候选里的一律忽略。
// 因此伪造分支名仍然删不掉任何东西，安全边界不变。
function normalizeSelection(branches) {
  if (!Array.isArray(branches)) {
    return null;
  }
  return new Set(
    branches
      .filter((name) => typeof name === "string")
      .map((name) => name.trim())
      .filter(Boolean)
  );
}

async function cleanMergedBranches(repositoryPath, options = {}) {
  // 重新扫描：预览之后的提交/切换都不能影响这里的判定。
  const result = await scan(repositoryPath);
  if (!result.masterExists) {
    throw httpError(
      422,
      `仓库没有本地 ${BASE_BRANCH} 分支，未删除任何分支。`
    );
  }
  const selectedNames = normalizeSelection(options.branches);
  const candidates = selectedNames
    ? result.candidates.filter((item) => selectedNames.has(item.name))
    : result.candidates;
  if (!candidates.length) {
    return {
      ...result,
      candidates,
      output: selectedNames
        ? "没有勾选需要清理的分支，未删除任何分支。"
        : `没有已合并到 ${BASE_BRANCH} 的可清理本地分支。`,
      warnings: result.skipped.map(
        (item) => `${item.name}：${item.reason}`
      )
    };
  }

  const names = candidates.map((item) => item.name);
  const deleteErrors = [];
  // -d 交给 Git 再校验一次祖先关系；-D 只用于本次扫描里通过补丁等价校验的分支，
  // 它们不是 master 的祖先，因此 Git 的 -d 必然拒绝。
  const deleteGroups = [
    {
      flag: "-d",
      names: candidates.filter((item) => !item.forceDelete).map((item) => item.name)
    },
    {
      flag: "-D",
      names: candidates.filter((item) => item.forceDelete).map((item) => item.name)
    }
  ];
  for (const group of deleteGroups) {
    if (!group.names.length) {
      continue;
    }
    try {
      await gitAction(repositoryPath, ["branch", group.flag, "--", ...group.names]);
    } catch (error) {
      deleteErrors.push(error.message);
    }
  }

  const remainingResult = await runGit(repositoryPath, [
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads"
  ]);
  const remaining = new Set(
    remainingResult.stdout.split(/\r?\n/).filter(Boolean)
  );
  const deletedLocal = candidates.filter(
    (item) => !remaining.has(item.name)
  );
  const warnings = result.skipped.map(
    (item) => `${item.name}：${item.reason}`
  );
  if (deleteErrors.length) {
    warnings.push(...deleteErrors);
  }
  if (!deletedLocal.length) {
    throw httpError(
      422,
      deleteErrors.join("；") || "没有本地分支被删除。"
    );
  }
  if (deletedLocal.length < names.length) {
    warnings.push(
      `有 ${names.length - deletedLocal.length} 个分支在删除前状态发生变化，未删除。`
    );
  }

  const remoteGroups = new Map();
  for (const item of deletedLocal) {
    if (!item.deleteRemote || !item.remoteTarget) {
      continue;
    }
    const { remote, branch } = item.remoteTarget;
    // 双保险：base 分支永远不通过批量清理删除远端。
    if (branch === BASE_BRANCH) {
      warnings.push(
        `${item.name} 的 upstream 指向 ${remote}/${BASE_BRANCH}，已跳过远端删除。`
      );
      continue;
    }
    if (!remoteGroups.has(remote)) {
      remoteGroups.set(remote, new Set());
    }
    remoteGroups.get(remote).add(branch);
  }
  let deletedRemote = 0;
  for (const [remote, branches] of remoteGroups) {
    try {
      await gitAction(repositoryPath, [
        "push",
        remote,
        "--delete",
        ...branches
      ]);
      deletedRemote += branches.size;
    } catch (error) {
      warnings.push(`远端 ${remote} 清理失败：${error.message}`);
    }
  }

  const localSummary =
    deletedLocal.length === 1
      ? `已删除本地分支 ${deletedLocal[0].name}`
      : `已删除 ${deletedLocal.length} 个本地分支`;
  const equivalentDeleted = deletedLocal.filter(
    (item) => item.mergedBy === "equivalent"
  ).length;
  const equivalentSummary = equivalentDeleted
    ? `（其中 ${equivalentDeleted} 个为 squash / cherry-pick 等价合并）`
    : "";
  const remoteSummary = deletedRemote
    ? `，并清理 ${deletedRemote} 个同名远端分支（当前身份与创建者一致）`
    : "";
  const skippedRemote = deletedLocal.filter(
    (item) => item.remoteTarget && !item.deleteRemote
  );
  if (skippedRemote.length) {
    warnings.push(
      `${skippedRemote.length} 个分支的创建者与当前 Git 身份不一致或远端未合并到 ${BASE_BRANCH}，远端分支未删除。`
    );
  }
  return {
    ...result,
    // 只回传本次实际处理的候选（可能是用户在预览里勾选的子集）。
    candidates,
    output: `${localSummary}（均已合并到 ${BASE_BRANCH}）${equivalentSummary}${remoteSummary}。`,
    warnings,
    deletedLocal: deletedLocal.map((item) => ({
      name: item.name,
      mergedBy: item.mergedBy,
      remoteTarget: item.remoteTarget
    })),
    deletedRemote
  };
}

module.exports = {
  BASE_BRANCH,
  formatCreatorLabel,
  identityMatches,
  previewMergedBranchCleanup,
  cleanMergedBranches,
  // 供测试直接校验等价合并判定。
  isContentMerged
};
