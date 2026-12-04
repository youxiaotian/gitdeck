# 数据模型

## 路径基准

本文示例里的 `<repo>` 指当前 Git 仓库根目录，所有路径相对它解析；真实运行时展开为绝对路径。完整约定见根 `AGENTS.md`。临时仓库与验证目录固定为 `<repo>/.workbuddy/scratch/`。

## 持久化文件

GitDeck 的工作区和仓库元数据保存在：

```text
data/repositories.json
```

可通过 `GITDECK_DATA_DIR` 修改保存目录。

### 版本 4 结构

```json
{
  "version": 4,
  "workspaces": [
    {
      "id": "workspace-default",
      "name": "默认工作区",
      "createdAt": "2026-10-27T02:26:30.454Z"
    },
    {
      "id": "ws_99faf5452a3f",
      "name": "多平台",
      "createdAt": "2026-10-27T02:26:43.555Z"
    }
  ],
  "repositories": [
    {
      "id": "368a329adeae",
      "name": "AgisoCodes",
      "path": "<repo>/.workbuddy/scratch/demo-repository",
      "workspaceIds": ["ws_99faf5452a3f", "workspace-default"],
      "addedAt": "2026-10-26T07:51:09.563Z",
      "orders": { "ws_99faf5452a3f": 0, "workspace-default": 3 }
    }
  ]
}
```

## 数据不变量

- 至少存在一个工作区。
- 工作区名称不区分大小写且不能重复。
- 每个仓库的 `workspaceIds` 至少包含一个有效工作区 ID；一个仓库可以同时归属多个工作区。
- 同一个仓库（按路径）在顶层列表中只能出现一次。
- 每个仓库的 `orders` 是"工作区 ID → 顺序号"映射；仓库在每个工作区内的显示顺序由 `orders[workspaceId]` 决定，从 0 开始且在该工作区内连续。
- 顶层 `workspaces` 数组顺序承载工作区在下拉里的显示顺序（由 `POST /api/workspaces/reorder` 重排），不属于 `orders` 那套仓库排序，两者互不影响。
- 顶层 `repositories` 数组顺序是插入顺序，不承载显示语义；显示顺序由前端按当前工作区的 `orders` 排序。
- 仓库 ID 是规范化绝对路径的小写 SHA-1，截取 12 位十六进制。
- 工作区 ID 通常是 `ws_` 加 12 位随机十六进制；迁移默认工作区固定为 `workspace-default`。
- 从某个工作区移除仓库只摘除该工作区的归属；如果这是最后一个归属，则整个条目从 GitDeck 列表删除，但绝不删除磁盘目录。
- 删除工作区时摘除所有仓库对该工作区的归属；失去全部归属的仓库移动到兜底工作区，不能批量删除仓库元数据。

## 版本迁移

### v3 → v4（多工作区归属）

`RepositoryStore.loadState()` 会：

1. 把每个仓库的 `workspaceId` 转成 `workspaceIds: [workspaceId]`，`order` 转成 `orders: { [workspaceId]: order }`。
2. 清洗无效归属（不存在的工作区 ID 丢弃；归属为空则放入第一个工作区）。
3. 对每个工作区把 `orders` 重新密集化为 `0..n-1`。
4. 把文件重写为版本 4。

迁移可重复执行。

### v2 → v3（引入 order）

`RepositoryStore.loadState()` 会：

1. 对每个工作区，按当前 `repositories` 数组中的相对顺序赋值 `order = 0..n-1`。
2. 按 `(workspaceIndex, order)` 排序顶层 `repositories` 数组。
3. 把文件重写为版本 3。

迁移可重复执行：已存在合法 `order` 时按 `order` 排序后重新密集化为 `0..n-1`。

### v1 → v2 → v3

旧版数据结构：

```json
{
  "version": 1,
  "repositories": [
    { "id": "...", "name": "...", "path": "...", "addedAt": "..." }
  ]
}
```

`RepositoryStore.loadState()` 会：

1. 创建或读取默认工作区。
2. 把没有有效 `workspaceId` 的仓库放入第一个工作区。
3. 按 v2→v3 规则赋值 `order`。
4. 把文件重写为版本 3。

迁移可重复执行，不会重复产生默认工作区。

## 写入串行化

`RepositoryStore.saveState()` 使用：

- 进程内 Promise 队列；
- 临时文件写入；
- 原子重命名覆盖 `repositories.json`。

不要绕开该队列并发写数据文件。

仓库排序接口只更新对应工作区内仓库的 `orders[workspaceId]`，不重排顶层 `repositories` 数组；显示顺序由前端按当前工作区排序。

## 目录选择器常用目录

`data/favorite-directories.json` 是独立的用户数据，**不参与 `repositories.json` 的版本迁移**：常用目录只是浏览入口，与工作区/仓库模型无关。

```json
{
  "version": 1,
  "favorites": ["<repo>/example-source", "<repo>/example-work"]
}
```

示例路径用 `<repo>/...` 占位；实际值由用户自己添加，是他机器上任意存在的目录绝对路径。

- 由 `src/favorite-directories.js` 单独读写，同样走「进程内 Promise 队列 + 临时文件 + 原子重命名」，读-改-写整体串行，避免连点互相覆盖。
- 添加时 `path.resolve()` 规范化并 `stat()` 确认是已存在目录；大小写与尾部分隔符不同的同一路径视为重复，重复添加幂等；上限 30 个。
- 读取时兼容字符串数组等旧/脏格式，坏 JSON 按空列表处理，不让目录选择器打不开；失效目录保留并标记 `exists: false`，用户仍可移除。
- 测试用 `GITDECK_DATA_DIR` 把该文件指到 `<repo>/.workbuddy/scratch/`，不触碰真实用户数据。

## 单仓库动作锁

`acquireRepositoryLock(repositoryId)` 会串行化同一仓库的修改操作，不同仓库可以并行。

必须保持串行的例子：

- 暂存后提交；
- 分支切换；
- 分支删除；
- 拉取、推送、抓取；
- Stash 恢复；
- 批量还原。

## 浏览器本地状态

以下偏好只保存在 `localStorage`：

| 键 | 含义 |
| --- | --- |
| `gitdeck.activeWorkspace` | 上次选择的工作区 ID |
| `gitdeck.layout.sidebar` | 仓库侧栏宽度 |
| `gitdeck.layout.filetree` | 变更目录树宽度 |
| `gitdeck.layout.context` | 分支与上下文面板宽度 |
| `gitdeck.fileTreeMode` | 变更文件树形/平铺视图 |

这些偏好不属于服务端数据文件，可以通过清理站点存储或双击分隔条重置。

## Git 自己维护的状态

以下内容不会写入 `repositories.json`：

- 暂存文件；
- 分支和作者；
- 提交；
- Stash；
- 远端和凭据；
- Diff 和编辑器内容；
- 分支或文件勾选状态。

它们都按需从 Git 读取。

## 敏感信息

仓库路径与常用目录都可能包含本机用户名或项目名称。不要把 `data/repositories.json` 或 `data/favorite-directories.json` 上传到远程服务。GitDeck 当前没有云同步。
