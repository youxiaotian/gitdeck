# 本地 HTTP API

## 路径基准

本文所有路径相对当前 Git 仓库根目录 `<repo>`，完整约定见根 `AGENTS.md`。JSON 示例中的 `<repo>/...` 是占位写法，真实请求时展开为本机绝对路径；**开发、测试、目录浏览验证一律在 `<repo>` 内完成**，临时目录固定为 `<repo>/.workbuddy/scratch/`。

## 通用约定

- 基础地址：`http://127.0.0.1:<端口>`。
- 默认端口：`4321`。
- 所有 `/api/*` 请求必须携带 `X-GitDeck-Token`。
- 修改数据的请求需要 `Content-Type: application/json`。
- 错误返回 HTTP 状态码和 `{ "error": "提示信息" }`。
- 服务端不提供任意 shell 或任意 Git 参数接口。

令牌通过以下 meta 标签注入页面：

```html
<meta name="gitdeck-token" content="...">
```

## 初始化

### `GET /api/ping`

公开接口，不需要 `X-GitDeck-Token`。用于桌面模式下的单实例探测。

```json
{ "ok": true, "app": "gitdeck" }
```

### `GET /api/bootstrap`

返回工作区、仓库、平台和版本。

```json
{
  "workspaces": [
    {
      "id": "workspace-default",
      "name": "默认工作区",
      "createdAt": "2026-10-27T02:26:30.454Z"
    }
  ],
  "repositories": [
    {
      "id": "368a329adeae",
      "name": "AgisoCodes",
      "path": "<repo>/.workbuddy/scratch/demo-repository",
      "workspaceIds": ["workspace-default", "ws_1234567890ab"],
      "addedAt": "2026-10-26T07:51:09.563Z",
      "orders": { "workspace-default": 0, "ws_1234567890ab": 2 }
    }
  ],
  "platform": "win32",
  "version": "1.0.0"
}
```

## 桌面壳

### `POST /api/heartbeat`

前端在页面加载、窗口恢复可见、获得焦点、网络恢复时上报一次心跳（已移除每 5 秒的定时上报；服务退出不再依赖心跳）。任何通过令牌校验的 API 请求也会刷新心跳。

桌面模式**关闭窗口即结束后端**，依据是 `--app` 窗口进程（独立 `data/chrome-profile`）的 `exit` 事件，心跳中断不会导致进程退出（浏览器后台冻结、系统睡眠都可能让心跳长时间停止）。只有显式设置 `GITDECK_HEARTBEAT=1` 才额外启用心跳自动退出：连续 120 秒无心跳后进入 15 秒确认窗口，窗口内仍无心跳才退出；系统睡眠/进程挂起造成的时钟跳变会重置计时，不参与超时判定。可用 `GITDECK_HEARTBEAT_TIMEOUT_MS` / `_GRACE_MS` 调整（毫秒）。服务不注册任何定时抓取 / 状态刷新任务，仓库操作全部由用户主动触发。

### `GET /api/window`

返回上次记住的窗口尺寸 `{ width, height }`。

### `POST /api/window`

```json
{ "width": 1280, "height": 720 }
```

持久化到 `data/window.json`，下次以 `--app` 模式启动时读取。宽高被限制在 `640..4096` / `480..2160`。

## 工作区接口

### `POST /api/workspaces`

创建名称唯一的工作区。

```json
{ "name": "多平台" }
```

返回：`201 { "workspace": { ... } }`。

### `PATCH /api/workspaces/:id`

重命名工作区。工作区下拉的行内改名和「管理工作区」弹窗的表单都走这个接口；名称为空或与现有工作区重名时返回 400 / 409，数据不变。

```json
{ "name": "后端服务" }
```

返回：`200 { "workspace": { ... } }`。

### `POST /api/workspaces/reorder`

保存工作区在下拉列表里的顺序（拖拽排序）。

```json
{
  "ids": ["ws_cardbag", "workspace-default", "ws_multi"]
}
```

`ids` 必须完整覆盖当前所有工作区且不能重复，否则返回 400 且不改动已保存顺序。顺序直接落在 `data/repositories.json` 的 `workspaces` 数组上，不影响任何仓库的归属或 `orders`。

