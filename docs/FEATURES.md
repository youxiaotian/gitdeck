# 功能地图

本文件用于在修改功能前快速定位最小代码范围。

## 工作区

**用户行为**

- 创建、重命名、删除、切换和拖拽排序工作区。
- 工作区下拉里每行左侧有拖拽手柄（`.workspace-drag-handle`），按住行任意位置向上/下拖即可调整顺序；拖到目标行上半部分插入到它前面，下半部分插入到后面。顺序保存在 `workspaces` 数组本身，与仓库归属、仓库排序互不影响，重开应用仍生效。
- 重命名有两个入口：工作区下拉里每行的铅笔直接行内改名（Enter / 失焦 / 确认按钮保存，Esc 取消），以及「管理工作区」弹窗里的重命名表单。
- 工作区是左侧仓库列表的当前分组。
- 一个仓库可以同时归属多个工作区（自由组合），每个工作区有独立的排序。
- 删除工作区会摘除仓库对该工作区的归属，仓库保留在其他工作区或移动到兜底工作区，不会删除磁盘目录。
- 当前工作区记录在浏览器本地存储中。
- 中间文件树与右侧面板（提交历史 / 分支 / Stash / 远端）使用同一套字号层级：主体 11px、辅助 10px、标记 9px。

**实现位置**

- 存储：`RepositoryStore.loadState()`、`saveState()`、`workspaceId()`。
- 服务端：`/api/workspaces`、`createWorkspace()`、`renameWorkspace()`、`deleteWorkspace()`、`reorderWorkspaces()`（`/api/workspaces/reorder`）。
- 前端：`setActiveWorkspace()`、`renderWorkspacePicker()`、`workspacePickerRowHtml()`、`startInlineWorkspaceRename()` / `cancelInlineWorkspaceRename()` / `commitInlineWorkspaceRename()`、`moveWorkspaceOrder()` / `handleWorkspaceDragStart()` / `handleWorkspaceDragOver()` / `handleWorkspaceDrop()`、`openWorkspacesModal()`、`openWorkspaceNameModal()`。
- DOM：`#workspacePicker`、`#workspaceSwitcher`、`#workspaceDropdown`、`#workspaceDropdownList`；行内重命名用 `.workspace-dropdown-row` 上的 `[data-workspace-inline-rename]` / `[data-workspace-name-input]` / `[data-workspace-rename-confirm]`。

## 仓库接入

**用户行为**

- 手动输入路径添加仓库。
- 使用内置目录浏览器选择目录；列表滚动保持流畅（遮罩不做全屏模糊、滚动时不写 DOM、选目录期间暂停后台整页刷新）。
- 目录浏览器的常用目录**完全由用户维护**：地址栏右侧「添加为常用目录」把当前浏览目录加入，条目显示在盘符下方，点击一键跳转、点 × 移除，重开应用仍在。**点 × 不会立刻删除**，会先弹出确认框显示目录名与完整路径；只有点「确认移除」才删除，取消 / Esc / 点外侧都保留原条目，默认焦点在「取消」。确认框明确说明只移除快捷方式、不动磁盘目录。没有内置的「用户目录 / GitDeck 项目」等固定快捷项；目录暂时不可访问时条目变灰并提示，仍可移除。最多 30 个。
- 目录浏览器支持**多选批量添加**：勾选多个 Git 仓库后一次加入当前工作区；可「全选 Git 仓库」、清空、把当前目录加入选择，并且切换目录后已勾选的仓库仍保留。扫描目录的目录选择仍为单选。
- 扫描上级目录并批量选择发现的仓库：结果默认全选，列表上方提供**全选 / 反选**，右侧实时把已选仓库名用顿号拼接展示（`已选 N/M 个：A、B、C`）；完整路径放在悬停提示里，过长时单行省略。底部按钮同步显示「添加 N 个仓库」，0 选中时禁用。
- 新仓库加入当前工作区。

**实现位置**

