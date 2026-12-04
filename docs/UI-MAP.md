# UI 与前端状态地图

## 顶层布局

`public/index.html` 包含：

- `header.topbar`（`#cleanMergedButton` 为「清理已合并」，先只读扫描所有仓库并弹窗列出候选，确认后删除已合并到 master 的本地分支；`#refreshAllButton` 为「抓取全部」，点击后对所有仓库 `fetch --all --prune` 并显示进度；紧随其后的 `#logButton` 打开错误日志弹窗）
- `aside.repo-sidebar`
- `main#mainPanel`
- `aside#contextPanel`
- 两个工作区级分隔条
- 模态框、目录选择器和 toast 层

主工作区包含：

- 仓库操作栏；
- 分支、同步和状态条；
- 工作区/提交历史/提交详情标签；
- 变更文件目录树；
- 目录树分隔条；
- Diff/编辑器；
- 提交区；
- 右侧分支搜索、分支列表、Stash 和远端。

## 主要 DOM 位置

| 区域 | 关键 ID / 选择器 |
| --- | --- |
| 工作区切换 | `#workspaceSwitcher`、`#workspaceDropdown`、`#workspaceDropdownList`、行 `.workspace-dropdown-row`、行内重命名按钮 `[data-workspace-inline-rename]`、输入框 `[data-workspace-name-input]`、确认按钮 `[data-workspace-rename-confirm]` |
| 顶栏清理已合并分支 | `#cleanMergedButton`、`.cleanup-preview`、`.cleanup-preview-repo`、危险确认框 `[data-modal-action="confirm"]` |
| 添加仓库 | `[data-action="add-repository"]` |
| 仓库搜索 | `#repoSearch` |
| 仓库列表 | `#repoList`、行 `[data-open-repo]` |
| 仓库拖拽排序 | `[data-reorder-repo]`、`.repo-drag-handle` |
| VSCode | `[data-repo-action="openVSCode"]` |
| TortoiseGit | `[data-repo-action="openTortoiseGit"]` |
| 仓库批量操作 | `[data-bulk-action]`、`[data-bulk-remove]` |
| 文件筛选 | `[data-file-filter]` |
| 变更目录树 | `#fileGroups`、行 `[data-preview-file]`、勾选框 `[data-file-select]`、范围高亮 `.tree-file-row.range-selected` |
| 文件视图切换 | `#fileViewToggle`、`#fileTreeTitle` |
| 文件批量操作 | `[data-file-select-all]`、`[data-batch-stage]`、`[data-batch-discard]` |
| Diff/编辑器 | `#filePreview`、`#codeEditor`、`pre.diff-view`、`.diff-line`、`.diff-marker`、`mark.diff-inline-del` / `mark.diff-inline-add` |
| 预览模式 | `[data-preview-mode="diff|edit"]` |
| 提交区 | `#commitMessage`、`#amendCheckbox`、`[data-action="commit"]` |
| 分支搜索 | `#branchSearch` |
| 分支列表 | `#branchList`、行 `[data-branch-row]`、复选框 `[data-branch-select]` |
| 右侧视图切换 | `[data-context-view]` |
| 右侧提交历史 | `#contextHistorySection`、`#contextCommitHistory`、`.context-history-row[data-commit-hash]`、锁定行 `.context-history-row.selected` |
| 中栏提交历史 | `[data-repo-tab="history"]`、`#historyView`、`#commitTimeline`、`.commit-row[data-commit-hash].selected` |
| 中栏提交详情 | `[data-repo-tab="commit"]`、`#commitDetailView`、`#commitDetailHash`、`#commitDetailMeta`、`#commitDetailBody`、`.commit-file-table`、行 `[data-commit-file-path]`、`[data-action="commit-detail-patch"]` |
| 提交文件并排对照弹窗 | `.side-diff-panes` / `.side-diff-pane` / `.side-diff-scroll` / `.side-diff-row`（`-equal/-modified/-added/-removed`）、`mark.diff-inline-del/add`、`.commit-file-editor`、`#commitFileEditorInput`、`[data-modal-action="commit-file-save\|commit-file-revert"]` |
| 历史分支徽标 | `.context-history-decoration[data-ref][data-ref-full][data-ref-kind]` |
| 历史范围切换 | `[data-history-scope="current|all"]` |
| 分支删除弹窗 | `[data-modal-action="delete-branches"]`、`#forceDeleteBranches` |
| 引用删除确认框 | `data-modal-action="confirm"`、`#forceDeleteRef`（默认不勾选；勾选后 `deleteRef` 带 `force: true`，失败时弹窗保持打开可直接重试） |
| 分栏拖动 | `[data-resizer="sidebar|filetree|context"]` |
| 主弹窗 | `#modalBackdrop`、`#modalPanel` |
| 错误日志弹窗 | `#logButton`、`#modalPanel.modal-wide`、`.log-entry`（`details`/`summary` 展开错误全文）、`pre.log-detail`、`pre.log-server`、`[data-modal-action="log-refresh"]`；走 `GET /api/logs`，关闭弹窗会让在途请求失效 |
| 目录选择器 | `#directoryPickerBackdrop`、`.directory-selection-bar`、`input[data-directory-check]`、`#directoryPrimaryButton` |
| 目录选择器常用目录 | `#directoryFavoriteAdd`（`data-directory-action="favorite-add"`）、`#directoryFavoriteList`、`.directory-favorite` / `.directory-favorite-open`（`data-directory-action="open"`）/ `.directory-favorite-remove`（`data-directory-action="favorite-remove"`）、`.directory-favorites-empty`（含 `.is-error` 旧后端提示） |
| 常用目录移除确认层 | `#directoryConfirmBackdrop`（`role="alertdialog"`）、`#directoryConfirmMessage`（含 `code` 完整路径）、`.directory-confirm-note`、`[data-directory-action="favorite-remove-cancel\|favorite-remove-confirm"]` |
| 扫描结果选择条 | `.scan-selection-bar`、`#scanSelectionSummary`、`[data-modal-action="scan-select-all\|scan-invert-selection"]`、`input[name="scan-repository"]` |
| 右键菜单 | `#contextMenu`、`.context-menu-wide`、`button[data-menu-action]`、`.context-menu button.primary`、`button[disabled]` |
| .sln 解决方案模式 | `#solutionFilterToggle`、`#solutionToolbar`、`#solutionSearchInput`、`[data-solution-rescan]`、`[data-solution-select]`、`[data-solution-key]`、`[data-solution-clear-filters]`、`.solution-row` |
| 提交差异弹窗 | `#modalPanel.modal-wide`、`pre.commit-patch` |
| 历史引用表单 | `#historyRefName`、`#historySwitchToRef`、`#historyTagMessage`、`[data-modal-action="create-history-ref"]` |
| 提示 | `#toastRegion`、`.toast.has-detail`（多行错误详情：保留换行、可滚动、停留 20 秒；`.toast-region:has(.toast.has-detail)` 加宽到 560px） |

