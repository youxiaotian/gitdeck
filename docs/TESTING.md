# 测试与验证

## 自动化测试

运行：

```powershell
node --test
```

当前测试套件：

### `tests/project-files.test.js`

覆盖：

- `start.cmd` 使用 CRLF，避免 `cmd.exe` 拆坏命令；
- `.gitattributes` 持续固定 `.cmd` 使用 CRLF；
- 仓库工具栏保留 TortoiseGit 外部打开入口；
- 拖拽排序写入 `orders`、看门狗默认常驻、前端心跳补发、文件日志与全局异常兜底等源码约束；
- 目录选择器的 passive 滚动监听、无重复 DOM 写入、重绘隔离，以及「无后台自动抓取 / 无前端定时刷新」的防回归断言；
- 多选批量添加：只在添加仓库启用、切换目录不清空选择集、关闭时清空、增量更新不重建列表、批量上限与失败项保留；
- 扫描结果的全选 / 反选入口、仓库名拼接展示、悬停完整路径、0 选中禁用添加按钮、勾选增量更新不重建结果列表；
- `.sln` 解决方案模式：只请求当前选中仓库的 `GET solutions` 并按仓库 id 缓存、切换仓库重建列表、按路径关键字过滤、搜索与重新扫描工具条、无「全部仓库」范围按钮、空态可恢复、双击按条目所属 `repositoryId` 打开、`GET solutions` 只返回根目录第一层（不递归子目录）与 `openVisualStudio` 的后端契约，以及「遍历所有仓库」旧实现的防回归断言；单击选中不重建列表 DOM（`selectSolutionItem` 内不得出现 `renderChanges` / `fileGroups.innerHTML`）、双击双通道与去重、打开不走 `performRepoAction` busy 队列、即时反馈与失败提示；
- Diff 行内高亮：两处入口共用 `renderDiff()`、`buildInlineMarks()` / `inlineDiffSegments()` 不得退回整行输出、CSS 提供 `.diff-inline-del` / `.diff-inline-add` 与 `.diff-line.added.inline` 中性底色；用 `new Function` 加载真实源码做行为断言（word-wise：`createSaltedMD5 → createSaltedSHA` 整词高亮、汉字作为一个词、上下文行无 mark、HTML 转义、整行重写 / 超 3000 字符 / 超大块退回行级）；
- 提交历史分支标签右键菜单：历史行 `data-commit-hash` 与徽标 `data-ref*` 数据通道、两类菜单共用渲染器与按上下文分发、只有命中徽标才拦截右键（不存在 `openCommitMenu` / `type: "commit"`）、`switch-ref` 主操作走 `checkoutRef`、远端跟踪分支与 `origin/HEAD` 解析、引用级动作登记及提交级动作（`cherryPick` 等）已移除、剪贴板回退、`GET commit` 三种比较模式与根提交回退、宽菜单样式与「菜单内部滚动不误关」守卫。
- `index.lock` 默认逻辑的源码约束：`src/index-lock.js` 不得注册任何定时器或后台巡检、`server.js` 常驻路径不得调用恢复逻辑、用 `FileShare.None` 独占判定、只处理 Git 目录内的锁、`probe.held` 判断必须排在 `fs.unlink` 之前、`runGit()` 只重试一次、多行错误 toast 保留换行且不被 3 行截断；
- 文件列表 Shift 框选：`tests/file-range.test.js` 从 `app.js` 抽取真实纯函数做行为断言（正/逆序范围含两端、锚点或目标失效、范围里点勾选框整段统一勾选/取消、Shift + 点勾选框、折叠隐藏文件不参与、范围外只切单行），并有源码约束断言（勾选分支不重建 `fileGroups`、Shift 点击阻止文本选区、视图切换清理选区、无后台任务）。

### `tests/vscode-open.test.js`

用替换后的 `spawn` / `fs.stat` 验证 `openVSCode()`：优先选取常见安装位置的 `Code.exe`，把仓库目录作为独立 argv 传入（含空格与 `&` 的路径也不会拼成 shell 命令字符串），进程以 detached 方式启动且不带 `shell` 选项。`tests/project-files.test.js` 另断言工具栏按钮顺序、动作白名单与前端 toast 文案齐备。