返回：`200 { "workspaces": [ ... ] }`，按新顺序排列。

### `DELETE /api/workspaces/:id`

删除工作区，并摘除所有仓库对该工作区的归属；失去全部归属的仓库移动到第一个剩余工作区。最后一个工作区不能删除。

```json
{
  "removed": true,
  "workspaceId": "workspace-default",
  "movedRepositoryCount": 4,
  "updated": [
    { "id": "368a329adeae", "workspaceIds": ["workspace-default"], "orders": { "workspace-default": 0 } }
  ]
}
```

`workspaceId` 是失去全部归属时迁入的兜底工作区；`movedRepositoryCount` 是迁入兜底工作区的仓库数；`updated` 是所有被摘除归属的仓库的最新 `workspaceIds` 与 `orders`，前端据此同步，避免本地重算漏掉兜底排序值。

## 仓库接口

### `POST /api/repositories`

添加仓库；若路径已存在，则把该仓库加入指定工作区（多归属，保留原有归属）。

```json
{
  "path": "<repo>/.workbuddy/scratch/demo-repository",
  "workspaceId": "ws_1234567890ab"
}
```

返回：`201 { "repository": { ... } }`。

### `POST /api/repositories/remove`

从一个工作区批量摘除仓库归属；失去全部归属的条目从 GitDeck 列表删除，不操作物理目录。

```json
{
  "workspaceId": "ws_1234567890ab",
  "ids": ["368a329adeae", "455499f4ab0c"]
}
```

返回：

```json
{
  "removedIds": ["368a329adeae"],
  "updated": [
    { "id": "455499f4ab0c", "workspaceIds": ["workspace-default"], "orders": { "workspace-default": 0 } }
  ]
}
```

`removedIds` 是失去全部归属、已从列表删除的仓库；`updated` 是仍属于其他工作区、仅摘除了归属的仓库。

### `POST /api/repositories/reorder`

保存一个工作区的仓库顺序。

```json
{
  "workspaceId": "ws_1234567890ab",
  "ids": ["order-first", "order-second"]
}
```

`ids` 必须完整覆盖该工作区当前所有仓库且不能重复。

### `POST /api/repositories/:id/workspace`

把单个仓库加入指定工作区（多归属，保留原有归属，幂等）。

```json
{ "workspaceId": "workspace-default" }
```

### `DELETE /api/repositories/:id`

从 GitDeck 元数据中移除单个仓库，不删除磁盘目录。

## 扫描和目录浏览器

### `POST /api/discover`

扫描目录中的 Git 仓库。

```json
{ "root": "<repo>/.workbuddy/scratch", "depth": 3 }
```

深度会限制在 `1..6`。

### `POST /api/directories/list`

为内置目录选择器返回目录信息。

```json
{ "path": "<repo>/.workbuddy/scratch" }
```

响应包含 `currentPath`、`parentPath`、`directories`、`roots`、`favorites` 和 `isRepository`。`favorites` 是目录选择器的常用目录（`{ label, path, exists }`），完全由用户添加，没有内置的「用户目录 / GitDeck 项目」快捷项；`exists: false` 表示目录暂时不可访问，仍会展示以便移除。

### `POST /api/directories/favorites`

把当前浏览的目录加入常用目录。

```json
{ "path": "<repo>/.workbuddy/scratch" }
```

路径用 `path.resolve()` 规范化，必须是已存在且可访问的目录；大小写与尾部分隔符不同的同一路径视为重复，重复添加幂等。最多 30 个，超出返回 400。响应 `{ "favorites": [...] }`。

### `DELETE /api/directories/favorites`

从常用目录移除，请求体同样是 `{ "path": "..." }`。移除不要求目录仍存在，以便清理失效项；响应 `{ "favorites": [...] }`。

两个接口与其它 API 一样需要 `X-GitDeck-Token`，未带令牌返回 403。

## 仓库状态和详情

### `GET /api/repositories/:id/status`

返回左侧仓库列表使用的轻量摘要。

### `GET /api/repositories/:id/detail`