- `addRepository()` 获取 Git 顶层目录，并支持 Windows 所有权不一致时的精确 `safe.directory` 回退。
- `discoverRepositories()` 递归扫描，并跳过常见构建与依赖目录。
- `listDirectories()` 为内置目录选择器提供数据，并把 `favorites` 一起返回。
- 常用目录：`src/favorite-directories.js` 读写 `data/favorite-directories.json`（路径规范化、目录存在校验、大小写去重、30 个上限、串行原子写）；`POST/DELETE /api/directories/favorites` 只接受已存在目录 / 允许移除失效项；前端 `directoryFavoritesHtml()` / `renderDirectoryFavorites()` / `updateDirectoryFavoriteAdd()` 增量更新，旧后端（响应无 `favorites`）明确提示重新运行 `start.cmd`。移除确认由 `requestRemoveDirectoryFavorite()` / `closeDirectoryFavoriteConfirm()` 与 `#directoryConfirmBackdrop` 承担，删除请求只挂在 `favorite-remove-confirm` 分支；该确认层是目录选择器自己的一层，不复用 `#modalBackdrop`，以免冲掉底下「添加仓库」弹窗的表单；移除成功后 toast 提示磁盘目录未改动、可重新添加。
- 前端：`openAddRepositoryModal()`、`openScanModal()`、`openDirectoryPicker()`、`renderDirectoryPicker()`。
- 扫描选择条：`renderScanModalBody()` 在 `.scan-selection-bar` 里渲染按钮与 `#scanSelectionSummary`，复选框带 `data-scan-name`；`scanRepositoryInputs()` / `updateScanSelectionUI()` 增量改写清单文本、按钮禁用态和底部文案，勾选变化走 `elements.modalBody` 的 `change` 委托，不重建 `.scan-results`；`handleModalAction()` 分发 `scan-select-all` / `scan-invert-selection`。
- 多选：`state.directoryMultiple` / `directorySelected`（`Set`，跨目录保留）、`handleDirectoryCheck()`、`updateDirectorySelectionUI()`、`syncDirectoryRowChecks()`、`selectAllVisibleRepositories()`、`addSelectedDirectories()`；批量添加复用 `POST /api/repositories` 串行落盘，单次上限 50 个，失败项留在选择集里可重试。
- 滚动性能：`public/styles.css` 的 `.directory-list`（`contain: layout paint`、`overscroll-behavior: contain`）与 `.directory-backdrop`（无 `backdrop-filter`）；`hideContextMenu()` 用 passive 监听且菜单已隐藏时不写 DOM；已无自动刷新定时器，滚动期间不会有后台整页重绘。

## 工作区仓库维护

**用户行为**

- 在当前工作区添加仓库。
- 把仓库加入其他工作区（多归属，保留原有归属）。
- 从当前工作区移除单个或多个仓库（只摘除该工作区归属；最后一个归属被摘除时条目从列表删除）。
- 拖拽仓库行调整当前工作区顺序（每个工作区独立排序）。
- 移除只影响 GitDeck 列表，不删除磁盘目录或 Git 历史。

**实现位置**

- 服务端：`moveRepositoryToWorkspace()`、`removeRepositoriesFromWorkspace()`、`addRepository()`。
- 前端：工作区下方添加按钮、仓库右键菜单、批量选择栏。
- 排序：HTML5 Drag and Drop、`moveRepositoryOrder()`；拖拽后立即写入当前工作区 `orders` 并重绘（无需刷新），保存失败按旧 `orders` 回滚。
- API：`POST /api/repositories/:id/workspace`、`POST /api/repositories/remove`、`DELETE /api/repositories/:id`。

## 状态总览

**用户行为**

- 显示当前工作区中每个仓库的分支、文件改动数、领先/落后和最近提交。
- 打开应用时读取一次状态；之后不做任何后台自动刷新，只在用户点顶栏「抓取全部」或执行 Git 动作后更新。避免持续 `git status` 与用户正在操作的 TortoiseGit / IDE 抢同一个 `.git`。

**实现位置**

- `getStatusSummary()`
- `src/git-utils.js` 的 `parseStatus()`
- `refreshAllSummaries()`
- `renderGlobalSummary()`、`renderRepoList()`、`renderRepositoryView()`

## 工作区目录树与 Diff

**用户行为**