### `tests/favorite-directories.test.js`

用 `<repo>/.workbuddy/scratch/` 里的独立 `GITDECK_DATA_DIR` 验证常用目录：

- 默认无内置快捷项；添加后写 `favorite-directories.json` 并返回 `label` / `path` / `exists`；
- 大小写与尾部分隔符去重、重复添加幂等、并发添加串行不互相覆盖；
- 空值 / 不存在路径 / 普通文件返回 400 且不污染已有数据；30 个上限明确报错；
- 目录失效时仍列出并标记、可移除；坏 JSON 与脏数组按空/去重清洗；
- 从真实 `public/app.js` 抽取 `directoryFavoritesHtml()` 等纯函数断言空态、旧后端重启提示、条目 HTML 与标签转义；
- 源码约束：内置快捷目录已移除、新路由与样式齐备、常用目录模块无定时器/后台任务；
- `tests/api.test.js` 额外做端到端：列表返回 `favorites`、添加/重复/移除、不存在路径 400、无令牌 403。

UI 变化另用独立端口 + 独立数据目录 + 沙盒 Chrome profile 的 CDP 真实鼠标点检：打开目录选择器 → 无「用户目录 / GitDeck 项目」→ 点「添加为常用目录」出现条目且按钮变「已在常用目录」→ 上一级后点条目跳回原路径 → 点 × 恢复空态；增删期间目录列表 DOM 不被重建，页面 0 个 JS 错误。

### `tests/directory-confirm.test.js`

常用目录移除的二次确认（`public/index.html` / `styles.css` / `app.js` 源码约束 + 从真实 `app.js` 抽取函数做行为断言）：

- 点 × 只打开确认层、写入目标路径、默认焦点落在「取消」；注入的 `removeDirectoryFavorite` stub 一旦被调用就抛错，防止「点 × 就删」回归；
- 确认层已打开、目标不在列表、`favorites` 缺失时都不重复弹出；`closeDirectoryFavoriteConfirm()` 清空暂存路径；
- 源码约束：`DELETE` 只挂在 `favorite-remove-confirm` 分支，`favorite-remove` 分支不得直接调用删除；Esc 判断必须先于目录选择器；`closeDirectoryPicker()` 清理确认层；
- 确认层是 `#directoryPickerBackdrop` 内的独立层、CSS 用 `position: absolute`，源码中不得出现 `showConfirm()` / `openModal()` / `modalBackdrop`，避免冲掉底下「添加仓库」弹窗的表单。

CDP 真实鼠标点检另覆盖 16 项：点 × 后确认层可见且目录选择器与 `#addRepositoryPath` 都完好、取消 / Esc 只收确认层不删除、确认后条目消失并回空态、0 个 JS 错误。

### `tests/workspace-inline-rename.test.js`

工作区下拉的行内重命名（`app.js` / `styles.css` 源码约束 + 从真实 `app.js` 抽取函数做行为断言）：

- 从 `workspacePickerRowHtml()` 断言普通行带独立的 `[data-workspace-inline-rename]`、不与 `[data-workspace-switch]` 混用，名称正确转义；编辑态渲染输入框与确认按钮、不嵌套 `<button>`；
- 从真实保存链路注入 stub `api` / `showToast` / 重绘，断言点铅笔进入编辑、Esc 取消不发请求，Enter / 失焦保存走 `PATCH /api/workspaces/:id` 并回写名称，空名 / 同名 / 重名失败不误改数据且有明确提示，保存中重复触发不会并发；
- 源码约束：失焦监听、Enter/Esc 分发、CSS 类齐备，「管理工作区」弹窗的原重命名入口保留。

CDP 真实浏览器点检（复用固定沙盒 profile `.workbuddy/scratch/cdp-profile`，只改用户数据里的「默认工作区」并当场改回）：9 个工作区行都有铅笔、点击出现输入框且自动聚焦、Esc 不改名、Enter 与真实失焦都成功保存并更新切换器名称、重名返回 409 并提示、0 个 JS 错误；验证后确认 `data/repositories.json` 中所有工作区名称与改动前一致。