返回仓库元数据、状态、最近 50 条提交、本地分支、Stash、远端、远程分支匹配和目标信息。

### `GET /api/repositories/:id/history?scope=all&limit=100`

返回结构化提交行（`git log --topo-order` + `%D` 装饰），图线由前端按 `hash` / `parents` 画成 SVG 泳道，接口不再返回 ASCII 图线。

- `scope=all`：包含所有本地和远程跟踪分支，对应 `git log --all`。
- `scope=current`：只包含当前分支。
- `limit` 限制在 `20..200`。

```json
{
  "scope": "all",
  "branch": "main",
  "rows": [
    {
      "hash": "50992969c2f1d6a3b0e7c8d9f0a1b2c3d4e5f6a7b",
      "parents": ["84d0f1e9a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d"],
      "shortHash": "5099296",
      "author": "youxiaojun",
      "date": "2026-11-02T17:23:10+08:00",
      "decorations": "HEAD -> main, origin/main, tag: v1.0",
      "subject": "提交主题"
    }
  ]
}
```

### `GET /api/repositories/:id/commit?hash=<哈希>&compare=patch`

提交历史分支标签右键菜单的只读差异接口。`hash` 必须是 7–40 位十六进制且能解析为提交；`compare` 取 `patch` / `worktree` / `previous`，其余值按 `patch` 处理。

- `patch`：`git show`（提交自身的改动，默认）。
- `worktree`：`git diff <hash>`（提交与当前工作区比较）。
- `previous`：`git diff <hash>^ <hash>`（与父提交比较）；根提交没有父提交时自动退回 `git show`。

返回 `{ "hash", "compare", "text" }`，`text` 上限 512 KB，超出会截断。

### `GET /api/repositories/:id/commit-detail?hash=<哈希>`

提交树点选后中栏「提交详情」用的结构化只读接口。`hash` 规则与 `commit` 相同；内部并行执行 `git show --numstat -z` 与 `git show --name-status -z`，按路径合并，不返回补丁正文（需要正文仍走 `commit`）。

```json
{
  "hash": "50992969c2f1d6a3b0e7c8d9f0a1b2c3d4e5f6a7b",
  "shortHash": "5099296",
  "parents": ["84d0f1e9a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d"],
  "author": "youxiaojun",
  "date": "2026-11-02T17:23:10+08:00",
  "subject": "提交主题",
  "body": "提交说明正文（可为空）",
  "message": "提交主题\n\n提交说明正文",
  "files": [
    {
      "path": "src/app.js",
      "extension": "js",
      "status": "M",
      "added": 12,
      "removed": 3
    }
  ]
}
```

- `status` 是 Git 单字符状态（`A` / `M` / `D` / `R` / `C` / `T` / `U` / `X`）；重命名检测关闭，重命名表现为 `D` + `A`。
- 二进制文件没有行数统计，`added` / `removed` 为 `null`。
- 后端升级前调用本接口会 404，前端在详情页显示明确重启指引，不会伪装成空详情。

### `GET /api/repositories/:id/commit-file?hash=<哈希>&path=<仓库内路径>`

提交详情页双击变更文件后的左右对照数据源，只读。分别用 `git show <hash>:<path>` 与 `git show <hash>^:<path>` 取该提交和父提交的**整份文件文本**，供前端做并排对齐；路径经 `validateRepositoryPath()` 校验，二进制/超 512 KB 文件返回 415/413。

```json
{
  "hash": "50992969c2f1d6a3b0e7c8d9f0a1b2c3d4e5f6a7b",
  "shortHash": "5099296",
  "path": "docs/API.md",
  "before": { "text": "旧版本全文（LF）", "exists": true, "lineEnding": "\n" },
  "after": { "text": "新版本全文（LF）", "exists": true, "lineEnding": "\r\n" }
}
```

- 新增文件 `before.exists=false`，删除文件 `after.exists=false`，根提交没有父版本；前端照常显示单侧对照。
- 弹窗底部编辑的是**工作区最新内容**，另走 `GET/POST /file`，与本接口的提交版本无关；保存时仍带磁盘文件的 SHA-256 `expectedHash`。