- 变更文件按真实目录层级显示。
- 可在文件夹树视图和带完整路径的平铺列表之间切换。
- 支持全部、未暂存、已暂存、未跟踪筛选。
- 支持两种排序：按完整路径（默认）、按状态，都有正序 / 倒序，默认路径正序。工具区只有「路径」「状态」两个按钮：点另一个＝切换排序方式，再点一次当前那个＝翻转正序 / 倒序，箭头（`↑` / `↓`）直接标在当前按钮上。状态排序把冲突、新增/未跟踪、修改、重命名、复制、删除各自归并到一起（同状态内仍按路径），方便同类改动一次性 review；倒序把状态组顺序与组内路径一起反向（删除在前、新增在后）。目录树视图下排序只在同一目录内生效，文件夹本身仍按名称排。排序方式与方向分别存 `localStorage` 的 `gitdeck.fileSortMode` / `gitdeck.fileSortDirection`，切换后立即重排并结束旧的 Shift 框选。
- 文件列表工具区的 `.sln` 按钮开启后进入「解决方案」模式：与 Git 状态完全无关，**只扫描当前选中仓库根目录第一层**的 `.sln`（含未发生改动、已提交的文件；**不递归子目录**，避免大仓库刷新卡顿），文件列表变成该仓库的 `.sln` 快捷列表；状态筛选条与批量暂存勾选隐藏。关闭后恢复普通 Git 变更视图。
- 列表顶部提供搜索框（按路径过滤）与「重新扫描」。扫描结果按仓库 id 缓存在内存：切回已扫过的仓库、搜索都不会重复读磁盘；切换仓库时不关闭该模式，而是立即重建当前仓库的列表（未扫过则扫描）。
- 单击选中后右侧预览显示仓库与相对路径；**双击列表项**或点击「用 Visual Studio 打开」直接打开该解决方案。
- 双击链路专门防「点了没反应」：单击只增量切换选中态（**不重建列表 DOM**，否则浏览器不会把它判定为同一元素连续两次点击，`dblclick` 根本不派发）；真实双击由 `dblclick` 与第二次 `click(detail=2)` 双通道触发并短时去重。打开前即时提示「正在启动 Visual Studio」，失败明确报错；打开请求不进入通用 Git 动作队列，避免被其它仓库操作的 busy 锁静默丢弃或触发整页重渲染。
- 空态不再把「当前仓库没有」误报成「目录下没有 .sln 文件」：区分「没有匹配结果」（一键清空筛选）与「当前仓库没扫到 .sln」（重新扫描）；接口失败显示明确原因，旧服务缺少接口时提示重新运行 `start.cmd`。
- 点击文件立即显示 Diff。
- Diff 行内变动对齐 TortoiseGitMerge 的 inline diff：默认 **word-wise（按整词）**，把行切成标识符 / 数字 / 汉字串 / 空白 / 标点后做词级 LCS，改一个字符时整个词一起高亮，不拆成一堆零碎字符。配对的修改行未变部分改用中性的 modified 底色，只有变化片段用删除侧深红、新增侧深绿，不会在整行红/绿底上再叠一层深色。变更块里的 `-` / `+` 行按顺序配对（对应乌龟两栏里同一行的左右两侧），相似度太低、整行重写、超过 3000 字符的行或超大变更块退回行级着色。主预览区与提交改动 Diff 弹窗共用同一渲染。
- 状态徽标使用颜色区分：新增/未跟踪绿色，删除红色，修改/重命名蓝色。

**实现位置**

- `collectChangedEntries()`
- `renderFileTree()`、`renderTreeNode()`、`renderFlatFileList()`
- 排序：`compareFileEntries()`（唯一比较入口，内部先算正序再按方向取反）、`compareFileEntriesAscending()`、`fileStatusRank()`、`FILE_STATUS_SORT_RANK`、`updateFileSortButtons()`、`fileSortHint()`；状态 `fileSortMode` / `fileSortDirection`（`localStorage` 键 `gitdeck.fileSortMode` / `gitdeck.fileSortDirection`）；DOM `[data-file-sort]`、`.file-sort-arrow`、CSS `.file-sort-group`
- `updateFileViewToggle()`（同时切换 `solution-mode` 类）、`getVisibleEntries()`（解决方案模式返回当前仓库结果，普通模式按状态筛选）
- `fetchSolutions({ force })`（只请求当前选中仓库的 solutions 接口、按 `state.solutionCache` 缓存）、`buildSolutionCatalog()`、`getVisibleSolutions()`、`makeSolutionKey()` / `findSolutionByKey()`
- `renderSolutionView()`（独立视图）、`renderSolutionList()`、`renderSolutionPreview()`（只重建右侧预览）、`updateSolutionToolbar()`、`toSolutionEntry()`、`resolveFileEntry()`
- `selectSolutionItem()`（增量选中）、`requestOpenSolution()`（双击双通道 + 去重）、`isSolutionFile()`、`openInVisualStudio(target)`（独立发动作请求并自行反馈，条目携带当前仓库 `repositoryId`；`dblclick` 监听 + 预览区 `openSolution` 动作）
- DOM：`#solutionToolbar`、`#solutionSearchInput`、`[data-solution-rescan]`、`[data-solution-select]`、`[data-solution-key]`、`[data-solution-clear-filters]`
- 后端：`directories.listSolutions()`（只读仓库根目录第一层、不递归子目录、返回文件名）、`shell.openVisualStudio()`（用 `vswhere.exe` 定位 `devenv.exe`，回退常见版本目录）、`git-actions` 的 `openVisualStudio` 动作（经 `validateRepositoryPath` 校验路径在仓库内）、路由 `GET /api/repositories/:id/solutions`
- `fileStatus()`
- `getPreviewKey()`、`loadFilePreview()`、`renderDiff()`、`diffLineKind()`、`buildInlineMarks()`、`tokenizeDiffLine()`、`inlineDiffSegments()`、`diffLineSimilarity()`、`diffTokens()`
- CSS：`.file-status.added`、`.deleted`、`.modified`、`.conflict`、`solution-filter-toggle`、`.solution-file`、`.solution-open-button`、`.diff-marker`、`.diff-inline-del`、`.diff-inline-add`

## 内联编辑

**用户行为**

- 文件可在 Diff 和编辑模式间切换。
- 使用 `Ctrl+S` 保存。
- 有未保存内容时，切换文件、模式、暂存或提交会被阻止或要求确认。

**实现位置**