### `tests/commit-detail.test.js`

在 `<repo>/.workbuddy/scratch/` 的真实 Git 仓库上验证提交详情只读接口（四个用例共用一份 fixture，建一次仓库即可）：

- 多行提交说明拆成 `subject` / `body` / `message`，父提交、作者、时间与完整哈希正确；
- 修改 / 新增 / 删除文件的 `status`、`extension`、`added`、`removed` 按路径合并正确；
- 根提交无父提交；二进制文件的 `added` / `removed` 为 `null` 而不是 `NaN`；
- 非法哈希直接 400；仓库级路由 `commit-detail` 已登记。

### `tests/commit-selection.test.js`

从真实 `app.js` 抽取提交点选流程，用 stub 替换 `api` / 重绘做行为断言：

- 点右侧提交树或中栏历史行会锁定 `selectedCommit`、切到 `[data-repo-tab="commit"]`、重绘两处列表；选区绑定 `repoId`，切仓库后不误高亮；
- 同一提交只请求一次 `GET commit-detail`，迟到响应不会覆盖新选区；
- 详情表格包含 Path / Extension / Status / Lines added / Lines removed 五列，路径转义、状态标签、增删行数与二进制 `—` 正确，保留「查看完整差异」入口；
- 接口失败显示明确错误与重启指引，不会伪装成空详情；
- 源码约束：`index.html` 的页签与容器、CSS 的锁定高亮和表格样式齐备。

CDP 真实点检（固定沙盒 profile、隔离端口与数据目录）：点提交树首行后锁定行数为 1、`aria-selected=true`、中栏切到提交详情、表格 5 列且首行显示正确路径/扩展名/状态/增删行数、无错误提示；只清理探针脚本与隔离数据，不删除复用的 Chrome profile。

### `tests/commit-file-diff.test.js`

TortoiseGit 风格并排对照 + 底部文件编辑（`app.js` / `styles.css` / 路由的源码约束 + 从真实 `app.js` 抽取函数做行为断言）：

- `buildSideBySideRows()`：相同行同排、相邻改写按词级相似度配成 `modified`、纯增删单侧显示、超 1200 行截断；
- `renderSideDiffColumn()`：路径/代码转义，修改片段套 `diff-inline-del/add`；
- `openCommitFileDiff()`：双击后并行取 `commit-file` 与工作区 `file`，两栏标题、底部编辑器和保存/放弃按钮齐备；工作区文件不存在时显示原因且不能保存；
- `saveCommitFileFromModal()`：POST 带磁盘当前 SHA-256 `expectedHash`，保存后清除 dirty；`revertCommitFileFromModal()` 恢复原文；
- 源码约束：表格行 `data-commit-file-path`、`dblclick` + `detail>=2` 双通道、modal 动作、Ctrl+S / Tab 快捷键、CSS 两栏与编辑器样式。

后端 `tests/commit-detail.test.js` 另验证 `getCommitFileContent()` 的新增/删除/修改/根提交两侧存在性与全文、越界路径 400、二进制 415、路由登记。

CDP 真实点检：复用固定沙盒 profile，隔离端口与数据目录，双击变更文件行 → 弹窗两栏 + 底部编辑器出现、切换文件无残留、保存走冲突检测；只清理探针脚本与隔离数据，不删 Chrome profile。

### `tests/index-lock.test.js`

在 `.workbuddy/scratch/` 里创建真实 Git 仓库并制造锁，验证：

- 只把 Git 的锁冲突文案识别为锁错误，不误判工作树里的同名文件；
- 活锁错误文案包含进程名、PID、占用判据和 Git 原始错误；
- `.git` 是文件（worktree / submodule）时按 `gitdir:` 解析真实 Git 目录；
- 无人持有的空锁 → 独占探测判定陈旧 → 自动删除 + 重试成功 + 结果里回报一次提示；
- 用真实文件句柄模拟活锁 → 绝不删除，返回 423 且错误里列出 `PID`；
- 用户场景端到端：`commitSelected` 撞上陈旧锁后仍能成功提交，恢复说明只出现一次；
- 工作树里被跟踪的 `index.lock` 文件永不被删；
- `fetch --all --prune` 的远端引用锁：识别 `cannot lock ref ... File exists`、拒绝 `refs` 之外的 `*.lock`；在本地裸仓库造出「远端已删分支、本地仍跟踪」的场景后放一个陈旧 `refs/remotes/origin/gone.lock`，验证自动删除并重试成功、引用被修剪；用真实文件句柄模拟活锁时绝不删除并返回 423。