目录选择器列表滚动期间保持轻量：`hideContextMenu()` 在菜单已隐藏时不再写 `hidden` 属性，`window` 的滚动监听使用 `passive`；已移除自动刷新定时器，滚动期间不会有后台整页 `render()`；样式上 `.directory-list` 使用 `contain: layout paint` 与 `overscroll-behavior: contain`，`.directory-backdrop` 不使用全屏 `backdrop-filter`。

目录选择器地址栏右侧是「添加为常用目录」：把 `state.directoryCurrentPath` 发给 `POST /api/directories/favorites`，成功后 `applyDirectoryFavorites()` **只重写 `#directoryFavoriteList`** 并同步按钮态，不重建目录列表 DOM（多选勾选、滚动位置都不受影响）。当前目录已在列表中时按钮显示「已在常用目录」并禁用；每个条目的 × 走 `DELETE`。没有常用目录时显示空态引导；`listing.favorites` 缺失说明后端仍是旧版本，会显示「请重新运行 start.cmd」并禁用添加，绝不伪装成「还没有常用目录」。增删请求用 `state.directoryRequest` 防止迟到响应回填到已切换/关闭的选择器，用 `directoryFavoriteBusy` 防连点；不注册任何后台刷新。

移除常用目录**必须二次确认**：点 `.directory-favorite-remove` 只调 `requestRemoveDirectoryFavorite()` 打开 `#directoryConfirmBackdrop`，把目标名称与完整路径写进 `#directoryConfirmMessage`，不发任何请求；`state.directoryFavoriteRemovePath` 暂存路径，只有点「确认移除」才调 `removeDirectoryFavorite(pendingPath)` 发 `DELETE`。「取消」、点确认层外侧暗区、按 Esc 都只 `closeDirectoryFavoriteConfirm()`，目录选择器保持打开；`closeDirectoryPicker()` 会顺带清理确认层。确认层是 `#directoryPickerBackdrop` 内独立的一层（`.directory-confirm-backdrop`，`position: absolute` 覆盖整个选择器），**不复用 `#modalBackdrop`**：目录选择器常从「添加仓库」弹窗叠上来，覆盖全局弹窗会冲掉底下的 `#addRepositoryPath` 表单。默认焦点落在「取消」，连按 Enter 也不会误删；确认层已打开、目标不存在或 `favorites` 缺失时不重复弹出。