- 服务端：`getFileContent()`、`saveFileContent()`、`resolveEditableFile()`
- 前端：`renderEditor()`、`handleEditorInput()`、`saveEditor()`、`revertEditorChanges()`、`requestPreviewMode()`
- 保存使用 SHA-256 预期哈希检测冲突。
- 保留 LF/CRLF 换行格式。

## 批量文件操作

**子功能**

- 勾选文件。
- **Shift 范围框选**：单击文件行确定起点，按住 Shift 点另一行，按当前可见顺序高亮整段（淡蓝底，与绿色的当前预览行区分）；再点范围内任一勾选框，整段统一勾选或取消，用于一次提交几十个文件。也支持直接 Shift + 点勾选框现算范围。范围提示显示在「已选 N」旁（`范围 M 个`）。
- 全选当前筛选结果。
- 一次暂存多个文件。
- 一次还原多个已跟踪文件，并删除选中的未跟踪文件。
- 只提交勾选文件。

**实现位置**

- 状态：`selectedFiles`、`fileRangeAnchor`、`fileRangeSelection`、`fileFilter`、`batchBusy`
- 前端：`computeFileRange()`、`resolveFileCheckTargets()`、`getVisibleFilePaths()`、`handleFileRangeClick()`、`applyFileRangeHighlight()`、`resetFileRange()`、`syncFileCheckButtons()`、`updateRangeHint()`
- 范围按 DOM 可见顺序计算（`getClientRects()` 排除折叠目录里的行），批量勾选只增量改写复选框，不重建文件列表；切换筛选、目录树/平铺视图、折叠目录、仓库、`.sln` 模式、点范围外或按 Esc 都会结束框选。
- 服务端动作：`stageFiles`、`discardFiles`、`commitSelected`
- `stagePaths()` 和 `commitSelected()` 使用 NUL 分隔的 pathspec 输入，规避 Windows 命令行长度限制。
- `commitSelected()` 使用 `git commit --only`，不会提交其他已暂存文件。

## Git 锁冲突的默认处理

- 提交 / 暂存撞上 `Unable to create '.../.git/index.lock': File exists.`，或「抓取全部」撞上 `cannot lock ref 'refs/remotes/origin/xxx': Unable to create '.../xxx.lock': File exists.` 时，不再只抛英文原文。
- 覆盖两类锁：`.git/index.lock`（写索引）与 `.git/refs/**/*.lock`（`fetch --all --prune` 删除远端已消失分支时创建）。`fetch --prune` 本身就是「远端分支没了就清掉本地跟踪引用」，只是被残留 ref 锁挡住；自动清理后重试即可完成修剪。
- `src/index-lock.js` **只在用户主动触发的 git 命令失败时介入**，不注册任何后台巡检（后台碰仓库会与 TortoiseGit / IDE 抢 `.git`）。判据是 Windows 独占打开（`FileShare.None`）：
  - **无人持有（陈旧锁）**：只删除 Git 目录内的锁文件，自动重试该命令一次；动作结果追加「已自动删除并重试成功」，`data/server.log` 留下 `[index-lock]` 记录。
  - **仍有进程持有（活锁）**：绝不删除，返回 HTTP 423，错误提示里列出可能占用的进程（名称、PID、命令行；命令行包含该仓库路径的优先），并附占用判据与 Git 原始错误。
  - **探测失败 / 锁不在 Git 目录内 / 无法确定 Git 目录**：一律保守不删，给出中文手动处理引导；工作树里被跟踪的同名 `index.lock` 文件、`refs` 之外的任意 `*.lock` 永不被删。
- `.git` 是文件（worktree / submodule）时会按 `gitdir:` 解析真实 Git 目录。
- Windows 专有：`packed-refs` 里若有多个**仅大小写不同**的远端跟踪引用（如 `yjg_keyHelper` 与 `yjg_keyhelper`），`fetch --all --prune` 批量删除时两个 `.lock` 其实是同一个文件，会报 `cannot lock ref ... File exists`，但磁盘上并没有遗留锁。`src/ref-collision.js` 只在错误点名的引用确实有大小写副本时，用单引用事务 `git update-ref -d` 删掉那个陈旧引用（它本就在 prune 清单里），再由 `runGit` 重试一次；本地分支、标签、没有副本的普通锁错误一律不碰。
- 多行错误详情在 toast 里完整展开：保留换行、可滚动、停留 20 秒，不会被默认 3 行截断。

## 分支管理

**用户行为**

- 显示本地分支带年份的最近提交时间和作者。
- 分支按最近提交时间倒序排列，最新的在最上面。
- 按分支名或作者搜索。
- 点击非当前分支整行即可勾选或取消勾选。
- 选择一个或多个可删除分支。
- 安全删除本地分支。
- 未合并分支默认失败，可显式勾选强制删除 `-D`。
- 可选择同步删除匹配的远程分支。
- 批量选择只跟随当前搜索结果。

**实现位置**