### `tests/ref-collision.test.js`

针对 Windows 大小写不敏感导致的 prune 失败：

- 只把 `cannot lock ref 'refs/remotes/...' ... File exists` 识别为大小写冲突候选，本地分支与 `index.lock` 不算；
- 在真实仓库的 `packed-refs` 里塞入 `keyHelper` / `keyhelper` 两个副本，确认 `findCaseCollision()` 只找回另一个大小写变体；删掉副本后返回 null，不介入；
- 端到端验证 `fetch --all --prune` 撞冲突后自动删除陈旧远端引用并重试成功，两个跟踪引用都被修剪，本地 `refs/heads/keyHelper` 不受影响。

### `tests/merged-cleanup.test.js`

在 `.workbuddy/scratch/` 里创建带裸远端的真实 Git 仓库，验证：

- 仓库只有 `main` 没有本地 `master` 时预览 `masterExists: false`、执行 422，且不删任何分支；
- 预览只列出已合并到 master 的分支，master 本身、当前分支、未合并分支都不进候选；
- 执行后只删已合并分支，未合并分支与 master 保留；删除分两组：祖先合并走 `git branch -d`，等价合并（`forceDelete: true`）才走 `-D`，源码断言不得对全部候选统一 `-D`；
- squash / cherry-pick 场景：分支提交用 `git cherry-pick -n` + 换提交信息落到 master（保证不是祖先但 patch-id 等价），预览候选 `mergedBy: "equivalent"`、`forceDelete: true`，执行后该分支被删、真正未合并的分支保留；
- upstream 指向 `origin/master` 的分支：候选 `upstreamIsBase: true`、`remoteTarget: null`、`deleteRemote: false`，执行后远端 `master` 仍然存在（防止 `push --delete master`）；
- 同一份 fixture 里放一个「身份匹配」和一个「身份不匹配」的已合并分支做对照：身份匹配 + upstream 命中 + 远端跟踪分支已合并到 master 时才清远端（`deletedRemote: 1`），身份不匹配的那个只删本地、保留远端并给出 warnings；
- `formatCreatorLabel()` 把 `%(creator)` 的 Unix 时间戳固定换算成北京时间，预览候选同时带可读的 `creatorLabel`，且不再包含原始时间戳；
- `identityMatches()` 优先不区分大小写比较邮箱，只有仓库没配 `user.email` 时才不区分大小写比较创建者姓名与 `user.name`；
- `cleanMergedBranches(repo, { branches })` 的分支名只是排除名单：只勾一个时其余分支与 `master` 保留，伪造 / 非字符串 / 空串的名字被忽略；传空数组时不删除任何分支并返回「没有勾选」；不传 `branches` 时保持旧行为（删除全部候选）；
- 前端顶栏按钮位于「抓取全部」左侧、点击走 `openMergedCleanupModal()`、只发只读预览、危险确认后才 `executeBulkAction("cleanMergedBranches", selection.ids, …)`；`.cleanup-preview` 样式存在，预览渲染优先用 `creatorLabel`，候选列表按「勾选 / 分支 / 创建者·时间 / 合并判定 / 远端处理」渲染（`.cleanup-legend` 列标题与 `.cleanup-row` 共用同一套 `grid-template-columns`，列标题 `position: sticky`），`.cleanup-check` 默认 `checked`、`.cleanup-check-all` 支持 `indeterminate`，确认时由 `collectCleanupSelection()` 读取勾选并经 `payload(id)` 只提交该仓库的勾选分支；等价合并与「同时删远端 / 仅删本地」分别用 `.cleanup-tag-force` / `.cleanup-tag-remote` / `.cleanup-tag-local` 标出；清理确认框通过 `showConfirm({ extraWide: true })` 使用 `.modal-extra-wide` 宽弹窗；并在候选列表上方展示当前 Git 身份与身份判断说明；身份块在 `bodyExtra` 里位于 `.cleanup-preview` 滚动容器之外，`.cleanup-identity` 带 `position: sticky`，滚动列表时保持可见。