「添加仓库」场景（`openDirectoryPicker(..., { multiple: true })`）启用多选：目录行结构是 `.directory-row` 容器 + 独立复选框 `label.directory-check` + `.directory-row-open` 进入按钮（按钮内不能嵌套交互元素）。只有 `isRepository` 的行可勾选；选择集 `state.directorySelected` 是 `Set`，翻页/进入子目录不清空，`renderDirectoryPicker()` 回填 `checked`，勾选与计数更新走 `updateDirectorySelectionUI()` 的增量写入，不重建 `.directory-list`。`data-directory-action` 新增 `select-all` / `select-current` / `clear-selection` / `add-selected`；扫描目录场景不带 `multiple`，仍是单选并回填路径输入框。

扫描结果弹窗在「自动跳过…」说明下方新增 `.scan-selection-bar`：左侧「全选 / 反选」按钮走 `data-modal-action`（`scan-select-all` / `scan-invert-selection`）接入 `handleModalAction()`，右侧 `#scanSelectionSummary` 把已选仓库名用顿号拼接为 `已选 N/M 个：A、B、C`，完整 `名称 — 路径` 清单放在 `title`，过长时单行省略。结果复选框带 `data-scan-name`。勾选变化由 `elements.modalBody` 的 `change` 委托触发 `updateScanSelectionUI()`，只增量改写清单文本、按钮禁用态与底部「添加 N 个仓库」文案，不重建 `.scan-results`；打开弹窗与扫描完成时各初始化一次。已全选时「全选」禁用，0 选中时底部添加按钮禁用。

## 前端状态分组

`public/app.js` 顶部的 `state` 对象包含：

### 工作区和仓库状态

- `repositories`、`workspaces`、`activeWorkspaceId`
- `workspaceEditingId`（正在行内重命名的工作区）、`workspaceRenameBusy`（保存请求进行中）
- `summaries`、`errors`、`busyRepositories`
- `selectedId`、`detail`、`detailLoading`、`refreshing`
- 拖拽排序：`draggingRepoId`、`dragOverRepoId`、`dragOverPosition`

### 文件和预览状态

- `selectedFile`、`selectedFiles`、`fileFilter`
- `fileRangeAnchor`、`fileRangeSelection`：Shift 框选的起点与临时选区（与「提交勾选」相互独立）
- `fileTreeMode`：`tree` 或 `flat`
- `previewMode`、`previewKey`、`previewRequest`、`previewLoading`
- `collapsedFolders`
- `editor.content`、`editor.originalContent`、`editor.hash`、
  `editor.lineEnding`、`editor.dirty`

### 分支状态

- `branchSelection`
- `branchSearch`
- `pendingBranchDeletion`
- `contextView`：默认 `history`，可切换为 `branches`
- `contextHistoryScope`：默认 `all`，可切换为 `current`
- `contextHistory`、`contextHistoryLoading`、`contextHistoryKey`
- `selectedCommit`：`{ repoId, hash, shortHash, subject, author, date }`，提交树点选后锁定的选区；切仓库清空
- `commitDetail`、`commitDetailLoading`、`commitDetailKey`、`commitDetailRequest`：中栏详情数据与请求竞态控制
- `commitFileModal`：`{ repoId, hash, path, status, before, after, content, originalContent, latestHash, lineEnding, dirty, loading, error, latestError }`；`commitFileRequest` 失效在途请求，`commitFileOpenedAt` 给双击双通道去重

### 弹窗和工具状态