- `parseBranches()` 返回名称、当前标记、上游、日期和作者。
- `getRepositoryDetail()` 为分支补充 `remoteTarget`。
- `deleteBranches()` 先安全删除本地分支，再按远端分组删除远程分支。
- 每项的 `forceDelete` 决定使用 `git branch -d` 还是 `-D`。
- 前端：`renderBranchList()`、`matchesBranchSearch()`、`openDeleteBranchesModal()`、`deleteSelectedBranches()`。
- 整行选择：`toggleBranchSelection()` 和 `data-branch-row`。

## 一键清理已合并分支

**用户行为**

- 顶栏「清理已合并」按钮先只读扫描**所有已添加仓库**，弹窗按仓库列出候选分支，用四列固定对齐的方式展示：分支 / 创建者·时间 / 合并判定 / 远端处理。四列在 `.modal-extra-wide` 弹窗里横向对照，跨仓库逐行比对时同类信息始终落在同一竖线上；创建者时间固定显示为北京时间（`YYYY-MM-DD HH:mm:ss 北京时间`），不显示 Unix 时间戳；只有点确认才真正删除。
- 每个候选行最左侧有勾选框，**默认全部选中**。复核时拿不准的分支取消勾选即可跳过，取消勾选的分支不会进入删除请求；列标题左侧有全选框（全选 / 全不选，部分选中时显示半选）。勾选数会同步到弹窗标题与确认按钮（`确认清理 2 / 20 个分支`），一个都不勾时按钮禁用并显示「没有勾选分支」。
- 只认本地 `master`：仓库没有 master 就整仓跳过，不用 `main` 顶替；当前检出分支和 master 本身永不删除。
- 候选包含两类已合并分支，未真正合并的一律不出现：
  - **祖先合并**：`git for-each-ref --merged=master` 认定 master 的祖先，走 `git branch -d`，由 Git 再校验一次；预览「合并判定」列显示「普通合并 / git branch -d」；
  - **等价合并**（squash / cherry-pick / rebase）：不是 master 的祖先，但 `git cherry master <branch>` 逐条返回等价，说明每个独有提交的补丁都已在 master 中。这类 Git 的 `-d` 必然拒绝，只在通过该校验后对这批名单使用 `-D`，预览里「合并判定」列显示茶色标签「等价合并 / 补丁已在 master · -D」。
- 弹窗在候选列表上方展示当前 Git 身份及判断依据；身份块固定在滚动区域之外（`sticky`），滚动仓库列表时始终可见。身份判定优先取分支创建记录 `%(creator)` 里的邮箱（缺失时回退分支最新提交的作者邮箱），与仓库 `user.email` 不区分大小写比较；只有仓库没配 `user.email` 时才改为比较创建者姓名与 `user.name`。
- 默认只删本地。远端仅在「分支创建者与当前 Git 身份一致 + 有 upstream 命中远端跟踪分支 + 远端跟踪分支也已合并到 master」三条都满足时才一并 `git push --delete`；不匹配、识别不出创建者或远端未合并时只删本地。upstream 指向 `master`（例如被误配成 `origin/master`）时永远不删远端，避免 `push --delete master`。「远端处理」列用标签区分「同时删远端」（绿色，附 `origin/<branch>`）与「仅删本地」（灰色，附具体原因：`upstream 指向 origin/master`、`远端无 origin/xxx`、`创建者与当前身份不一致`、`远端未合并到 master`）。
- 执行结果按仓库汇总删除的本地/远端数量，部分失败列出 warnings；支持 Log 面板逐条查看。

**实现位置**

- 后端：`src/branch-cleanup.js` 的 `previewMergedBranchCleanup()` / `cleanMergedBranches()`、`formatCreatorLabel()`（把 `%(creator)` 的 Unix 时间戳换算为北京时间）；动作 `previewMergedCleanup`、`cleanMergedBranches` 登记在 `src/git-actions.js` 白名单。
- 前端：`openMergedCleanupModal()` 扫描并弹危险确认框（`showConfirm({ extraWide: true })`），复用 `executeBulkAction()` 的 4 个一批限流；`summarize` 回调汇总删除结果。勾选联动走 `updateCleanupSelectionUI()`，确认时由 `collectCleanupSelection()` 按仓库汇总勾选的分支名，经 `executeBulkAction` 的 `payload(id)` 逐仓库提交；服务端 `cleanMergedBranches()` 把它当排除名单，重新扫描后取交集。
- DOM：`#cleanMergedButton`、`.cleanup-preview`、`.cleanup-legend`、`.cleanup-row`、`.cleanup-check`、`.cleanup-check-all`、`.cleanup-tag`；五列栅格（勾选 + 四列）在窗口窄于 860px 时退回堆叠。

## 右侧提交历史视图

**用户行为**