CDP 真实点检（隔离端口/数据 + 固定沙盒 profile）：按钮文案「清理已合并」且在抓取全部左侧；点开后危险确认框只列出已合并的 `feature/done`、未合并的 `feature/wip` 未出现，确认按钮为危险样式；确认后 toast 汇总「删除 1 个本地分支」，仓库最终只剩 `feature/wip` 与 `master`。预览里的创建者显示 `YYYY-MM-DD HH:mm:ss 北京时间`，不再出现 Unix 时间戳；候选行五列的 `getBoundingClientRect().left` 在同一仓库内与跨仓库之间一致，列标题与首行各列左边线对齐（勾选框与列标题全选框同为 132px）；默认全选、取消一行后标题与按钮变成 `2 / 3`、全选框 `indeterminate`、全不选时按钮 `disabled`；取消勾选 `feat-c` 后确认，临时仓库只剩 `feat-c`、`feat-wip`、`master`，证明只删勾选分支；窗口缩到 900px 时无横向溢出，窄于 860px 时退回堆叠；当前 Git 身份区块固定显示在危险提示下方、候选列表之上，把候选列表滚到底部后身份块的 `getBoundingClientRect().top` 不变，且它不是 `.cleanup-preview` 的后代节点。只清理探针仓库/数据/脚本，不删 Chrome profile。

交互类改动另用 CDP 驱动真实浏览器点击验证（勾选 → 跨目录 → 批量添加 → 后端落盘与前端列表；右键徽标 → 菜单项、确认弹窗、差异弹窗；右键历史行非徽标处 → 不弹自定义菜单；文件列表普通点击 → Shift 点击 → 点范围内勾选框 → 批量勾选/取消 → 点范围外）。探针用独立端口 + 独立数据目录 + 沙盒测试仓库，不碰用户正在运行的 4321 服务与用户仓库。探针脚本与隔离数据放在 `.workbuddy/scratch/`，验证完用 `node tools/clean-scratch.js --path <repo 相对路径>` 精确清理；Chrome profile 固定复用 `.workbuddy/scratch/cdp-profile/`，验证完不删除，避免一次累计删除上千个缓存文件触发批量审批。

### `tests/desktop.test.js`

用可注入时钟验证心跳看门狗：持续心跳不退出、超时后需确认窗口、确认窗口内补发心跳取消退出、系统睡眠造成的时钟跳变重置计时、唤醒后仍有完整超时窗口。

### `tests/file-sort.test.js`

从 `public/app.js` 抽取 `fileStatus()` / `fileStatusRank()` / `compareFileEntries()` 真实源码执行（`new Function` 注入假 `state`，不复制逻辑）：

- `path` 模式只按完整路径比较，保持改动前的历史行为；
- `status` 模式把新增/未跟踪、修改、重命名、删除各自归并，同状态内仍按路径；
- `desc` 方向：路径倒序是正序的整体反转；状态倒序状态组翻转且组内路径也倒序；
- 冲突排最前、未知状态垫底、未跟踪与新增同组；
- 源码约束：`[data-file-sort]` 只有「路径 / 状态」两个按钮（不再有独立方向按钮）、`.file-sort-arrow` 只在高亮按钮上可见、`.file-sort-group` 样式、`gitdeck.fileSortMode` / `gitdeck.fileSortDirection` 持久化、再点当前按钮翻转方向的逻辑都在。

### `tests/git-utils.test.js`

覆盖：

- porcelain v2 状态解析；
- 已暂存、未暂存、未跟踪计数；
- 重命名源路径；
- 分支作者和时间解析；
- 多分支图线、连接线、装饰和提交字段解析；
- 路径包含检查。

### `tests/api.test.js`

测试会在工作区内创建真实临时 Git 仓库和裸远端，并验证：

