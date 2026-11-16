"use strict";

// @module favorite-directories
// 目录选择器的「常用目录」用户数据。与 repositories.json 分开存放：
// 常用目录只是浏览入口，不参与工作区/仓库模型和版本迁移。
// 修改注意：读-改-写整个流程都要走 writeQueue，避免并发点击互相覆盖。

const fs = require("node:fs/promises");
const path = require("node:path");
const { DATA_ROOT } = require("./config");
const { httpError } = require("./http");

const FAVORITES_FILE = path.join(DATA_ROOT, "favorite-directories.json");
const MAX_FAVORITES = 30;

// 进程内串行队列：读、改、写都在同一个任务里完成。
let writeQueue = Promise.resolve();

function normalizeFavoriteKey(value) {
  return path
    .resolve(String(value || "").trim())
    .replace(/[\\/]+$/, "")
    .toLowerCase();
}

function favoriteLabel(fullPath) {
  return path.basename(fullPath) || fullPath;
}

async function readEntries() {
  let raw;
  try {
    raw = await fs.readFile(FAVORITES_FILE, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // 手工改坏的文件按空列表处理，不能让目录选择器打不开。
    return [];
  }

  const items = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.favorites)
      ? parsed.favorites
      : [];
  const seen = new Set();
  const entries = [];
  for (const item of items) {
    const source = typeof item === "string" ? item : item?.path;
    if (typeof source !== "string" || !source.trim()) {
      continue;
    }
    const fullPath = path.resolve(source.trim());
    const key = normalizeFavoriteKey(fullPath);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    entries.push(fullPath);
  }
  return entries.slice(0, MAX_FAVORITES);
}

async function writeEntries(entries) {
  await fs.mkdir(DATA_ROOT, { recursive: true });
  const temporaryPath = `${FAVORITES_FILE}.tmp`;
  const snapshot = JSON.stringify(
    { version: 1, favorites: entries },
    null,
    2
  );
  await fs.writeFile(temporaryPath, snapshot, "utf8");
  await fs.rename(temporaryPath, FAVORITES_FILE);
}

async function listFavorites() {
  const entries = await readEntries();
  return Promise.all(
    entries.map(async (entry) => {
      // 不因为某个目录暂时不可访问就把它从列表里抹掉：保留并标记，
      // 用户仍可以点 × 移除，或等磁盘/网络恢复后继续使用。
      const stat = await fs.stat(entry).catch(() => null);
      return {
        label: favoriteLabel(entry),
        path: entry,
        exists: Boolean(stat?.isDirectory())
      };
    })
  );
}

function mutateFavorites(mutator) {
  const operation = writeQueue.catch(() => {}).then(async () => {
    const entries = await readEntries();
    const nextEntries = await mutator(entries);
    await writeEntries(nextEntries);
    return listFavorites();
  });
  // 失败不能污染队列，否则后续所有增删都会一直拿到 reject。
  writeQueue = operation.then(
    () => {},
    () => {}
  );
  return operation;
}

async function resolveDirectoryInput(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw httpError(400, "请提供要添加的目录。");
  }
  const fullPath = path.resolve(value.trim());
  const stat = await fs.stat(fullPath).catch(() => null);
  if (!stat?.isDirectory()) {
    throw httpError(400, "目录不存在或无法访问，请先浏览到一个存在的目录。");
  }
  return fullPath;
}

async function addFavorite(inputPath) {
  const fullPath = await resolveDirectoryInput(inputPath);
  return mutateFavorites((entries) => {
    const key = normalizeFavoriteKey(fullPath);
    if (entries.some((entry) => normalizeFavoriteKey(entry) === key)) {
      return entries;
    }
    if (entries.length >= MAX_FAVORITES) {
      throw httpError(400, `常用目录最多 ${MAX_FAVORITES} 个，请先移除一个。`);
    }
    return [...entries, fullPath];
  });
}

async function removeFavorite(inputPath) {
  if (typeof inputPath !== "string" || !inputPath.trim()) {
    throw httpError(400, "请提供要移除的目录。");
  }
  const key = normalizeFavoriteKey(path.resolve(inputPath.trim()));
  // 移除不要求目录仍存在，否则失效的常用目录无法清理。
  return mutateFavorites((entries) =>
    entries.filter((entry) => normalizeFavoriteKey(entry) !== key)
  );
}

module.exports = {
  FAVORITES_FILE,
  MAX_FAVORITES,
  normalizeFavoriteKey,
  favoriteLabel,
  listFavorites,
  addFavorite,
  removeFavorite
};