- `modalType`、`modalAction`
- `scanResults`、`scanRoot`
- 目录选择器字段；`directoryFavoriteBusy` 只在用户点击添加/移除期间为 `true`，`directoryFavoriteRemovePath` 只在移除确认层打开期间非空
- `menuRepositoryId`
- `menuContext`：`{ type: "repo" | "ref", ... }`，决定右键菜单动作分发
- `historyRefDraft`、`commitPatchRequest`
- `drafts`
- `version`

## 渲染流程

```text
init()
  → api(/api/bootstrap)
  → resolveInitialWorkspaceId()
  → render()
  → refreshAllSummaries()
  → selectRepository()

render()
  → renderGlobalSummary()
  → renderRepoList()
  → renderMain()
  → renderContextPanel()
```

`renderRepositoryView()` 会渲染：

- 状态条；
- 分支选择；
- 工作区或提交历史；
- 文件目录树和预览；
- 分支、Stash、远端；
- 提交区。

## 事件分发

`handleDocumentClick()` 主要根据 `data-*` 属性分发：

- `data-action`
- `data-modal-action`
- `data-workspace-switch`、`data-workspace-inline-rename`、
  `data-workspace-rename-confirm`、`data-workspace-rename`、
  `data-workspace-delete`、`data-workspace-move`
- `data-repo-action`
- `data-repo-menu`
- `data-file-filter`
- `data-file-select`、`data-file-select-all`
- `data-preview-file`、`data-preview-mode`、`data-preview-action`
- `data-batch-stage`、`data-batch-discard`
- `data-branch-select`、`data-branch-select-all`、
  `data-branch-batch-delete`
- `data-directory-action`
- `data-menu-action`（`#contextMenu` 内的点击委托 `handleContextMenuClick()`）
- `data-modal-action="create-history-ref"`（在指定提交创建分支/标签）
- `.sln` 模式：开启按钮走 `data-action="toggle-solution-filter"`；列表用 `data-solution-select` / `data-solution-key` 单选与双击打开（携带当前仓库 id）；搜索框 `input` 事件与重新扫描按钮走 `data-solution-*` 委托；只扫描当前选中仓库，结果存 `state.solutionCatalog` / `solutionCache`，切换仓库不关闭模式但会重建当前仓库列表；后端 `listSolutions()` 只读仓库根目录第一层，不递归子目录，列表头与空态都会标明范围。
- `.sln` 双击约定：单击 `[data-solution-select]` 只走 `selectSolutionItem()`（增量切 `.selected` + 重建右侧 `renderSolutionPreview()`），**绝不重建列表 DOM**；否则浏览器不会派发 `dblclick`，表现为双击没反应。打开由 `requestOpenSolution()` 统一处理，`dblclick` 与第二次 `click(detail>=2)` 都会进入，靠 800ms 去重只发一次 `openVisualStudio` 动作请求。

右键事件由 `document` 上的 `contextmenu` 监听统一处理：命中 `[data-open-repo]` 打开仓库菜单；只有命中 `.context-history-decoration` 且能找到所属 `.context-history-row` 时才 `preventDefault()` 并打开引用菜单。历史行其它位置不拦截，保留浏览器默认菜单。新增按钮优先接入该事件体系，除非它需要独立持久状态或特殊键盘行为。

## Diff/编辑流程

- 自动选择第一个变更文件作为预览。
- `getPreviewKey()` 标识仓库、文件、暂存来源和预览模式。
- 通过 `previewRequest` 丢弃过期的异步响应。
- 编辑器有未保存内容时，切换文件或模式会要求确认。
- 保存后仍停留在编辑模式，同时更新哈希、原内容和状态。
- Diff 统一视图里，配对的删除/新增行按 word-wise 词级 LCS 标出行内变化的整词（`mark.diff-inline-del` / `mark.diff-inline-add`），该行背景切换成中性的 `.diff-line.added.inline` / `.removed.inline`；上下文行不标亮，整行重写或超大变更块退回行级着色。主预览区与 diff 弹窗共用 `renderDiff()`。

## 文件视图切换