### `GET /api/repositories/:id/solutions`

列出仓库**根目录第一层**的 Visual Studio 解决方案文件（`*.sln`），**与 Git 状态无关**——只读取一次目录，包括未发生改动、已提交的文件。**不递归子目录**（也不进入 `.git`），避免遍历大仓库目录树拖慢刷新；返回文件名。

前端的 `.sln` 模式**只对当前选中的仓库**调用本接口并缓存结果，因此解决方案列表只显示当前仓库根目录的 `.sln`；切换仓库会重建列表，重新扫描会清掉当前仓库缓存后重新请求。子目录中的解决方案不会列出。

```json
{ "solutions": ["App.sln", "Zoo.sln"] }
```

## Diff

### `GET /api/repositories/:id/diff?path=src/a.js&staged=0`

返回纯文本补丁（`git diff` 原文）。行内变动高亮由前端 `renderDiff()` 解析后渲染，本接口不返回解析后的结构。

- `staged=1`：索引与 HEAD 比较。
- `staged=0`：工作区与索引比较。
- 未跟踪文本文件会生成模拟的新文件补丁。

```json
{ "diff": "diff --git ..." }
```

## 文件读取和保存

### `GET /api/repositories/:id/file?path=src/a.js`

返回可编辑的 UTF-8 内容。

```json
{
  "path": "src/a.js",
  "content": "统一换行为 LF 的内容",
  "lineEnding": "\n",
  "hash": "sha256...",
  "size": 1234,
  "editable": true
}
```

超过 512 KB 的文件和二进制文件会被拒绝。

### `POST /api/repositories/:id/file`

带冲突检测地保存文本。

```json
{
  "path": "src/a.js",
  "content": "修改后的内容",
  "expectedHash": "sha256...",
  "lineEnding": "\r\n"
}
```

解析后指向仓库外部的符号链接会被拒绝；`expectedHash` 不匹配时返回 HTTP 409。

## 仓库动作

### `POST /api/repositories/:id/action`

请求必须包含 `action`。成功后返回完整仓库详情、`output`，必要时返回 `warnings`。

| 动作 | 参数 | 行为 |
| --- | --- | --- |
| `fetch` | `{}` | `git fetch --all --prune` |
| `pull` | `{}` | `git pull --ff-only` |
| `push` | `{}` | `git push` |
| `stageAll` | `{}` | 暂存全部改动 |
| `stageFile` | `{ "path" }` | 暂存单个文件 |
| `stageFiles` | `{ "paths": [] }` | 一次暂存多个选中文件 |
| `unstageAll` | `{}` | 取消全部暂存 |
| `unstageFile` | `{ "path" }` | 取消单文件暂存 |
| `discardFile` | `{ "path" }` | 还原已跟踪文件或删除未跟踪文件 |
| `discardFiles` | `{ "paths": [] }` | 批量还原并只刷新一次状态 |
| `commit` | `{ "message", "amend" }` | 提交全部已暂存内容 |
| `commitSelected` | `{ "paths": [], "message", "amend" }` | 只暂存并提交选中文件 |
| `checkoutBranch` | `{ "name" }` | 切换分支 |
| `createBranch` | `{ "name" }` | 创建并切换分支 |
| `deleteBranch` | `{ "name", "deleteRemote", "forceDelete" }` | 删除本地分支，可选强制 `-D` 和删远程 |
| `deleteBranches` | `{ "branches": [{ "name", "deleteRemote", "forceDelete" }] }` | 批量删除本地分支并分组删除远程 |
| `mergeBranch` | `{ "name" }` | 合并到当前分支 |
| `previewMergedCleanup` | `{}` | 只读扫描：列出已合并到 master 的本地分支、创建者、是否可同时清理远端；不修改仓库 |
| `cleanMergedBranches` | `{ "branches"?: ["分支名"] }` | 重新扫描并删除已合并到 master 的本地分支：祖先合并走 `git branch -d`，squash / cherry-pick 等价合并才用 `-D`；仅在创建者身份匹配且远端跟踪分支也已合并时删远端。传 `branches` 时只删其中列出的分支——它只是「排除名单」，服务端仍以本次扫描结果为准取交集，名字不在候选里一律忽略；不传则删除全部候选（旧调用方行为） |
| `stashSave` | `{ "message" }` | 保存包含未跟踪文件的 Stash |
| `stashPop` | `{ "ref": "stash@{0}" }` | 恢复 Stash |
| `openExplorer` | `{}` | 打开仓库目录 |
| `openTerminal` | `{}` | 在仓库目录打开终端 |
| `openTortoiseGit` | `{}` | 用当前仓库打开 TortoiseGit 日志界面 |
| `openVSCode` | `{}` | 用 VS Code 打开当前仓库目录；优先定位 `Code.exe`，未安装时返回 501 |
| `openVisualStudio` | `{ "path" }` | 用 Visual Studio 打开指定 `.sln` 解决方案（`path` 必须相对仓库且经过 `validateRepositoryPath` 校验） |
| `checkoutRef` | `{ "ref" }` | 提交历史分支标签右键菜单：切换分支标签。本地分支 `git switch`；远端分支建同名跟踪分支；标签进入分离 HEAD；`origin/HEAD` 先解析符号引用 |
| `checkoutCommit` | `{ "hash" }` | `git switch --detach <hash>` |
| `createBranchAt` | `{ "name", "base", "switchTo" }` | 在指定提交/引用处创建分支；`switchTo=true` 时创建后立即切换 |
| `createTagAt` | `{ "name", "base", "message" }` | 在指定提交/引用处创建标签；有 `message` 时创建附注标签 |
| `pushRef` | `{ "ref" }` | 把引用对应的本地分支/标签推送到远端 |
| `deleteRef` | `{ "ref", "force" }` | 删除本地分支、标签或远端分支（远端通过 `git push --delete`）；`force=true` 时本地分支用 `git branch -D` 强制删除未合并分支，默认 `-d` |