- 目录列表和仓库扫描元数据；
- 仓库导入和详情读取；
- 状态和 Diff；
- 文件读取、保存和 SHA-256 冲突检测；
- LF/CRLF 保留；
- 单文件和批量还原；
- 选中文件暂存；
- 只提交选中文件，同时保留其他已暂存内容；
- 普通提交和选中提交；
- 分支元数据、单分支/批分支删除和远程删除；
- `GET commit` 的 patch / worktree / previous 三种差异（含根提交回退）、`createBranchAt`（不切换）、`createTagAt` / `deleteRef`（含 `force` 强删未合并分支）、`checkoutRef` 从远端引用建立跟踪分支，以及无效引用与无效哈希的拒绝；
- 工作区创建、重命名、移动和删除；
- 批量从工作区移除仓库；
- 错误日志：`tests/action-log.test.js` 用独立 `GITDECK_DATA_DIR` 验证结构化记录（仓库名 / 动作 / 多行错误全文）、时间倒序、坏行容错、256KB 轮转后 `.1` 可读、`server.log` 多行续行合并、异常输入不抛错；`tests/api.test.js` 验证真实服务里失败的 `deleteRef` 进日志、`GET /api/logs` 返回结构与 403 鉴权；`tests/project-files.test.js` 断言 Log 按钮位置、无后台巡检、不记录会话令牌，并用 `new Function` 加载真实 `renderLogPanel()` 验证错误全文不截断、HTML 转义、空态与第一条默认展开；
- 临时目录清理。

## 文档检查

```powershell
node tools/check-docs.js
```

检查必需文档是否存在，以及 Markdown 相对链接是否有效。

## 不同改动的必备检查

| 改动 | 最低验证 |
| --- | --- |
| 解析/工具函数 | `node --test` 和针对性断言 |
| 服务端接口/Git 动作 | 语法检查、API 集成测试、`curl` 健康检查 |
| 数据结构 | 使用全新 `GITDECK_DATA_DIR` 的 API 测试和迁移检查 |
| CSS/布局 | 桌面截图 + 390 px 窄屏截图 |
| 交互 UI | 真实浏览器点击流程和控制台检查 |
| 桌面壳/进程生命周期 | `tests/desktop.test.js` + 真实桌面模式服务的启动/心跳/退出验证 |
| 只改文档 | `node tools/check-docs.js` |

## 手工 UI 验证矩阵

### 工作区

1. 打开自定义工作区下拉。
2. 在两个工作区间直接切换，确认不弹窗。
3. 创建新工作区。
4. 在工作区间移动仓库。
5. 单个和批量从工作区移除仓库，确认磁盘目录仍存在。

### 文件和 Diff

1. 点击变更文件，确认内联 Diff。
2. 在文件夹视图和平铺视图间切换，确认勾选和 Diff 状态保留。
3. 刷新页面，确认上次文件视图仍保留。
4. 切换已暂存、未暂存、未跟踪筛选。
5. 把「排序」切到「状态」，确认冲突 → 新增/未跟踪 → 修改 → 重命名 → 删除各自归并、同状态内按路径；点方向按钮切成「↓ 倒序」，确认状态组整体翻转且组内路径也从后往前，切回「↑ 正序」恢复。再切回「路径」并试一次倒序，确认与正序恰好相反。刷新页面确认排序方式和方向都被记住，切换排序后旧 Shift 框选被清除。
6. 勾选文件，确认批量暂存和还原。
7. 单击一个文件行，按住 Shift 点后面某行，确认中间整段淡蓝高亮、提示显示「范围 N 个」；点范围内任一勾选框确认整段都勾上且提交按钮显示对应数量；再点一次确认整段取消；点范围外或按 Esc 确认框选清除。折叠目录后确认隐藏文件不会被批量勾上。
8. 切换编辑器，修改后按 `Ctrl+S` 保存。
9. 从外部修改文件后再次保存，确认 HTTP 409 冲突。
10. 检查 LF 和 CRLF 文件不会整体重写。
11. 在 Diff 里确认行内变动片段被加深标出（删除侧深红、新增侧深绿），上下文行不标亮；整行重写时保持整行着色。

### 选中提交