- 右侧面板默认显示当前仓库提交历史。
- 可在“提交历史”和“分支”之间切换。
- 提交历史可切换“当前分支”和“所有分支”。
- 图线为 TortoiseGit 风格 SVG 泳道图：彩色泳道竖线、提交圆点、合并弧线；泳道按拓扑序自动分配与压缩。
- 所有分支模式显示分支/远端/标签徽标：本地分支绿色（当前检出分支实心绿）、远端分支棕黄、标签紫色。
- 提交历史显示主题、短哈希、作者和相对时间。
- 点击提交树（或中栏提交历史）的任一节点会锁定高亮该行，自动切到中栏「提交详情」：上方显示提交哈希、主题、作者、父提交与变更统计，中部是完整提交说明，下方是 TortoiseGit 风格变更文件表格（Path / Extension / Status / Lines added / Lines removed）。切换仓库会清空选区。
- 详情页的「查看完整差异」沿用原右键菜单的差异弹窗。
- **双击变更文件表格的某一行**会弹出 TortoiseGitMerge 风格的对照窗口：上方左右两栏分别是父提交和当前提交的整份文件，逐行对齐、改动行用中性底色、真正变化的整词用红/绿高亮；新增或删除的文件只显示单侧。
- 对照窗口下方显示该文件**工作区最新文本**，可直接修改并点「保存最新内容」（或 Ctrl+S）写回磁盘，保留 SHA-256 冲突检测；「放弃修改」恢复原文，未保存时关闭窗口会先提示。
- Stash 与远端信息始终保留在下方。

**实现位置**

- 状态：`contextView`、`contextHistoryScope`、`contextHistory`；点选选区 `selectedCommit`，详情 `commitDetail` / `commitDetailKey` / `commitDetailRequest`
- 接口：`GET /api/repositories/:id/history`（返回 `hash` + `parents`，不再返回 ASCII 图线）、`GET /api/repositories/:id/commit-detail`（提交元信息 + 逐文件状态与增删行数）、`GET /api/repositories/:id/commit-file`（提交前后两个版本的全文）
- 服务端：`getCommitHistory()`、`parseCommitHistory()`、`getCommitDetail()`、`parseCommitDetail()`、`getCommitFileContent()`、`commitFileVersion()`
- 前端：`ensureContextHistory()`、`renderContextHistory()`、
  `buildHistoryGraph()`（泳道分配）、`historyGraphSvg()`（SVG 绘制）、
  `renderHistoryDecorations()`；点选 `selectCommitFromRow()` / `commitContextFromRow()`，详情 `renderCommitDetail()` / `ensureCommitDetail()`；双击文件 `openCommitFileDiff()` / `buildSideBySideRows()` / `renderSideDiffColumn()` / `saveCommitFileFromModal()`
- DOM：`#contextHistorySection`、`#branchContextSection`、
  `#contextCommitHistory`、`[data-context-view]`；`[data-repo-tab="commit"]`、`#commitDetailView`、`#commitDetailBody`、`.context-history-row.selected`、`[data-commit-file-path]`、`.side-diff-panes`、`#commitFileEditorInput`

## 分支标签右键菜单（参考 TortoiseGit）

**用户行为**

- 只有右键提交历史里的分支/标签徽标才会弹出菜单；右键历史行的其它位置保持浏览器默认行为，不再显示提交级菜单（用户主要需要的是操作分支）。
- 菜单首项高亮「切换到 "xxx"」，可快速切到该引用。远端分支会在本地创建同名跟踪分支，`origin/HEAD` 解析为它指向的远端分支，标签进入分离 HEAD；当前检出分支该项禁用。
- 同一菜单还支持：合并到当前分支、在此版本创建分支/标签、检出此提交、推送引用、删除引用、显示此提交的改动、与工作区/上一版本比较、复制引用名与提交哈希、浏览仓库、用 TortoiseGit 打开日志。
- 合并、检出、推送、删除引用等会改写仓库或远端的操作都有确认弹窗，危险项使用红色样式。
- 「删除引用」对未合并的本地分支默认走 `git branch -d`，会被 Git 拒绝（提示 `not fully merged`）；确认框里显式提供「强制删除未合并分支（-D）」勾选，默认关闭。删除失败时确认框保持打开，勾选后可直接重试。
- 菜单较长时可内部滚动，页面滚动 / 点击别处 / Escape / 窗口缩放仍会关闭菜单。

**实现位置**

- 前端：`showContextMenu()`（仓库行与徽标菜单共用渲染与位置钳制）、`openRepoMenu()`、`openRefMenu()`、`historyRowContext()`、`handleContextMenuClick()`、`handleRepoMenuAction()`、`handleHistoryMenuAction()`、`openCreateRefAtModal()`、`createHistoryRefFromModal()`、`openCommitChanges()`、`copyText()`、`hideContextMenu()`；上下文存 `state.menuContext`。
- DOM：历史行 `data-commit-hash`，徽标 `data-ref` / `data-ref-full` / `data-ref-kind`；`#contextMenu` 的 `.context-menu-wide` 变体与 `[data-menu-action]`。
- 删除引用确认框：`#forceDeleteRef`（默认不勾选）；`handleHistoryMenuAction("delete-ref")` 把勾选状态作为 `force` 传给 `deleteRef`，后端按 `force ? "-D" : "-d"` 选择本地分支删除方式。
- 后端：`GET /api/repositories/:id/commit?hash=&compare=`（`getCommitChanges()`）；`src/git-actions.js` 的 `checkoutRef`、`checkoutCommit`、`createBranchAt`、`createTagAt`、`pushRef`、`deleteRef` 及引用/哈希校验。