以上引用级动作的 `ref`、`base`、`hash`、`name` 都先经过 `validateRefArgument()` / `validateRevision()` / `validateCommitHash()` 校验，参数作为独立 argv 传给 Git，不接受任意 Git 参数。

响应结构：

```json
{
  "repository": {},
  "summary": {},
  "commits": [],
  "branches": [],
  "stashes": [],
  "remotes": [],
  "output": "可读的操作结果",
  "warnings": [],
  "cleanup": {
    "base": "master",
    "masterExists": true,
    "identity": { "name": "", "email": "" },
    "candidates": [
      {
        "name": "feature/x",
        "mergedBy": "ancestor",
        "forceDelete": false,
        "creator": "Owner <owner@test.dev> 1700000000 +0800",
        "creatorLabel": "Owner <owner@test.dev> · 2023-11-15 06:13:20 北京时间",
        "creatorEmail": "owner@test.dev",
        "identityMatch": true,
        "upstream": "origin/feature/x",
        "upstreamIsBase": false,
        "remoteTarget": { "remote": "origin", "branch": "feature/x" },
        "remoteMerged": true,
        "deleteRemote": true
      }
    ],
    "skipped": []
  }
}
```

`cleanup` 只在 `previewMergedCleanup` / `cleanMergedBranches` 两个动作里出现；执行结果额外带 `deletedLocal`、`deletedRemote`。`candidates[].mergedBy` 为 `ancestor`（master 祖先）或 `equivalent`（补丁等价，squash / cherry-pick），`forceDelete` 只对后者为 `true`。`candidates[].creator` 保留 Git 原始 `%(creator)` 值，`creatorLabel` 是界面展示用的北京时间，无法解析时间戳时与 `creator` 相同。

## 已合并分支清理安全规则