1. 修改至少三个文件。
2. 勾选其中两个。
3. 填写提交说明。
4. 确认按钮显示“提交 2 个选中文件”。
5. 提交。
6. 用 `git show --name-only HEAD` 确认只包含两个选中文件。
7. 确认未勾选改动仍然保留。
8. 在临时仓库的 `.git` 里放一个 0 字节 `index.lock` 后提交，确认自动清理并重试成功、toast 出现「已自动删除并重试成功」。再让某个程序持续打开该锁文件，确认提交报 423、错误里列出 PID 与进程名，且锁文件仍在。

### 分支

1. 按分支名和作者搜索。
2. 点击非当前分支行，确认整行勾选并高亮。
3. 点击行内删除按钮，确认选择计数不变且删除弹窗打开。
4. 选择多个分支并打开删除弹窗。
5. 确认当前分支不能选择。
6. 在临时仓库中删除带本地裸远端的合并分支，确认本地和远程均消失。
7. 确认未合并分支会被 `-d` 安全拒绝。
8. 勾选强制删除 `-D` 后，确认未合并分支只在明确确认后删除。

### 右侧提交历史

1. 首次打开仓库，确认右侧默认显示提交历史。
2. 切换“分支”，确认历史隐藏、分支搜索和列表出现。
3. 切回“提交历史”，确认默认选中“所有分支”。
4. 确认多条彩色轨道、连接线和分支/远端徽标可见。
5. 切到“当前分支”，确认图线变为单分支历史。
6. 刷新页面，确认重新默认显示提交历史和所有分支。

### 布局

1. 拖动三个分隔条。
2. 刷新后确认宽度保留。
3. 双击分隔条恢复默认。
4. 聚焦分隔条后用方向键调整。
5. 390 px 下确认分隔条隐藏，页面没有横向溢出。

## 浏览器验证说明

使用无头 Chrome 验证时：

- 复用固定的 `.workbuddy/scratch/cdp-profile` 作为 `--user-data-dir`，不要为每次验证新建 profile；
- 添加 `--no-sandbox --disable-gpu --disable-software-rasterizer`；
- 需要 CDP 时添加 `--remote-debugging-port` 和 `--remote-allow-origins=*`；
- 写入 Git 状态的流程必须使用 `<repo>/.workbuddy/scratch/` 内的临时仓库；
- 验证完成后清理元数据和目录；
- 完成流程后确认控制台没有 error。

## 测试数据规则

- 所有临时目录、测试仓库、裸远端、Chrome profile 和探针脚本**一律放在 `.workbuddy/scratch/` 内**，用 `node tools/clean-scratch.js --new <prefix>` 创建。
- 测试仓库统一用 `git init --template=` 创建（裸仓库也加 `--template=`），避免默认复制 14 个 `hooks/*.sample` 让全套测试累计删除量超过 500、重新触发批量删除审批。
- 同一个测试文件里**只读**的断言共用一份 fixture，不要每个用例各建一份仓库；只需要 `.git` 结构的用例（如 worktree 解析）不要再建带提交历史的完整 fixture。当前全套约 19 个临时仓库（含裸远端），集中在 `api` / `commit-detail` / `index-lock` / `merged-cleanup` / `ref-collision` 五个文件。
- 共用 fixture 时必须让每个用例自己准备前置状态（例如按需重建 `refs/remotes/origin/<name>`），不能依赖上一个用例留下的状态或执行顺序。
- 不再在项目根目录创建 `.tmp-*`、`.ui-*`、`.chrome-*` 等散落目录。
- 不再把测试仓库放到 `<repo>` 之外的父目录、用户目录或系统临时目录。
- 清理只运行 `node tools/clean-scratch.js`；删除工作目录内指定目标用 `--path <repo 相对路径>`；不使用 `rm -rf` 或通配符批量删除。
- 清理命令单独执行，不拼 `&&` / `;` / `|` 复合命令，避免命令白名单失效重新触发审批。
- `tests/clean-scratch.test.js` 覆盖 `--path` 越界拒绝、受保护目标拒绝、dry-run 不落盘、`.gitkeep` 保留与项目级白名单范围。
- `data/repositories.json` 是用户数据，测试不得重置；禁止在用户业务仓库上执行破坏性验证。