## Stash

**用户行为**

- 将已跟踪和未跟踪改动保存到 Stash。
- 恢复 `stash@{n}`。

**实现位置**

- `parseStashes()`
- 动作：`stashSave`、`stashPop`
- 前端：`renderStashList()`、`openStashModal()`、`requestStashAction()`

## 远端同步

**用户行为**

- 单仓库抓取、快进拉取、推送。
- 多选仓库后批量抓取、拉取、推送。
- 顶栏「抓取全部」对**所有已添加仓库**执行 `git fetch --all --prune`：4 个一批限流，按钮显示「抓取中 N/M」，抓完刷新状态并汇总成功/失败数；部分仓库失败会单独提示，不影响其它仓库。原「刷新」按钮只并发读本地 `git status`、不碰远端，用户觉得没用，故改成抓取入口。
- **全部由用户主动触发，服务端没有任何定时抓取**。需要最新的 `origin/*` 时自己点抓取 / 拉取；GitDeck 不会在你使用 TortoiseGit / IDE 时后台碰仓库。此前做过定时后台 fetch，因与用户 GUI 操作撞车已整体移除，不再保留开关或「让路」策略。

**实现位置**

- 动作：`fetch`、`pull`、`push`
- 拉取固定使用 `git pull --ff-only`
- 前端：`requestRepoAction()`、`requestBulkAction()`、`executeBulkAction()`

## 错误日志

**用户行为**

- 顶栏「抓取全部」旁的 `Log` 按钮打开日志弹窗，查看**每一个失败仓库**的完整错误（批量 toast 只显示第一条），以及服务运行日志尾部；可刷新、可逐条展开。
- 日志只落在本机，含仓库路径，不记录会话令牌。

**实现位置**

- 后端：`src/action-log.js` 的 `recordApiError()`（API 失败时写 `data/errors.log` 一行 JSON，含时间 / 状态码 / 接口 / 仓库名 / 动作名 / 错误全文；超过 256KB 轮转为 `errors.log.1`）与 `readLogs()`；`logError()` 另在 `data/server.log` 留一条首行摘要。
- `server.js` 的统一 catch 只对 `/api/` 失败记录；`src/routes.js` 的 `action` 分支把仓库名与动作名挂到错误上；新增 `GET /api/logs?limit=`（同样需要会话令牌，最多 300 条）。
- 前端：`openLogPanel()`、`loadLogPanel()`、`renderLogPanel()`，复用 `openModal({ wide: true })`；`logRequest` 计数避免迟到响应回填到已关闭的弹窗。
- **没有任何后台巡检**：只在请求真正失败时写文件，日志写入失败绝不影响接口响应。

## VS Code 打开仓库目录

**用户行为**

- 在仓库工具栏点击 `VSCode`（位于「目录」按钮之前）。
- 用 VS Code 打开当前仓库根目录，直接作为工作区文件夹加载。
- 未安装 VS Code 时明确提示，界面不会把失败渲染成「没有数据」。

**实现位置**

- 动作：`openVSCode`
- 服务端：`src/shell.js` 的 `openVSCode()` / `findVSCodeLauncher()`；优先用常见安装目录下的 `Code.exe`，再查 PATH 中的 `Code.exe`，最后才退回 `code.cmd`（经 `cmd.exe` 并把路径作为字面量参数引用）
- 前端：仓库操作栏的 `data-repo-action="openVSCode"`，复用 `requestRepoAction()` 与统一 toast
- 所有路径都作为独立 argv 传入，不构造 shell 命令字符串；`src/` 改动需要重新运行 `.\start.cmd`

## TortoiseGit 外部界面

**用户行为**

- 在仓库工具栏点击 `TortoiseGit`。
- 使用当前仓库路径打开 TortoiseGit 日志窗口。

**实现位置**

- 动作：`openTortoiseGit`
- 服务端：`openTortoiseGit()` 查找 `TortoiseGitProc.exe`
- 命令：`/command:log /path:<仓库>`
- 前端：仓库操作栏的 `data-repo-action="openTortoiseGit"`

## 桌面壳 A

**用户行为**