- 只认本地 `master`；仓库没有本地 master 时整仓跳过（`preview` 返回 `masterExists: false`，`clean` 返回 422 且不删任何分支），不会用 `main` 顶替。
- 候选有两类：`mergedBy: "ancestor"` 来自 `git for-each-ref --merged=master refs/heads`；`mergedBy: "equivalent"` 表示分支不是 master 的祖先，但 `git cherry master <branch>` 逐条返回等价（该分支每个独有提交的 patch-id 都已在 master 中，即 squash / cherry-pick / rebase 合并）。真正未合并的分支不会进入候选。排除 master 本身与当前检出分支；执行时重新扫描，不信任前端回传的分支名。
- 删除分两组：`ancestor` 走 `git branch -d`（Git 会再校验一次合并状态）；`equivalent` 才允许 `git branch -D`，名单只取本次扫描里 `forceDelete: true` 的候选，不对全部候选统一使用 `-D`。
- 远端删除需同时满足：分支创建者与当前仓库 Git 身份一致、分支有 upstream 命中远端跟踪引用、且远端跟踪分支是远端 master 的祖先。身份判定优先取 `%(creator)` reflog 里的邮箱（缺失时回退 tip 作者邮箱），与仓库 `user.email` 不区分大小写比较；只有仓库没配 `user.email` 时才改为比较创建者姓名与 `user.name`（同样不区分大小写）。识别不出创建者时只删本地。
- `upstreamIsBase: true`（例如 upstream 被误配成 `origin/master`）时 `remoteTarget` 为 `null`、`deleteRemote` 为 `false`，远端 master 永远不会被 `push --delete`。
- 一次最多处理 100 个分支；需要做等价合并校验的分支单次最多 40 个、单分支最多 200 个提交，超出进 `warnings`。删除后复查 refs，仍存在的进 `warnings`。

## 远程分支删除安全规则

- 本地分支使用 `git branch -d` 安全删除。
- `forceDelete=true` 时使用 `git branch -D`，会丢失未合并提交。
- 提交历史徽标右键的 `deleteRef` 同理：`force=true` 时用 `git branch -D`，勾选框默认关闭。
- 只有对应本地分支成功删除后，才处理远程分支。
- 远程目标来自本地分支上游或匹配的远程跟踪引用。
- 同一远端的远程分支合并为一次 push。
- 部分失败通过 `warnings` 返回。

### `GET /api/logs?limit=100`

读取本机错误日志，供顶栏 `Log` 按钮使用。与其他接口一样需要 `X-GitDeck-Token`；未带令牌返回 403。`limit` 取 1–300，默认 100。

```json
{
  "errors": [
    {
      "time": "2026-11-09T09:08:42.123Z",
      "status": 422,
      "method": "POST",
      "path": "/api/repositories/abcdef123456/action",
      "repository": "AgisoBase",
      "action": "fetch",
      "message": "Git 原始错误全文（可含换行）"
    }
  ],
  "server": ["[2026-11-09T09:08:42.123Z] [ERROR] [api-error] HTTP 422 ..."],
  "files": { "errors": "<repo>/data/errors.log", "server": "<repo>/data/server.log" }
}
```

- `errors` 来自 `data/errors.log`（JSON Lines，按时间倒序；同毫秒按写入顺序倒序），含 `errors.log.1` 轮转文件里的旧记录。
- `server` 是 `data/server.log` 尾部；以时间戳开头的行是一条记录，其余续行并入上一条。
- 日志只在 API 请求失败时写入；单条错误最长 20000 字符，文件超过 256KB 轮转。静态资源请求失败不会记入。

## 常见状态码

| 状态码 | 含义 |
| --- | --- |
| 400 | 参数无效或仓库动作不支持 |
| 403 | 会话令牌无效或来源不可信 |
| 404 | 工作区、仓库、文件或接口不存在 |
| 409 | 工作区重名或文件哈希冲突 |
| 410 | 仓库目录移动或不可访问 |
| 413 | 文件过大 |
| 415 | 二进制文件不能进入编辑器 |
| 422 | Git 命令执行失败 |
| 423 | `.git/index.lock` 仍被其他进程占用，或无法安全确认锁状态：动作未执行，锁文件未删除 |

`POST /api/repositories/:id/action` 的 423 响应中，`error` 为多行中文文本：占用判据、可能持有锁的进程清单（进程名 / PID / 命令行，最多 10 条）、处理建议与 Git 原始错误。前端的多行 toast 会完整展示。若锁无人持有，后端会先删除陈旧锁并自动重试一次，动作正常返回 200，`output` 首行说明刚刚做过清理。