- `fileTreeMode = "tree"`：按目录层级递归渲染。
- `fileTreeMode = "flat"`：按完整路径排序后平铺显示。
- `fileSortMode = "path"`（默认）：只按完整路径排序，与历史行为一致。
- `fileSortMode = "status"`：按状态归并，权重见 `FILE_STATUS_SORT_RANK`（冲突 → 新增/未跟踪 → 修改 → 重命名 → 复制 → 删除 → 未知），同状态内仍按路径。目录树视图下只在同一目录内生效，文件夹始终按名称排。
- `fileSortDirection = "asc"`（默认）/ `"desc"`：两种排序方式都支持，方向对两种方式共用一份设置。倒序由 `compareFileEntries()` 对正序比较结果取反实现——状态组顺序翻转，组内路径也从后往前（不是简单把数组倒过来，稳定性一致）。
- 两个视图、两种排序、两个方向共用 `compareFileEntries()`：`collectChangedEntries()`（列表顺序、默认选中项、`全选当前` 的作用顺序）、`renderFlatFileList()`、`renderTreeNode()` 都走它，避免三处顺序不一致。
- 排序控件在 `#fileFilterBar` 右侧（`[data-file-sort]` 只有「路径 / 状态」两个按钮，`.file-sort-group` 胶囊底）：点未选中的那个＝切换排序方式，再点一次已选中的那个＝就地翻转正序 / 倒序，没有独立的方向按钮。箭头直接标在当前按钮上（`.file-sort-arrow`：`↑` 正序 / `↓` 倒序），未选中的按钮保留同宽透明占位，避免切换时挤动布局。切换时把 `state.fileSortMode` / `state.fileSortDirection` 落 `localStorage` 的 `gitdeck.fileSortMode` / `gitdeck.fileSortDirection` 并重绘，同时 `resetFileRange()`（可见顺序变了，旧框选失效）。按钮的 `title` / `aria-label` 由 `fileSortHint()` 同步成「当前正序/倒序，再点一次…」。左栏窄于约 300px 时整组控件自动换到筛选行下方右对齐。
- 两种视图共用筛选、勾选、预览和批量操作。
- 当前视图保存在 `localStorage` 的 `gitdeck.fileTreeMode`。
- Shift 框选：普通点击文件行设起点，Shift 点击另一行按**可见顺序**高亮整段（不切预览、不打断编辑器），再点范围内任一勾选框把整段写入 `selectedFiles`；Shift + 点勾选框可一步完成。范围里折叠隐藏的文件不参与。点范围外、切筛选/视图/仓库、折叠目录或按 Esc 结束框选。

## 选中文件提交流程

1. 勾选文件只更新 `selectedFiles` 并增量改写复选框，不重绘整棵树；范围框选时一次写整段。
2. `updateComposerState()` 把按钮文字改成 `提交 N 个选中文件`。
3. 点击提交调用 `commitSelected`。
4. 服务端只暂存选中路径并执行 `git commit --only`。
5. 成功后 UI 清空文件选择。

## 工作区下拉菜单

- 使用自定义菜单，不是原生 `<select>`。
- 点击 `#workspaceSwitcher` 展开或收起。
- 点击 `#workspacePicker` 外部自动关闭。
- `data-workspace-switch` 项切换工作区并保存到本地存储。
- 每行左侧有拖拽手柄 `.workspace-drag-handle`，整行 `draggable="true"`（行内切换按钮也标了 `draggable`，否则按住名称起拖在部分浏览器不生效），拖拽排序复用与仓库列表相同的「上半插入前 / 下半插入后」判定；顺序重排的是 `state.workspaces`，落盘走 `POST /api/workspaces/reorder`，失败整体回滚并提示。拖拽后 300ms 内的点击被抑制，避免松手误切工作区；行内重命名进行中禁止拖拽，避免重绘把输入框挤掉。
- 每行右侧有独立铅笔按钮 `[data-workspace-inline-rename]`（与「切换」按钮同级，不嵌套 button），点击后该行切换成输入框：Enter、点确认按钮或失焦即保存，Esc 取消；保存走 `PATCH /api/workspaces/:id`，成功后立即更新切换器名称与下拉列表，失败保留原名并弹错误提示。重名、空名、保存中重复触发都不会发多余请求。
- 菜单底部有“新建工作区”和“管理工作区”；「管理工作区」弹窗里的铅笔仍打开原来的重命名表单，两条入口共用同一后端接口。
- 工作区下方有全宽“添加仓库到当前工作区”按钮。

## 仓库拖拽排序

- 仓库行使用原生 HTML5 Drag and Drop。
- 拖到目标行上半部分插入到前面，下半部分插入到后面。
- 拖拽结束后立即把新顺序写入当前工作区的 `orders[workspaceId]` 并乐观重绘，再调用排序接口。v4 顶层 `repositories` 数组顺序不承载显示语义，只重排数组会导致拖拽后必须 F5 才生效。
- 保存失败时按拖拽前保存的 `orders` 精确回滚并提示。
- 拖拽后的短时间点击会被抑制，避免误打开仓库。