- 双击 `start.cmd` 以独立窗口形态启动，无地址栏、无标签页；窗口使用独立 `data/chrome-profile`，不复用日常 Chrome 实例。
- **关闭窗口即结束后端服务**；下次双击 `start.cmd` 重新拉起后端与窗口，加载的一定是最新代码。
- 判定依据是窗口进程的 `exit` 事件，不是心跳超时：浏览器后台冻结、系统睡眠、页面卡顿都不会被误判成"窗口已关闭"，不会自行退出报 `ERR_CONNECTION_REFUSED`。
- `GITDECK_HEARTBEAT=1` 可额外启用心跳自动退出（120 秒无心跳 + 15 秒确认窗口，睡眠/挂起不会误判）；默认不启用。
- 再次启动会接管已运行实例（只开窗口，不重复启动服务）；`start.cmd` 仍会先清理旧后端进程及其 git 子进程。
- 运行日志写入 `data/server.log`（启动、窗口生命周期、未捕获异常），隐藏窗口启动时也能排查。
- 窗口尺寸持久化，下次按上次尺寸打开；Chrome 在已有实例运行时会忽略 `--window-size`，因此页面加载后会读取存档尺寸并 `resizeTo` 恢复，应用预设期间的尺寸变化不上报（防止存档被小窗口覆盖）。

**实现位置**

- `src/desktop.js`：`findBrowser()`、`launchAppWindow()`、`attachAppWindow()`、`createWindowLifecycle()`、`probeInstance()`、可选的 `createHeartbeatWatchdog()` / `startHeartbeatWatchdog()` / `touchHeartbeat()`、`loadWindowSize()`、`saveWindowSize()`
- `server.js`：`GITDECK_DESKTOP=1` 时固定端口、单实例让位；窗口退出时收敛在飞 git 子进程后结束进程（已无定时抓取）；注册文件日志与全局异常兜底
- `src/process.js`：`killActiveChildren()`、`tools/restart-server.ps1` 的 `Stop-GitDescendants()`，避免强杀留下 `.lock`
- `src/logger.js`：把 console 输出同步写入 `data/server.log`，超 256 KB 轮转为 `.1`
- 接口：`GET /api/ping`、`POST /api/heartbeat`、`GET/POST /api/window`
- 前端：`public/index.html` 内联心跳与窗口尺寸上报脚本
- 启动：`start.cmd` 通过 PowerShell `Start-Process -WindowStyle Hidden` 隐藏控制台

## 应用图标与快捷方式

**用户行为**

- 开始菜单和桌面有 GitDeck 快捷方式，带专属分支图标。
- 双击快捷方式静默启动（无控制台闪烁），以独立窗口形态打开。
- 在开始菜单右键 GitDeck → 固定到任务栏（Windows 不允许编程固定，需手动一次）。
- Chrome `--app` 窗口的任务栏图标来自页面 favicon（`public/favicon.png`）。

**实现位置**

- 图标生成：`tools/make-icon.js`（零依赖手写 PNG/ICO 编码，SDF 绘制）→ `assets/gitdeck.ico`（16–256 共 7 档）+ `public/favicon.png`
- 快捷方式安装：`tools/install-shortcut.js`（PowerShell WScript.Shell COM 写 `.lnk`，图标指向 `assets/gitdeck.ico`）
- 静默启动：`tools/gitdeck-launch.vbs` 以隐藏窗口方式运行 `start.cmd`
- favicon 服务：`src/static.js` 的 `serveStatic()` fileMap 提供 `/favicon.png` 与 `/favicon.ico`
- 页面声明：`public/index.html` `<link rel="icon">`
- 重新生成图标：`node tools/make-icon.js`；重装快捷方式：`node tools/install-shortcut.js`

## 可拖拽分栏

**用户行为**

- 拖动分隔条调整仓库侧栏、变更目录树和上下文面板宽度。
- 双击恢复默认宽度。
- 方向键微调。
- 刷新后保留宽度。

**实现位置**

- DOM：`[data-resizer="sidebar"]`、`[data-resizer="filetree"]`、`[data-resizer="context"]`
- JS：`initializeResizers()`、`setResizerWidth()`、`persistResizerWidth()`
- CSS 变量：`--sidebar-width`、`--file-tree-width`、`--context-width`

## 仓库右键菜单

**用户行为**

- 右键仓库或点击仓库右侧的 `...`。
- 打开仓库、抓取、拉取、推送、移动工作区、从 GitDeck 移除。

**实现位置**

- `openRepoMenu()`、`showContextMenu()`、`handleContextMenuClick()`、`handleRepoMenuAction()`
- DOM：`#contextMenu`
- 提交历史分支标签的右键菜单见上文「分支标签右键菜单」。

## 文件状态颜色

| 状态 | 徽标 | 含义 |
| --- | --- | --- |
| `A` 或未跟踪 | 绿色 `A`/`U` | 新增或未跟踪 |
| `D` | 红色 `D` | 删除 |
| `M` | 蓝色 `M` | 修改 |
| `R`/`C` | 蓝色 `R`/`C` | 重命名或复制 |
| `!` | 深红 `!` | 冲突 |
