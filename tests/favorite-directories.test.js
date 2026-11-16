"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(
  ROOT,
  ".workbuddy",
  "scratch",
  `favorite-directories-${process.pid}-${Date.now()}`
);
// config.js 在首次 require 时确定 DATA_ROOT，必须在加载模块前设置。
process.env.GITDECK_DATA_DIR = DATA_DIR;

const {
  FAVORITES_FILE,
  MAX_FAVORITES,
  normalizeFavoriteKey,
  favoriteLabel,
  listFavorites,
  addFavorite,
  removeFavorite
} = require("../src/favorite-directories");

const DIR_A = path.join(DATA_DIR, "projects", "alpha");
const DIR_B = path.join(DATA_DIR, "projects", "beta");

async function reset() {
  await fs.mkdir(DIR_A, { recursive: true });
  await fs.mkdir(DIR_B, { recursive: true });
  await fs.rm(FAVORITES_FILE, { force: true });
}

test.after(async () => {
  await fs.rm(DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test("默认没有内置快捷目录；添加后写入独立数据文件并返回完整信息", async () => {
  await reset();
  assert.deepEqual(await listFavorites(), [], "不再内置「用户目录 / GitDeck 项目」");

  const favorites = await addFavorite(DIR_A);
  assert.equal(favorites.length, 1);
  assert.equal(favorites[0].path, DIR_A);
  assert.equal(favorites[0].label, "alpha");
  assert.equal(favorites[0].exists, true);

  const raw = JSON.parse(await fs.readFile(FAVORITES_FILE, "utf8"));
  assert.equal(raw.version, 1);
  assert.deepEqual(raw.favorites, [DIR_A]);
  assert.notEqual(FAVORITES_FILE, path.join(DATA_DIR, "repositories.json"));
});

test("重复添加幂等，大小写与尾部分隔符不影响判定", async () => {
  await reset();
  await addFavorite(DIR_A);
  await addFavorite(`${DIR_A}${path.sep}`);
  const result = await addFavorite(DIR_A);
  assert.equal(result.length, 1);

  assert.equal(
    normalizeFavoriteKey(`${DIR_A}${path.sep}${path.sep}`),
    normalizeFavoriteKey(DIR_A.toLowerCase())
  );
  assert.equal(favoriteLabel(DIR_A), "alpha");
});

test("拒绝空值、不存在路径和普通文件；不会污染已有数据", async () => {
  await reset();
  await assert.rejects(() => addFavorite(""), /请提供要添加的目录/);
  await assert.rejects(() => addFavorite(null), /请提供要添加的目录/);
  await assert.rejects(
    () => addFavorite(path.join(DATA_DIR, "missing")),
    /目录不存在或无法访问/
  );

  const file = path.join(DATA_DIR, "not-a-directory.txt");
  await fs.writeFile(file, "x", "utf8");
  await assert.rejects(() => addFavorite(file), /目录不存在或无法访问/);

  await addFavorite(DIR_A);
  assert.equal((await listFavorites()).length, 1, "失败请求不能写入半成品");
});

test("并发添加走串行读改写，不会互相覆盖", async () => {
  await reset();
  await Promise.all([addFavorite(DIR_A), addFavorite(DIR_B)]);
  const favorites = await listFavorites();
  assert.deepEqual(
    favorites.map((favorite) => favorite.path).sort(),
    [DIR_A, DIR_B].sort()
  );
});

test("数量到上限后明确报错，不静默丢弃用户操作", async () => {
  await reset();
  for (let index = 0; index < MAX_FAVORITES; index += 1) {
    const directory = path.join(DATA_DIR, "limit", `dir-${index}`);
    await fs.mkdir(directory, { recursive: true });
    await addFavorite(directory);
  }
  const extra = path.join(DATA_DIR, "limit", "one-too-many");
  await fs.mkdir(extra, { recursive: true });
  await assert.rejects(
    () => addFavorite(extra),
    new RegExp(`最多 ${MAX_FAVORITES} 个`)
  );
  assert.equal((await listFavorites()).length, MAX_FAVORITES);
});

test("目录失效时仍列出并标记，用户可移除", async () => {
  await reset();
  await addFavorite(DIR_A);
  await addFavorite(DIR_B);
  await fs.rm(DIR_B, { recursive: true, force: true });

  const listed = await listFavorites();
  assert.equal(listed.find((favorite) => favorite.path === DIR_B)?.exists, false);

  const removed = await removeFavorite(DIR_B.toUpperCase());
  assert.deepEqual(removed.map((favorite) => favorite.path), [DIR_A]);
  assert.equal((await listFavorites()).length, 1);
});

test("损坏或脏数据文件按空/去重清洗，不让目录选择器打不开", async () => {
  await reset();
  await fs.writeFile(FAVORITES_FILE, "not json", "utf8");
  assert.deepEqual(await listFavorites(), []);

  await fs.writeFile(
    FAVORITES_FILE,
    JSON.stringify({
      favorites: [DIR_A, { path: `${DIR_A}${path.sep}` }, "", 42, null, { path: DIR_B }]
    }),
    "utf8"
  );
  assert.deepEqual(
    (await listFavorites()).map((favorite) => favorite.path),
    [DIR_A, DIR_B]
  );

  // 兼容早期可能的字符串数组格式。
  await fs.writeFile(FAVORITES_FILE, JSON.stringify([DIR_A]), "utf8");
  assert.deepEqual(
    (await listFavorites()).map((favorite) => favorite.path),
    [DIR_A]
  );
});

// 从真实 app.js 抽出常用目录渲染的纯函数执行，不复制一份逻辑到测试里。
function loadFavoriteHelpers(appSource) {
  const start = appSource.indexOf("  function directoryFavoriteKey(");
  const end = appSource.indexOf("  function renderDirectoryFavorites()");
  assert.ok(start > 0 && end > start, "应能从 app.js 提取常用目录渲染函数");
  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  const icon = (name) => `<i data-icon="${name}"></i>`;
  return new Function(
    "escapeHtml",
    "icon",
    "state",
    `${appSource.slice(start, end)}
     return { directoryFavoriteKey, directoryFavoritesHtml, directoryFavoritesUnavailable };`
  )(escapeHtml, icon, { directoryListing: { favorites: [] } });
}

test("目录选择器：空态、旧后端提示、条目 HTML 与转义", async () => {
  const appSource = await fs.readFile(path.join(ROOT, "public", "app.js"), "utf8");
  const { directoryFavoriteKey, directoryFavoritesHtml, directoryFavoritesUnavailable } =
    loadFavoriteHelpers(appSource);

  assert.equal(
    directoryFavoriteKey(`C:${path.sep}Repo${path.sep}${path.sep}`),
    directoryFavoriteKey(`c:${path.sep}repo`)
  );
  assert.equal(directoryFavoritesUnavailable(), false);

  assert.match(directoryFavoritesHtml([], DIR_A), /还没有常用目录/);
  assert.match(directoryFavoritesHtml(undefined, DIR_A), /服务仍是旧版本/);
  assert.match(directoryFavoritesHtml(undefined, DIR_A), /start\.cmd/);

  const favorites = [
    { label: "alpha", path: DIR_A, exists: true },
    { label: "<script>x</script>", path: DIR_B, exists: false }
  ];
  const html = directoryFavoritesHtml(favorites, DIR_A);
  assert.match(html, /class="directory-favorite active"/, "当前目录要标 active");
  assert.match(html, /class="directory-favorite is-missing"/, "失效目录要标记");
  assert.equal((html.match(/data-directory-action="open"/g) || []).length, 2);
  assert.equal((html.match(/data-directory-action="favorite-remove"/g) || []).length, 2);
  assert.doesNotMatch(html, /<script>/, "label 必须转义");
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;/);
});

test("源码约束：内置快捷目录已移除，新接口/样式齐备，且无后台任务", async () => {
  const [directories, routes, app, css, moduleSource] = await Promise.all([
    fs.readFile(path.join(ROOT, "src", "directories.js"), "utf8"),
    fs.readFile(path.join(ROOT, "src", "routes.js"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "app.js"), "utf8"),
    fs.readFile(path.join(ROOT, "public", "styles.css"), "utf8"),
    fs.readFile(path.join(ROOT, "src", "favorite-directories.js"), "utf8")
  ]);

  assert.doesNotMatch(directories, /listQuickPaths|用户目录|GitDeck 项目/);
  assert.match(directories, /listFavorites\(\)/);
  assert.match(routes, /\/api\/directories\/favorites/);
  assert.match(routes, /method === "DELETE"/);
  assert.doesNotMatch(app, /listing\.quickPaths/);
  assert.match(app, /data-directory-action="favorite-add"/);
  assert.match(app, /data-directory-action="favorite-remove"/);
  assert.match(app, /添加为常用目录/);
  assert.match(app, /旧版本/);
  assert.match(css, /\.directory-favorites\b/);
  assert.doesNotMatch(css, /\.directory-quick\b/);
  assert.doesNotMatch(moduleSource, /setInterval|setTimeout|cron|fs\.watch/);
});