## 右侧视图切换

- 顶部双按钮：提交历史、分支。
- 默认 `contextView = "history"`。
- 切换仅影响右侧显示，不改变主工作区标签。
- 每次选择仓库时重置为提交历史。
- 历史范围默认 `all`，也可只看 `current`。
- 提交历史最多请求 100 条。
- 后端用 `git log --topo-order` 返回结构化行（`hash` / `parents` / `%D` 装饰），不再返回 ASCII 图线。
- 前端 `buildHistoryGraph()` 按拓扑序分配泳道、`historyGraphSvg()` 绘制多色 SVG 轨道；`renderHistoryDecorations()` 解析 `%D` 并写入 `data-ref*`。

## 提交树点选与提交详情

- 右侧提交树行和中栏提交历史行都带 `data-commit-hash`，左键点击任意位置调用 `selectCommitFromRow()`：写入 `state.selectedCommit`、切换 `[data-repo-tab="commit"]`，并立即重绘提交树显示锁定高亮（`.selected` + `aria-selected="true"`）。
- 中栏「提交详情」用 `ensureCommitDetail()` 调 `GET /api/repositories/:id/commit-detail?hash=`，同一提交只请求一次；切换提交或仓库会让在途响应失效。
- 详情区参考 TortoiseGit：顶部提交哈希/主题/作者/父提交/变更统计，中部完整提交说明，下方 `Path / Extension / Status / Lines added / Lines removed` 表格；二进制文件行数显示 `—`。
- 点击「查看完整差异」仍走原有 `GET commit` 与 `pre.commit-patch` 弹窗，不重复实现补丁渲染。
- 接口 404 等失败显示「提交详情读取失败 + 重启指引」，不会渲染成「没有变更文件」。
- **双击变更文件表格的任一行**打开 TortoiseGitMerge 风格弹窗：上半左右并排显示父提交 / 当前提交的整份文件，整行 LCS 对齐后按词级相似度配对修改行（`buildSideBySideRows()` + `inlineDiffSegments()`），保留了 TortoiseGitMerge 的中性 modified 底色与增删整词高亮；新增/删除文件只显示单侧。
- 弹窗底部显示**工作区最新文本**并可编辑；「保存最新内容」与 Ctrl+S 都走 `POST /file` + 磁盘 SHA-256 `expectedHash`，冲突明确报错；「放弃修改」恢复原文。未保存时关闭弹窗（Esc / 关闭按钮 / 点遮罩）只提示，不静默丢弃。
- 双击入口同时挂 `dblclick` 与 click 的 `event.detail >= 2` 兜底，单击不重建表格 DOM，800ms 去重避免弹窗打开两次。超 1200 行的文件只并排显示前 1200 行，底部编辑器仍是全文。

## 提交历史分支标签右键菜单

- 只有分支/标签徽标右键 → `openRefMenu()`；首项 `switch-ref` 高亮，调用 `performRepoAction(..., "checkoutRef", { ref })`。右键历史行其它位置不弹自定义菜单。
- 差异类动作走 `GET /api/repositories/:id/commit?hash=&compare=`，在 `.modal-wide` 里用 `pre.commit-patch` 展示。
- `showContextMenu()` 用实测 `offsetWidth` / `offsetHeight` 钳制位置；宽菜单 `max-height` 限制后可内部滚动。
- 页面滚动、窗口缩放、Escape、点击菜单外都会经 `hideContextMenu()` 关闭；菜单自身的滚动事件因 `elements.contextMenu.contains(event.target)` 守卫不会误关。
- 改写仓库/远端的动作统一经 `showConfirm()`。

## 顶栏「清理已合并」

- 点击 `#cleanMergedButton` 先对所有仓库发 `previewMergedCleanup`（只读），每批 4 个并显示「扫描中 N/M」；不发后台轮询。
- 汇总后在危险确认框（`showConfirm({ extraWide: true })` → `.modal-extra-wide`，宽 1120px）列出当前 Git 身份（按仓库去重，显示适用的仓库范围）、身份判断说明，以及每个仓库的候选分支。候选用「勾选 + 四列」固定栅格逐行对照：勾选 / 分支 / 创建者·时间 / 合并判定 / 远端处理；`.cleanup-legend` 是跟着滚动的列标题，`.cleanup-row` 的五个 `.cleanup-cell` 共用同一套 `grid-template-columns`，所以跨仓库同类信息始终落在同一竖线。创建者时间由后端 `creatorLabel` 转为北京时间（`YYYY-MM-DD HH:mm:ss 北京时间`），不展示 Unix 时间戳；「合并判定」列用 `.cleanup-tag-merge`（普通合并 / git branch -d）或 `.cleanup-tag-force`（等价合并 / 补丁已在 master · -D）标出，「远端处理」列用 `.cleanup-tag-remote`（同时删远端 + `origin/<branch>`）或 `.cleanup-tag-local`（仅删本地 + 具体原因：upstream 指向 master / 远端无 origin/xxx / 创建者与当前身份不一致 / 远端未合并到 master）。窗口窄于 860px 时 `.cleanup-legend` 隐藏、`.cleanup-row` 退回逐格堆叠。身份块 `.cleanup-identity` 放在候选列表滚动容器之外并 `position: sticky` 固定，滚动仓库列表时不会被带走。无候选时 toast 说明原因（没有 master / 扫描失败）。
- 每行 `.cleanup-check` 默认选中，列标题里的 `.cleanup-check-all` 全选 / 全不选（部分选中时 `indeterminate`）；勾选变化走 `#modalBody` 的 `change` 委托 → `updateCleanupSelectionUI()`，只改确认按钮文案（`确认清理 2 / 20 个分支`）、弹窗标题与全选框状态，不重排列表。一个都不勾时确认按钮 `disabled` 并显示「没有勾选分支」。
- 身份判断说明与后端一致：优先不区分大小写比较 `%(creator)` 邮箱与 `user.email`，仓库未配 `user.email` 时才比较创建者姓名与 `user.name`；不匹配或识别不出创建者只删本地。
- 只有点确认才调 `executeBulkAction("cleanMergedBranches", selection.ids)`，仍按 4 个一批限流；`collectCleanupSelection()` 从 DOM 读勾选结果按仓库分组，经 `payload(id)` 只提交该仓库被勾选的分支名；toast 汇总删除的本地/远端数量与 warnings。
- 服务端执行时重新扫描，前端回传的分支名只当「排除名单」与扫描结果取交集，绝不作为删除依据。

## 分支整行选择

- 非当前分支行带 `data-branch-row`。
- 点击行调用 `toggleBranchSelection()`。
- 勾选框、行背景和计数同步更新。
- 行内“切换 / 合并 / 删除”按钮先处理自身动作，不触发行选择。

## 可拖拽面板

`initializeResizers()` 绑定指针和键盘行为。

| 分隔条 | 默认宽度 |
| --- | --- |
| 仓库侧栏 | 桌面 268 px；1280 以下 242 px |
| 文件目录树 | 桌面 250 px；1280 以下 220 px |
| 上下文面板 | 桌面 330 px；1280 以下 298 px |

行为：

- 拖动更新 CSS 变量；
- 松开后保存宽度；
- 双击清除覆盖值；
- 方向键每次移动 16 px；
- 窄屏自动隐藏。

## 响应式规则

- 大于 1080 px：三列工作台。
- 820–1080 px：上下文面板移到主区域下方，上下文分隔条隐藏。
- 820 px 及以下：单列堆叠，所有分隔条隐藏。
- 长 Diff 行保持横向滚动。

## 交互安全

- 按 Escape 关闭弹窗；工作区行内重命名时 Escape 只取消本次编辑、保留下拉；移除常用目录的确认层优先于目录选择器，先收确认层而不是关掉整个选择器。
- 主弹窗关闭时同时关闭嵌套目录选择器。
- 编辑器有未保存内容时阻止或确认切换。
- 破坏性操作使用危险样式和明确确认文案；移除常用目录必须确认后才发 `DELETE`，取消 / Esc / 点外侧均不删除。
- Toast 只显示短消息，详细 Git 输出以接口结果为准。

## 状态颜色

- `added`：绿色
- `deleted`：红色
- `modified`：蓝色
- `conflict`：深红
- `renamed`/`copied`：沿用蓝色

这些颜色用于目录树和预览工具栏中的文件状态徽标。
