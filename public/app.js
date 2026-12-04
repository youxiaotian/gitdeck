(() => {
  "use strict";

  const token = document
    .querySelector('meta[name="gitdeck-token"]')
    .getAttribute("content");

  const state = {
    repositories: [],
    workspaces: [],
    activeWorkspaceId: null,
    workspaceSelectSignature: "",
    summaries: new Map(),
    errors: new Map(),
    busyRepositories: new Set(),
    selectedIds: new Set(),
    selectedId: null,
    detail: null,
    detailLoading: false,
    refreshing: false,
    bulkBusy: false,
    activeTab: "changes",
    contextView: "history",
    contextHistoryScope: "all",
    contextHistory: null,
    contextHistoryLoading: false,
    contextHistoryKey: "",
    contextHistoryRequest: 0,
    // 提交树点选后锁定的提交，以及中栏「提交详情」页的竞态控制。
    selectedCommit: null,
    commitDetail: null,
    commitDetailLoading: false,
    commitDetailKey: "",
    commitDetailRequest: 0,
    // 提交详情页双击文件后的并排对照弹窗；编辑器状态与主预览区完全隔离。
    commitFileModal: null,
    commitFileRequest: 0,
    commitFileOpenedAt: 0,
    fileFilter: "all",
    solutionFilter: false,
    // 解决方案只扫描当前选中仓库根目录第一层的 .sln，结果按仓库 id 缓存：
    // 切换仓库时重建列表、按需扫描；搜索只读缓存，只有「重新扫描」强制读盘。
    // 请求失败绝不能伪装成「目录下没有 .sln」。
    solutionCatalog: [],
    solutionSearch: "",
    solutionCache: new Map(),
    solutionsError: "",
    solutionsLoading: false,
    solutionsRequest: 0,
    fileTreeMode: "tree",
    // 文件列表排序方式："path" 按完整路径（默认，与历史行为一致）；
    // "status" 按文件状态归并，让新增/修改/删除各自聚在一起方便 review。
    fileSortMode: "path",
    // 排序方向："asc" 正序（默认）/ "desc" 倒序。倒序是正序结果整体反转，
    // 两种排序方式都适用。
    fileSortDirection: "asc",
    selectedFile: null,
    selectedFiles: new Set(),
    // Shift 框选是一层独立于「提交勾选」的临时选区：锚点 + 可见范围内的路径。
    // 点范围内任一勾选框才把整段写进 selectedFiles，避免误勾隐藏文件。
    fileRangeAnchor: null,
    fileRangeSelection: new Set(),
    batchBusy: false,
    branchSelection: new Set(),
    branchSearch: "",
    draggingRepoId: "",
    dragOverRepoId: "",
    dragOverPosition: "",
    suppressRepoClickUntil: 0,
    // 工作区下拉的拖拽排序：与仓库列表完全独立的一套拖拽状态。
    draggingWorkspaceId: "",
    workspaceDragOverId: "",
    workspaceDragOverPosition: "",
    suppressWorkspaceClickUntil: 0,
    authReloading: false,
    pendingBranchDeletion: [],
    workspaceNameMode: "",
    workspaceRenameId: "",
    // 工作区下拉的行内重命名：只记录正在编辑的工作区，避免整组下拉重建。
    workspaceEditingId: "",
    workspaceRenameBusy: false,
    moveRepositoryId: "",
    previewMode: "diff",
    previewKey: "",
    previewRequest: 0,
    previewLoading: false,
    collapsedFolders: new Set(),
    editor: {
      content: "",
      originalContent: "",
      hash: "",
      lineEnding: "\n",
      dirty: false
    },
    search: "",
    drafts: new Map(),
    modalAction: null,
    modalType: "",
    scanResults: [],
    scanRoot: "",
    directoryTargetInputId: "",
    directoryCurrentPath: "",
    directoryListing: null,
    directoryRequest: 0,
    directoryLoading: false,
    // 常用目录增删请求进行中：避免连点重复提交；不注册任何后台轮询。
    directoryFavoriteBusy: false,
    // 待确认移除的常用目录路径：点 × 只打开确认层，确认后才发删除请求。
    directoryFavoriteRemovePath: "",
    // 多选只在「添加仓库」的目录选择器里启用；Set 存选中路径，跨目录保留。
    directoryMultiple: false,
    directorySelected: new Set(),
    menuRepositoryId: null,
    // 右键菜单上下文：仓库行（repo）/ 历史分支标签（ref）/ 历史提交行（commit）。
    menuContext: null,
    historyRefDraft: null,
    commitPatchRequest: 0,
    detailRequest: 0,
    previousFocus: null,
    version: "1.0.0"
  };

  const elements = {
    mainPanel: document.getElementById("mainPanel"),
    workspace: document.querySelector(".workspace"),
    emptyState: document.getElementById("emptyState"),
    emptyTitle: document.getElementById("emptyTitle"),
    emptyDescription: document.getElementById("emptyDescription"),
    loadingState: document.getElementById("loadingState"),
    repoErrorState: document.getElementById("repoErrorState"),
    repoErrorMessage: document.getElementById("repoErrorMessage"),
    repoView: document.getElementById("repoView"),
    repoCount: document.getElementById("repoCount"),
    repoList: document.getElementById("repoList"),
    repoSearch: document.getElementById("repoSearch"),
    workspacePicker: document.getElementById("workspacePicker"),
    workspaceSwitcher: document.getElementById("workspaceSwitcher"),
    workspaceDropdown: document.getElementById("workspaceDropdown"),
    workspaceDropdownList: document.getElementById("workspaceDropdownList"),
    activeWorkspaceName: document.getElementById("activeWorkspaceName"),
    activeWorkspaceRepoCount: document.getElementById(
      "activeWorkspaceRepoCount"
    ),
    selectionBar: document.getElementById("selectionBar"),
    selectionCount: document.getElementById("selectionCount"),
    globalSummary: document.getElementById("globalSummary"),
    cleanMergedButton: document.getElementById("cleanMergedButton"),
    refreshAllButton: document.getElementById("refreshAllButton"),
    contextPanel: document.getElementById("contextPanel"),
    contextHistorySection: document.getElementById("contextHistorySection"),
    branchContextSection: document.getElementById("branchContextSection"),
    contextHistoryBranch: document.getElementById("contextHistoryBranch"),
    contextCommitHistory: document.getElementById("contextCommitHistory"),
    contextCommitCount: document.getElementById("contextCommitCount"),
    branchList: document.getElementById("branchList"),
    branchSearch: document.getElementById("branchSearch"),
    branchSelectionCount: document.getElementById("branchSelectionCount"),
    branchBatchDeleteButton: document.getElementById(
      "branchBatchDeleteButton"
    ),
    stashList: document.getElementById("stashList"),
    remoteList: document.getElementById("remoteList"),
    fileGroups: document.getElementById("fileGroups"),
    commitMessage: document.getElementById("commitMessage"),
    amendCheckbox: document.getElementById("amendCheckbox"),
    stagedBadge: document.getElementById("stagedBadge"),
    composerNote: document.getElementById("composerNote"),
    explorerCount: document.getElementById("explorerCount"),
    fileTreeTitle: document.getElementById("fileTreeTitle"),
    fileViewToggle: document.getElementById("fileViewToggle"),
    solutionFilterToggle: document.getElementById("solutionFilterToggle"),
    solutionToolbar: document.getElementById("solutionToolbar"),
    solutionSearchInput: document.getElementById("solutionSearchInput"),
    fileFilterBar: document.getElementById("fileFilterBar"),
    batchSelectionCount: document.getElementById("batchSelectionCount"),
    batchStageButton: document.getElementById("batchStageButton"),
    batchDiscardButton: document.getElementById("batchDiscardButton"),
    batchSelectionBar: document.querySelector(".batch-selection-bar"),
    previewPath: document.getElementById("previewPath"),
    previewActions: document.getElementById("previewActions"),
    filePreview: document.getElementById("filePreview"),
    changesView: document.getElementById("changesView"),
    historyView: document.getElementById("historyView"),
    commitDetailView: document.getElementById("commitDetailView"),
    commitDetailHash: document.getElementById("commitDetailHash"),
    commitDetailMeta: document.getElementById("commitDetailMeta"),
    commitDetailBody: document.getElementById("commitDetailBody"),
    changesTabCount: document.getElementById("changesTabCount"),
    commitTimeline: document.getElementById("commitTimeline"),
    historyCount: document.getElementById("historyCount"),
    branchSelect: document.getElementById("branchSelect"),
    repoName: document.getElementById("repoName"),
    repoPath: document.getElementById("repoPath"),
    repoPathButton: document.getElementById("repoPathButton"),
    repoStateChip: document.getElementById("repoStateChip"),
    syncBlock: document.getElementById("syncBlock"),
    statusMetrics: document.getElementById("statusMetrics"),
    modalBackdrop: document.getElementById("modalBackdrop"),
    modalPanel: document.getElementById("modalPanel"),
    modalEyebrow: document.getElementById("modalEyebrow"),
    modalTitle: document.getElementById("modalTitle"),
    modalBody: document.getElementById("modalBody"),
    modalFooter: document.getElementById("modalFooter"),
    directoryPickerBackdrop: document.getElementById("directoryPickerBackdrop"),
    directoryConfirmBackdrop: document.getElementById("directoryConfirmBackdrop"),
    directoryConfirmMessage: document.getElementById("directoryConfirmMessage"),
    directoryPickerTitle: document.getElementById("directoryPickerTitle"),
    directoryPickerBody: document.getElementById("directoryPickerBody"),
    directoryPickerFooter: document.getElementById("directoryPickerFooter"),
    contextMenu: document.getElementById("contextMenu"),
    toastRegion: document.getElementById("toastRegion"),
    screenReaderStatus: document.getElementById("screenReaderStatus"),
    versionLabel: document.getElementById("versionLabel"),
    logButton: document.getElementById("logButton")
  };

  // 日志弹窗关闭后不能再把迟到的响应回填进其他弹窗。
  let logRequest = 0;

  const actionLabels = {
    fetch: "抓取完成",
    pull: "拉取完成",
    push: "推送完成",
    stageAll: "已暂存全部改动",
    unstageAll: "已取消全部暂存",
    stageFile: "文件已暂存",
    stageFiles: "选中文件已暂存",
    unstageFile: "文件已取消暂存",
    discardFile: "文件改动已还原",
    discardFiles: "选中文件已还原",
    commit: "提交成功",
    commitSelected: "选中文件已提交",
    checkoutBranch: "分支切换完成",
    createBranch: "分支创建完成",
    deleteBranch: "分支已删除",
    deleteBranches: "分支已删除",
    mergeBranch: "分支合并完成",
    previewMergedCleanup: "清理候选已扫描",
    cleanMergedBranches: "已合并分支清理完成",
    stashSave: "改动已保存到 Stash",
    stashPop: "Stash 已恢复",
    openExplorer: "已打开目录",
    openTerminal: "已打开终端",
    openTortoiseGit: "已打开 TortoiseGit",
    openVSCode: "已用 VS Code 打开",
    openVisualStudio: "已用 Visual Studio 打开",
    checkoutRef: "引用切换完成",
    checkoutCommit: "已切换到此提交",
    createBranchAt: "分支创建完成",
    createTagAt: "标签创建完成",
    cherryPick: "遴选完成",
    revertCommit: "还原完成",
    resetToCommit: "重置完成",
    rebaseOnto: "变基完成",
    pushRef: "引用推送完成",
    deleteRef: "引用已删除"
  };

  const actionFailureLabels = {
    deleteBranch: "分支删除失败",
    deleteBranches: "分支删除失败",
    discardFile: "文件还原失败",
    discardFiles: "文件还原失败",
    commit: "提交失败",
    commitSelected: "提交失败",
    checkoutBranch: "分支切换失败",
    checkoutRef: "引用切换失败",
    checkoutCommit: "切换失败",
    createBranchAt: "分支创建失败",
    createTagAt: "标签创建失败",
    cherryPick: "遴选失败",
    revertCommit: "还原失败",
    resetToCommit: "重置失败",
    rebaseOnto: "变基失败",
    pushRef: "引用推送失败",
    deleteRef: "引用删除失败",
    mergeBranch: "分支合并失败",
    previewMergedCleanup: "清理候选扫描失败",
    cleanMergedBranches: "已合并分支清理失败",
    stashSave: "Stash 保存失败",
    stashPop: "Stash 恢复失败"
  };

  bindStaticEvents();
  init().catch((error) => {
    elements.loadingState.hidden = true;
    elements.repoErrorState.hidden = false;
    elements.repoErrorMessage.textContent = error.message;
    showToast("无法启动 GitDeck", error.message, "error");
  });

  async function init() {
    const bootstrap = await api("/api/bootstrap");
    state.repositories = bootstrap.repositories || [];
    state.workspaces = bootstrap.workspaces || [];
    state.version = bootstrap.version || "1.0.0";
    state.fileTreeMode = resolveInitialFileTreeMode();
    state.fileSortMode = resolveInitialFileSortMode();
    state.fileSortDirection = resolveInitialFileSortDirection();
    elements.versionLabel.textContent = `v${state.version}`;
    state.activeWorkspaceId = resolveInitialWorkspaceId();
    const activeRepositories = getActiveRepositories();
    if (activeRepositories.length) {
      state.selectedId = activeRepositories[0].id;
      state.detailLoading = true;
    }
    render();

    // 只在启动时读一次状态。后台定时刷新会持续对当前工作区所有仓库跑
    // git status，用户正在用 TortoiseGit / IDE 操作同一个 .git 时容易撞车。
    // 之后一律由用户点「刷新」，或执行 Git 动作后主动更新。
    if (activeRepositories.length) {
      await refreshAllSummaries({ quiet: true });
      await selectRepository(activeRepositories[0].id);
    }
  }

  function resolveInitialWorkspaceId() {
    let storedId = "";
    try {
      storedId = window.localStorage.getItem("gitdeck.activeWorkspace") || "";
    } catch {
      storedId = "";
    }
    if (state.workspaces.some((workspace) => workspace.id === storedId)) {
      return storedId;
    }
    return (
      state.workspaces.find((workspace) =>
        state.repositories.some(
          (repository) => isRepoInWorkspace(repository, workspace.id)
        )
      )?.id ||
      state.workspaces[0]?.id ||
      null
    );
  }

  function isRepoInWorkspace(repository, workspaceId) {
    return Array.isArray(repository.workspaceIds)
      ? repository.workspaceIds.includes(workspaceId)
      : repository.workspaceId === workspaceId;
  }

  function workspaceSortValue(repository, workspaceId) {
    const value = Number(repository.orders?.[workspaceId]);
    return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
  }

  function getActiveRepositories() {
    return state.repositories
      .filter((repository) =>
        isRepoInWorkspace(repository, state.activeWorkspaceId)
      )
      .sort(
        (left, right) =>
          workspaceSortValue(left, state.activeWorkspaceId) -
          workspaceSortValue(right, state.activeWorkspaceId)
      );
  }

  function getActiveWorkspace() {
    return (
      state.workspaces.find(
        (workspace) => workspace.id === state.activeWorkspaceId
      ) || state.workspaces[0] || null
    );
  }

  function setActiveWorkspace(workspaceId, options = {}) {
    const workspace = state.workspaces.find(
      (item) => item.id === workspaceId
    );
    if (!workspace) {
      return;
    }
    closeWorkspaceDropdown();
    if (options.loadRepository === false) {
      state.activeWorkspaceId = workspaceId;
      persistActiveWorkspace(workspaceId);
      return;
    }
    if (workspaceId === state.activeWorkspaceId) {
      return;
    }

    state.activeWorkspaceId = workspaceId;
    persistActiveWorkspace(workspaceId);
    state.selectedId = null;
    state.detail = null;
    state.detailLoading = false;
    state.selectedIds.clear();
    state.selectedFiles.clear();
    state.branchSelection.clear();
    state.errors.clear();
    render();

    const repositories = getActiveRepositories();
    if (repositories.length) {
      refreshAllSummaries({ quiet: true }).then(() =>
        selectRepository(repositories[0].id)
      );
    }
  }

  function persistActiveWorkspace(workspaceId) {
    try {
      window.localStorage.setItem("gitdeck.activeWorkspace", workspaceId);
    } catch {
      // 当前工作区记忆属于可选能力。
    }
  }

  function resolveInitialFileTreeMode() {
    try {
      const stored = window.localStorage.getItem("gitdeck.fileTreeMode");
      return stored === "flat" ? "flat" : "tree";
    } catch {
      return "tree";
    }
  }

  function persistFileTreeMode() {
    try {
      window.localStorage.setItem("gitdeck.fileTreeMode", state.fileTreeMode);
    } catch {
      // 文件视图偏好持久化属于可选能力。
    }
  }

  function resolveInitialFileSortMode() {
    try {
      const stored = window.localStorage.getItem("gitdeck.fileSortMode");
      return stored === "status" ? "status" : "path";
    } catch {
      return "path";
    }
  }

  function persistFileSortMode() {
    try {
      window.localStorage.setItem("gitdeck.fileSortMode", state.fileSortMode);
    } catch {
      // 排序偏好持久化属于可选能力。
    }
  }

  function resolveInitialFileSortDirection() {
    try {
      const stored = window.localStorage.getItem("gitdeck.fileSortDirection");
      return stored === "desc" ? "desc" : "asc";
    } catch {
      return "asc";
    }
  }

  function persistFileSortDirection() {
    try {
      window.localStorage.setItem(
        "gitdeck.fileSortDirection",
        state.fileSortDirection
      );
    } catch {
      // 排序方向持久化属于可选能力。
    }
  }

  function bindStaticEvents() {
    document.getElementById("addButton").addEventListener("click", () =>
      openAddRepositoryModal()
    );
    document.getElementById("emptyAddButton").addEventListener("click", () =>
      openAddRepositoryModal()
    );
    document.getElementById("scanButton").addEventListener("click", () =>
      openScanModal()
    );
    document.getElementById("emptyScanButton").addEventListener("click", () =>
      openScanModal()
    );
    elements.cleanMergedButton.addEventListener("click", () => {
      openMergedCleanupModal().catch(() => {});
    });
    // 顶部按钮由「只读本地状态」改为「抓取所有仓库」；只在用户点击时触发。
    elements.refreshAllButton.addEventListener("click", () =>
      fetchAllRepositories().catch(() => {})
    );
    elements.logButton.addEventListener("click", () =>
      openLogPanel().catch(() => {})
    );
    elements.repoSearch.addEventListener("input", (event) => {
      state.search = event.target.value.trim().toLowerCase();
      renderRepoList();
    });
    elements.repoList.addEventListener("dragstart", handleRepoDragStart);
    elements.repoList.addEventListener("dragover", handleRepoDragOver);
    elements.repoList.addEventListener("drop", handleRepoDrop);
    elements.repoList.addEventListener("dragend", clearRepoDragState);
    elements.workspaceSwitcher.addEventListener("click", () => {
      if (elements.workspaceDropdown.hidden) {
        openWorkspaceDropdown();
      } else {
        closeWorkspaceDropdown();
      }
    });
    // 行内重命名：离开输入框即保存（与 Enter / 确认按钮同一条路径），Esc 才取消。
    elements.workspaceDropdownList.addEventListener("focusout", (event) => {
      const input = event.target.closest?.("[data-workspace-name-input]");
      if (
        !input ||
        state.workspaceEditingId !== input.dataset.workspaceNameInput
      ) {
        return;
      }
      commitInlineWorkspaceRename(state.workspaceEditingId);
    });
    elements.workspaceDropdownList.addEventListener(
      "dragstart",
      handleWorkspaceDragStart
    );
    elements.workspaceDropdownList.addEventListener(
      "dragover",
      handleWorkspaceDragOver
    );
    elements.workspaceDropdownList.addEventListener(
      "drop",
      handleWorkspaceDrop
    );
    elements.workspaceDropdownList.addEventListener(
      "dragend",
      clearWorkspaceDragState
    );
    elements.branchSearch.addEventListener("input", (event) => {
      state.branchSearch = event.target.value.trim().toLowerCase();
      state.branchSelection.clear();
      if (state.detail) {
        renderBranchList(state.detail.branches);
      }
    });
    elements.repoPathButton.addEventListener("click", () =>
      performRepoAction(state.selectedId, "openExplorer")
    );
    elements.branchSelect.addEventListener("change", (event) => {
      const branchName = event.target.value;
      const current = state.detail?.summary?.branch;
      if (!branchName || branchName === current) {
        return;
      }
      showConfirm({
        eyebrow: "切换引用",
        title: "切换到其他分支？",
        message: `即将切换到 <strong>${escapeHtml(branchName)}</strong>。未提交改动可能阻止切换，Git 会在必要时保留它们。`,
        confirmLabel: "切换分支",
        onConfirm: () =>
          performRepoAction(state.selectedId, "checkoutBranch", {
            name: branchName
          })
      });
      event.target.value = current || branchName;
    });
    elements.commitMessage.addEventListener("input", (event) => {
      saveCurrentDraft({ message: event.target.value });
      updateComposerState();
    });
    elements.amendCheckbox.addEventListener("change", (event) => {
      saveCurrentDraft({ amend: event.target.checked });
    });
    elements.filePreview.addEventListener("input", handleEditorInput);
    document.getElementById("removeUnavailableButton").addEventListener(
      "click",
      () => requestRemoveRepository(state.selectedId)
    );
    elements.modalBackdrop.addEventListener("click", (event) => {
      if (event.target === elements.modalBackdrop) {
        closeModal();
      }
    });
    elements.directoryPickerBackdrop.addEventListener("click", (event) => {
      // 确认层盖住目录选择器时，点它外面的暗色区域只当「取消」，不关整个选择器。
      if (event.target === elements.directoryConfirmBackdrop) {
        closeDirectoryFavoriteConfirm();
        return;
      }
      if (event.target === elements.directoryPickerBackdrop) {
        closeDirectoryPicker();
      }
    });
    // 目录列表每次翻页都会重建，勾选走容器上的委托；只改内存与少量节点，
    // 不重渲染整个面板，避免正在滚动时重排掉帧。
    elements.directoryPickerBody.addEventListener("change", (event) => {
      const input = event.target.closest?.("input[data-directory-check]");
      if (input) {
        handleDirectoryCheck(input);
      }
    });
    // 扫描结果列表 / 清理候选列表都会被重新渲染，勾选走容器委托；
    // 只更新文本与按钮，不重排列表。
    elements.modalBody.addEventListener("change", (event) => {
      if (event.target.closest?.('input[name="scan-repository"]')) {
        updateScanSelectionUI();
        return;
      }
      if (event.target.closest?.(".cleanup-check, .cleanup-check-all")) {
        updateCleanupSelectionUI(event.target);
      }
    });
    elements.contextMenu.addEventListener("click", handleContextMenuClick);
    // Shift + 点击用于框选，阻止浏览器把整段路径当成文本选区（蓝色反白）。
    elements.fileGroups.addEventListener("mousedown", (event) => {
      if (event.shiftKey && event.target.closest("[data-preview-file]")) {
        event.preventDefault();
      }
    });
    elements.fileGroups.addEventListener("dblclick", (event) => {
      // 跨仓库解决方案列表：双击直接用该条目所属的仓库打开 VS。
      const solutionRow = event.target.closest("[data-solution-key]");
      if (solutionRow) {
        requestOpenSolution(solutionRow.dataset.solutionKey);
        return;
      }
      const target = event.target.closest("[data-preview-file]");
      if (!target) {
        return;
      }
      const filePath = target.dataset.previewFile;
      if (!filePath || !filePath.toLowerCase().endsWith(".sln")) {
        return;
      }
      openInVisualStudio(filePath);
    });
    // 提交详情变更文件表格：双击文件行打开 TortoiseGit 风格并排对照。
    elements.commitDetailBody.addEventListener("dblclick", (event) => {
      const fileRow = event.target.closest("[data-commit-file-path]");
      if (!fileRow || !state.selectedCommit) {
        return;
      }
      openCommitFileDiff(
        state.selectedCommit,
        fileRow.dataset.commitFilePath,
        fileRow.dataset.commitFileStatus
      );
    });
    elements.modalBody.addEventListener("input", handleCommitFileEditorInput);
    elements.solutionSearchInput?.addEventListener("input", (event) => {
      state.solutionSearch = event.target.value || "";
      renderChanges(state.detail?.summary);
    });
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("resize", hideContextMenu);
    window.addEventListener(
      "scroll",
      (event) => {
        // 菜单本来就隐藏时直接返回：滚动事件极高频，不能每帧都写 DOM。
        // 长菜单自身会出现内部滚动，不能把它当成「页面滚动」而关掉菜单。
        if (
          elements.contextMenu.hidden ||
          (event.target instanceof Node &&
            elements.contextMenu.contains(event.target))
        ) {
          return;
        }
        hideContextMenu();
      },
      { capture: true, passive: true }
    );
    initializeResizers();
  }

  function initializeResizers() {
    const appShell = document.querySelector(".app-shell");
    const resizers = [...document.querySelectorAll("[data-resizer]")];

    const definitions = {
      sidebar: {
        property: "--sidebar-width",
        storageKey: "gitdeck.layout.sidebar",
        min: 200,
        defaultWidth: () => (window.innerWidth <= 1280 ? 242 : 268),
        maxWidth: () => Math.min(420, Math.max(220, window.innerWidth * 0.36)),
        direction: 1
      },
      filetree: {
        property: "--file-tree-width",
        storageKey: "gitdeck.layout.filetree",
        min: 180,
        defaultWidth: () => (window.innerWidth <= 1280 ? 220 : 250),
        maxWidth: () => {
          const layout = document.querySelector(".changes-layout");
          return Math.min(
            520,
            Math.max(180, (layout?.clientWidth || appShell.clientWidth) - 287)
          );
        },
        direction: 1
      },
      context: {
        property: "--context-width",
        storageKey: "gitdeck.layout.context",
        min: 250,
        defaultWidth: () => (window.innerWidth <= 1280 ? 298 : 330),
        maxWidth: () => Math.min(520, Math.max(250, window.innerWidth * 0.4)),
        direction: -1
      }
    };

    for (const resizer of resizers) {
      const name = resizer.dataset.resizer;
      const definition = definitions[name];
      if (!definition) {
        continue;
      }
      const saved = readStoredWidth(definition.storageKey);
      if (saved !== null) {
        setResizerWidth(
          appShell,
          definition,
          clamp(
            saved,
            definition.min,
            definition.maxWidth()
          )
        );
      }
      updateResizerAria(resizer, definition, appShell);
      resizer.addEventListener("pointerdown", (event) => {
        if (
          event.button !== 0 ||
          getComputedStyle(resizer).display === "none" ||
          resizer.getClientRects().length === 0
        ) {
          return;
        }
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = getResizerWidth(appShell, definition);
        resizer.classList.add("dragging");
        document.body.classList.add("is-resizing");
        resizer.setPointerCapture(event.pointerId);

        const onMove = (moveEvent) => {
          const delta = moveEvent.clientX - startX;
          const width =
            startWidth + delta * definition.direction;
          setResizerWidth(
            appShell,
            definition,
            clamp(width, definition.min, definition.maxWidth())
          );
          updateResizerAria(resizer, definition, appShell);
        };
        const onEnd = () => {
          resizer.classList.remove("dragging");
          document.body.classList.remove("is-resizing");
          resizer.removeEventListener("pointermove", onMove);
          resizer.removeEventListener("pointerup", onEnd);
          resizer.removeEventListener("pointercancel", onEnd);
          persistResizerWidth(
            definition.storageKey,
            getResizerWidth(appShell, definition)
          );
        };
        resizer.addEventListener("pointermove", onMove);
        resizer.addEventListener("pointerup", onEnd);
        resizer.addEventListener("pointercancel", onEnd);
      });
      resizer.addEventListener("dblclick", () => {
        appShell.style.removeProperty(definition.property);
        removeStoredWidth(definition.storageKey);
        window.requestAnimationFrame(() => {
          updateResizerAria(resizer, definition, appShell);
        });
      });
      resizer.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
          return;
        }
        event.preventDefault();
        const current = getResizerWidth(appShell, definition);
        const max = definition.maxWidth();
        let next = current;
        if (event.key === "Home") {
          next = definition.min;
        } else if (event.key === "End") {
          next = max;
        } else {
          const step =
            event.key === "ArrowRight" ? 16 : -16;
          next = current + step * definition.direction;
        }
        setResizerWidth(
          appShell,
          definition,
          clamp(next, definition.min, max)
        );
        updateResizerAria(resizer, definition, appShell);
        persistResizerWidth(
          definition.storageKey,
          getResizerWidth(appShell, definition)
        );
      });
    }

    window.addEventListener("resize", () => {
      for (const resizer of resizers) {
        const definition = definitions[resizer.dataset.resizer];
        if (!definition) {
          continue;
        }
        setResizerWidth(
          appShell,
          definition,
          clamp(
            getResizerWidth(appShell, definition),
            definition.min,
            definition.maxWidth()
          )
        );
        updateResizerAria(resizer, definition, appShell);
      }
    });
  }

  function getResizerWidth(appShell, definition) {
    return (
      Number.parseFloat(
        getComputedStyle(appShell).getPropertyValue(definition.property)
      ) || definition.defaultWidth()
    );
  }

  function setResizerWidth(appShell, definition, width) {
    appShell.style.setProperty(
      definition.property,
      `${Math.round(width)}px`
    );
  }

  function updateResizerAria(resizer, definition, appShell) {
    const max = Math.round(definition.maxWidth());
    resizer.setAttribute("aria-valuemin", String(definition.min));
    resizer.setAttribute("aria-valuemax", String(max));
    resizer.setAttribute(
      "aria-valuenow",
      String(Math.round(getResizerWidth(appShell, definition)))
    );
  }

  function readStoredWidth(key) {
    try {
      const value = Number.parseFloat(window.localStorage.getItem(key) || "");
      return Number.isFinite(value) ? value : null;
    } catch {
      return null;
    }
  }

  function persistResizerWidth(key, width) {
    try {
      window.localStorage.setItem(key, String(Math.round(width)));
    } catch {
      // 分栏宽度持久化属于可选能力。
    }
  }

  function removeStoredWidth(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // 分栏宽度持久化属于可选能力。
    }
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  async function api(url, options = {}) {
    const headers = {
      "X-GitDeck-Token": token,
      ...(options.headers || {})
    };
    let body = options.body;
    if (body && typeof body !== "string") {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }

    const response = await fetch(url, {
      ...options,
      headers,
      body
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 403 && !state.authReloading) {
        const now = Date.now();
        let lastReload = 0;
        try {
          lastReload = Number(
            sessionStorage.getItem("gitdeck.authReloadAt") || 0
          );
        } catch {
          lastReload = 0;
        }
        if (now - lastReload > 5000) {
          state.authReloading = true;
          try {
            sessionStorage.setItem("gitdeck.authReloadAt", String(now));
          } catch {
            // 会话存储不可用时仍然执行一次自动刷新。
          }
          window.setTimeout(() => window.location.reload(), 50);
          throw new Error("会话令牌已更新，页面正在重新加载。");
        }
      }
      throw new Error(data.error || `请求失败 (${response.status})`);
    }
    return data;
  }

  function render() {
    renderGlobalSummary();
    renderRepoList();
    renderMain();
    renderContextPanel();
  }

  function renderGlobalSummary() {
    const activeRepositories = getActiveRepositories();
    const activeWorkspace = getActiveWorkspace();
    if (!activeRepositories.length) {
      elements.globalSummary.innerHTML = "";
      return;
    }

    const summaries = activeRepositories
      .map((repository) => state.summaries.get(repository.id))
      .filter(Boolean);
    const changes = summaries.reduce(
      (total, summary) => total + (summary?.counts?.total || 0),
      0
    );
    const dirty = summaries.filter(
      (summary) => (summary?.counts?.total || 0) > 0
    ).length;
    const errors = activeRepositories.filter((repository) =>
      state.errors.has(repository.id)
    ).length;

    elements.globalSummary.innerHTML = `
      <span class="summary-fragment">
        ${icon("layers")}
        <strong>${escapeHtml(activeWorkspace?.name || "工作区")}</strong>
      </span>
      <span class="summary-fragment">
        ${icon("folder")}
        <strong>${activeRepositories.length}</strong> 个仓库
      </span>
      <span class="summary-fragment">
        ${icon("commit")}
        <strong>${changes}</strong> 项改动
      </span>
      ${
        dirty
          ? `<span class="summary-fragment">${icon("alert")}<strong>${dirty}</strong> 个待处理</span>`
          : ""
      }
      ${
        errors
          ? `<span class="summary-fragment">${icon("alert")}<strong>${errors}</strong> 个不可用</span>`
          : ""
      }
    `;
  }

  function renderRepoList() {
    const activeRepositories = getActiveRepositories();
    renderWorkspacePicker(activeRepositories);
    elements.repoCount.textContent = String(activeRepositories.length);
    elements.selectionBar.hidden = state.selectedIds.size === 0;
    elements.selectionCount.textContent = `已选 ${state.selectedIds.size} 个`;

    const filtered = activeRepositories.filter((repository) => {
      if (!state.search) {
        return true;
      }
      return `${repository.name} ${repository.path}`
        .toLowerCase()
        .includes(state.search);
    });

    if (!activeRepositories.length) {
      elements.repoList.innerHTML = `
        <div class="sidebar-empty">
          ${icon("layers")}
          <span>当前工作区还没有仓库</span>
          <button type="button" data-open-add>添加仓库</button>
        </div>
      `;
      return;
    }

    if (!filtered.length) {
      elements.repoList.innerHTML = `
        <div class="sidebar-empty">
          ${icon("search")}
          <span>没有匹配的仓库</span>
        </div>
      `;
      return;
    }

    elements.repoList.innerHTML = filtered
      .map((repository) => {
        const summary = state.summaries.get(repository.id);
        const error = state.errors.get(repository.id);
        const busy = state.busyRepositories.has(repository.id);
        const changes = summary?.counts?.total || 0;
        const branch = summary?.branch || (error ? "不可用" : "读取中");
        const statusClass = error
          ? "error"
          : busy || !summary
            ? "loading"
            : changes
              ? "dirty"
              : "clean";
        const selected = state.selectedId === repository.id;
        const bulkSelected = state.selectedIds.has(repository.id);

        return `
          <div
            class="repo-item ${selected ? "selected" : ""} ${busy ? "busy" : ""}"
            data-open-repo="${repository.id}"
            data-reorder-repo="${repository.id}"
            draggable="true"
            role="button"
            tabindex="0"
            aria-label="打开 ${escapeHtml(repository.name)}"
          >
            <span class="repo-drag-handle" title="拖拽调整仓库顺序">
              ${icon("grip-vertical")}
            </span>
            <button
              class="repo-checkbox ${bulkSelected ? "checked" : ""}"
              type="button"
              data-toggle-repo="${repository.id}"
              aria-label="${bulkSelected ? "取消选择" : "选择"} ${escapeHtml(repository.name)}"
              aria-pressed="${bulkSelected}"
            >
              ${bulkSelected ? icon("check") : ""}
            </button>
            <div class="repo-item-main">
              <div class="repo-item-title">
                <span class="status-dot ${statusClass}"></span>
                <span class="repo-item-name">${escapeHtml(repository.name)}</span>
              </div>
              <div class="repo-item-branch">
                ${icon("git-branch")}
                <span>${escapeHtml(branch)}</span>
              </div>
              <div class="repo-item-path" title="${escapeHtml(repository.path)}">
                ${escapeHtml(repository.path)}
              </div>
            </div>
            <div class="repo-item-side">
              <button
                class="repo-item-menu"
                type="button"
                data-repo-menu="${repository.id}"
                aria-label="${escapeHtml(repository.name)} 的仓库操作"
              >
                ${icon("more")}
              </button>
              <span class="change-count ${changes ? "" : "zero"}">
                ${error ? "!" : summary ? changes : "…"}
              </span>
              ${
                summary && (summary.ahead || summary.behind)
                  ? `<span class="sync-mini">↑${summary.ahead} ↓${summary.behind}</span>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");
  }

  function handleRepoDragStart(event) {
    const row = event.target.closest("[data-reorder-repo]");
    if (!row || event.target.closest("button")) {
      event.preventDefault();
      return;
    }
    state.draggingRepoId = row.dataset.reorderRepo;
    row.classList.add("dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", state.draggingRepoId);
  }

  function handleRepoDragOver(event) {
    if (!state.draggingRepoId) {
      return;
    }
    const row = event.target.closest("[data-reorder-repo]");
    elements.repoList
      .querySelectorAll(".drag-over-before, .drag-over-after")
      .forEach((item) =>
        item.classList.remove("drag-over-before", "drag-over-after")
      );
    if (!row || row.dataset.reorderRepo === state.draggingRepoId) {
      state.dragOverRepoId = "";
      state.dragOverPosition = "";
      return;
    }

    event.preventDefault();
    const rect = row.getBoundingClientRect();
    const position =
      event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    row.classList.add(`drag-over-${position}`);
    state.dragOverRepoId = row.dataset.reorderRepo;
    state.dragOverPosition = position;
    event.dataTransfer.dropEffect = "move";
  }

  function handleRepoDrop(event) {
    if (!state.draggingRepoId) {
      return;
    }
    event.preventDefault();
    const sourceId = state.draggingRepoId;
    const targetId =
      state.dragOverRepoId ||
      event.target.closest("[data-reorder-repo]")?.dataset.reorderRepo ||
      "";
    const position = state.dragOverPosition || "after";
    state.suppressRepoClickUntil = Date.now() + 300;
    clearRepoDragState();
    moveRepositoryOrder(sourceId, targetId, position);
  }

  function clearRepoDragState() {
    state.draggingRepoId = "";
    state.dragOverRepoId = "";
    state.dragOverPosition = "";
    elements.repoList
      .querySelectorAll(
        ".dragging, .drag-over-before, .drag-over-after"
      )
      .forEach((item) =>
        item.classList.remove(
          "dragging",
          "drag-over-before",
          "drag-over-after"
        )
      );
  }

  async function moveRepositoryOrder(sourceId, targetId, position) {
    const workspaceId = state.activeWorkspaceId;
    const activeRepositories = getActiveRepositories();
    const sourceIndex = activeRepositories.findIndex(
      (repository) => repository.id === sourceId
    );
    if (sourceIndex < 0) {
      return;
    }
    const [moved] = activeRepositories.splice(sourceIndex, 1);
    let insertIndex = activeRepositories.length;
    if (targetId) {
      const targetIndex = activeRepositories.findIndex(
        (repository) => repository.id === targetId
      );
      if (targetIndex >= 0) {
        insertIndex = position === "after" ? targetIndex + 1 : targetIndex;
      }
    }
    activeRepositories.splice(insertIndex, 0, moved);

    // v4：显示顺序由每个工作区的 orders 决定，顶层数组顺序不再承载显示语义。
    // 乐观更新必须写入 orders[当前工作区]，否则重绘仍按旧顺序排，看起来像没生效。
    const previousOrders = activeRepositories.map((repository) => ({
      repository,
      order: repository.orders?.[workspaceId]
    }));
    activeRepositories.forEach((repository, index) => {
      repository.orders = repository.orders || {};
      repository.orders[workspaceId] = index;
    });
    renderRepoList();

    try {
      await api("/api/repositories/reorder", {
        method: "POST",
        body: {
          workspaceId,
          ids: activeRepositories.map((repository) => repository.id)
        }
      });
    } catch (error) {
      for (const { repository, order } of previousOrders) {
        if (order === undefined) {
          delete repository.orders[workspaceId];
        } else {
          repository.orders[workspaceId] = order;
        }
      }
      renderRepoList();
      showToast("仓库排序保存失败", error.message, "error");
    }
  }

  // 行内重命名的一行 HTML。保持为纯函数，便于测试直接加载真实源码断言。
  // 编辑态不再渲染切换按钮，避免在 <button> 里嵌输入框。
  function workspacePickerRowHtml(workspace, count, active, editing) {
    const label = escapeHtml(workspace.name);
    const rowClass = `workspace-dropdown-row ${active ? "active" : ""} ${
      editing ? "editing" : ""
    }`;
    if (editing) {
      return `
        <div class="${rowClass}" data-workspace-row="${workspace.id}">
          <div class="workspace-dropdown-item editing">
            ${icon("layers")}
            <input
              class="workspace-name-input"
              data-workspace-name-input="${workspace.id}"
              value="${label}"
              maxlength="60"
              aria-label="工作区名称"
              autocomplete="off"
            />
            <span class="workspace-dropdown-item-count">${count}</span>
          </div>
          <button
            class="workspace-dropdown-rename confirm"
            type="button"
            data-workspace-rename-confirm="${workspace.id}"
            aria-label="保存 ${label} 的名称"
            title="保存名称"
          >${icon("check")}</button>
        </div>
      `;
    }
    return `
      <div
        class="${rowClass}"
        data-workspace-row="${workspace.id}"
        data-workspace-drag="${workspace.id}"
        draggable="true"
      >
        <span
          class="workspace-drag-handle"
          aria-hidden="true"
          title="拖拽调整工作区顺序"
        >${icon("grip-vertical")}</span>
        <button
          class="workspace-dropdown-item"
          type="button"
          role="menuitem"
          data-workspace-switch="${workspace.id}"
          draggable="true"
        >
          ${active ? icon("check") : icon("layers")}
          <span class="workspace-dropdown-item-name">${label}</span>
          <span class="workspace-dropdown-item-count">${count}</span>
        </button>
        <button
          class="workspace-dropdown-rename"
          type="button"
          data-workspace-inline-rename="${escapeHtml(workspace.id)}"
          aria-label="重命名 ${label}"
          title="重命名"
        >${icon("pencil")}</button>
      </div>
    `;
  }

  function renderWorkspacePicker(activeRepositories) {
    const optionData = state.workspaces.map((workspace) => ({
      id: workspace.id,
      name: workspace.name,
      count: state.repositories.filter(
        (repository) => isRepoInWorkspace(repository, workspace.id)
      ).length,
      editing: workspace.id === state.workspaceEditingId
    }));
    const activeWorkspace = getActiveWorkspace();
    elements.activeWorkspaceName.textContent =
      activeWorkspace?.name || "未选择工作区";
    elements.activeWorkspaceRepoCount.textContent = String(
      activeRepositories.length
    );
    const signature = JSON.stringify({
      activeWorkspaceId: state.activeWorkspaceId,
      workspaceEditingId: state.workspaceEditingId,
      optionData
    });
    if (signature !== state.workspaceSelectSignature) {
      elements.workspaceDropdownList.innerHTML = optionData
        .map((workspace) =>
          workspacePickerRowHtml(
            workspace,
            workspace.count,
            workspace.id === state.activeWorkspaceId,
            workspace.editing
          )
        )
        .join("");
      state.workspaceSelectSignature = signature;
    }
    if (state.workspaceEditingId) {
      const input = elements.workspaceDropdownList.querySelector(
        '[data-workspace-name-input]'
      );
      input?.focus();
      input?.select();
    }
  }

  // 工作区下拉的拖拽排序：顺序由 state.workspaces 的数组顺序承载，
  // 与仓库排序（orders[workspaceId]）是两套独立数据。
  function handleWorkspaceDragStart(event) {
    // 行内重命名时禁止拖拽：拖拽会重绘列表并让输入框失焦，误触发改名保存。
    if (state.workspaceEditingId) {
      event.preventDefault();
      return;
    }
    const row = event.target.closest("[data-workspace-drag]");
    if (!row) {
      return;
    }
    state.draggingWorkspaceId = row.dataset.workspaceDrag;
    row.classList.add("dragging");
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", state.draggingWorkspaceId);
    }
  }

  function handleWorkspaceDragOver(event) {
    if (!state.draggingWorkspaceId) {
      return;
    }
    const row = event.target.closest("[data-workspace-drag]");
    clearWorkspaceDropMarkers();
    if (!row || row.dataset.workspaceDrag === state.draggingWorkspaceId) {
      state.workspaceDragOverId = "";
      state.workspaceDragOverPosition = "";
      return;
    }
    event.preventDefault();
    const rect = row.getBoundingClientRect();
    const position =
      event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    row.classList.add(`drag-over-${position}`);
    state.workspaceDragOverId = row.dataset.workspaceDrag;
    state.workspaceDragOverPosition = position;
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
  }

  function handleWorkspaceDrop(event) {
    if (!state.draggingWorkspaceId) {
      return;
    }
    event.preventDefault();
    const sourceId = state.draggingWorkspaceId;
    const targetId =
      state.workspaceDragOverId ||
      event.target.closest("[data-workspace-drag]")?.dataset.workspaceDrag ||
      "";
    const position = state.workspaceDragOverPosition || "after";
    // 拖拽结束浏览器仍可能补一次 click，别让它把工作区切走。
    state.suppressWorkspaceClickUntil = Date.now() + 300;
    clearWorkspaceDragState();
    moveWorkspaceOrder(sourceId, targetId, position);
  }

  function clearWorkspaceDropMarkers() {
    elements.workspaceDropdownList
      .querySelectorAll(".drag-over-before, .drag-over-after")
      .forEach((item) =>
        item.classList.remove("drag-over-before", "drag-over-after")
      );
  }

  function clearWorkspaceDragState() {
    state.draggingWorkspaceId = "";
    state.workspaceDragOverId = "";
    state.workspaceDragOverPosition = "";
    elements.workspaceDropdownList
      .querySelectorAll(".dragging, .drag-over-before, .drag-over-after")
      .forEach((item) =>
        item.classList.remove(
          "dragging",
          "drag-over-before",
          "drag-over-after"
        )
      );
  }

  async function moveWorkspaceOrder(sourceId, targetId, position) {
    const previous = state.workspaces.slice();
    const workspaces = state.workspaces.slice();
    const sourceIndex = workspaces.findIndex(
      (workspace) => workspace.id === sourceId
    );
    if (sourceIndex < 0) {
      return;
    }
    const [moved] = workspaces.splice(sourceIndex, 1);
    let insertIndex = workspaces.length;
    if (targetId) {
      const targetIndex = workspaces.findIndex(
        (workspace) => workspace.id === targetId
      );
      if (targetIndex >= 0) {
        insertIndex = position === "after" ? targetIndex + 1 : targetIndex;
      }
    }
    workspaces.splice(insertIndex, 0, moved);

    // 先乐观重排再落盘：服务端失败时整体回滚，避免界面顺序与文件不一致。
    state.workspaces = workspaces;
    refreshWorkspacePicker();
    try {
      const result = await api("/api/workspaces/reorder", {
        method: "POST",
        body: { ids: workspaces.map((workspace) => workspace.id) }
      });
      if (Array.isArray(result?.workspaces) && result.workspaces.length) {
        state.workspaces = result.workspaces;
        refreshWorkspacePicker();
      }
    } catch (error) {
      state.workspaces = previous;
      refreshWorkspacePicker();
      showToast("工作区排序保存失败", error.message, "error");
    }
  }

  function refreshWorkspacePicker() {
    state.workspaceSelectSignature = "";
    renderWorkspacePicker(getActiveRepositories());
  }

  function startInlineWorkspaceRename(workspaceId) {
    if (
      state.workspaceRenameBusy ||
      !state.workspaces.some((workspace) => workspace.id === workspaceId)
    ) {
      return;
    }
    state.workspaceEditingId = workspaceId;
    refreshWorkspacePicker();
  }

  function cancelInlineWorkspaceRename() {
    if (!state.workspaceEditingId) {
      return;
    }
    state.workspaceEditingId = "";
    refreshWorkspacePicker();
  }

  async function commitInlineWorkspaceRename(workspaceId) {
    if (
      state.workspaceRenameBusy ||
      state.workspaceEditingId !== workspaceId
    ) {
      return;
    }
    const input = elements.workspaceDropdownList.querySelector(
      `[data-workspace-name-input="${workspaceId}"]`
    );
    const name = input?.value.trim();
    if (!name) {
      showToast("请输入工作区名称", "名称不能为空。", "warning");
      input?.focus();
      return;
    }
    const workspace = state.workspaces.find(
      (item) => item.id === workspaceId
    );
    if (!workspace) {
      cancelInlineWorkspaceRename();
      return;
    }
    if (name === workspace.name) {
      cancelInlineWorkspaceRename();
      return;
    }
    // 先把编辑态收掉：失焦、重复点确认按钮都不会再发第二次请求。
    state.workspaceEditingId = "";
    state.workspaceRenameBusy = true;
    try {
      const result = await api(`/api/workspaces/${encodeURIComponent(workspaceId)}`, {
        method: "PATCH",
        body: { name }
      });
      workspace.name = result.workspace.name;
      refreshWorkspacePicker();
      showToast("工作区已重命名", result.workspace.name, "success");
    } catch (error) {
      refreshWorkspacePicker();
      showToast("工作区重命名失败", error.message, "error");
    } finally {
      state.workspaceRenameBusy = false;
    }
  }

  function openWorkspaceDropdown() {
    elements.workspaceDropdown.hidden = false;
    elements.workspaceSwitcher.setAttribute("aria-expanded", "true");
  }

  function closeWorkspaceDropdown() {
    elements.workspaceDropdown.hidden = true;
    elements.workspaceSwitcher.setAttribute("aria-expanded", "false");
  }

  function renderMain() {
    const repository = getSelectedRepository();
    const noRepository = !repository;
    elements.workspace.classList.toggle("no-context", noRepository);
    elements.contextPanel.hidden = noRepository;
    elements.emptyState.hidden = !noRepository;
    elements.loadingState.hidden =
      noRepository || !state.detailLoading || Boolean(state.errors.get(repository.id));
    elements.repoErrorState.hidden =
      noRepository || !state.errors.has(repository.id);
    elements.repoView.hidden =
      noRepository ||
      state.detailLoading ||
      Boolean(state.errors.get(repository.id)) ||
      !state.detail;

    if (noRepository) {
      const workspace = getActiveWorkspace();
      const activeRepositories = getActiveRepositories();
      if (workspace && !activeRepositories.length) {
        elements.emptyTitle.textContent = `${workspace.name} 还没有仓库`;
        elements.emptyDescription.textContent =
          "添加 Git 仓库或扫描目录，把多个仓库放进当前工作区统一管理。";
      } else {
        elements.emptyTitle.textContent = "把常用仓库放进同一个视图";
        elements.emptyDescription.textContent =
          "添加一个仓库，或扫描上级目录。GitDeck 会汇总分支、未提交改动和领先/落后状态。";
      }
      return;
    }

    if (state.errors.has(repository.id)) {
      elements.repoErrorMessage.textContent = state.errors.get(repository.id);
      return;
    }

    if (!state.detail || state.detailLoading) {
      return;
    }

    renderRepositoryView();
  }

  function renderRepositoryView() {
    const { repository, summary, commits, branches, stashes, remotes } =
      state.detail;
    elements.repoName.textContent = repository.name;
    elements.repoPath.textContent = repository.path;
    elements.repoPath.title = repository.path;
    elements.repoStateChip.textContent = summary.counts.total
      ? `${summary.counts.total} 项未提交`
      : "工作区干净";
    elements.repoStateChip.className = `state-chip ${
      summary.counts.total ? "dirty" : ""
    }`;

    const currentBranchName = summary.branch || "detached";
    const branchOptions = branches.length
      ? branches
      : summary.branch
        ? [{ name: summary.branch, current: true }]
        : [];
    elements.branchSelect.innerHTML = branchOptions
      .map(
        (branch) =>
          `<option value="${escapeHtml(branch.name)}" ${
            branch.name === currentBranchName ? "selected" : ""
          }>${escapeHtml(branch.name)}</option>`
      )
      .join("");

    elements.syncBlock.innerHTML = `
      <span class="sync-item">
        ${icon("arrow-up")}
        <strong>${summary.ahead}</strong>
      </span>
      <span class="sync-item">
        ${icon("arrow-down")}
        <strong>${summary.behind}</strong>
      </span>
      <span class="sync-upstream" title="${escapeHtml(summary.upstream)}">
        ${escapeHtml(summary.upstream || "未设置上游")}
      </span>
    `;

    elements.statusMetrics.innerHTML = `
      <span class="metric"><strong>${summary.counts.staged}</strong><span>暂存</span></span>
      <span class="metric"><strong>${summary.counts.unstaged}</strong><span>未暂存</span></span>
      <span class="metric"><strong>${summary.counts.untracked}</strong><span>未跟踪</span></span>
      ${
        summary.counts.unmerged
          ? `<span class="metric"><strong>${summary.counts.unmerged}</strong><span>冲突</span></span>`
          : ""
      }
    `;
    elements.changesTabCount.textContent = String(summary.counts.total);

    document.querySelectorAll("[data-repo-tab]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.repoTab === state.activeTab
      );
    });
    elements.changesView.hidden = state.activeTab !== "changes";
    elements.historyView.hidden = state.activeTab !== "history";
    elements.commitDetailView.hidden = state.activeTab !== "commit";

    if (state.activeTab === "changes") {
      renderChanges(summary);
    } else if (state.activeTab === "history") {
      renderHistory(commits);
    } else {
      renderCommitDetail();
      ensureCommitDetail();
    }
    renderContextView();
    ensureContextHistory();
    renderBranchList(branches);
    renderStashList(stashes);
    renderRemoteList(remotes);
  }

  function renderChanges(summary) {
    if (state.solutionFilter) {
      renderSolutionView();
      return;
    }
    const entries = collectChangedEntries(summary);
    const availablePaths = new Set(entries.map((entry) => entry.path));
    for (const selectedPath of state.selectedFiles) {
      if (!availablePaths.has(selectedPath)) {
        state.selectedFiles.delete(selectedPath);
      }
    }
    const visibleEntries = getVisibleEntries(entries);
    elements.explorerCount.textContent = String(visibleEntries.length);
    elements.fileFilterBar.querySelectorAll("[data-file-filter]").forEach(
      (button) => {
        button.classList.toggle(
          "active",
          button.dataset.fileFilter === state.fileFilter
        );
      }
    );
    updateFileSortButtons();

    const activeEntry = state.selectedFile
      ? entries.find((entry) => entry.path === state.selectedFile.path)
      : null;
    if (activeEntry) {
      const previousSource = state.selectedFile.staged;
      Object.assign(state.selectedFile, activeEntry);
      if (previousSource !== activeEntry.staged && state.previewMode === "diff") {
        state.previewKey = "";
      }
    } else if (entries.length) {
      state.selectedFile = entries[0];
      state.previewKey = "";
      resetEditor();
    } else {
      state.selectedFile = null;
      state.previewKey = "";
      resetEditor();
    }

    renderFileTree(visibleEntries);
    renderPreviewHeader();
    if (state.selectedFile) {
      const previewKey = getPreviewKey();
      if (previewKey !== state.previewKey) {
        loadFilePreview();
      }
    } else {
      state.previewRequest += 1;
      elements.previewPath.textContent = "选择一个文件";
      elements.previewActions.innerHTML = "";
      elements.filePreview.innerHTML = `
        <div class="preview-placeholder">
          ${icon("eye")}
          <strong>${entries.length ? "没有符合筛选条件的文件" : "工作区是干净的"}</strong>
          <span>${entries.length ? "切换上方筛选条件查看其他改动。" : "当前分支没有未提交文件。"}</span>
        </div>
      `;
    }

    const draft = getDraft();
    if (elements.commitMessage.value !== draft.message) {
      elements.commitMessage.value = draft.message;
    }
    elements.amendCheckbox.checked = draft.amend;
    elements.stagedBadge.textContent = `${summary.counts.staged} 个已暂存`;
    elements.stagedBadge.classList.toggle("empty", summary.counts.staged === 0);
    updateComposerState();
  }

  function collectChangedEntries(summary) {
    const entries = new Map();
    const add = (file, group) => {
      let entry = entries.get(file.path);
      if (!entry) {
        entry = {
          path: file.path,
          originalPath: file.originalPath || "",
          groups: new Set(),
          files: {}
        };
        entries.set(file.path, entry);
      }
      entry.groups.add(group);
      entry.files[group] = file;
    };

    summary.staged.forEach((file) => add(file, "staged"));
    summary.unstaged.forEach((file) => add(file, "unstaged"));
    summary.untracked.forEach((file) => add(file, "untracked"));
    summary.unmerged.forEach((file) => add(file, "unmerged"));

    return [...entries.values()]
      .map((entry) => {
        const primaryGroup = entry.groups.has("unmerged")
          ? "unmerged"
          : entry.groups.has("untracked")
            ? "untracked"
            : entry.groups.has("unstaged")
              ? "unstaged"
              : "staged";
        return {
          ...entry,
          primaryGroup,
          file: entry.files[primaryGroup],
          staged:
            entry.groups.has("staged") &&
            !entry.groups.has("unstaged") &&
            !entry.groups.has("untracked")
        };
      })
      .sort(compareFileEntries);
  }

  function makeSolutionKey(repositoryId, relativePath) {
    return `${repositoryId}::${relativePath}`;
  }

  function toSolutionEntry(item) {
    const repository = state.repositories.find(
      (entry) => entry.id === item.repositoryId
    );
    return {
      path: item.display,
      relativePath: item.path,
      repositoryId: item.repositoryId,
      repositoryName: repository?.name || "当前仓库",
      solutionKey: item.key,
      groups: new Set(),
      solution: true
    };
  }

  function findSolutionByKey(key) {
    return state.solutionCatalog.find((item) => item.key === key) || null;
  }

  // 只扫描当前选中仓库根目录第一层的 .sln，不碰其它仓库。
  // 结果按仓库 id 缓存在内存里，切回已扫过的仓库不必再读磁盘；
  // 只有「重新扫描」会清掉当前仓库缓存。请求失败绝不能伪装成「目录下没有 .sln」。
  async function fetchSolutions({ force = false } = {}) {
    const repositoryId = state.selectedId;
    if (!repositoryId) {
      return;
    }
    const requestId = ++state.solutionsRequest;
    if (force) {
      state.solutionCache.delete(repositoryId);
    }
    state.solutionsError = "";
    state.solutionsLoading = true;
    renderChanges(state.detail?.summary);

    const failures = [];
    if (!state.solutionCache.has(repositoryId)) {
      try {
        const data = await api(
          `/api/repositories/${repositoryId}/solutions`,
          { method: "GET" }
        );
        if (requestId !== state.solutionsRequest) {
          return;
        }
        state.solutionCache.set(
          repositoryId,
          Array.isArray(data.solutions) ? data.solutions : []
        );
      } catch (error) {
        if (requestId !== state.solutionsRequest) {
          return;
        }
        failures.push(error?.message || "读取失败");
      }
    }
    if (requestId !== state.solutionsRequest) {
      return;
    }

    state.solutionsLoading = false;
    state.solutionsError = /接口不存在|404/.test(failures[0] || "")
      ? "GitDeck 服务仍是旧版本，缺少解决方案接口。请重新运行 .\\start.cmd 重启服务后再试。"
      : failures.length
        ? `读取当前仓库解决方案失败：${failures[0]}`
        : "";
    if (state.solutionsError) {
      showToast("解决方案读取异常", state.solutionsError, "error");
    }
    buildSolutionCatalog();
    renderChanges(state.detail?.summary);
  }

  function buildSolutionCatalog() {
    const catalog = [];
    const repositoryId = state.selectedId;
    const paths = state.solutionCache.get(repositoryId) || [];
    for (const relative of paths) {
      catalog.push({
        key: makeSolutionKey(repositoryId, relative),
        repositoryId,
        path: relative,
        display: relative,
        current: true
      });
    }
    catalog.sort((left, right) =>
      left.path.localeCompare(right.path, "zh-CN")
    );
    state.solutionCatalog = catalog;
  }

  function getVisibleSolutions() {
    const keyword = state.solutionSearch.trim().toLowerCase();
    if (!keyword) {
      return state.solutionCatalog;
    }
    return state.solutionCatalog.filter((item) =>
      item.path.toLowerCase().includes(keyword)
    );
  }

  function getVisibleEntries(entries) {
    if (!entries) {
      entries = state.solutionFilter
        ? getVisibleSolutions().map(toSolutionEntry)
        : collectChangedEntries(
            state.detail?.summary || {
              staged: [],
              unstaged: [],
              untracked: [],
              unmerged: []
            }
          );
    }
    // 解决方案模式：展示跨仓库汇总的 .sln 列表，与 git 状态无关，
    // 不再受「全部/未暂存/已暂存/未跟踪」状态筛选约束。
    if (state.solutionFilter) {
      return entries;
    }
    return entries.filter((entry) => {
      return (
        state.fileFilter === "all" || entry.groups.has(state.fileFilter)
      );
    });
  }

  // 解决方案模式：自己渲染跨仓库的快捷列表，不复用变更文件树，
  // 避免把「仓库名 / 批量勾选 / 状态筛选」混进同一个视图。
  function renderSolutionView() {
    const visible = getVisibleSolutions();
    const entries = visible.map(toSolutionEntry);
    elements.explorerCount.textContent = state.solutionsError
      ? "!"
      : String(visible.length);
    // 这里不走 renderFileTree()，需要自己同步视图切换按钮与 solution-mode class。
    updateFileViewToggle();

    elements.fileFilterBar.querySelectorAll("[data-file-filter]").forEach(
      (button) => button.classList.remove("active")
    );

    if (
      !state.selectedFile ||
      !visible.some((item) => item.key === state.selectedFile.solutionKey)
    ) {
      state.selectedFile = entries.length ? entries[0] : null;
      state.previewKey = "";
      resetEditor();
    }

    elements.fileGroups.innerHTML = renderSolutionList(visible);
    renderPreviewHeader();

    renderSolutionPreview();
  }

  // 只重建右侧预览区。单击选中时绝不能重建左侧列表 DOM：浏览器要求
  // 双击的两次 click 落在同一个元素上，重建列表会让 dblclick 彻底丢失，
  // 表现为「双击 .sln 没有任何反应」。
  function renderSolutionPreview() {
    if (state.solutionsLoading) {
      elements.filePreview.innerHTML = `
        <div class="preview-placeholder">
          ${icon("search")}
          <strong>正在扫描解决方案</strong>
          <span>正在扫描当前仓库根目录的 .sln 文件…</span>
        </div>
      `;
      return;
    }
    if (state.solutionsError) {
      elements.filePreview.innerHTML = `
        <div class="preview-placeholder">
          ${icon("alert")}
          <strong>无法读取解决方案列表</strong>
          <span>${escapeHtml(state.solutionsError)}</span>
        </div>
      `;
      return;
    }
    if (state.selectedFile) {
      elements.filePreview.innerHTML = `
        <div class="preview-placeholder">
          ${icon("external-link")}
          <strong>Visual Studio 解决方案</strong>
          <span>${escapeHtml(state.selectedFile.repositoryName)}</span>
          <span>${escapeHtml(state.selectedFile.relativePath)}</span>
          <span>双击列表项，或点击上方「用 Visual Studio 打开」。</span>
        </div>
      `;
      return;
    }
    const filtered = state.solutionCatalog.length > 0;
    elements.filePreview.innerHTML = `
      <div class="preview-placeholder">
        ${icon("search")}
        <strong>${filtered ? "没有匹配的解决方案" : "没有找到 .sln 文件"}</strong>
        <span>${
          filtered
            ? "换个关键字，或点「重新扫描」重试。"
            : "仅扫描当前仓库根目录第一层（不递归子目录）；子目录里的 .sln 不会列出。"
        }</span>
      </div>
    `;
  }

  // 单击只切选中态 + 刷新右侧预览，列表节点保持不变，双击才能成立。
  function selectSolutionItem(key) {
    const item = findSolutionByKey(key);
    if (!item) {
      return;
    }
    state.selectedFile = toSolutionEntry(item);
    state.previewMode = "diff";
    state.previewKey = "";
    resetEditor();
    elements.fileGroups.querySelectorAll("[data-solution-key]").forEach(
      (row) => row.classList.toggle("selected", row.dataset.solutionKey === key)
    );
    renderPreviewHeader();
    renderSolutionPreview();
  }

  // 真实鼠标双击会先派发两次 click（第二次 detail=2）再派发 dblclick；
  // 两条路径都指向这里，用短时去重保证只打开一次。
  let lastSolutionOpen = { key: "", at: 0 };
  function requestOpenSolution(key) {
    const now = Date.now();
    if (lastSolutionOpen.key === key && now - lastSolutionOpen.at < 800) {
      return;
    }
    lastSolutionOpen = { key, at: now };
    const item = findSolutionByKey(key);
    if (item) {
      openInVisualStudio(item);
    }
  }

  function renderSolutionList(items) {
    if (state.solutionsLoading && !items.length) {
      return `
        <div class="solution-list-empty">
          ${icon("search")}
          <span>正在扫描当前仓库根目录的 .sln 文件…</span>
        </div>
      `;
    }
    if (state.solutionsError && !items.length) {
      return `
        <div class="solution-list-empty group-empty-error">
          ${icon("alert")}
          <span>${escapeHtml(state.solutionsError)}</span>
        </div>
      `;
    }
    if (!items.length) {
      const filtered = state.solutionCatalog.length > 0;
      return `
        <div class="solution-list-empty">
          ${icon("search")}
          <strong>${filtered ? "没有匹配的解决方案" : "没有找到 .sln 文件"}</strong>
          <span>${
            filtered
              ? "换个关键字，或点「重新扫描」重试。"
              : "仅扫描当前仓库根目录第一层（不递归子目录）；点「重新扫描」重试。"
          }</span>
          <button
            type="button"
            class="button button-quiet"
            data-solution-${filtered ? "clear-filters" : "rescan"}
          >${filtered ? "清空筛选" : "重新扫描"}</button>
        </div>
      `;
    }
    const rows = items
      .map((item) => {
        const active = state.selectedFile?.solutionKey === item.key;
        return `
          <button
            type="button"
            class="solution-row ${active ? "selected" : ""}"
            data-solution-key="${escapeHtml(item.key)}"
            data-solution-select="${escapeHtml(item.key)}"
            title="${escapeHtml(`${item.path}　双击用 Visual Studio 打开`)}"
          >
            <span class="solution-path">${escapeHtml(item.path)}</span>
            <span class="solution-vs-badge">VS</span>
          </button>
        `;
      })
      .join("");
    return `
      <div class="solution-list">
        <div class="solution-list-head">
          当前仓库共 ${items.length} 个 · 仅根目录第一层 · 双击用 VS 打开
        </div>
        ${rows}
      </div>
    `;
  }

  function updateSolutionToolbar() {
    if (!elements.solutionToolbar) {
      return;
    }
    elements.solutionToolbar.hidden = !state.solutionFilter;
    if (!state.solutionFilter) {
      return;
    }
    if (
      elements.solutionSearchInput &&
      elements.solutionSearchInput.value !== state.solutionSearch
    ) {
      elements.solutionSearchInput.value = state.solutionSearch;
    }
  }

  function renderFileTree(entries) {
    // 刷新后部分文件可能已提交/消失，把它们从选区里剔掉，
    // 避免下一次点勾选框时把已不存在的路径算进来。
    const available = new Set(entries.map((entry) => entry.path));
    for (const filePath of state.fileRangeSelection) {
      if (!available.has(filePath)) {
        state.fileRangeSelection.delete(filePath);
      }
    }
    if (state.fileRangeAnchor && !available.has(state.fileRangeAnchor)) {
      state.fileRangeAnchor = null;
    }
    updateFileViewToggle();
    updateBatchSelectionUi(entries);
    if (!entries.length) {
      elements.fileGroups.innerHTML = `
        <div class="group-empty">
          ${icon("search")}
          <span>没有符合当前筛选条件的文件</span>
        </div>
      `;
      updateRangeHint();
      return;
    }

    if (state.fileTreeMode === "flat") {
      elements.fileGroups.innerHTML = renderFlatFileList(entries);
      applyFileRangeHighlight();
      return;
    }

    const root = { directories: new Map(), files: [] };
    for (const entry of entries) {
      const segments = entry.path.split("/");
      let node = root;
      let folderPath = "";
      for (let index = 0; index < segments.length - 1; index += 1) {
        const segment = segments[index];
        folderPath = folderPath ? `${folderPath}/${segment}` : segment;
        if (!node.directories.has(segment)) {
          node.directories.set(segment, {
            directories: new Map(),
            files: []
          });
        }
        node = node.directories.get(segment);
      }
      node.files.push(entry);
    }
    elements.fileGroups.innerHTML = renderTreeNode(root, 0, "");
    applyFileRangeHighlight();
  }

  function updateFileViewToggle() {
    const flat = state.fileTreeMode === "flat";
    const nextMode = flat ? "文件夹视图" : "平铺视图";
    elements.fileTreeTitle.textContent = flat ? "文件列表" : "目录树";
    elements.fileViewToggle.innerHTML = `
      ${icon(flat ? "list" : "folder")}
      <span>${flat ? "平铺" : "文件夹"}</span>
    `;
    elements.fileViewToggle.title = `切换为${nextMode}`;
    elements.fileViewToggle.setAttribute(
      "aria-label",
      `切换为${nextMode}`
    );
    if (elements.solutionFilterToggle) {
      elements.solutionFilterToggle.classList.toggle(
        "active",
        state.solutionFilter
      );
      elements.solutionFilterToggle.setAttribute(
        "aria-pressed",
        String(state.solutionFilter)
      );
    }
    if (elements.changesView) {
      elements.changesView.classList.toggle(
        "solution-mode",
        state.solutionFilter
      );
    }
    updateSolutionToolbar();
  }

  // Shift 框选：范围严格按「当前可见顺序」截取（已含筛选、树视图与折叠状态），
  // 平铺与目录树两种视图下都和屏幕上看到的顺序一致。
  function computeFileRange(visiblePaths, anchorPath, targetPath) {
    const anchor = visiblePaths.indexOf(anchorPath);
    const target = visiblePaths.indexOf(targetPath);
    if (anchor < 0) {
      return target < 0 ? [] : [targetPath];
    }
    if (target < 0) {
      return [];
    }
    return visiblePaths.slice(
      Math.min(anchor, target),
      Math.max(anchor, target) + 1
    );
  }

  // 点勾选框时决定作用范围：命中已框选的行则整段统一成「点击行的新状态」；
  // Shift + 点勾选框则以锚点现算一段；范围外点击只切自己并结束框选。
  function resolveFileCheckTargets({
    visiblePaths,
    rangeSelection,
    clickedPath,
    isSelected,
    anchorPath,
    shiftKey
  }) {
    let range = [...rangeSelection];
    if (shiftKey && anchorPath) {
      range = computeFileRange(visiblePaths, anchorPath, clickedPath);
    }
    const inRange = range.length > 1 && range.includes(clickedPath);
    return {
      paths: inRange
        ? range.filter((item) => visiblePaths.includes(item))
        : [clickedPath],
      checked: !isSelected,
      keepRange: inRange
    };
  }

  // getClientRects() 为空说明该行在折叠的目录里，不能参与框选，
  // 否则用户会误勾到屏幕上根本看不到的文件。
  function getVisibleFilePaths() {
    return [...elements.fileGroups.querySelectorAll("[data-file-select]")]
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => button.dataset.fileSelect);
  }

  function updateRangeHint() {
    const count = elements.batchSelectionCount;
    if (!count) {
      return;
    }
    const rangeSize = state.fileRangeSelection.size;
    count.textContent =
      rangeSize > 1
        ? `已选 ${state.selectedFiles.size} · 范围 ${rangeSize} 个`
        : `已选 ${state.selectedFiles.size}`;
    count.title =
      rangeSize > 1
        ? "点范围内任一勾选框即可批量勾选 / 取消；按 Esc 或点范围外清除框选"
        : "点文件行选定起点，按住 Shift 点另一行可框选一段，再点勾选框批量应用";
  }

  function applyFileRangeHighlight() {
    const range = state.fileRangeSelection;
    elements.fileGroups.querySelectorAll(".tree-file-row").forEach((row) => {
      const check = row.querySelector("[data-file-select]");
      row.classList.toggle(
        "range-selected",
        Boolean(check && range.has(check.dataset.fileSelect))
      );
    });
    updateRangeHint();
  }

  function resetFileRange(anchorPath = null) {
    state.fileRangeSelection.clear();
    state.fileRangeAnchor = anchorPath;
    elements.fileGroups
      .querySelectorAll(".tree-file-row.range-selected")
      .forEach((row) => row.classList.remove("range-selected"));
    updateRangeHint();
  }

  function handleFileRangeClick(filePath) {
    const paths = getVisibleFilePaths();
    if (!paths.includes(filePath)) {
      return;
    }
    const anchor =
      state.fileRangeAnchor || state.selectedFile?.path || filePath;
    state.fileRangeAnchor = anchor;
    state.fileRangeSelection = new Set(
      computeFileRange(paths, anchor, filePath)
    );
    // 只切 class，不重建列表：否则在途的双击 / 焦点都会丢。
    applyFileRangeHighlight();
  }

  function syncFileCheckButtons() {
    elements.fileGroups
      .querySelectorAll("[data-file-select]")
      .forEach((button) => {
        const filePath = button.dataset.fileSelect;
        const selected = state.selectedFiles.has(filePath);
        button.classList.toggle("checked", selected);
        button.setAttribute("aria-pressed", String(selected));
        button.setAttribute(
          "aria-label",
          `${selected ? "取消选择" : "选择"} ${filePath}`
        );
        button.innerHTML = selected ? icon("check") : "";
      });
  }

  function renderFlatFileList(entries) {
    return [...entries]
      .sort(compareFileEntries)
      .map((entry) => {
        const status = fileStatus(entry.file, entry.primaryGroup);
        const batchSelected = state.selectedFiles.has(entry.path);
        const note =
          entry.groups.size > 1
            ? "暂存 + 工作区"
            : entry.groups.has("staged")
              ? "已暂存"
              : entry.groups.has("untracked")
                ? "未跟踪"
                : "工作区";
        const solution = isSolutionFile(entry.path);
        return `
          <div
            class="tree-file-row flat-file-row ${
              state.selectedFile?.path === entry.path ? "selected" : ""
            } ${solution ? "solution-file" : ""}"
            title="${escapeHtml(
              solution
                ? `${entry.path}　双击用 Visual Studio 打开`
                : entry.path
            )}"
          >
            <button
              class="tree-file-check ${batchSelected ? "checked" : ""}"
              type="button"
              data-file-select="${escapeHtml(entry.path)}"
              aria-label="${batchSelected ? "取消选择" : "选择"} ${escapeHtml(entry.path)}"
              aria-pressed="${batchSelected}"
            >${batchSelected ? icon("check") : ""}</button>
            <button
              class="tree-file-open"
              type="button"
              data-preview-file="${escapeHtml(entry.path)}"
            >
              <span
                class="file-status ${status.className}"
                title="${escapeHtml(status.label)}"
                aria-label="${escapeHtml(status.label)}"
              >${escapeHtml(status.letter)}</span>
              <span class="flat-file-path">${escapeHtml(entry.path)}</span>
              <span class="tree-file-note">${escapeHtml(note)}</span>
            </button>
          </div>
        `;
      })
      .join("");
  }

  function updateBatchSelectionUi(visibleEntries) {
    const selectedCount = state.selectedFiles.size;
    const allVisibleSelected =
      visibleEntries.length > 0 &&
      visibleEntries.every((entry) => state.selectedFiles.has(entry.path));
    updateRangeHint();
    elements.batchStageButton.disabled =
      selectedCount === 0 || state.batchBusy;
    elements.batchDiscardButton.disabled =
      selectedCount === 0 || state.batchBusy;
    const selectAllButton = document.querySelector("[data-file-select-all]");
    if (selectAllButton) {
      selectAllButton.textContent = allVisibleSelected
        ? "取消全选"
        : "全选当前";
      selectAllButton.disabled = visibleEntries.length === 0 || state.batchBusy;
    }
  }

  function renderTreeNode(node, depth, parentPath) {
    const folders = [...node.directories.entries()].sort((left, right) =>
      left[0].localeCompare(right[0], "zh-CN")
    );
    const files = node.files.sort(compareFileEntries);
    const folderHtml = folders
      .map(([name, child]) => {
        const folderPath = parentPath ? `${parentPath}/${name}` : name;
        const collapsed = state.collapsedFolders.has(folderPath);
        return `
          <button
            class="tree-folder-row ${collapsed ? "collapsed" : ""}"
            type="button"
            data-tree-folder="${escapeHtml(folderPath)}"
            style="--tree-depth:${depth}"
            title="${escapeHtml(folderPath)}"
          >
            ${icon("chevron-down", "tree-chevron")}
            ${icon("folder", "tree-folder-icon")}
            <span class="tree-folder-name">${escapeHtml(name)}</span>
            <span class="tree-folder-count">${countTreeFiles(child)}</span>
          </button>
          <div class="tree-folder-children" ${collapsed ? "hidden" : ""}>
            ${renderTreeNode(child, depth + 1, folderPath)}
          </div>
        `;
      })
      .join("");
    const fileHtml = files
      .map((entry) => {
        const status = fileStatus(entry.file, entry.primaryGroup);
        const name = entry.path.split("/").pop();
        const note =
          entry.groups.size > 1
            ? "暂存 + 工作区"
            : entry.groups.has("staged")
              ? "已暂存"
              : entry.groups.has("untracked")
                ? "未跟踪"
                : "工作区";
        const batchSelected = state.selectedFiles.has(entry.path);
        const solution = isSolutionFile(entry.path);
        return `
          <div
            class="tree-file-row ${
              state.selectedFile?.path === entry.path ? "selected" : ""
            } ${solution ? "solution-file" : ""}"
            style="--tree-depth:${depth}"
            title="${escapeHtml(
              solution
                ? `${entry.path}　双击用 Visual Studio 打开`
                : entry.path
            )}"
          >
            <button
              class="tree-file-check ${batchSelected ? "checked" : ""}"
              type="button"
              data-file-select="${escapeHtml(entry.path)}"
              aria-label="${batchSelected ? "取消选择" : "选择"} ${escapeHtml(entry.path)}"
              aria-pressed="${batchSelected}"
            >${batchSelected ? icon("check") : ""}</button>
            <button
              class="tree-file-open"
              type="button"
              data-preview-file="${escapeHtml(entry.path)}"
            >
              <span
                class="file-status ${status.className}"
                title="${escapeHtml(status.label)}"
                aria-label="${escapeHtml(status.label)}"
              >${escapeHtml(status.letter)}</span>
              <span class="tree-file-name">${escapeHtml(name)}</span>
              <span class="tree-file-note">${escapeHtml(note)}</span>
            </button>
          </div>
        `;
      })
      .join("");
    return folderHtml + fileHtml;
  }

  function countTreeFiles(node) {
    let count = node.files.length;
    for (const child of node.directories.values()) {
      count += countTreeFiles(child);
    }
    return count;
  }

  function renderPreviewHeader() {
    const selected = state.selectedFile;
    elements.previewPath.textContent = selected?.path || "选择一个文件";
    document.querySelectorAll("[data-preview-mode]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.previewMode === state.previewMode
      );
      button.disabled = !selected;
    });

    if (!selected) {
      elements.previewActions.innerHTML = "";
      return;
    }

    if (selected.solution) {
      elements.previewPath.textContent = selected.path;
      document.querySelectorAll("[data-preview-mode]").forEach((button) => {
        button.classList.remove("active");
        button.disabled = true;
      });
      elements.previewActions.innerHTML = `
        <button class="button button-primary solution-open-button" type="button" data-preview-action="openSolution">
          ${icon("external-link")}用 Visual Studio 打开
        </button>
      `;
      return;
    }

    const status = fileStatus(selected.file, selected.primaryGroup);
    const stageButton = selected.groups.has("staged")
      ? `
        <button class="button button-quiet" type="button" data-preview-action="unstageFile">
          ${icon("minus")}取消暂存
        </button>
      `
      : `
        <button class="button button-quiet" type="button" data-preview-action="stageFile">
          ${icon("plus")}暂存文件
        </button>
      `;
    const discardButton =
      selected.groups.has("unstaged") || selected.groups.has("untracked")
        ? `
          <button class="button button-quiet" type="button" data-preview-action="discardFile">
            ${icon("undo")}还原
          </button>
        `
        : "";
    const solutionButton = isSolutionFile(selected.path)
      ? `
        <button class="button button-primary solution-open-button" type="button" data-preview-action="openSolution">
          ${icon("external-link")}用 Visual Studio 打开
        </button>
      `
      : "";
    const editActions =
      state.previewMode === "edit"
        ? `
          <button class="button button-secondary" type="button" data-preview-action="revertEditor">
            放弃修改
          </button>
          <button class="button button-primary" type="button" data-preview-action="saveEditor">
            ${icon("save")}保存 Ctrl+S
          </button>
        `
        : `
          <button class="button button-primary" type="button" data-preview-action="edit">
            ${icon("pencil")}编辑文件
          </button>
        `;
    elements.previewActions.innerHTML = `
      <span
        class="file-status ${status.className}"
        title="${escapeHtml(status.label)}"
        aria-label="${escapeHtml(status.label)}"
      >${escapeHtml(status.letter)}</span>
      ${stageButton}
      ${discardButton}
      ${solutionButton}
      <span class="preview-status ${
        state.editor.dirty ? "dirty" : ""
      }" data-preview-status>
        ${
          state.previewLoading
            ? "读取中"
            : state.editor.dirty
              ? "有未保存修改"
              : selected.groups.has("untracked")
                ? "未跟踪文件"
                : selected.groups.has("staged") && !selected.groups.has("unstaged")
                  ? "已暂存差异"
                  : "工作区差异"
        }
      </span>
      ${editActions}
    `;
  }

  function getPreviewKey() {
    const selected = state.selectedFile;
    if (!selected) {
      return "";
    }
    return `${state.selectedId}|${selected.path}|${selected.staged ? "staged" : "worktree"}|${state.previewMode}`;
  }

  async function loadFilePreview(force = false) {
    const selected = state.selectedFile;
    if (!selected) {
      return;
    }
    const key = getPreviewKey();
    if (!force && key === state.previewKey && !state.previewLoading) {
      return;
    }
    state.previewKey = key;
    state.previewLoading = true;
    const requestId = ++state.previewRequest;
    elements.filePreview.innerHTML = `
      <div class="preview-loading">
        <div class="spinner"></div>
        <span>正在读取文件</span>
      </div>
    `;
    renderPreviewHeader();

    try {
      if (state.previewMode === "edit") {
        const file = await api(
          `/api/repositories/${state.selectedId}/file?path=${encodeURIComponent(
            selected.path
          )}`
        );
        if (requestId !== state.previewRequest) {
          return;
        }
        state.editor.content = file.content;
        state.editor.originalContent = file.content;
        state.editor.hash = file.hash;
        state.editor.lineEnding = file.lineEnding;
        state.editor.dirty = false;
        renderEditor();
      } else {
        const result = await api(
          `/api/repositories/${state.selectedId}/diff?path=${encodeURIComponent(
            selected.path
          )}&staged=${selected.staged ? "1" : "0"}`
        );
        if (requestId !== state.previewRequest) {
          return;
        }
        elements.filePreview.innerHTML = `<pre class="diff-view">${renderDiff(
          result.diff
        )}</pre>`;
      }
    } catch (error) {
      if (requestId === state.previewRequest) {
        elements.filePreview.innerHTML = `
          <div class="preview-error">
            ${icon("alert")}
            <strong>无法读取文件</strong>
            <span>${escapeHtml(error.message)}</span>
          </div>
        `;
      }
    } finally {
      if (requestId === state.previewRequest) {
        state.previewLoading = false;
        renderPreviewHeader();
      }
    }
  }

  function renderEditor() {
    elements.filePreview.innerHTML = `
      <div class="editor-shell">
        <div class="editor-toolbar">
          <span>UTF-8</span>
          <span>${state.editor.lineEnding === "\r\n" ? "CRLF" : "LF"}</span>
          <span data-editor-lines>${countEditorLines(state.editor.content)} 行</span>
          <span class="editor-dirty" data-editor-dirty>
            ${state.editor.dirty ? "未保存" : "已保存"}
          </span>
        </div>
        <textarea
          class="code-editor"
          id="codeEditor"
          spellcheck="false"
          aria-label="编辑 ${escapeHtml(state.selectedFile?.path || "文件")}"
        ></textarea>
      </div>
    `;
    const editor = document.getElementById("codeEditor");
    editor.value = state.editor.content;
    editor.focus();
    editor.setSelectionRange(0, 0);
    renderPreviewHeader();
  }

  function handleEditorInput(event) {
    if (event.target.id !== "codeEditor") {
      return;
    }
    state.editor.content = event.target.value;
    state.editor.dirty =
      state.editor.content !== state.editor.originalContent;
    const dirtyLabel = elements.filePreview.querySelector("[data-editor-dirty]");
    const lineLabel = elements.filePreview.querySelector("[data-editor-lines]");
    if (dirtyLabel) {
      dirtyLabel.textContent = state.editor.dirty ? "未保存" : "已保存";
    }
    if (lineLabel) {
      lineLabel.textContent = `${countEditorLines(state.editor.content)} 行`;
    }
    updatePreviewStatus();
  }

  function updatePreviewStatus() {
    const status = elements.previewActions.querySelector("[data-preview-status]");
    if (status) {
      status.textContent = state.editor.dirty ? "有未保存修改" : "文件已保存";
      status.classList.toggle("dirty", state.editor.dirty);
    }
  }

  function countEditorLines(content) {
    return content ? content.split("\n").length : 1;
  }

  async function saveEditor() {
    if (!state.selectedFile || state.previewMode !== "edit") {
      return;
    }
    if (!state.editor.dirty) {
      showToast("没有需要保存的修改", "编辑器内容与磁盘文件一致。", "warning");
      return;
    }
    const saveButton = elements.previewActions.querySelector(
      '[data-preview-action="saveEditor"]'
    );
    if (saveButton) {
      saveButton.disabled = true;
    }
    try {
      const result = await api(
        `/api/repositories/${state.selectedId}/file`,
        {
          method: "POST",
          body: {
            path: state.selectedFile.path,
            content: state.editor.content,
            expectedHash: state.editor.hash,
            lineEnding: state.editor.lineEnding
          }
        }
      );
      state.editor.hash = result.hash;
      state.editor.originalContent = state.editor.content;
      state.editor.dirty = false;
      state.previewKey = getPreviewKey();
      if (state.detail) {
        state.detail.summary = result.summary;
      }
      state.summaries.set(state.selectedId, result.summary);
      renderFileTree(
        collectChangedEntries(result.summary).filter(
          (entry) =>
            state.fileFilter === "all" ||
            entry.groups.has(state.fileFilter)
        )
      );
      renderPreviewHeader();
      updatePreviewStatus();
      renderGlobalSummary();
      renderRepoList();
      showToast("文件已保存", state.selectedFile.path, "success");
    } catch (error) {
      showToast("保存失败", error.message, "error");
    } finally {
      renderPreviewHeader();
    }
  }

  function revertEditorChanges() {
    state.editor.content = state.editor.originalContent;
    state.editor.dirty = false;
    renderEditor();
    showToast("已恢复", "未保存的编辑已撤销。", "success");
  }

  function resetEditor() {
    state.editor.content = "";
    state.editor.originalContent = "";
    state.editor.hash = "";
    state.editor.lineEnding = "\n";
    state.editor.dirty = false;
  }

  function resolveFileEntry(filePath) {
    const entry = collectChangedEntries(state.detail.summary).find(
      (item) => item.path === filePath
    );
    if (entry) {
      return entry;
    }
    if (state.solutionFilter) {
      const item = state.solutionCatalog.find(
        (entry) => entry.display === filePath || entry.key === filePath
      );
      if (item) {
        return toSolutionEntry(item);
      }
    }
    return null;
  }

  function requestPreviewFile(filePath) {
    if (state.editor.dirty && state.selectedFile?.path !== filePath) {
      showConfirm({
        eyebrow: "未保存修改",
        title: "切换文件并放弃编辑？",
        message: `当前文件 <strong>${escapeHtml(
          state.selectedFile?.path || ""
        )}</strong> 有未保存修改。继续切换会丢弃这些修改。`,
        confirmLabel: "放弃并切换",
        danger: true,
        onConfirm: () => {
          state.editor.dirty = false;
          state.previewMode = "diff";
          state.selectedFile = resolveFileEntry(filePath);
          state.previewKey = "";
          renderChanges(state.detail.summary);
        }
      });
      return;
    }
    state.selectedFile = resolveFileEntry(filePath);
    if (!state.selectedFile) {
      return;
    }
    state.previewMode = "diff";
    state.previewKey = "";
    resetEditor();
    renderChanges(state.detail.summary);
  }

  function isSolutionFile(filePath) {
    return Boolean(filePath) && filePath.toLowerCase().endsWith(".sln");
  }

  // target 可以是「当前仓库里的相对路径」，也可以是解决方案列表里的条目（带 repositoryId）。
  // 打开 VS 是纯启动动作，刻意不走 performRepoAction：那条路径会把仓库标记为
  // busy（其它 Git 操作进行中就会被静默丢弃），并在成功后重渲染整个详情面板，
  // 既拖慢反馈又会重建 .sln 列表。这里只发一次动作请求并独立反馈结果。
  async function openInVisualStudio(target) {
    const item = typeof target === "string" ? null : target;
    const repositoryId = item?.repositoryId || state.selectedId;
    const relativePath =
      item?.relativePath ||
      item?.path ||
      (typeof target === "string" ? target : state.selectedFile?.path);
    if (!repositoryId || !relativePath) {
      showToast(
        "无法打开解决方案",
        "没有找到解决方案所属的仓库或文件路径。",
        "error"
      );
      return;
    }
    if (!isSolutionFile(relativePath)) {
      showToast("不是解决方案文件", "只能打开 .sln 文件。", "warning");
      return;
    }
    const repository = state.repositories.find(
      (entry) => entry.id === repositoryId
    );
    // Visual Studio 首次启动可能要几十秒，先给即时反馈，避免看起来「没反应」。
    showToast(
      "正在启动 Visual Studio",
      `${repository?.name || "仓库"} / ${relativePath}`,
      "success"
    );
    try {
      const result = await api(`/api/repositories/${repositoryId}/action`, {
        method: "POST",
        body: { action: "openVisualStudio", path: relativePath }
      });
      showToast(
        "已用 Visual Studio 打开",
        result.output || relativePath,
        "success"
      );
    } catch (error) {
      showToast("打开解决方案失败", error?.message || "未知错误", "error");
    }
  }

  function requestPreviewMode(mode) {
    if (!state.selectedFile || state.previewMode === mode) {
      return;
    }
    if (mode === "diff" && state.editor.dirty) {
      showConfirm({
        eyebrow: "未保存修改",
        title: "查看差异并放弃编辑？",
        message: `当前文件 <strong>${escapeHtml(
          state.selectedFile.path
        )}</strong> 有未保存修改。继续会丢弃这些修改。`,
        confirmLabel: "放弃并查看差异",
        danger: true,
        onConfirm: () => {
          state.editor.dirty = false;
          state.previewMode = "diff";
          state.previewKey = "";
          renderChanges(state.detail.summary);
        }
      });
      return;
    }
    state.previewMode = mode;
    state.previewKey = "";
    state.previewRequest += 1;
    renderPreviewHeader();
    renderChanges(state.detail.summary);
  }

  function handlePreviewAction(action) {
    if (!state.selectedFile) {
      return;
    }
    if (action === "edit") {
      requestPreviewMode("edit");
      return;
    }
    if (action === "saveEditor") {
      saveEditor();
      return;
    }
    if (action === "revertEditor") {
      if (state.editor.dirty) {
        revertEditorChanges();
      }
      return;
    }
    if (action === "discardFile") {
      requestFileAction(action, { path: state.selectedFile.path });
      return;
    }
    if (action === "stageFile" || action === "unstageFile") {
      if (state.editor.dirty) {
        showToast("请先保存文件", "暂存会读取磁盘内容，请先保存编辑器修改。", "warning");
        return;
      }
      performRepoAction(state.selectedId, action, {
        path: state.selectedFile.path
      }).catch(() => {});
    }
    if (action === "openSolution") {
      openInVisualStudio(state.selectedFile);
    }
  }

  async function requestBatchStage() {
    const availablePaths = new Set(
      collectChangedEntries(state.detail.summary).map((entry) => entry.path)
    );
    const paths = [...state.selectedFiles].filter((filePath) =>
      availablePaths.has(filePath)
    );
    if (!paths.length) {
      showToast("没有选择文件", "勾选至少一个需要暂存的文件。", "warning");
      return;
    }
    if (
      state.editor.dirty &&
      paths.includes(state.selectedFile?.path)
    ) {
      showToast("请先保存文件", "暂存会读取磁盘内容，请先保存当前编辑。", "warning");
      return;
    }
    await performRepoAction(state.selectedId, "stageFiles", { paths });
  }

  function requestBatchDiscard() {
    const availablePaths = new Set(
      collectChangedEntries(state.detail.summary).map((entry) => entry.path)
    );
    const paths = [...state.selectedFiles].filter((filePath) =>
      availablePaths.has(filePath)
    );
    if (!paths.length) {
      showToast("没有选择文件", "勾选至少一个需要还原的文件。", "warning");
      return;
    }
    const previewPaths = paths.slice(0, 12);
    showConfirm({
      eyebrow: "批量还原",
      title: `还原选中的 ${paths.length} 个文件？`,
      message:
        "已跟踪文件会恢复为暂存区版本，未跟踪文件会被删除。此操作无法通过 GitDeck 撤销。",
      confirmLabel: `还原 ${paths.length} 个文件`,
      danger: true,
      bodyExtra: `
        <div class="batch-confirm-list">
          ${previewPaths
            .map((filePath) => `<span>${escapeHtml(filePath)}</span>`)
            .join("")}
          ${
            paths.length > previewPaths.length
              ? `<span>…另有 ${paths.length - previewPaths.length} 个文件</span>`
              : ""
          }
        </div>
      `,
      onConfirm: () => performBatchDiscard(paths)
    });
  }

  async function performBatchDiscard(paths) {
    if (state.batchBusy) {
      return;
    }
    state.batchBusy = true;
    updateBatchSelectionUi(
      collectChangedEntries(state.detail.summary).filter(
        (entry) =>
          state.fileFilter === "all" ||
          entry.groups.has(state.fileFilter)
      )
    );
    try {
      const result = await performRepoAction(
        state.selectedId,
        "discardFiles",
        { paths }
      );
      state.selectedFiles.clear();
      if (result && state.detail) {
        renderChanges(state.detail.summary);
      }
    } finally {
      state.batchBusy = false;
      if (state.detail) {
        renderChanges(state.detail.summary);
      }
    }
  }

  function fileStatus(file, group) {
    let letter =
      group === "untracked"
        ? "U"
        : group === "unmerged"
          ? "!"
          : group === "staged"
            ? file.indexStatus
            : file.worktreeStatus;
    if (letter === "." || letter === " " || !letter) {
      letter = "M";
    }
    const classMap = {
      A: "added",
      U: "added",
      D: "deleted",
      M: "modified",
      R: "modified",
      C: "modified",
      "!": "conflict"
    };
    const labelMap = {
      A: "新增",
      U: "未跟踪",
      D: "删除",
      M: "修改",
      R: "重命名",
      C: "复制",
      "!": "冲突"
    };
    return {
      letter,
      className: classMap[letter] || "",
      label: labelMap[letter] || "变更"
    };
  }

  // 按状态归并的排序权重：冲突最需要处理放最前，其次新增/未跟踪、修改、
  // 重命名、复制、删除，未知状态垫底。未跟踪(U)与新增(A)同组——对 review
  // 来说它们都是「新文件」，没必要拆开。
  const FILE_STATUS_SORT_RANK = {
    "!": 0,
    U: 1,
    A: 1,
    M: 2,
    R: 3,
    C: 4,
    D: 5
  };

  function fileStatusRank(entry) {
    if (!entry || !entry.file) {
      return 6;
    }
    const letter = fileStatus(entry.file, entry.primaryGroup).letter;
    const rank = FILE_STATUS_SORT_RANK[letter];
    return rank === undefined ? 6 : rank;
  }

  // 文件列表唯一排序入口：平铺列表、目录树内的文件、默认选中项都走它，
  // 保证三处顺序一致。状态排序时同状态内仍按路径，结果稳定可预期。
  // 倒序把状态权重与路径一起反向：状态组顺序翻转，组内路径也从后往前。
  function compareFileEntries(left, right) {
    const ascending = compareFileEntriesAscending(left, right);
    return state.fileSortDirection === "desc" ? -ascending : ascending;
  }

  function compareFileEntriesAscending(left, right) {
    if (state.fileSortMode === "status") {
      const diff = fileStatusRank(left) - fileStatusRank(right);
      if (diff !== 0) {
        return diff;
      }
    }
    return left.path.localeCompare(right.path, "zh-CN");
  }

  // 排序按钮只有「路径 / 状态」两个：点未选中的那个＝切换到该排序方式，
  // 点已选中的那个＝就地翻转正序 / 倒序，不需要第三个按钮。
  function updateFileSortButtons() {
    const descending = state.fileSortDirection === "desc";
    elements.fileFilterBar
      .querySelectorAll("[data-file-sort]")
      .forEach((button) => {
        const mode = button.dataset.fileSort === "status" ? "status" : "path";
        const active = mode === state.fileSortMode;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));

        const arrow = button.querySelector(".file-sort-arrow");
        if (arrow) {
          // 未选中的按钮保留箭头占位（CSS 里 opacity: 0），切换时不挤动布局。
          arrow.textContent = active ? (descending ? "↓" : "↑") : "↑";
        }

        const hint = fileSortHint(mode, descending, active);
        button.title = hint;
        button.setAttribute("aria-label", hint);
      });
  }

  function fileSortHint(mode, descending, active) {
    const base =
      mode === "status"
        ? "按文件状态归并：冲突 → 新增/未跟踪 → 修改 → 重命名 → 复制 → 删除，同状态内按路径"
        : "按完整路径排序";
    if (!active) {
      return `${base}，点击切换到该排序`;
    }
    return descending
      ? `${base}（当前倒序），再点一次改回正序`
      : `${base}（当前正序），再点一次改为倒序`;
  }

  function updateComposerState() {
    if (!state.detail) {
      return;
    }
    const count = state.detail.summary.counts.staged;
    const selectedCount = state.selectedFiles.size;
    const draft = getDraft();
    const canCommit =
      (selectedCount > 0 || count > 0) &&
      Boolean(draft.message.trim() || draft.amend) &&
      !state.editor.dirty;
    const button = document.querySelector('[data-action="commit"]');
    if (button) {
      button.disabled =
        !canCommit || state.busyRepositories.has(state.selectedId);
      const label = button.querySelector("span");
      if (label) {
        label.textContent =
          selectedCount > 0
            ? `提交 ${selectedCount} 个选中文件`
            : "提交到本地";
      }
    }
    elements.composerNote.classList.toggle(
      "warning",
      selectedCount === 0 && count === 0
    );
    if (state.editor.dirty) {
      elements.composerNote.textContent =
        "当前文件有未保存修改，请先保存后再提交。";
    } else if (selectedCount > 0) {
      elements.composerNote.textContent = draft.message.trim() || draft.amend
        ? `提交时会暂存并只提交这 ${selectedCount} 个选中文件。`
        : `已选择 ${selectedCount} 个文件，填写说明后可直接提交。`;
    } else if (count === 0) {
      elements.composerNote.textContent =
        "先暂存文件，或使用上方“全部暂存”，再创建提交。";
    } else if (!draft.message.trim() && !draft.amend) {
      elements.composerNote.textContent = "填写提交说明后即可提交。";
    } else {
      elements.composerNote.textContent = "提交发生在本地，推送由你单独确认。";
    }
  }

  function renderHistory(commits) {
    elements.historyCount.textContent = `${commits.length} 条最近记录`;
    if (!commits.length) {
      elements.commitTimeline.innerHTML = `
        <div class="workspace-clean">
          <span class="clean-icon">${icon("history")}</span>
          <strong>还没有提交历史</strong>
          <span>完成第一次提交后会显示在这里</span>
        </div>
      `;
      return;
    }

    elements.commitTimeline.innerHTML = commits
      .map(
        (commit) => `
          <article class="commit-row ${
            isSelectedCommit(commit) ? "selected" : ""
          }" data-commit-hash="${escapeHtml(commit.hash)}">
            <div class="commit-graph"><span class="commit-dot"></span></div>
            <div class="commit-main">
              <div class="commit-subject" title="${escapeHtml(commit.subject)}">
                ${escapeHtml(commit.subject)}
              </div>
              <div class="commit-meta">
                <span class="commit-hash">${escapeHtml(commit.shortHash)}</span>
                <span>${escapeHtml(commit.author)}</span>
                <span class="commit-date" title="${escapeHtml(formatDateTime(commit.date))}">
                  ${escapeHtml(formatRelative(commit.date))}
                </span>
              </div>
            </div>
          </article>
        `
      )
      .join("");
  }

  // ---- 提交树点选：TortoiseGit 风格的「上方选中 + 下方详情」 ----
  // 右栏提交树和中栏历史列表共用同一个锁定选区，详情由后端结构化接口提供。
  const COMMIT_FILE_STATUS_LABELS = {
    A: "新增",
    M: "修改",
    D: "删除",
    R: "重命名",
    C: "复制",
    T: "类型变更",
    U: "冲突",
    X: "未知"
  };

  function isSelectedCommit(row) {
    return Boolean(
      row &&
        state.selectedCommit &&
        state.selectedCommit.repoId === state.selectedId &&
        state.selectedCommit.hash === row.hash
    );
  }

  function commitDetailKey() {
    const selected = state.selectedCommit;
    return selected ? `${selected.repoId}:${selected.hash}` : "";
  }

  function renderCommitDetail() {
    const selected = state.selectedCommit;
    if (!selected || selected.repoId !== state.selectedId) {
      elements.commitDetailHash.textContent = "未选择提交";
      elements.commitDetailMeta.textContent = "";
      elements.commitDetailBody.innerHTML = `
        <div class="preview-placeholder">
          ${icon("commit")}
          <strong>从右侧提交树选择一个提交</strong>
          <span>点选后会锁定高亮，并显示提交信息与变更文件。</span>
        </div>
      `;
      return;
    }

    elements.commitDetailHash.textContent = `${selected.shortHash} · ${
      selected.subject || "无提交说明"
    }`;
    elements.commitDetailHash.title = selected.hash;
    elements.commitDetailMeta.textContent = formatDateTime(selected.date);

    if (state.commitDetailLoading && !state.commitDetail) {
      elements.commitDetailBody.innerHTML = `
        <div class="preview-placeholder">
          <strong>正在读取提交详情…</strong>
        </div>
      `;
      return;
    }
    if (state.commitDetail?.error) {
      elements.commitDetailBody.innerHTML = `
        <div class="preview-placeholder preview-error">
          <strong>提交详情读取失败</strong>
          <span>${escapeHtml(state.commitDetail.error)}</span>
          <span>请确认后端服务已重启到最新版本后重试。</span>
        </div>
      `;
      return;
    }

    const detail = state.commitDetail;
    if (!detail) {
      elements.commitDetailBody.innerHTML = `
        <div class="preview-placeholder">
          <strong>正在读取提交详情…</strong>
        </div>
      `;
      return;
    }
    const files = detail.files || [];
    const added = files.reduce((sum, file) => sum + (file.added || 0), 0);
    const removed = files.reduce((sum, file) => sum + (file.removed || 0), 0);
    elements.commitDetailBody.innerHTML = `
      <div class="commit-detail-summary">
        <div><span>提交哈希</span><code>${escapeHtml(detail.hash)}</code></div>
        <div><span>作者</span><strong>${escapeHtml(detail.author || selected.author)}</strong></div>
        <div><span>父提交</span><code>${
          detail.parents?.length
            ? detail.parents.map((parent) => escapeHtml(parent.slice(0, 12))).join(" · ")
            : "根提交"
        }</code></div>
        <div><span>变更统计</span><strong>${files.length} 个文件 · +${added} / -${removed}</strong></div>
      </div>
      <pre class="commit-detail-message">${escapeHtml(
        detail.message || selected.subject
      )}</pre>
      <div class="commit-detail-table-head">
        <h4>变更文件</h4>
        <button type="button" class="text-button" data-action="commit-detail-patch">
          查看完整差异
        </button>
      </div>
      <div class="commit-detail-table-wrap">
        <table class="commit-file-table">
          <thead>
            <tr>
              <th>Path</th>
              <th>Extension</th>
              <th>Status</th>
              <th>Lines added</th>
              <th>Lines removed</th>
            </tr>
          </thead>
          <tbody>
            ${
              files.length
                ? files
                    .map(
                      (file) => `
                        <tr data-commit-file-path="${escapeHtml(
                          file.path
                        )}" data-commit-file-status="${escapeHtml(
                        file.status
                      )}" title="双击查看并排差异并编辑最新内容">
                          <td title="${escapeHtml(file.path)}">${escapeHtml(
                        file.path
                      )}</td>
                          <td>${escapeHtml(file.extension || "—")}</td>
                          <td><span class="commit-file-status status-${
                            file.status
                          }">${escapeHtml(
                        COMMIT_FILE_STATUS_LABELS[file.status] || file.status || "未知"
                      )}</span></td>
                          <td class="commit-file-lines added">${
                            file.added === null ? "—" : file.added
                          }</td>
                          <td class="commit-file-lines removed">${
                            file.removed === null ? "—" : file.removed
                          }</td>
                        </tr>
                      `
                    )
                    .join("")
                : `<tr><td colspan="5">这个提交没有文件变更（可能是空提交或合并提交）。</td></tr>`
            }
          </tbody>
        </table>
      </div>
    `;
  }

  async function ensureCommitDetail() {
    const selected = state.selectedCommit;
    if (!selected || selected.repoId !== state.selectedId) {
      return;
    }
    const key = commitDetailKey();
    if (
      !key ||
      (key === state.commitDetailKey &&
        (state.commitDetail || state.commitDetailLoading))
    ) {
      renderCommitDetail();
      return;
    }

    state.commitDetailKey = key;
    state.commitDetail = null;
    state.commitDetailLoading = true;
    const requestId = ++state.commitDetailRequest;
    renderCommitDetail();
    try {
      const result = await api(
        `/api/repositories/${selected.repoId}/commit-detail?hash=${encodeURIComponent(
          selected.hash
        )}`
      );
      if (
        requestId !== state.commitDetailRequest ||
        key !== state.commitDetailKey
      ) {
        return;
      }
      state.commitDetail = result;
    } catch (error) {
      if (
        requestId !== state.commitDetailRequest ||
        key !== state.commitDetailKey
      ) {
        return;
      }
      state.commitDetail = { error: error.message };
    } finally {
      if (
        requestId === state.commitDetailRequest &&
        key === state.commitDetailKey
      ) {
        state.commitDetailLoading = false;
        renderCommitDetail();
      }
    }
  }

  function commitContextFromRow(rowElement) {
    const hash = rowElement.dataset.commitHash || "";
    const row =
      (state.contextHistory?.rows || []).find((item) => item.hash === hash) ||
      (state.detail?.commits || []).find((item) => item.hash === hash);
    if (!row || !state.selectedId) {
      return null;
    }
    return {
      repoId: state.selectedId,
      hash: row.hash,
      shortHash: row.shortHash || row.hash.slice(0, 7),
      subject: row.subject || "",
      author: row.author || "",
      date: row.date || ""
    };
  }

  function selectCommitFromRow(rowElement) {
    const context = commitContextFromRow(rowElement);
    if (!context) {
      return;
    }
    state.selectedCommit = context;
    state.activeTab = "commit";
    renderRepositoryView();
    renderContextHistory();
  }

  function renderContextPanel() {
    if (!state.detail) {
      elements.contextCommitHistory.innerHTML =
        contextPlaceholder("正在读取提交历史");
      elements.branchList.innerHTML = contextPlaceholder("正在读取仓库信息");
      elements.stashList.innerHTML = contextPlaceholder("正在读取 Stash");
      elements.remoteList.innerHTML = contextPlaceholder("正在读取远端");
    }
  }

  async function ensureContextHistory(force = false) {
    if (!state.selectedId || !state.detail) {
      return;
    }
    const key = `${state.selectedId}:${state.contextHistoryScope}`;
    if (!force && key === state.contextHistoryKey) {
      if (state.contextHistory) {
        renderContextHistory();
      }
      return;
    }

    state.contextHistoryKey = key;
    state.contextHistory = null;
    state.contextHistoryLoading = true;
    const requestId = ++state.contextHistoryRequest;
    renderContextHistory();

    try {
      const result = await api(
        `/api/repositories/${state.selectedId}/history?scope=${
          state.contextHistoryScope
        }&limit=100`
      );
      if (
        requestId !== state.contextHistoryRequest ||
        key !== state.contextHistoryKey
      ) {
        return;
      }
      state.contextHistory = result;
    } catch (error) {
      if (
        requestId !== state.contextHistoryRequest ||
        key !== state.contextHistoryKey
      ) {
        return;
      }
      state.contextHistory = { error: error.message, rows: [] };
    } finally {
      if (
        requestId === state.contextHistoryRequest &&
        key === state.contextHistoryKey
      ) {
        state.contextHistoryLoading = false;
        renderContextHistory();
      }
    }
  }

  function renderContextHistory() {
    const history = state.contextHistory;
    elements.contextHistoryBranch.textContent =
      state.detail?.summary?.branch || "提交历史";
    document.querySelectorAll("[data-history-scope]").forEach((button) => {
      const active = button.dataset.historyScope === state.contextHistoryScope;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    if (state.contextHistoryLoading && !history) {
      elements.contextCommitCount.textContent = "读取中";
      elements.contextCommitHistory.innerHTML = contextPlaceholder(
        "正在读取提交树"
      );
      return;
    }
    if (history?.error) {
      elements.contextCommitCount.textContent = "失败";
      elements.contextCommitHistory.innerHTML = contextPlaceholder(
        history.error
      );
      return;
    }

    const rows = history?.rows || [];
    elements.contextCommitCount.textContent = `${rows.length} 条`;
    if (!rows.length) {
      elements.contextCommitHistory.innerHTML =
        contextPlaceholder("没有提交历史");
      return;
    }

    const { lanes, maxLanes } = buildHistoryGraph(rows);
    const graphWidth = Math.max(2, Math.min(maxLanes, 8)) * 13 + 14;
    elements.contextCommitHistory.innerHTML = rows
      .map((row, index) => {
        const graph = historyGraphSvg(lanes[index], maxLanes);
        return `
          <article class="context-history-row ${
            isSelectedCommit(row) ? "selected" : ""
          }" data-commit-hash="${escapeHtml(
            row.hash
          )}" aria-selected="${isSelectedCommit(
            row
          )}" style="--history-graph-width:${graphWidth}px">
            <span class="context-history-graph">${graph}</span>
            <div class="context-history-content">
              <div class="context-history-subject">
                <span class="context-history-subject-text" title="${escapeHtml(
                  row.subject
                )}">${escapeHtml(row.subject)}</span>
                ${renderHistoryDecorations(row.decorations)}
              </div>
              <div class="context-history-meta">
                <span class="commit-hash">${escapeHtml(row.shortHash)}</span>
                <span>${escapeHtml(row.author)}</span>
                <span title="${escapeHtml(formatDateTime(row.date))}">
                  ${escapeHtml(formatRelative(row.date))}
                </span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // 泳道图：TortoiseGit 风格。按拓扑序逐行分配泳道，用 SVG 画
  // 彩色竖线、提交圆点和合并弧线。
  const GRAPH_LANE_WIDTH = 13;
  const GRAPH_ROW_HEIGHT = 30;
  const GRAPH_DOT_RADIUS = 4.5;
  const GRAPH_PALETTE = [
    "#2f9e44",
    "#d34d4d",
    "#2f78ad",
    "#c58a1a",
    "#8a5ab5",
    "#2f9ea1",
    "#c24594",
    "#64748b"
  ];

  function buildHistoryGraph(rows) {
    const tails = []; // tails[i]：第 i 条泳道期待的下一个提交哈希
    const laneColors = []; // 每条泳道的调色板索引，随泳道压缩一起位移
    let colorCursor = 0;
    let maxLanes = 1;
    const paletteOf = (colorIndex) =>
      GRAPH_PALETTE[colorIndex % GRAPH_PALETTE.length];

    const lanes = rows.map((row) => {
      const upper = []; // 上半段线段 {x1, x2, color, curve}
      const lower = []; // 下半段线段
      const startCount = tails.length;
      const startColors = laneColors.slice();

      const matches = [];
      for (let i = 0; i < startCount; i += 1) {
        if (tails[i] === row.hash) {
          matches.push(i);
        }
      }

      let dotLane;
      let dotColorIndex;
      if (matches.length) {
        dotLane = matches[0];
        dotColorIndex = startColors[dotLane];
        // 同哈希的多余泳道在上半段以弧线汇入提交点
        for (let i = matches.length - 1; i >= 1; i -= 1) {
          upper.push({
            x1: matches[i],
            x2: dotLane,
            color: paletteOf(startColors[matches[i]]),
            curve: true
          });
        }
        for (let i = matches.length - 1; i >= 0; i -= 1) {
          tails.splice(matches[i], 1);
          laneColors.splice(matches[i], 1);
        }
      } else {
        dotLane = tails.length;
        dotColorIndex = colorCursor;
        laneColors.push(colorCursor);
        colorCursor += 1;
      }
      const dotColor = paletteOf(dotColorIndex);

      // 上半段：穿过本行的泳道保持原位
      for (let j = 0; j < startCount; j += 1) {
        if (matches.includes(j)) {
          continue;
        }
        upper.push({ x1: j, x2: j, color: paletteOf(startColors[j]) });
      }
      upper.push({ x1: dotLane, x2: dotLane, color: dotColor });

      // 下半段：泳道压缩位移（被消费的泳道右侧整体左移一格）
      let removed = 0;
      for (let j = 0; j < startCount; j += 1) {
        if (matches.includes(j)) {
          removed += 1;
          continue;
        }
        lower.push({
          x1: j,
          x2: j - removed,
          color: paletteOf(startColors[j]),
          curve: j !== j - removed
        });
      }

      const parents = row.parents || [];
      if (parents.length) {
        // 第一个父提交延续当前泳道
        tails.splice(dotLane, 0, parents[0]);
        laneColors.splice(dotLane, 0, dotColorIndex);
        lower.push({ x1: dotLane, x2: dotLane, color: dotColor });
        for (let k = 1; k < parents.length; k += 1) {
          const existing = tails.indexOf(parents[k]);
          if (existing >= 0) {
            lower.push({
              x1: dotLane,
              x2: existing,
              color: paletteOf(laneColors[existing]),
              curve: true
            });
          } else {
            tails.push(parents[k]);
            laneColors.push(colorCursor);
            lower.push({
              x1: dotLane,
              x2: tails.length - 1,
              color: paletteOf(colorCursor),
              curve: true
            });
            colorCursor += 1;
          }
        }
      }
      // 根提交（无父提交）：泳道在圆点终止，不画下半段

      maxLanes = Math.max(maxLanes, dotLane + 1, tails.length);
      return { upper, lower, dotLane, dotColor };
    });

    return { lanes, maxLanes };
  }

  function historyGraphSvg(lane, maxLanes) {
    const laneCount = Math.max(maxLanes, 1);
    const width = laneCount * GRAPH_LANE_WIDTH + 14;
    const mid = GRAPH_ROW_HEIGHT / 2;
    const x = (value) => value * GRAPH_LANE_WIDTH + 8.5;
    const parts = [];
    const pathFor = (segment, y1, y2) => {
      const x1 = x(segment.x1);
      const x2 = x(segment.x2);
      if (segment.x1 === segment.x2) {
        return `M ${x1} ${y1} L ${x1} ${y2}`;
      }
      const curveMidY = (y1 + y2) / 2;
      return `M ${x1} ${y1} C ${x1} ${curveMidY}, ${x2} ${curveMidY}, ${x2} ${y2}`;
    };
    for (const segment of lane.upper) {
      parts.push(
        `<path d="${pathFor(segment, 0, mid)}" stroke="${segment.color}"/>`
      );
    }
    for (const segment of lane.lower) {
      parts.push(
        `<path d="${pathFor(segment, mid, GRAPH_ROW_HEIGHT)}" stroke="${segment.color}"/>`
      );
    }
    parts.push(
      `<circle cx="${x(lane.dotLane)}" cy="${mid}" r="${GRAPH_DOT_RADIUS}" fill="${lane.dotColor}"/>`
    );
    return `<svg class="history-graph-svg" style="width:${width}px" viewBox="0 0 ${width} ${GRAPH_ROW_HEIGHT}" preserveAspectRatio="none" aria-hidden="true">${parts.join("")}</svg>`;
  }

  function renderHistoryDecorations(rawDecorations) {
    if (!rawDecorations) {
      return "";
    }
    const remoteNames = new Set(
      (state.detail?.remotes || [])
        .filter((remote) => remote.type === "fetch")
        .map((remote) => remote.name)
    );
    return rawDecorations
      .split(", ")
      .filter(Boolean)
      .map((decoration) => {
        let label = decoration;
        let className = "";
        // ref 是交给后端的规范化引用名；ref-full 保留 %D 原文用于复制/展示。
        let ref = decoration;
        let kind = "local";
        if (decoration.startsWith("HEAD -> ")) {
          label = decoration.slice(8);
          ref = label;
          className = "head";
          kind = "head";
        } else if (decoration === "HEAD") {
          className = "head";
          kind = "head";
        } else if (decoration.startsWith("tag: ")) {
          label = decoration.slice(5);
          ref = label;
          className = "tag";
          kind = "tag";
        } else {
          const remote = [...remoteNames].find((name) =>
            decoration.startsWith(`${name}/`)
          );
          if (remote) {
            className = "remote";
            kind =
              decoration === `${remote}/HEAD` ? "remote-head" : "remote";
          }
        }
        return `<span class="context-history-decoration ${className}" data-ref="${escapeHtml(
          ref
        )}" data-ref-full="${escapeHtml(
          decoration
        )}" data-ref-kind="${kind}" title="${escapeHtml(
          decoration
        )}（右键查看操作）">${escapeHtml(label)}</span>`;
      })
      .join("");
  }

  function renderContextView() {
    const historyActive = state.contextView === "history";
    elements.contextHistorySection.hidden = !historyActive;
    elements.branchContextSection.hidden = historyActive;
    document.querySelectorAll("[data-context-view]").forEach((button) => {
      const active = button.dataset.contextView === state.contextView;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-history-scope]").forEach((button) => {
      const active = button.dataset.historyScope === state.contextHistoryScope;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function renderBranchList(branches) {
    const branchNames = new Set(
      branches
        .filter((branch) => !branch.current)
        .map((branch) => branch.name)
    );
    for (const selectedName of state.branchSelection) {
      if (!branchNames.has(selectedName)) {
        state.branchSelection.delete(selectedName);
      }
    }

    if (!branches.length) {
      updateBranchSelectionUi([]);
      elements.branchList.innerHTML = contextPlaceholder("没有本地分支");
      return;
    }

    const filteredBranches = branches.filter(matchesBranchSearch);
    updateBranchSelectionUi(filteredBranches);
    if (!filteredBranches.length) {
      elements.branchList.innerHTML = `
        <div class="empty-context">
          ${icon("search")}
          <span>没有匹配的分支名或作者</span>
        </div>
      `;
      return;
    }

    elements.branchList.innerHTML = filteredBranches
      .map(
        (branch) => `
          <div
            class="branch-row ${branch.current ? "current" : ""} ${
              state.branchSelection.has(branch.name) ? "selected" : ""
            }"
            ${
              branch.current
                ? ""
                : `data-branch-row="${escapeHtml(branch.name)}"`
            }
          >
            <button
              class="branch-check ${
                state.branchSelection.has(branch.name) ? "checked" : ""
              }"
              type="button"
              data-branch-select="${escapeHtml(branch.name)}"
              aria-label="${
                state.branchSelection.has(branch.name)
                  ? "取消选择"
                  : "选择"
              } ${escapeHtml(branch.name)}"
              aria-pressed="${state.branchSelection.has(branch.name)}"
              ${branch.current ? "disabled" : ""}
            >${
              state.branchSelection.has(branch.name)
                ? icon("check")
                : ""
            }</button>
            ${icon("git-branch")}
            <span class="branch-main">
              <span class="branch-name" title="${escapeHtml(branch.name)}">${escapeHtml(branch.name)}</span>
              <span class="branch-meta" title="${escapeHtml(formatDateTime(branch.date))}">
                ${escapeHtml(formatBranchDate(branch.date))} · ${escapeHtml(branch.author || "未知作者")}
              </span>
            </span>
            ${
              branch.current
                ? '<span class="current-label">当前</span>'
                : `<span class="branch-row-actions">
                    <button type="button" data-branch-action="checkout" data-branch="${escapeHtml(branch.name)}">切换</button>
                    <button type="button" data-branch-action="merge" data-branch="${escapeHtml(branch.name)}">合并</button>
                    <button type="button" data-branch-action="delete" data-branch="${escapeHtml(branch.name)}">删除</button>
                  </span>`
            }
          </div>
        `
      )
      .join("");
  }

  function matchesBranchSearch(branch) {
    if (!state.branchSearch) {
      return true;
    }
    return `${branch.name} ${branch.author || ""}`
      .toLocaleLowerCase("zh-CN")
      .includes(state.branchSearch);
  }

  function updateBranchSelectionUi(branches) {
    const deletable = branches.filter((branch) => !branch.current);
    const selectedCount = state.branchSelection.size;
    const allSelected =
      deletable.length > 0 &&
      deletable.every((branch) => state.branchSelection.has(branch.name));
    elements.branchSelectionCount.textContent = `已选 ${selectedCount}`;
    elements.branchBatchDeleteButton.disabled = selectedCount === 0;
    const selectAllButton = document.querySelector(
      "[data-branch-select-all]"
    );
    if (selectAllButton) {
      selectAllButton.textContent = allSelected
        ? "取消全选"
        : "全选可删";
      selectAllButton.disabled = deletable.length === 0;
    }
  }

  function toggleBranchSelection(branchName) {
    if (!branchName || !state.detail) {
      return;
    }
    if (state.branchSelection.has(branchName)) {
      state.branchSelection.delete(branchName);
    } else {
      state.branchSelection.add(branchName);
    }
    const selected = state.branchSelection.has(branchName);
    const checkbox = Array.from(
      document.querySelectorAll("[data-branch-select]")
    ).find((button) => button.dataset.branchSelect === branchName);
    if (checkbox) {
      checkbox.classList.toggle("checked", selected);
      checkbox.setAttribute("aria-pressed", String(selected));
      checkbox.setAttribute(
        "aria-label",
        `${selected ? "取消选择" : "选择"} ${branchName}`
      );
      checkbox.innerHTML = selected ? icon("check") : "";
    }
    const row = Array.from(document.querySelectorAll("[data-branch-row]")).find(
      (element) => element.dataset.branchRow === branchName
    );
    row?.classList.toggle("selected", selected);
    updateBranchSelectionUi(
      state.detail.branches.filter(matchesBranchSearch)
    );
  }

  function formatBranchDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "时间未知";
    }
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
  }

  function renderStashList(stashes) {
    if (!stashes.length) {
      elements.stashList.innerHTML = contextPlaceholder("没有保存的 Stash");
      return;
    }
    elements.stashList.innerHTML = stashes
      .map(
        (stash) => `
          <div class="stash-row">
            <div class="stash-row-top">
              <span class="stash-ref">${escapeHtml(stash.ref)}</span>
              <button type="button" data-stash-action="pop" data-stash="${escapeHtml(stash.ref)}">恢复</button>
            </div>
            <span class="stash-subject">${escapeHtml(stash.subject)}</span>
          </div>
        `
      )
      .join("");
  }

  function renderRemoteList(remotes) {
    const uniqueRemotes = [];
    const seen = new Set();
    for (const remote of remotes) {
      if (remote.type === "fetch" && !seen.has(remote.name)) {
        seen.add(remote.name);
        uniqueRemotes.push(remote);
      }
    }
    if (!uniqueRemotes.length) {
      elements.remoteList.innerHTML = contextPlaceholder("未配置远端");
      return;
    }
    elements.remoteList.innerHTML = uniqueRemotes
      .map(
        (remote) => `
          <div class="remote-item">
            <span class="remote-name">${icon("git-branch")}${escapeHtml(remote.name)}</span>
            <span class="remote-url" title="${escapeHtml(remote.url)}">${escapeHtml(remote.url)}</span>
          </div>
        `
      )
      .join("");
  }

  function contextPlaceholder(text) {
    return `<div class="empty-context">${icon("clock")}${escapeHtml(text)}</div>`;
  }

  async function refreshAllSummaries({ quiet = false, force = false } = {}) {
    const activeRepositories = getActiveRepositories();
    if (state.refreshing && !force) {
      return;
    }
    if (!activeRepositories.length) {
      render();
      return;
    }

    state.refreshing = true;
    elements.refreshAllButton.disabled = true;
    const results = await Promise.allSettled(
      activeRepositories.map(async (repository) => {
        const response = await api(
          `/api/repositories/${repository.id}/status`
        );
        return { repository, summary: response.summary };
      })
    );

    results.forEach((result, index) => {
      const repository = activeRepositories[index];
      if (result.status === "fulfilled") {
        state.summaries.set(repository.id, result.value.summary);
        state.errors.delete(repository.id);
      } else {
        state.errors.set(repository.id, result.reason.message);
      }
    });

    state.refreshing = false;
    elements.refreshAllButton.disabled = false;
    render();

    if (!quiet) {
      const failed = results.filter((result) => result.status === "rejected");
      if (failed.length) {
        showToast(
          "部分仓库读取失败",
          `${results.length - failed.length} 个仓库已更新，${failed.length} 个不可用。`,
          "warning"
        );
      } else {
        showToast("状态已刷新", `${results.length} 个仓库已更新。`, "success");
      }
    }
  }

  // 顶部「抓取全部」：对所有已添加仓库执行 git fetch --all --prune，
  // 抓完顺带刷新状态，这样 origin/* 的新提交才会出现在界面上。
  // 只在用户点击时触发；首次加载 / 窗口恢复 / Git 动作后走的
  // refreshAllSummaries() 仍然只读本地状态，不做任何后台抓取。
  async function fetchAllRepositories() {
    const ids = state.repositories.map((repository) => repository.id);
    if (!ids.length || state.bulkBusy) {
      return;
    }
    const button = elements.refreshAllButton;
    const label = button.querySelector("span");
    button.disabled = true;
    label.textContent = `抓取中 0/${ids.length}`;
    try {
      await executeBulkAction("fetch", ids, {
        onProgress: (done) => {
          label.textContent = `抓取中 ${done}/${ids.length}`;
        }
      });
    } finally {
      button.disabled = false;
      label.textContent = "抓取全部";
    }
  }

  // 顶部「清理已合并分支」：先只读扫描所有仓库，弹窗列出每个仓库的候选
  // （分支名、创建者、是否可同时清远端），用户确认后才真正删除。
  // 预览与执行都不发后台轮询，只在用户点击时触发。
  async function openMergedCleanupModal() {
    const repositories = state.repositories.slice();
    if (!repositories.length || state.bulkBusy) {
      return;
    }
    const button = elements.cleanMergedButton;
    const label = button.querySelector("span");
    button.disabled = true;
    label.textContent = `扫描中 0/${repositories.length}`;
    try {
      const rows = [];
      const failures = [];
      // 与抓取全部一致，每批 4 个：预览虽只读，也不该一次拉起几十个 git。
      for (let index = 0; index < repositories.length; index += 4) {
        const batch = repositories.slice(index, index + 4);
        const results = await Promise.allSettled(
          batch.map(async (repository) => {
            const result = await api(
              `/api/repositories/${repository.id}/action`,
              { method: "POST", body: { action: "previewMergedCleanup" } }
            );
            return { repository, cleanup: result.cleanup };
          })
        );
        for (const result of results) {
          if (result.status === "rejected") {
            failures.push(result.reason?.message || "扫描失败");
          } else if (result.value.cleanup) {
            rows.push(result.value);
          }
        }
        label.textContent = `扫描中 ${Math.min(index + batch.length, repositories.length)}/${repositories.length}`;
      }

      const withCandidates = rows.filter(
        (row) => row.cleanup?.candidates?.length
      );
      const remoteCount = withCandidates.reduce(
        (total, row) =>
          total + row.cleanup.candidates.filter((item) => item.deleteRemote).length,
        0
      );
      const localCount = withCandidates.reduce(
        (total, row) => total + row.cleanup.candidates.length,
        0
      );
      const equivalentCount = withCandidates.reduce(
        (total, row) =>
          total +
          row.cleanup.candidates.filter((item) => item.mergedBy === "equivalent")
            .length,
        0
      );
      const noMaster = rows.filter((row) => row.cleanup?.masterExists === false);

      // 同一批仓库可能有不同的 user.name/user.email，按身份去重展示。
      const identityGroups = new Map();
      for (const { repository, cleanup } of withCandidates) {
        const name = cleanup.identity?.name || "";
        const email = cleanup.identity?.email || "";
        const key = `${name}\0${email}`;
        if (!identityGroups.has(key)) {
          identityGroups.set(key, { name, email, repositories: [] });
        }
        identityGroups.get(key).repositories.push(repository.name);
      }
      const identityItems = [...identityGroups.values()].map((group) => {
        const label = group.email
          ? `${group.name || "未命名"} <${group.email}>`
          : group.name || "未识别到 Git 身份";
        const scope =
          group.repositories.length === 1
            ? group.repositories[0]
            : `${group.repositories.slice(0, 2).join("、")} 等 ${group.repositories.length} 个仓库`;
        return `<li>${escapeHtml(label)} <span class="cleanup-identity-scope">（${escapeHtml(scope)}）</span></li>`;
      }).join("");
      const identityBlock = `
        <div class="cleanup-identity">
          <div class="cleanup-identity-title">当前 Git 身份</div>
          <ul>${identityItems || "<li>未识别到 Git 身份（user.name / user.email 均为空）</li>"}</ul>
          <p class="cleanup-identity-note">
            判断方式：读取分支创建记录 <code>%(creator)</code> 中的邮箱（记录缺失时回退分支最新提交的作者邮箱），与仓库 <code>user.email</code> 不区分大小写比较；只有仓库没配 <code>user.email</code> 时才改为比较创建者姓名与 <code>user.name</code>。不匹配或识别不出创建者的分支只删本地；即使匹配，远端仍需在远端也已合并到 master 才会清理。
          </p>
        </div>
      `;

      if (!withCandidates.length) {
        const detail = failures.length
          ? `；${failures.length} 个仓库扫描失败：${failures[0]}`
          : noMaster.length
            ? `；${noMaster.length} 个仓库没有本地 master 分支`
            : "";
        showToast(
          "没有可清理的分支",
          `所有仓库都没有已合并到 master 的本地分支${detail}。`,
          failures.length ? "warning" : "success"
        );
        return;
      }

      // 每个候选固定拆成「勾选 + 四列」（分支 / 创建者·时间 / 合并判定 / 远端处理），
      // 标签与说明各自竖排在所属列里。这样跨仓库、跨分支逐行横向比对时，
      // 同类信息永远落在同一竖线上，不会因为文案长短互相挤错位。
      // 勾选框默认选中；复核时不确定的分支可以取消勾选，取消的不会进入删除请求。
      const renderCleanupRow = (repositoryId, item) => {
        const label =
          item.creatorLabel || item.creator || item.creatorEmail || "";
        const [creatorWho, creatorWhen] = label.split(" · ");
        const forced = item.mergedBy === "equivalent";
        let remoteTag = "仅删本地";
        let remoteNote = "无远端跟踪分支";
        if (item.deleteRemote) {
          remoteTag = "同时删远端";
          remoteNote = item.remoteTarget
            ? `${item.remoteTarget.remote}/${item.remoteTarget.branch}`
            : "";
        } else if (item.upstreamIsBase) {
          remoteNote = `upstream 指向 ${item.upstream || "master"}`;
        } else if (!item.remoteTarget) {
          remoteNote = item.upstream
            ? `远端无 ${item.upstream}`
            : "无远端跟踪分支";
        } else if (!item.identityMatch) {
          remoteNote = "创建者与当前身份不一致";
        } else {
          remoteNote = "远端未合并到 master";
        }
        return `<li class="cleanup-row">
          <label class="cleanup-pick">
            <input type="checkbox" class="cleanup-check" checked
              data-repo-id="${escapeHtml(String(repositoryId))}"
              data-branch="${escapeHtml(item.name)}" />
          </label>
          <div class="cleanup-cell cleanup-cell-branch"><code>${escapeHtml(item.name)}</code></div>
          <div class="cleanup-cell">
            <span class="cleanup-strong">${escapeHtml(creatorWho || "创建者未知")}</span>
            ${creatorWhen ? `<span class="cleanup-sub">${escapeHtml(creatorWhen)}</span>` : ""}
          </div>
          <div class="cleanup-cell">
            <span class="cleanup-tag ${forced ? "cleanup-tag-force" : "cleanup-tag-merge"}">${forced ? "等价合并" : "普通合并"}</span>
            <span class="cleanup-sub">${forced ? "补丁已在 master · -D" : "git branch -d"}</span>
          </div>
          <div class="cleanup-cell">
            <span class="cleanup-tag ${item.deleteRemote ? "cleanup-tag-remote" : "cleanup-tag-local"}">${remoteTag}</span>
            <span class="cleanup-sub">${escapeHtml(remoteNote)}</span>
          </div>
        </li>`;
      };

      // 身份块放在滚动容器之外：滚动仓库列表时它固定不动，方便逐条核对。
      const bodyExtra = `
        ${identityBlock}
        <div class="cleanup-preview">
          <p class="cleanup-preview-summary">
            共 <strong>${localCount}</strong> 个本地分支满足清理条件${
              equivalentCount
                ? `，其中 <strong>${equivalentCount}</strong> 个为 squash / cherry-pick 等价合并（补丁已在 master，按 <code>-D</code> 删除）`
                : ""
            }${
              remoteCount
                ? `，另有 <strong>${remoteCount}</strong> 个会同时清理远端`
                : "，没有可清理的远端分支"
            }。默认全部勾选，取消勾选的分支不会清理。
          </p>
          <div class="cleanup-legend">
            <span class="cleanup-pick">
              <input type="checkbox" class="cleanup-check-all" checked title="全选 / 全不选" aria-label="全选全不选" />
            </span>
            <span>分支</span>
            <span>创建者 / 时间</span>
            <span>合并判定</span>
            <span>远端处理</span>
          </div>
          ${withCandidates
            .map(
              ({ repository, cleanup }) => `
                <div class="cleanup-preview-repo">
                  <div class="cleanup-preview-repo-name">${escapeHtml(repository.name)}</div>
                  <ul class="cleanup-rows">
                    ${cleanup.candidates
                      .map((item) => renderCleanupRow(repository.id, item))
                      .join("")}
                  </ul>
                </div>`
            )
            .join("")}
          ${failures.length ? `<p class="cleanup-preview-warning">${failures.length} 个仓库扫描失败：${escapeHtml(failures[0])}</p>` : ""}
          ${noMaster.length ? `<p class="cleanup-preview-warning">${noMaster.length} 个仓库没有本地 master 分支，已跳过。</p>` : ""}
        </div>
      `;
      state.cleanupSelection = {
        total: localCount,
        title: `清理 ${localCount} 个已合并分支？`,
        confirmLabel: `确认清理 ${localCount} 个分支`
      };
      showConfirm({
        eyebrow: "批量清理",
        title: `清理 ${localCount} 个已合并分支？`,
        message:
          "只删除上表中<strong>已合并到 master</strong> 的本地分支：普通合并出来的分支走 <code>git branch -d</code>，由 Git 再校验一次；squash / cherry-pick 合并的分支会逐个提交确认补丁都已在 master 里，才用 <code>-D</code> 删除。当前分支与 master 本身永不删除。远端分支仅在「分支创建者与当前 Git 身份一致、且远端跟踪分支已合并到 master」时才会一并清理。<strong>只清理保持勾选的分支</strong>。",
        confirmLabel: `确认清理 ${localCount} 个分支`,
        danger: true,
        bodyExtra,
        // 四列对照表需要横向空间，用比普通宽弹窗更宽的一档。
        extraWide: true,
        onConfirm: () => {
          const selection = collectCleanupSelection();
          if (!selection.ids.length) {
            return undefined;
          }
          return executeBulkAction("cleanMergedBranches", selection.ids, {
            // 每个仓库只提交本次勾选的分支名；服务端仍会重新扫描后取交集。
            payload: (id) => ({
              branches: selection.byRepo.get(String(id)) || []
            }),
            summarize: ({ succeeded, failures, total }) => {
              const deletedLocal = succeeded.reduce(
                (sum, result) => sum + (result.cleanup?.deletedLocal?.length || 0),
                0
              );
              const deletedRemote = succeeded.reduce(
                (sum, result) => sum + (result.cleanup?.deletedRemote || 0),
                0
              );
              const deletedEquivalent = succeeded.reduce(
                (sum, result) =>
                  sum +
                  (result.cleanup?.deletedLocal || []).filter(
                    (item) => item.mergedBy === "equivalent"
                  ).length,
                0
              );
              const warnings = succeeded.flatMap(
                (result) => result.cleanup?.warnings || []
              );
              const message = [
                `${total - failures.length}/${total} 个仓库完成清理：删除 ${deletedLocal} 个本地分支${deletedEquivalent ? `（其中 ${deletedEquivalent} 个为 squash / cherry-pick 等价合并）` : ""}${deletedRemote ? `、${deletedRemote} 个远端分支` : ""}。`,
                ...warnings.slice(0, 3),
                ...failures.slice(0, 2)
              ].join("\n");
              return {
                title: failures.length || warnings.length ? "清理部分完成" : "已合并分支清理完成",
                message,
                type: failures.length || warnings.length ? "warning" : "success"
              };
            }
          });
        }
      });
      // 先按默认全选同步按钮文案与全选框状态（含 indeterminate）。
      updateCleanupSelectionUI();
    } finally {
      button.disabled = false;
      label.textContent = "清理已合并";
    }
  }

  // 清理确认框的勾选联动：默认全选，取消勾选的候选不会进入删除请求。
  // 只更新按钮文案、标题与全选框状态，不重排列表，勾选时列表不会跳动。
  function updateCleanupSelectionUI(changed) {
    const rows = [...elements.modalBody.querySelectorAll(".cleanup-check")];
    if (!rows.length) {
      return;
    }
    const master = elements.modalBody.querySelector(".cleanup-check-all");
    if (master && changed === master) {
      rows.forEach((input) => {
        input.checked = master.checked;
      });
    }
    const selected = rows.filter((input) => input.checked).length;
    if (master) {
      master.checked = selected === rows.length;
      master.indeterminate = selected > 0 && selected < rows.length;
    }
    const info = state.cleanupSelection;
    const total = info?.total ?? rows.length;
    const button = elements.modalFooter.querySelector(
      '[data-modal-action="confirm"]'
    );
    if (button) {
      button.disabled = selected === 0;
      button.textContent =
        selected === 0
          ? "没有勾选分支"
          : selected === total
            ? info?.confirmLabel || `确认清理 ${selected} 个分支`
            : `确认清理 ${selected} / ${total} 个分支`;
    }
    if (elements.modalTitle && info?.title) {
      elements.modalTitle.textContent =
        selected === total ? info.title : `清理 ${selected} / ${total} 个已合并分支？`;
    }
  }

  // 从弹窗 DOM 读勾选结果并按仓库分组。确认时才读，避免与列表渲染状态不同步。
  function collectCleanupSelection() {
    const byRepo = new Map();
    for (const input of elements.modalBody.querySelectorAll(
      ".cleanup-check:checked"
    )) {
      const repoId = input.dataset.repoId;
      const branch = input.dataset.branch;
      if (!repoId || !branch) {
        continue;
      }
      if (!byRepo.has(repoId)) {
        byRepo.set(repoId, []);
      }
      byRepo.get(repoId).push(branch);
    }
    // dataset 里是字符串，换回注册表里的原始 id，批量动作的 busy 标记才对得上。
    const ids = [...byRepo.keys()].map(
      (key) =>
        state.repositories.find((item) => String(item.id) === key)?.id ?? key
    );
    return { byRepo, ids };
  }

  async function selectRepository(id) {
    const repository = state.repositories.find((item) => item.id === id);
    if (!repository) {
      return;
    }

    if (
      !isRepoInWorkspace(repository, state.activeWorkspaceId) &&
      repository.workspaceIds?.length
    ) {
      setActiveWorkspace(repository.workspaceIds[0], {
        loadRepository: false
      });
    }
    state.selectedId = id;
    state.activeTab = "changes";
    state.contextView = "history";
    state.contextHistoryScope = "all";
    state.contextHistory = null;
    state.contextHistoryLoading = false;
    state.contextHistoryKey = "";
    state.contextHistoryRequest += 1;
    state.selectedCommit = null;
    state.commitDetail = null;
    state.commitDetailLoading = false;
    state.commitDetailKey = "";
    state.commitDetailRequest += 1;
    state.fileFilter = "all";
    // 解决方案只跟当前仓库走：切换仓库时不关闭模式，立即重建当前仓库的列表。
    // fetchSolutions 内部会递增 solutionsRequest，让旧仓库的在途扫描失效。
    state.solutionsError = "";
    state.selectedFile = null;
    if (state.solutionFilter) {
      fetchSolutions();
    }
    state.selectedFiles.clear();
    resetFileRange();
    state.batchBusy = false;
    state.branchSelection.clear();
    state.branchSearch = "";
    elements.branchSearch.value = "";
    state.pendingBranchDeletion = [];
    state.selectedFile = null;
    state.previewMode = "diff";
    state.previewKey = "";
    state.previewRequest += 1;
    state.previewLoading = false;
    state.collapsedFolders.clear();
    resetEditor();
    state.detail = null;
    state.detailLoading = true;
    state.errors.delete(id);
    render();
    await loadRepositoryDetail(id);
  }

  async function loadRepositoryDetail(id) {
    const requestId = ++state.detailRequest;
    try {
      const detail = await api(`/api/repositories/${id}/detail`);
      if (requestId !== state.detailRequest || state.selectedId !== id) {
        return;
      }
      state.detail = detail;
      state.summaries.set(id, detail.summary);
      state.errors.delete(id);
    } catch (error) {
      if (requestId === state.detailRequest && state.selectedId === id) {
        state.errors.set(id, error.message);
      }
    } finally {
      if (requestId === state.detailRequest && state.selectedId === id) {
        state.detailLoading = false;
        state.detail = state.errors.has(id) ? null : state.detail;
        render();
      }
    }
  }

  async function performRepoAction(repoId, action, payload = {}) {
    const repository = state.repositories.find((item) => item.id === repoId);
    if (!repository || state.busyRepositories.has(repoId)) {
      return null;
    }

    state.busyRepositories.add(repoId);
    renderRepoList();
    updateComposerState();
    try {
      const result = await api(`/api/repositories/${repoId}/action`, {
        method: "POST",
        body: { action, ...payload }
      });
      applyActionResult(repoId, result);
      if (action === "commit") {
        state.drafts.delete(repoId);
      }
      if (Array.isArray(result.warnings) && result.warnings.length) {
        showToast(
          "操作部分完成",
          `${result.output || ""}；${result.warnings.join("；")}`,
          "warning"
        );
      } else {
        showToast(
          actionLabels[action] || "操作完成",
          result.output || `${repository.name} 已更新。`,
          "success"
        );
      }
      return result;
    } catch (error) {
      if (error && typeof error === "object") {
        error.alreadyReported = true;
      }
      showToast(
        actionFailureLabels[action] || "Git 操作失败",
        error.message,
        "error"
      );
      throw error;
    } finally {
      state.busyRepositories.delete(repoId);
      renderRepoList();
      updateComposerState();
    }
  }

  function applyActionResult(repoId, result) {
    if (result.summary) {
      state.summaries.set(repoId, result.summary);
      state.errors.delete(repoId);
    }
    if (state.selectedId === repoId) {
      state.contextHistory = null;
      state.contextHistoryKey = "";
      state.contextHistoryRequest += 1;
      state.detail = {
        repository: result.repository,
        summary: result.summary,
        commits: result.commits,
        branches: result.branches,
        stashes: result.stashes,
        remotes: result.remotes
      };
      state.detailLoading = false;
      render();
    }
  }

  function getSelectedRepository() {
    return (
      state.repositories.find(
        (repository) => repository.id === state.selectedId
      ) || null
    );
  }

  function getDraft() {
    return (
      state.drafts.get(state.selectedId) || {
        message: "",
        amend: false
      }
    );
  }

  function saveCurrentDraft(patch) {
    if (!state.selectedId) {
      return;
    }
    const current = getDraft();
    state.drafts.set(state.selectedId, { ...current, ...patch });
  }

  function handleDocumentClick(event) {
    if (!event.target.closest("#contextMenu")) {
      hideContextMenu();
    }
    if (!event.target.closest("#workspacePicker")) {
      closeWorkspaceDropdown();
    }

    const openAdd = event.target.closest("[data-open-add]");
    if (openAdd) {
      openAddRepositoryModal();
      return;
    }

    const closeToast = event.target.closest("[data-close-toast]");
    if (closeToast) {
      closeToast.closest(".toast")?.remove();
      return;
    }

    const bulkClear = event.target.closest("[data-bulk-clear]");
    if (bulkClear) {
      state.selectedIds.clear();
      renderRepoList();
      return;
    }

    const bulkAction = event.target.closest("[data-bulk-action]");
    if (bulkAction) {
      requestBulkAction(bulkAction.dataset.bulkAction);
      return;
    }

    const bulkRemove = event.target.closest("[data-bulk-remove]");
    if (bulkRemove) {
      requestBulkRemoveRepositories();
      return;
    }

    const repoMenuButton = event.target.closest("[data-repo-menu]");
    if (repoMenuButton) {
      event.stopPropagation();
      openRepoMenu(repoMenuButton.dataset.repoMenu, repoMenuButton);
      return;
    }

    const toggleRepo = event.target.closest("[data-toggle-repo]");
    if (toggleRepo) {
      event.stopPropagation();
      toggleBulkRepository(toggleRepo.dataset.toggleRepo);
      return;
    }

    const repoAction = event.target.closest("[data-repo-action]");
    if (repoAction) {
      requestRepoAction(repoAction.dataset.repoAction);
      return;
    }

    const repoTab = event.target.closest("[data-repo-tab]");
    if (repoTab) {
      state.activeTab = repoTab.dataset.repoTab;
      renderRepositoryView();
      return;
    }

    const commitPatchButton = event.target.closest(
      '[data-action="commit-detail-patch"]'
    );
    if (commitPatchButton) {
      if (state.selectedCommit) {
        openCommitChanges(state.selectedCommit, "patch", "提交差异");
      }
      return;
    }

    const commitFileRow = event.target.closest("[data-commit-file-path]");
    if (commitFileRow) {
      // 单击不重建表格 DOM；双击走 dblclick 监听，detail>=2 作为输入设备兜底。
      if (event.detail >= 2 && state.selectedCommit) {
        openCommitFileDiff(
          state.selectedCommit,
          commitFileRow.dataset.commitFilePath,
          commitFileRow.dataset.commitFileStatus
        );
      }
      return;
    }

    const commitRow = event.target.closest("[data-commit-hash]");
    if (commitRow) {
      selectCommitFromRow(commitRow);
      return;
    }

    const fileSort = event.target.closest("[data-file-sort]");
    if (fileSort) {
      const mode = fileSort.dataset.fileSort === "status" ? "status" : "path";
      if (mode !== state.fileSortMode) {
        // 换排序方式：方向沿用当前选择（正序/倒序是独立偏好）。
        state.fileSortMode = mode;
        persistFileSortMode();
      } else {
        // 再点一次当前排序方式：就地翻转正序 / 倒序。
        state.fileSortDirection =
          state.fileSortDirection === "desc" ? "asc" : "desc";
        persistFileSortDirection();
      }
      // 顺序变了，旧范围不再对应屏幕上的行。
      resetFileRange();
      if (state.detail) {
        renderChanges(state.detail.summary);
      }
      return;
    }

    const fileFilter = event.target.closest("[data-file-filter]");
    if (fileFilter) {
      state.fileFilter = fileFilter.dataset.fileFilter;
      // 可见顺序变了，旧范围不再对应屏幕上的行。
      resetFileRange();
      renderChanges(state.detail.summary);
      return;
    }

    const fileSelect = event.target.closest("[data-file-select]");
    if (fileSelect) {
      const filePath = fileSelect.dataset.fileSelect;
      const visiblePaths = getVisibleFilePaths();
      // 也支持直接 Shift + 点勾选框：从锚点到这一行现算范围并高亮。
      if (event.shiftKey && state.fileRangeAnchor) {
        state.fileRangeSelection = new Set(
          computeFileRange(visiblePaths, state.fileRangeAnchor, filePath)
        );
        applyFileRangeHighlight();
      }
      const { paths, checked, keepRange } = resolveFileCheckTargets({
        visiblePaths,
        rangeSelection: state.fileRangeSelection,
        clickedPath: filePath,
        isSelected: state.selectedFiles.has(filePath),
        anchorPath: state.fileRangeAnchor,
        shiftKey: event.shiftKey
      });
      for (const targetPath of paths) {
        if (checked) {
          state.selectedFiles.add(targetPath);
        } else {
          state.selectedFiles.delete(targetPath);
        }
      }
      if (!keepRange) {
        // 点范围外视作重新选择：清掉旧框选，并把这一行设为新起点。
        resetFileRange(filePath);
      }
      syncFileCheckButtons();
      updateBatchSelectionUi(getVisibleEntries());
      updateComposerState();
      return;
    }

    const selectAllFiles = event.target.closest("[data-file-select-all]");
    if (selectAllFiles) {
      resetFileRange();
      const visibleEntries = getVisibleEntries();
      const allSelected = visibleEntries.every((entry) =>
        state.selectedFiles.has(entry.path)
      );
      for (const entry of visibleEntries) {
        if (allSelected) {
          state.selectedFiles.delete(entry.path);
        } else {
          state.selectedFiles.add(entry.path);
        }
      }
      renderFileTree(visibleEntries);
      updateComposerState();
      return;
    }

    const batchDiscard = event.target.closest("[data-batch-discard]");
    if (batchDiscard) {
      requestBatchDiscard();
      return;
    }

    const batchStage = event.target.closest("[data-batch-stage]");
    if (batchStage) {
      requestBatchStage();
      return;
    }

    const treeFolder = event.target.closest("[data-tree-folder]");
    if (treeFolder) {
      resetFileRange();
      const folderPath = treeFolder.dataset.treeFolder;
      if (state.collapsedFolders.has(folderPath)) {
        state.collapsedFolders.delete(folderPath);
      } else {
        state.collapsedFolders.add(folderPath);
      }
      renderFileTree(getVisibleEntries());
      return;
    }

    const solutionFilter = event.target.closest("[data-action='toggle-solution-filter']");
    if (solutionFilter) {
      resetFileRange();
      state.solutionFilter = !state.solutionFilter;
      state.solutionsError = "";
      state.selectedFile = null;
      // 取消普通文件模式的在途预览，避免它回来覆盖解决方案预览区。
      state.previewRequest += 1;
      state.previewLoading = false;
      state.previewKey = "";
      if (state.solutionFilter) {
        // 不要在 fetchSolutions() 之外额外递增 solutionsRequest：旧实现正是
        // 因为多处递增 + 选中态变化，把已经成功的扫描结果当成过期请求丢掉了。
        fetchSolutions();
      } else {
        state.solutionsRequest += 1;
        state.solutionsLoading = false;
        renderChanges(state.detail?.summary);
      }
      return;
    }

    if (event.target.closest("[data-solution-rescan]")) {
      fetchSolutions({ force: true });
      return;
    }
    if (event.target.closest("[data-solution-clear-filters]")) {
      state.solutionSearch = "";
      renderChanges(state.detail?.summary);
      return;
    }
    const solutionRow = event.target.closest("[data-solution-select]");
    if (solutionRow) {
      const key = solutionRow.dataset.solutionSelect;
      // 只做增量更新，绝不重建列表：否则同一元素连续两次点击的
      // dblclick 判定会失效，双击打开会被静默吞掉。
      selectSolutionItem(key);
      // 兜底：部分输入设备不派发 dblclick，但第二次 click 的 detail=2 可靠。
      if (event.detail >= 2) {
        requestOpenSolution(key);
      }
      return;
    }

    const previewFile = event.target.closest("[data-preview-file]");
    if (previewFile) {
      const filePath = previewFile.dataset.previewFile;
      if (!state.solutionFilter && event.shiftKey) {
        // 只框选、不切预览：Shift 选择不应打断正在看的 diff 或编辑器。
        handleFileRangeClick(filePath);
        return;
      }
      if (!state.solutionFilter) {
        // 普通点击确定下一轮 Shift 框选的起点，并结束上一次框选。
        resetFileRange(filePath);
      }
      requestPreviewFile(filePath);
      return;
    }

    const previewMode = event.target.closest("[data-preview-mode]");
    if (previewMode) {
      requestPreviewMode(previewMode.dataset.previewMode);
      return;
    }

    const previewAction = event.target.closest("[data-preview-action]");
    if (previewAction) {
      handlePreviewAction(previewAction.dataset.previewAction);
      return;
    }

    const fileAction = event.target.closest("[data-file-action]");
    if (fileAction) {
      requestFileAction(fileAction.dataset.fileAction, fileAction.dataset);
      return;
    }

    const contextViewButton = event.target.closest("[data-context-view]");
    if (contextViewButton) {
      state.contextView = contextViewButton.dataset.contextView;
      renderContextView();
      return;
    }

    const historyScopeButton = event.target.closest("[data-history-scope]");
    if (historyScopeButton) {
      const scope = historyScopeButton.dataset.historyScope;
      if (scope !== state.contextHistoryScope) {
        state.contextHistoryScope = scope;
        state.contextHistory = null;
        state.contextHistoryKey = "";
        state.contextHistoryRequest += 1;
        state.contextHistoryLoading = true;
        renderContextHistory();
        ensureContextHistory(true);
      }
      return;
    }

    const branchSelect = event.target.closest("[data-branch-select]");
    if (branchSelect) {
      toggleBranchSelection(branchSelect.dataset.branchSelect);
      return;
    }

    const selectAllBranches = event.target.closest(
      "[data-branch-select-all]"
    );
    if (selectAllBranches) {
      if (!state.detail) {
        return;
      }
      const deletable = state.detail.branches.filter(
        (branch) => !branch.current && matchesBranchSearch(branch)
      );
      const allSelected = deletable.every((branch) =>
        state.branchSelection.has(branch.name)
      );
      for (const branch of deletable) {
        if (allSelected) {
          state.branchSelection.delete(branch.name);
        } else {
          state.branchSelection.add(branch.name);
        }
      }
      renderBranchList(state.detail.branches);
      return;
    }

    const batchDeleteBranches = event.target.closest(
      "[data-branch-batch-delete]"
    );
    if (batchDeleteBranches) {
      if (!state.detail) {
        return;
      }
      const branches = state.detail.branches.filter((branch) =>
        state.branchSelection.has(branch.name)
      );
      openDeleteBranchesModal(branches);
      return;
    }

    const branchAction = event.target.closest("[data-branch-action]");
    if (branchAction) {
      requestBranchAction(
        branchAction.dataset.branchAction,
        branchAction.dataset.branch
      );
      return;
    }

    const branchRow = event.target.closest("[data-branch-row]");
    if (branchRow) {
      toggleBranchSelection(branchRow.dataset.branchRow);
      return;
    }

    const stashAction = event.target.closest("[data-stash-action]");
    if (stashAction) {
      requestStashAction(
        stashAction.dataset.stashAction,
        stashAction.dataset.stash
      );
      return;
    }

    const inlineRename = event.target.closest("[data-workspace-inline-rename]");
    if (inlineRename) {
      startInlineWorkspaceRename(
        inlineRename.dataset.workspaceInlineRename
      );
      return;
    }

    const renameConfirm = event.target.closest(
      "[data-workspace-rename-confirm]"
    );
    if (renameConfirm) {
      commitInlineWorkspaceRename(
        renameConfirm.dataset.workspaceRenameConfirm
      );
      return;
    }

    const workspaceSwitch = event.target.closest("[data-workspace-switch]");
    if (workspaceSwitch) {
      // 拖拽排序松手后浏览器可能补一次 click，此时不切换工作区，下拉保持打开。
      if (Date.now() < state.suppressWorkspaceClickUntil) {
        return;
      }
      closeModal();
      setActiveWorkspace(workspaceSwitch.dataset.workspaceSwitch);
      return;
    }

    const workspaceRename = event.target.closest("[data-workspace-rename]");
    if (workspaceRename) {
      const workspace = state.workspaces.find(
        (item) => item.id === workspaceRename.dataset.workspaceRename
      );
      if (workspace) {
        openWorkspaceNameModal("rename", workspace);
      }
      return;
    }

    const workspaceDelete = event.target.closest("[data-workspace-delete]");
    if (workspaceDelete) {
      requestDeleteWorkspace(workspaceDelete.dataset.workspaceDelete);
      return;
    }

    const workspaceMove = event.target.closest("[data-workspace-move]");
    if (workspaceMove) {
      moveRepositoryToWorkspace(
        state.moveRepositoryId,
        workspaceMove.dataset.workspaceMove
      );
      return;
    }

    const action = event.target.closest("[data-action]");
    if (action) {
      handleNamedAction(action.dataset.action);
      return;
    }

    const directoryAction = event.target.closest("[data-directory-action]");
    if (directoryAction) {
      handleDirectoryAction(directoryAction);
      return;
    }

    const modalAction = event.target.closest("[data-modal-action]");
    if (modalAction) {
      handleModalAction(modalAction);
      return;
    }

    const repositoryRow = event.target.closest("[data-open-repo]");
    if (repositoryRow && !event.target.closest("button")) {
      if (Date.now() < state.suppressRepoClickUntil) {
        return;
      }
      selectRepository(repositoryRow.dataset.openRepo);
    }
  }

  function handleContextMenu(event) {
    // 右键落在菜单以外时先关掉上一次的菜单，避免两个上下文叠加。
    hideContextMenu();
    const repositoryRow = event.target.closest("[data-open-repo]");
    if (repositoryRow) {
      event.preventDefault();
      openRepoMenu(repositoryRow.dataset.openRepo, {
        left: event.clientX,
        top: event.clientY
      });
      return;
    }
    // 只有分支/标签徽标才提供右键菜单。右键历史行的其它位置保持浏览器
    // 默认行为（复制文字等），不再弹出与分支操作无关的提交级菜单。
    const decoration = event.target.closest(".context-history-decoration");
    if (!decoration || !state.selectedId) {
      return;
    }
    const historyRow = decoration.closest(".context-history-row");
    if (!historyRow) {
      return;
    }
    event.preventDefault();
    openRefMenu(historyRowContext(historyRow), decoration, {
      left: event.clientX,
      top: event.clientY
    });
  }

  function handleKeydown(event) {
    const target = event.target;
    const isTyping =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;

    if (
      event.key === "Enter" &&
      target instanceof HTMLInputElement &&
      target.matches("[data-workspace-name-input]")
    ) {
      event.preventDefault();
      commitInlineWorkspaceRename(target.dataset.workspaceNameInput);
      return;
    }

    if (event.key === "Escape") {
      if (
        target instanceof HTMLInputElement &&
        target.matches("[data-workspace-name-input]")
      ) {
        event.preventDefault();
        cancelInlineWorkspaceRename();
        return;
      }
      if (!elements.directoryConfirmBackdrop.hidden) {
        closeDirectoryFavoriteConfirm();
      } else if (!elements.directoryPickerBackdrop.hidden) {
        closeDirectoryPicker();
      } else if (!elements.modalBackdrop.hidden) {
        // 并排对照里的编辑器有未保存内容时，Esc 只提示，不静默丢改动。
        if (
          state.modalType === "commit-file-diff" &&
          state.commitFileModal?.dirty
        ) {
          showToast(
            "有未保存的修改",
            "请先保存，或点「放弃修改」后再关闭。",
            "warning"
          );
        } else {
          closeModal();
        }
      } else if (!elements.workspaceDropdown.hidden) {
        closeWorkspaceDropdown();
      } else {
        hideContextMenu();
        resetFileRange();
      }
      return;
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "s" &&
      (state.previewMode === "edit" || state.modalType === "commit-file-diff")
    ) {
      event.preventDefault();
      if (state.modalType === "commit-file-diff") {
        const saveButton = elements.modalFooter.querySelector(
          '[data-modal-action="commit-file-save"]'
        );
        if (saveButton && !saveButton.disabled) {
          saveCommitFileFromModal(saveButton);
        }
      } else {
        saveEditor();
      }
      return;
    }

    if (
      event.key === "Tab" &&
      target instanceof HTMLTextAreaElement &&
      (target.id === "codeEditor" || target.id === "commitFileEditorInput")
    ) {
      event.preventDefault();
      const start = target.selectionStart;
      const end = target.selectionEnd;
      target.setRangeText("  ", start, end, "end");
      target.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    if (
      event.key === "Enter" &&
      target instanceof HTMLInputElement &&
      target.id === "directoryPathInput"
    ) {
      event.preventDefault();
      loadDirectory(target.value);
      return;
    }

    if (event.key === "/" && !isTyping && elements.modalBackdrop.hidden) {
      event.preventDefault();
      elements.repoSearch.focus();
      elements.repoSearch.select();
      return;
    }

    if (
      event.key === "Enter" &&
      (event.ctrlKey || event.metaKey) &&
      state.activeTab === "changes" &&
      state.detail
    ) {
      event.preventDefault();
      submitCommit();
      return;
    }

    if (
      (event.key === "Enter" || event.key === " ") &&
      !isTyping &&
      target.matches("[data-open-repo]")
    ) {
      event.preventDefault();
      selectRepository(target.dataset.openRepo);
    }
  }

  function requestRepoAction(action) {
    if (!state.selectedId) {
      return;
    }
    if (action === "pull" || action === "push") {
      const repository = getSelectedRepository();
      const summary = state.detail?.summary;
      showConfirm({
        eyebrow: action === "pull" ? "同步远端" : "发布提交",
        title: action === "pull" ? "拉取当前分支？" : "推送当前分支？",
        message:
          action === "pull"
            ? `将以快进方式拉取 <strong>${escapeHtml(summary?.upstream || summary?.branch || "当前分支")}</strong>。如果本地已有分叉提交，操作会停止并提示你。`
            : `将把 <strong>${escapeHtml(repository?.name || "")}</strong> 的 <strong>${escapeHtml(summary?.branch || "当前分支")}</strong> 推送到远端。`,
        confirmLabel: action === "pull" ? "确认拉取" : "确认推送",
        onConfirm: () => performRepoAction(state.selectedId, action)
      });
      return;
    }
    performRepoAction(state.selectedId, action).catch(() => {});
  }

  function requestFileAction(action, dataset) {
    const filePath = dataset.path;
    if (action === "diff") {
      openDiffModal(filePath, dataset.staged === "1");
      return;
    }
    if (action === "discardFile") {
      showConfirm({
        eyebrow: "还原文件",
        title: "放弃这个文件的改动？",
        message: `将还原 <strong>${escapeHtml(filePath)}</strong>。未跟踪文件会被删除，此操作无法通过 GitDeck 撤销。`,
        confirmLabel: "还原改动",
        danger: true,
        onConfirm: () =>
          performRepoAction(state.selectedId, "discardFile", {
            path: filePath
          })
      });
      return;
    }
    performRepoAction(state.selectedId, action, { path: filePath }).catch(
      () => {}
    );
  }

  function requestBranchAction(action, branchName) {
    if (action === "checkout") {
      showConfirm({
        eyebrow: "切换分支",
        title: "切换到这个分支？",
        message: `即将切换到 <strong>${escapeHtml(branchName)}</strong>。`,
        confirmLabel: "切换",
        onConfirm: () =>
          performRepoAction(state.selectedId, "checkoutBranch", {
            name: branchName
          })
      });
      return;
    }
    if (action === "merge") {
      showConfirm({
        eyebrow: "合并分支",
        title: "把分支合并到当前分支？",
        message: `将把 <strong>${escapeHtml(branchName)}</strong> 合并到当前分支。如果出现冲突，Git 会保留冲突标记。`,
        confirmLabel: "开始合并",
        onConfirm: () =>
          performRepoAction(state.selectedId, "mergeBranch", {
            name: branchName
          })
      });
      return;
    }
    if (action === "delete") {
      const branch = state.detail.branches.find(
        (item) => item.name === branchName
      );
      if (branch) {
        openDeleteBranchesModal([branch]);
      }
    }
  }

  function openDeleteBranchesModal(branches) {
    const deletableBranches = branches.filter(
      (branch) => branch && !branch.current
    );
    if (!deletableBranches.length) {
      showToast("没有可删除的分支", "当前分支不能删除。", "warning");
      return;
    }
    state.pendingBranchDeletion = deletableBranches;
    const remoteBranches = deletableBranches.filter(
      (branch) => branch.remoteTarget
    );
    const branchRows = deletableBranches
      .map(
        (branch) => `
          <div class="branch-delete-row">
            <span class="branch-delete-name">${escapeHtml(branch.name)}</span>
            <span class="branch-delete-meta">
              ${escapeHtml(formatBranchDate(branch.date))} · ${escapeHtml(branch.author || "未知作者")}
            </span>
            <span class="branch-delete-remote">
              ${
                branch.remoteTarget
                  ? `${escapeHtml(branch.remoteTarget.remote)}/${escapeHtml(branch.remoteTarget.branch)}`
                  : "无匹配远程分支"
              }
            </span>
          </div>
        `
      )
      .join("");

    openModal({
      eyebrow: "分支管理",
      title:
        deletableBranches.length === 1
          ? `删除分支 ${deletableBranches[0].name}？`
          : `删除 ${deletableBranches.length} 个本地分支？`,
      body: `
        <p class="confirm-copy">
          本地分支会使用安全删除，Git 会拒绝删除尚未合并的分支。
        </p>
        <div class="branch-delete-list">${branchRows}</div>
        <label class="branch-force-option">
          <input type="checkbox" id="forceDeleteBranches" />
          <span>
            <strong>强制删除未合并分支（-D）</strong>
            <small>勾选后会丢失本地分支上尚未合并的提交，请确认分支内容不再需要。</small>
          </span>
        </label>
        <label class="branch-remote-option ${
          remoteBranches.length ? "" : "disabled"
        }">
          <input
            type="checkbox"
            id="deleteRemoteBranches"
            ${remoteBranches.length ? "" : "disabled"}
          />
          <span>
            <strong>同时删除远程分支</strong>
            <small>${
              remoteBranches.length
                ? `将删除 ${remoteBranches.length} 个匹配的远程引用`
                : "没有找到匹配的远程分支"
            }</small>
          </span>
        </label>
        <div class="danger-callout">
          ${icon("alert")}
          <span>分支删除无法通过 GitDeck 撤销。远程删除需要有效的远端认证。</span>
        </div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-danger" type="button" data-modal-action="delete-branches">
          ${icon("trash")}确认删除
        </button>
      `
    });
    state.modalType = "delete-branches";
  }

  async function deleteSelectedBranches(button) {
    const deleteRemoteInput = document.getElementById(
      "deleteRemoteBranches"
    );
    const deleteRemote =
      Boolean(deleteRemoteInput?.checked) &&
      !deleteRemoteInput?.disabled;
    const forceDelete = Boolean(
      document.getElementById("forceDeleteBranches")?.checked
    );
    const branches = state.pendingBranchDeletion.map((branch) => ({
      name: branch.name,
      deleteRemote: deleteRemote && Boolean(branch.remoteTarget),
      forceDelete
    }));
    await withModalButton(button, async () => {
      await performRepoAction(state.selectedId, "deleteBranches", {
        branches
      });
      state.branchSelection.clear();
      closeModal();
      renderBranchList(state.detail.branches);
    });
  }

  function requestStashAction(action, stashRef) {
    if (action !== "pop") {
      return;
    }
    showConfirm({
      eyebrow: "恢复 Stash",
      title: "把保存的改动恢复到工作区？",
      message: `将恢复 <strong>${escapeHtml(stashRef)}</strong>。如果与当前改动冲突，可能需要手动处理。`,
      confirmLabel: "恢复改动",
      onConfirm: () =>
        performRepoAction(state.selectedId, "stashPop", {
          ref: stashRef
        })
    });
  }

  function handleNamedAction(action) {
    if (action === "close-modal") {
      closeModal();
      return;
    }
    if (action === "open-workspaces") {
      closeWorkspaceDropdown();
      openWorkspacesModal();
      return;
    }
    if (action === "create-workspace") {
      closeWorkspaceDropdown();
      openWorkspaceNameModal("create");
      return;
    }
    if (action === "add-repository") {
      openAddRepositoryModal();
      return;
    }
    if (action === "toggle-file-view") {
      resetFileRange();
      state.fileTreeMode =
        state.fileTreeMode === "tree" ? "flat" : "tree";
      persistFileTreeMode();
      if (state.detail) {
        renderChanges(state.detail.summary);
      } else {
        updateFileViewToggle();
      }
      return;
    }
    if (!state.selectedId) {
      return;
    }
    if (action === "commit") {
      submitCommit();
      return;
    }
    if (action === "new-branch") {
      openNewBranchModal();
      return;
    }
    if (action === "stash-save") {
      openStashModal();
    }
  }

  function openWorkspacesModal() {
    const rows = state.workspaces
      .map((workspace) => {
        const count = state.repositories.filter(
          (repository) => isRepoInWorkspace(repository, workspace.id)
        ).length;
        const active = workspace.id === state.activeWorkspaceId;
        return `
          <div class="workspace-manager-row ${active ? "active" : ""}">
            <button
              class="workspace-manager-main"
              type="button"
              data-workspace-switch="${workspace.id}"
            >
              <span class="workspace-manager-icon">${icon("layers")}</span>
              <span class="workspace-manager-copy">
                <strong>${escapeHtml(workspace.name)}</strong>
                <small>${count} 个仓库${active ? " · 当前工作区" : ""}</small>
              </span>
              ${active ? icon("check", "workspace-active-check") : ""}
            </button>
            <div class="workspace-manager-actions">
              <button
                type="button"
                data-workspace-rename="${workspace.id}"
                aria-label="重命名 ${escapeHtml(workspace.name)}"
                data-tooltip="重命名"
              >${icon("pencil")}</button>
              <button
                type="button"
                data-workspace-delete="${workspace.id}"
                aria-label="删除 ${escapeHtml(workspace.name)}"
                data-tooltip="删除工作区"
                ${state.workspaces.length <= 1 ? "disabled" : ""}
              >${icon("trash")}</button>
            </div>
          </div>
        `;
      })
      .join("");

    openModal({
      eyebrow: "仓库分组",
      title: "管理工作区",
      body: `
        <p class="confirm-copy">工作区用于把多个 Git 仓库归到同一组。删除工作区不会删除其中的仓库，仓库会移动到其他工作区。</p>
        <div class="workspace-manager-list">
          ${rows || '<div class="scan-empty">还没有工作区</div>'}
        </div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">关闭</button>
        <button class="button button-primary" type="button" data-action="create-workspace">
          ${icon("plus")}新建工作区
        </button>
      `
    });
    state.modalType = "workspaces";
  }

  function openWorkspaceNameModal(mode, workspace = null) {
    const creating = mode === "create";
    state.workspaceNameMode = mode;
    state.workspaceRenameId = workspace?.id || "";
    openModal({
      eyebrow: creating ? "新建分组" : "编辑工作区",
      title: creating ? "新建工作区" : "重命名工作区",
      body: `
        <div class="form-field">
          <label for="workspaceNameInput">工作区名称</label>
          <input
            id="workspaceNameInput"
            type="text"
            maxlength="60"
            value="${escapeHtml(workspace?.name || "")}"
            placeholder="例如 后端项目、运维仓库"
            autocomplete="off"
          />
          <p class="form-help">一个工作区可以包含任意多个 Git 仓库。</p>
        </div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-primary" type="button" data-modal-action="save-workspace-name">
          ${creating ? "创建并切换" : "保存名称"}
        </button>
      `
    });
    state.modalType = "workspace-name";
    document.getElementById("workspaceNameInput")?.focus();
  }

  async function saveWorkspaceName(button) {
    const name = document.getElementById("workspaceNameInput")?.value.trim();
    if (!name) {
      showToast("请输入工作区名称", "名称不能为空。", "warning");
      return;
    }
    await withModalButton(button, async () => {
      if (state.workspaceNameMode === "create") {
        const result = await api("/api/workspaces", {
          method: "POST",
          body: { name }
        });
        state.workspaces.push(result.workspace);
        closeModal();
        setActiveWorkspace(result.workspace.id);
        showToast("工作区已创建", result.workspace.name, "success");
      } else {
        const result = await api(
          `/api/workspaces/${state.workspaceRenameId}`,
          {
            method: "PATCH",
            body: { name }
          }
        );
        const workspace = state.workspaces.find(
          (item) => item.id === result.workspace.id
        );
        if (workspace) {
          workspace.name = result.workspace.name;
        }
        closeModal();
        render();
        showToast("工作区已重命名", result.workspace.name, "success");
      }
    });
  }

  function requestDeleteWorkspace(workspaceId) {
    if (state.workspaces.length <= 1) {
      showToast("不能删除最后一个工作区", "至少需要保留一个工作区。", "warning");
      return;
    }
    const workspace = state.workspaces.find(
      (item) => item.id === workspaceId
    );
    if (!workspace) {
      return;
    }
    const count = state.repositories.filter(
      (repository) => isRepoInWorkspace(repository, workspaceId)
    ).length;
    showConfirm({
      eyebrow: "删除工作区",
      title: `删除工作区 ${workspace.name}？`,
      message:
        count > 0
          ? `工作区中的 <strong>${count}</strong> 个仓库不会被删除，会保留在其他工作区或移动到兜底工作区。`
          : "这个工作区中没有仓库，可以直接删除。",
      confirmLabel: "删除工作区",
      danger: true,
      onConfirm: async () => {
        const result = await api(`/api/workspaces/${workspaceId}`, {
          method: "DELETE"
        });
        state.workspaces = state.workspaces.filter(
          (item) => item.id !== workspaceId
        );
        // 以后端返回的归属/排序为准，避免前端重算时漏掉兜底工作区的 order。
        const updatedById = new Map(
          (result.updated || []).map((item) => [item.id, item])
        );
        for (const repository of state.repositories) {
          const updated = updatedById.get(repository.id);
          if (updated) {
            repository.workspaceIds = updated.workspaceIds;
            repository.orders = updated.orders;
            continue;
          }
          // 兼容尚未重启的旧服务端：本地重算并补齐兜底排序值。
          if (isRepoInWorkspace(repository, workspaceId)) {
            repository.workspaceIds = repository.workspaceIds.filter(
              (id) => id !== workspaceId
            );
            repository.orders = repository.orders || {};
            delete repository.orders[workspaceId];
            if (!repository.workspaceIds.length) {
              repository.workspaceIds.push(result.workspaceId);
              repository.orders[result.workspaceId] =
                state.repositories.filter((item) =>
                  isRepoInWorkspace(item, result.workspaceId)
                ).length;
            }
          }
        }
        if (state.activeWorkspaceId === workspaceId) {
          state.activeWorkspaceId = result.workspaceId;
          persistActiveWorkspace(result.workspaceId);
          state.selectedId = null;
          state.detail = null;
          render();
          const repositories = getActiveRepositories();
          if (repositories.length) {
            refreshAllSummaries({ quiet: true }).then(() =>
              selectRepository(repositories[0].id)
            );
          }
        } else {
          render();
        }
        showToast("工作区已删除", "仓库未删除。", "success");
      }
    });
  }

  function openMoveRepositoryModal(repositoryId) {
    if (state.workspaces.length <= 1) {
      showToast("只有一个工作区", "请先新建其他工作区。", "warning");
      return;
    }
    const repository = state.repositories.find(
      (item) => item.id === repositoryId
    );
    if (!repository) {
      return;
    }
    state.moveRepositoryId = repositoryId;
    const choices = state.workspaces
      .filter(
        (workspace) => !isRepoInWorkspace(repository, workspace.id)
      )
      .map(
        (workspace) => `
          <button
            class="workspace-move-option"
            type="button"
            data-workspace-move="${workspace.id}"
          >
            ${icon("layers")}
            <span>${escapeHtml(workspace.name)}</span>
            ${icon("chevron-right")}
          </button>
        `
      )
      .join("");
    if (!choices) {
      showToast(
        "已加入全部工作区",
        `${repository.name} 已存在于所有工作区中。`,
        "warning"
      );
      return;
    }
    openModal({
      eyebrow: "多工作区",
      title: `把 ${repository.name} 加入工作区`,
      body: `
        <p class="confirm-copy">仓库可以同时存在于多个工作区，选择要加入的目标。</p>
        <div class="workspace-move-list">${choices}</div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
      `
    });
    state.modalType = "move-repository";
  }

  async function moveRepositoryToWorkspace(repositoryId, workspaceId) {
    const repository = state.repositories.find(
      (item) => item.id === repositoryId
    );
    const workspace = state.workspaces.find(
      (item) => item.id === workspaceId
    );
    if (!repository || !workspace) {
      return;
    }
    try {
      const result = await api(
        `/api/repositories/${repositoryId}/workspace`,
        {
          method: "POST",
          body: { workspaceId }
        }
      );
      repository.workspaceIds = result.repository.workspaceIds;
      repository.orders = result.repository.orders;
      closeModal();
      render();
      showToast(
        "已加入工作区",
        `${repository.name} → ${workspace.name}（保留原有归属）`,
        "success"
      );
    } catch (error) {
      showToast("加入失败", error.message, "error");
    }
  }

  async function submitCommit() {
    if (!state.detail || state.busyRepositories.has(state.selectedId)) {
      return;
    }
    const draft = getDraft();
    if (!draft.message.trim() && !draft.amend) {
      showToast("还差提交说明", "请填写提交说明后再提交。", "warning");
      elements.commitMessage.focus();
      return;
    }
    if (state.editor.dirty) {
      showToast("请先保存文件", "编辑器还有未保存修改。", "warning");
      return;
    }

    const availablePaths = new Set(
      collectChangedEntries(state.detail.summary).map((entry) => entry.path)
    );
    const paths = [...state.selectedFiles].filter((filePath) =>
      availablePaths.has(filePath)
    );
    if (paths.length) {
      try {
        await performRepoAction(state.selectedId, "commitSelected", {
          message: draft.message,
          amend: draft.amend,
          paths
        });
        state.selectedFiles.clear();
        renderChanges(state.detail.summary);
      } catch {
        // Git 错误已由动作请求统一提示。
      }
      return;
    }

    if (state.detail.summary.counts.staged === 0) {
      showToast(
        "没有暂存内容",
        "请勾选要提交的文件，或先暂存至少一个文件。",
        "warning"
      );
      return;
    }
    await performRepoAction(state.selectedId, "commit", {
      message: draft.message,
      amend: draft.amend
    }).catch(() => {});
  }

  function toggleBulkRepository(id) {
    if (state.selectedIds.has(id)) {
      state.selectedIds.delete(id);
    } else {
      state.selectedIds.add(id);
    }
    renderRepoList();
  }

  function requestBulkRemoveRepositories() {
    const activeIds = new Set(
      getActiveRepositories().map((repository) => repository.id)
    );
    const ids = [...state.selectedIds].filter((id) => activeIds.has(id));
    if (!ids.length) {
      showToast("没有选择仓库", "请先勾选要移出的仓库。", "warning");
      return;
    }
    showConfirm({
      eyebrow: "维护工作区",
      title: `从当前工作区移出 ${ids.length} 个仓库？`,
      message:
        "只会从 GitDeck 工作区列表中移除，不会删除磁盘目录、仓库文件或 Git 历史。",
      confirmLabel: `移出 ${ids.length} 个仓库`,
      danger: true,
      onConfirm: async () => {
        const result = await api("/api/repositories/remove", {
          method: "POST",
          body: {
            workspaceId: state.activeWorkspaceId,
            ids
          }
        });
        const removedIds = new Set(result.removedIds);
        for (const item of result.updated || []) {
          const repository = state.repositories.find(
            (entry) => entry.id === item.id
          );
          if (repository) {
            repository.workspaceIds = item.workspaceIds;
            repository.orders = item.orders;
          }
        }
        state.repositories = state.repositories.filter(
          (repository) => !removedIds.has(repository.id)
        );
        for (const id of removedIds) {
          state.summaries.delete(id);
          state.errors.delete(id);
          state.selectedIds.delete(id);
          state.drafts.delete(id);
        }
        state.selectedIds.clear();
        if (removedIds.has(state.selectedId)) {
          state.selectedId = null;
          state.detail = null;
          const next = getActiveRepositories()[0];
          if (next) {
            await selectRepository(next.id);
          } else {
            render();
          }
        } else {
          render();
        }
        showToast(
          "仓库已移出工作区",
          "磁盘目录和 Git 数据均未修改。",
          "success"
        );
      }
    });
  }

  function requestBulkAction(action) {
    const ids = [...state.selectedIds].filter((id) =>
      state.repositories.some((repository) => repository.id === id)
    );
    if (!ids.length || state.bulkBusy) {
      return;
    }
    if (action === "pull" || action === "push") {
      showConfirm({
        eyebrow: "批量操作",
        title:
          action === "pull"
            ? `拉取选中的 ${ids.length} 个仓库？`
            : `推送选中的 ${ids.length} 个仓库？`,
        message:
          action === "pull"
            ? "每个仓库都会尝试以快进方式拉取当前分支；存在分叉或本地冲突的仓库会单独失败。"
            : "每个仓库都会推送当前分支；没有配置上游或认证失败的仓库会单独提示。",
        confirmLabel: action === "pull" ? "批量拉取" : "批量推送",
        onConfirm: () => executeBulkAction(action, ids)
      });
      return;
    }
    executeBulkAction(action, ids).catch(() => {});
  }

  async function executeBulkAction(
    action,
    ids,
    { onProgress, summarize, payload } = {}
  ) {
    if (state.bulkBusy) {
      return;
    }
    state.bulkBusy = true;
    ids.forEach((id) => state.busyRepositories.add(id));
    renderRepoList();

    try {
      const failures = [];
      const succeeded = [];
      // 4 个一批：抓取全部仓库时不能一次拉起几十个 git 进程，
      // 否则会和正在操作同一批 .git 的 TortoiseGit / IDE 撞车。
      for (let index = 0; index < ids.length; index += 4) {
        const batch = ids.slice(index, index + 4);
        const results = await Promise.allSettled(
          batch.map(async (id) => {
            const result = await api(`/api/repositories/${id}/action`, {
              method: "POST",
              // payload 允许逐个仓库带参数（例如只清理用户勾选的分支名）。
              body: { action, ...(payload ? payload(id) : {}) }
            });
            if (result.summary) {
              state.summaries.set(id, result.summary);
              state.errors.delete(id);
            }
            return result;
          })
        );
        for (const result of results) {
          if (result.status === "rejected") {
            failures.push(result.reason?.message || "操作失败");
          } else {
            succeeded.push(result.value);
          }
        }
        onProgress?.(Math.min(index + batch.length, ids.length));
        renderRepoList();
      }
      if (state.selectedId) {
        await loadRepositoryDetail(state.selectedId);
      } else {
        render();
      }
      if (summarize) {
        const summary = summarize({ succeeded, failures, total: ids.length });
        showToast(summary.title, summary.message, summary.type || "success");
      } else if (failures.length) {
        showToast(
          "批量操作部分完成",
          `${ids.length - failures.length} 个成功，${failures.length} 个失败：${failures[0]}`,
          "warning"
        );
      } else {
        showToast(
          actionLabels[action] || "操作完成",
          `${ids.length} 个仓库已完成${action === "fetch" ? "抓取" : "操作"}，状态已刷新。`,
          "success"
        );
      }
    } finally {
      ids.forEach((id) => state.busyRepositories.delete(id));
      state.bulkBusy = false;
      renderRepoList();
    }
  }

  // 仓库行 / 历史分支标签共用同一个 #contextMenu。
  // state.menuContext 保存当前菜单的上下文，动作分发据此区分场景。
  function showContextMenu({ label, items, position, context }) {
    state.menuContext = context;
    state.menuRepositoryId = context.type === "repo" ? context.repoId : null;
    elements.contextMenu.classList.toggle(
      "context-menu-wide",
      context.type !== "repo"
    );
    elements.contextMenu.innerHTML = `
      <div class="context-menu-label" title="${escapeHtml(
        label
      )}">${escapeHtml(label)}</div>
      ${items
        .map((item) => {
          if (item.separator) {
            return '<div class="context-menu-separator"></div>';
          }
          const classes = [
            item.primary ? "primary" : "",
            item.danger ? "danger" : ""
          ]
            .filter(Boolean)
            .join(" ");
          return `<button type="button" data-menu-action="${escapeHtml(
            item.action
          )}"${classes ? ` class="${classes}"` : ""}${
            item.disabled ? " disabled" : ""
          }>${icon(item.icon || "chevron-right")}${escapeHtml(
            item.label
          )}</button>`;
        })
        .join("")}
    `;
    elements.contextMenu.hidden = false;

    // 用实测宽高钳制位置：宽菜单比仓库菜单长得多，不能再用固定 190px。
    const width = elements.contextMenu.offsetWidth;
    const height = elements.contextMenu.offsetHeight;
    const left = Math.min(
      position?.left ?? 16,
      window.innerWidth - width - 8
    );
    const top = Math.min(
      (position?.top ?? 16) + 4,
      window.innerHeight - height - 8
    );
    elements.contextMenu.style.left = `${Math.max(8, left)}px`;
    elements.contextMenu.style.top = `${Math.max(8, top)}px`;
    elements.contextMenu.querySelector("button:not([disabled])")?.focus();
  }

  function openRepoMenu(repoId, anchor) {
    const repository = state.repositories.find((item) => item.id === repoId);
    if (!repository) {
      return;
    }
    const rect =
      anchor instanceof Element
        ? anchor.getBoundingClientRect()
        : {
            left: anchor?.left || 16,
            top: anchor?.top || 16
          };
    showContextMenu({
      label: repository.name,
      position: { left: rect.left, top: rect.top },
      context: { type: "repo", repoId },
      items: [
        { action: "select", label: "打开仓库", icon: "folder-open" },
        { action: "fetch", label: "抓取远端", icon: "download" },
        { action: "pull", label: "拉取当前分支", icon: "arrow-down" },
        { action: "push", label: "推送当前分支", icon: "upload" },
        { separator: true },
        ...(state.workspaces.length > 1
          ? [
              { action: "move", label: "加入其他工作区", icon: "layers" },
              { separator: true }
            ]
          : []),
        {
          action: "remove",
          label: "从工作区移出",
          icon: "trash",
          danger: true
        }
      ]
    });
  }

  function hideContextMenu() {
    // 滚动等高频事件会反复调用这里。值没变化时不要写 DOM 属性，
    // 否则每次滚动都会触发一次样式失效，拖慢滚动。
    if (!elements.contextMenu.hidden) {
      elements.contextMenu.hidden = true;
    }
    if (state.menuContext) {
      state.menuContext = null;
    }
    if (state.menuRepositoryId) {
      state.menuRepositoryId = null;
    }
    if (elements.contextMenu.classList.contains("context-menu-wide")) {
      elements.contextMenu.classList.remove("context-menu-wide");
    }
  }

  function handleContextMenuClick(event) {
    const button = event.target.closest("[data-menu-action]");
    if (!button) {
      return;
    }
    const action = button.dataset.menuAction;
    const context = state.menuContext;
    hideContextMenu();
    if (!context) {
      return;
    }
    if (context.type === "repo") {
      handleRepoMenuAction(action, context.repoId);
      return;
    }
    handleHistoryMenuAction(action, context).catch(() => {});
  }

  function handleRepoMenuAction(action, repositoryId) {
    if (action === "select") {
      selectRepository(repositoryId);
      return;
    }
    if (action === "remove") {
      requestRemoveRepository(repositoryId);
      return;
    }
    if (action === "move") {
      openMoveRepositoryModal(repositoryId);
      return;
    }
    if (repositoryId !== state.selectedId) {
      selectRepository(repositoryId).then(() => {
        if (action === "pull" || action === "push") {
          requestRepoAction(action);
        } else {
          performRepoAction(repositoryId, action).catch(() => {});
        }
      });
      return;
    }
    if (action === "pull" || action === "push") {
      requestRepoAction(action);
    } else {
      performRepoAction(repositoryId, action).catch(() => {});
    }
  }

  // ---- 提交历史分支标签右键菜单 ----
  // 参考 TortoiseGit 日志窗口的上下文菜单，只服务于分支/标签徽标：
  // 首项是「快速切换到该分支」，其余为该引用可执行的分支级操作。

  function historyRowContext(historyRow) {
    const hash = historyRow.dataset.commitHash || "";
    const row = (state.contextHistory?.rows || []).find(
      (item) => item.hash === hash
    );
    return {
      repoId: state.selectedId,
      hash,
      shortHash: row?.shortHash || hash.slice(0, 7),
      subject: row?.subject || ""
    };
  }

  function openRefMenu(row, decoration, position) {
    const ref = decoration.dataset.ref || "";
    const refFull = decoration.dataset.refFull || ref;
    const refKind = decoration.dataset.refKind || "local";
    const context = { ...row, type: "ref", ref, refFull, refKind };
    const kindLabel =
      {
        head: "当前检出",
        local: "本地分支",
        remote: "远端分支",
        "remote-head": "远端 HEAD",
        tag: "标签"
      }[refKind] || "引用";
    const isCurrent = refKind === "head";
    const isRemoteHead = refKind === "remote-head";

    showContextMenu({
      label: `${kindLabel} · ${ref}`,
      position,
      context,
      items: [
        {
          action: "switch-ref",
          label: isCurrent ? `已在 ${ref}` : `切换到 "${ref}"`,
          icon: "git-branch",
          primary: true,
          disabled: isCurrent
        },
        { separator: true },
        {
          action: "merge-ref",
          label: "合并到当前分支…",
          icon: "corner-down-left",
          disabled: isCurrent
        },
        { action: "create-branch-at", label: "在此版本创建分支…", icon: "plus" },
        { action: "create-tag-at", label: "在此版本创建标签…", icon: "plus" },
        {
          action: "checkout-commit",
          label: "检出此提交（分离 HEAD）…",
          icon: "commit"
        },
        { separator: true },
        {
          action: "push-ref",
          label: `推送 "${ref}"…`,
          icon: "upload",
          disabled: isRemoteHead
        },
        {
          action: "delete-ref",
          label: `删除引用 "${ref}"…`,
          icon: "trash",
          danger: true,
          disabled: isCurrent || isRemoteHead
        },
        { separator: true },
        { action: "commit-patch", label: "显示此提交的改动", icon: "eye" },
        {
          action: "commit-compare-worktree",
          label: "与工作区比较",
          icon: "list"
        },
        {
          action: "commit-compare-previous",
          label: "与上一版本比较",
          icon: "history"
        },
        { separator: true },
        { action: "copy-ref", label: "复制引用名称", icon: "list" },
        { action: "copy-hash", label: "复制提交哈希", icon: "commit" },
        { separator: true },
        { action: "open-explorer", label: "浏览仓库", icon: "folder-open" },
        {
          action: "open-tgit",
          label: "用 TortoiseGit 查看日志",
          icon: "external-link"
        }
      ]
    });
  }

  async function handleHistoryMenuAction(action, context) {
    const repoId = context.repoId;
    const hash = context.hash;
    const shortHash = escapeHtml(context.shortHash);

    if (action === "commit-patch") {
      await openCommitChanges(context, "patch", "此提交的改动");
      return;
    }
    if (action === "commit-compare-worktree") {
      await openCommitChanges(context, "worktree", "与工作区比较");
      return;
    }
    if (action === "commit-compare-previous") {
      await openCommitChanges(context, "previous", "与上一版本比较");
      return;
    }
    if (action === "copy-ref") {
      await copyText(context.refFull || context.ref, "引用名称已复制");
      return;
    }
    if (action === "copy-hash") {
      await copyText(hash, "提交哈希已复制");
      return;
    }
    if (action === "open-explorer") {
      await performRepoAction(repoId, "openExplorer");
      return;
    }
    if (action === "open-tgit") {
      await performRepoAction(repoId, "openTortoiseGit");
      return;
    }
    if (action === "create-branch-at" || action === "create-tag-at") {
      openCreateRefAtModal(context, action);
      return;
    }
    if (action === "switch-ref") {
      showConfirm({
        eyebrow: "切换引用",
        title: "切换到这个引用？",
        message: `即将切换到 <strong>${escapeHtml(
          context.ref
        )}</strong>。远端分支会在本地创建同名跟踪分支；标签会进入分离 HEAD 状态。未提交改动可能阻止切换。`,
        confirmLabel: "切换",
        onConfirm: () =>
          performRepoAction(repoId, "checkoutRef", { ref: context.ref })
      });
      return;
    }
    if (action === "merge-ref") {
      showConfirm({
        eyebrow: "合并引用",
        title: "合并到当前分支？",
        message: `即将把 <strong>${escapeHtml(
          context.ref
        )}</strong> 合并到当前分支。冲突会留在工作区等待处理。`,
        confirmLabel: "合并",
        onConfirm: () =>
          performRepoAction(repoId, "mergeBranch", { name: context.ref })
      });
      return;
    }
    if (action === "checkout-commit") {
      showConfirm({
        eyebrow: "检出提交",
        title: "切换到这个提交？",
        message: `即将以分离 HEAD 状态检出 <strong>${shortHash}</strong>。后续提交不会属于任何分支，需要时请先创建分支。`,
        confirmLabel: "检出",
        onConfirm: () =>
          performRepoAction(repoId, "checkoutCommit", { hash })
      });
      return;
    }
    if (action === "push-ref") {
      showConfirm({
        eyebrow: "推送引用",
        title: "推送这个引用？",
        message: `即将把 <strong>${escapeHtml(
          context.ref
        )}</strong> 对应的本地引用推送到远端。这是写入远端的操作。`,
        confirmLabel: "推送",
        onConfirm: () =>
          performRepoAction(repoId, "pushRef", { ref: context.ref })
      });
      return;
    }
    if (action === "delete-ref") {
      showConfirm({
        eyebrow: "删除引用",
        title: "删除这个引用？",
        message: `即将删除 <strong>${escapeHtml(
          context.ref
        )}</strong>。远端分支会通过 <code>git push --delete</code> 从远端移除，本地分支默认用 <code>git branch -d</code> 删除（Git 会拒绝未合并的分支）。提交对象本身不会被立刻销毁。`,
        danger: true,
        bodyExtra: `
          <label class="branch-force-option">
            <input type="checkbox" id="forceDeleteRef" />
            <span>
              <strong>强制删除未合并分支（-D）</strong>
              <small>提示 not fully merged 时勾选；会丢失该分支上尚未合并的提交，请确认分支内容不再需要。</small>
            </span>
          </label>
        `,
        confirmLabel: "删除引用",
        onConfirm: async () => {
          const force = Boolean(
            document.getElementById("forceDeleteRef")?.checked
          );
          try {
            await performRepoAction(repoId, "deleteRef", {
              ref: context.ref,
              force
            });
          } catch (error) {
            // 安全删除被 Git 拒绝时弹窗会保持打开，把原始报错换成可操作的引导。
            if (/not fully merged/i.test(String(error?.message || ""))) {
              elements.toastRegion.lastElementChild?.remove();
              showToast(
                "引用删除失败",
                "该分支有未合并提交，Git 拒绝了安全删除。请勾选「强制删除未合并分支（-D）」后再次点击「删除引用」。",
                "error"
              );
              document.getElementById("forceDeleteRef")?.focus();
            }
            throw error;
          }
        }
      });
      return;
    }
  }

  async function copyText(text, successTitle) {
    const value = String(text ?? "");
    if (!value) {
      showToast("没有可复制的内容", "当前引用没有可用文本。", "warning");
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement("textarea");
        area.value = value;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        if (!copied) {
          throw new Error("浏览器拒绝了复制请求。");
        }
      }
      showToast(
        successTitle,
        value.length > 90 ? `${value.slice(0, 90)}…` : value,
        "success"
      );
    } catch (error) {
      showToast("复制失败", error.message, "error");
    }
  }

  async function openCommitChanges(context, compare, title) {
    const requestId = ++state.commitPatchRequest;
    openModal({
      eyebrow: "提交差异",
      title: `${title} · ${context.shortHash}`,
      wide: true,
      body: `<p class="form-help">正在读取 ${escapeHtml(
        context.shortHash
      )} 的差异…</p>`,
      footer: `<button class="button button-quiet" type="button" data-action="close-modal">关闭</button>`
    });
    try {
      const result = await api(
        `/api/repositories/${context.repoId}/commit?hash=${encodeURIComponent(
          context.hash
        )}&compare=${compare}`
      );
      if (
        requestId !== state.commitPatchRequest ||
        elements.modalBackdrop.hidden
      ) {
        return;
      }
      elements.modalBody.innerHTML = `<pre class="commit-patch">${escapeHtml(
        result.text
      )}</pre>`;
    } catch (error) {
      if (
        requestId !== state.commitPatchRequest ||
        elements.modalBackdrop.hidden
      ) {
        return;
      }
      elements.modalBody.innerHTML = `<p class="form-help">读取失败：${escapeHtml(
        error.message
      )}</p>`;
    }
  }

  function openCreateRefAtModal(context, mode) {
    const isBranch = mode === "create-branch-at";
    state.historyRefDraft = { context, mode };
    openModal({
      eyebrow: "提交历史",
      title: isBranch ? "在此版本创建分支" : "在此版本创建标签",
      body: `
        <div class="form-field">
          <label for="historyRefName">${isBranch ? "分支名" : "标签名"}</label>
          <input id="historyRefName" type="text" spellcheck="false" autocomplete="off" placeholder="${
            isBranch ? "例如 feature/from-history" : "例如 v1.0.0"
          }" />
          <p class="form-help">基于 <strong>${escapeHtml(
            context.shortHash
          )}</strong> ${escapeHtml(context.subject)} 创建。</p>
        </div>
        ${
          isBranch
            ? `<label class="form-check"><input id="historySwitchToRef" type="checkbox" checked /> 创建后立即切换到新分支</label>`
            : `<div class="form-field"><label for="historyTagMessage">附注说明（可选）</label><input id="historyTagMessage" type="text" placeholder="留空则创建轻量标签" /></div>`
        }
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-primary" type="button" data-modal-action="create-history-ref">${
          isBranch ? "创建分支" : "创建标签"
        }</button>
      `
    });
    state.modalType = "history-ref";
  }

  async function createHistoryRefFromModal(button) {
    const draft = state.historyRefDraft;
    const name = document.getElementById("historyRefName")?.value.trim();
    if (!draft || !name) {
      showToast("请输入名称", "分支名或标签名不能为空。", "warning");
      return;
    }
    const { context, mode } = draft;
    const payload = { name, base: context.hash };
    if (mode === "create-branch-at") {
      payload.switchTo =
        document.getElementById("historySwitchToRef")?.checked === true;
    } else {
      payload.message =
        document.getElementById("historyTagMessage")?.value.trim() || "";
    }
    await withModalButton(button, async () => {
      closeModal();
      await performRepoAction(
        context.repoId,
        mode === "create-branch-at" ? "createBranchAt" : "createTagAt",
        payload
      );
    });
  }

  function openAddRepositoryModal(prefill = "") {
    openModal({
      eyebrow: "连接到本地",
      title: "添加 Git 仓库",
      body: `
        <div class="modal-callout">
          ${icon("alert")}
          <span>选择仓库根目录或其任意子目录。GitDeck 只读取本地 .git 数据，不会上传仓库内容。</span>
        </div>
        <div class="form-field">
          <label for="addRepositoryPath">仓库路径</label>
          <div class="input-action-row">
            <input id="addRepositoryPath" type="text" value="${escapeHtml(prefill)}" placeholder="例如 C:\\Projects\\my-app" spellcheck="false" />
            <button class="button button-secondary" type="button" data-modal-action="browse">选择目录</button>
          </div>
          <p class="form-help">也可以粘贴一个包含多个仓库的上级目录，再使用“扫描目录”。</p>
        </div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-secondary" type="button" data-modal-action="open-scan">扫描目录</button>
        <button class="button button-primary" type="button" data-modal-action="add-repository">
          ${icon("plus")}添加仓库
        </button>
      `
    });
    state.modalType = "add";
    document.getElementById("addRepositoryPath")?.focus();
  }

  function openScanModal(prefill = state.scanRoot) {
    state.scanResults = [];
    state.scanRoot = prefill;
    openModal({
      eyebrow: "自动发现",
      title: "扫描本地仓库",
      body: renderScanModalBody(state.scanResults),
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-secondary" type="button" data-modal-action="scan">
          ${icon("scan")}开始扫描
        </button>
      `
    });
    state.modalType = "scan";
    updateScanSelectionUI();
    document.getElementById("scanRoot")?.focus();
  }

  function renderScanModalBody(results) {
    return `
      <div class="form-field">
        <label for="scanRoot">要扫描的目录</label>
        <div class="input-action-row">
          <input id="scanRoot" type="text" value="${escapeHtml(state.scanRoot)}" placeholder="例如 C:\\Projects" spellcheck="false" />
          <button class="button button-secondary" type="button" data-modal-action="browse-scan">选择目录</button>
        </div>
      </div>
      <div class="form-field">
        <label for="scanDepth">扫描深度</label>
        <select id="scanDepth">
          <option value="2">2 层，快速</option>
          <option value="3" selected>3 层，推荐</option>
          <option value="4">4 层，更多</option>
          <option value="5">5 层，较慢</option>
        </select>
      </div>
      <p class="form-help">自动跳过 .git、node_modules、vendor、dist、build、target 等目录。</p>
      <div class="scan-selection-bar">
        <div class="scan-selection-actions">
          <button class="button" type="button" data-modal-action="scan-select-all">全选</button>
          <button class="button" type="button" data-modal-action="scan-invert-selection">反选</button>
        </div>
        <div class="scan-selection-summary" id="scanSelectionSummary"></div>
      </div>
      <div class="scan-results" id="scanResults">
        ${
          results.length
            ? results
                .map(
                  (repository) => `
                    <label class="scan-row">
                      <input type="checkbox" name="scan-repository" value="${escapeHtml(repository.path)}" data-scan-name="${escapeHtml(repository.name)}" checked />
                      <span>
                        <span class="scan-name">${escapeHtml(repository.name)}</span>
                        <span class="scan-path">${escapeHtml(repository.path)}</span>
                      </span>
                    </label>
                  `
                )
                .join("")
            : '<div class="scan-empty">扫描后会在这里列出发现的仓库。</div>'
        }
      </div>
    `;
  }

  function scanRepositoryInputs() {
    return [
      ...elements.modalBody.querySelectorAll('input[name="scan-repository"]')
    ];
  }

  // 扫描结果的勾选只增量更新文本与按钮，不重建列表；列表可能很长，重建会丢滚动位置。
  function updateScanSelectionUI() {
    const inputs = scanRepositoryInputs();
    const total = inputs.length;
    const selected = inputs
      .filter((input) => input.checked)
      .map((input) => ({
        name: input.dataset.scanName || input.value,
        path: input.value
      }));
    const text = total
      ? selected.length
        ? `已选 ${selected.length}/${total} 个：${selected
            .map((item) => item.name)
            .join("、")}`
        : `共 ${total} 个仓库，当前未选中`
      : "扫描后会在这里列出发现的仓库";
    const summary = document.getElementById("scanSelectionSummary");
    if (summary) {
      summary.textContent = text;
      // 名字拼接可能很长，完整清单（含路径）放在悬停提示里，单行展示用省略号。
      summary.title = selected.length
        ? selected.map((item) => `${item.name} — ${item.path}`).join("\n")
        : text;
      summary.classList.toggle("is-empty", selected.length === 0);
    }
    const selectAll = elements.modalBody.querySelector(
      '[data-modal-action="scan-select-all"]'
    );
    if (selectAll) {
      selectAll.disabled = total === 0 || selected.length === total;
    }
    const invert = elements.modalBody.querySelector(
      '[data-modal-action="scan-invert-selection"]'
    );
    if (invert) {
      invert.disabled = total === 0;
    }
    const addButton = elements.modalFooter.querySelector(
      '[data-modal-action="add-scan-results"]'
    );
    if (addButton) {
      addButton.disabled = selected.length === 0;
      addButton.innerHTML = `${icon("plus")}${
        selected.length ? `添加 ${selected.length} 个仓库` : "添加选中仓库"
      }`;
    }
  }

  function openNewBranchModal() {
    if (!state.selectedId) {
      return;
    }
    openModal({
      eyebrow: "创建引用",
      title: "新建本地分支",
      body: `
        <div class="form-field">
          <label for="newBranchName">分支名</label>
          <input id="newBranchName" type="text" placeholder="例如 feature/multi-repo" spellcheck="false" autocomplete="off" />
          <p class="form-help">新分支会从当前 HEAD 创建，并立即切换过去。</p>
        </div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-primary" type="button" data-modal-action="create-branch">创建并切换</button>
      `
    });
    state.modalType = "branch";
    document.getElementById("newBranchName")?.focus();
  }

  function openStashModal() {
    if (!state.selectedId) {
      return;
    }
    openModal({
      eyebrow: "临时保存",
      title: "保存改动到 Stash",
      body: `
        <div class="form-field">
          <label for="stashMessage">说明（可选）</label>
          <input id="stashMessage" type="text" placeholder="例如 切换分支前保存" />
          <p class="form-help">会保存已跟踪和未跟踪的改动，工作区随后恢复为干净状态。</p>
        </div>
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-primary" type="button" data-modal-action="save-stash">
          ${icon("layers")}保存 Stash
        </button>
      `
    });
    state.modalType = "stash";
    document.getElementById("stashMessage")?.focus();
  }

  function openDiffModal(filePath, staged) {
    const repositoryId = state.selectedId;
    openModal({
      eyebrow: staged ? "已暂存差异" : "工作区差异",
      title: filePath,
      wide: true,
      body: `
        <div class="loading-state" style="min-height: 180px">
          <div class="spinner"></div>
          <span>正在生成差异</span>
        </div>
      `,
      footer: `<button class="button button-secondary" type="button" data-action="close-modal">关闭</button>`
    });
    state.modalType = "diff";

    api(
      `/api/repositories/${repositoryId}/diff?path=${encodeURIComponent(
        filePath
      )}&staged=${staged ? "1" : "0"}`
    )
      .then(({ diff }) => {
        if (state.modalType !== "diff") {
          return;
        }
        elements.modalBody.innerHTML = `
          <div class="diff-toolbar">
            <span class="diff-file" title="${escapeHtml(filePath)}">${escapeHtml(filePath)}</span>
            <span class="diff-kind">${staged ? "INDEX" : "WORKTREE"}</span>
          </div>
          <pre class="diff-view">${renderDiff(diff)}</pre>
        `;
      })
      .catch((error) => {
        elements.modalBody.innerHTML = `<p class="confirm-copy">${escapeHtml(
          error.message
        )}</p>`;
      });
  }

  // Diff 行内变动：对齐 TortoiseGitMerge 的 inline diff（默认 word-wise）。
  // 手册要点：只有「改动相对小」的行算 modified line，未变部分用中性的 modified
  // 背景，真正变化的「整个词」用 inline added / inline removed 颜色标出；
  // char-wise 会把一个变量名的改动拆成一堆零碎字符，默认不采用。
  // 另外长行（默认 3000 字符以上）不做行内差异。纯前端逻辑，F5 即生效。
  const MAX_INLINE_LINE_CHARS = 3000;
  const MAX_INLINE_TOKENS = 400;
  const MAX_INLINE_CELLS = 40000;
  const MAX_INLINE_BLOCK_LINES = 80;
  const MAX_INLINE_PAIRS = 200;
  const MIN_INLINE_SIMILARITY = 0.3;
  // 词 = 标识符 / 数字 / 连续汉字 / 空白 / 单个标点，贴合代码的阅读单位。
  const INLINE_TOKEN_RE =
    /\s+|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|[\u3400-\u9fff]+|[^\s]/gu;

  function diffLineKind(line) {
    if (
      line.startsWith("+++") ||
      line.startsWith("---") ||
      line.startsWith("diff --git") ||
      line.startsWith("index ") ||
      line.startsWith("new file") ||
      line.startsWith("deleted file") ||
      line.startsWith("similarity index") ||
      line.startsWith("rename ") ||
      line.startsWith("Binary files") ||
      line.startsWith("old mode") ||
      line.startsWith("new mode")
    ) {
      return "header";
    }
    if (line.startsWith("@@")) {
      return "hunk";
    }
    if (line.startsWith("+")) {
      return "added";
    }
    if (line.startsWith("-")) {
      return "removed";
    }
    return "context";
  }

  // word-wise：把行切成词再比较。改一个字符时整个词一起高亮，
  // 比逐字符 diff 更容易看清「这一行到底改了哪个标识符/参数」。
  function tokenizeDiffLine(text) {
    return text.match(INLINE_TOKEN_RE) || [];
  }

  function diffTokens(text) {
    const tokens = tokenizeDiffLine(text).filter(
      (token) => !/^\s+$/.test(token)
    );
    return new Set(tokens);
  }

  function diffLineSimilarity(left, right) {
    const a = diffTokens(left);
    const b = diffTokens(right);
    if (!a.size || !b.size) {
      return 0;
    }
    let shared = 0;
    for (const token of a) {
      if (b.has(token)) {
        shared += 1;
      }
    }
    return shared / Math.max(a.size, b.size);
  }

  // 词级 LCS，返回 { left, right }，每段 { text, changed }。
  // 公共词太少（整行重写）返回 null，退回整行着色 —— 对应乌龟里的
  // replacement 行，避免渲染出一堆零碎色块。
  function inlineDiffSegments(before, after) {
    if (
      before.length > MAX_INLINE_LINE_CHARS ||
      after.length > MAX_INLINE_LINE_CHARS
    ) {
      return null;
    }
    const a = tokenizeDiffLine(before);
    const b = tokenizeDiffLine(after);
    if (
      a.length > MAX_INLINE_TOKENS ||
      b.length > MAX_INLINE_TOKENS ||
      a.length * b.length > MAX_INLINE_CELLS
    ) {
      return null;
    }
    // 先剥掉完全相同的首尾词：缩小 DP 规模，也让高亮边界落在词边界上。
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) {
      head += 1;
    }
    let tail = 0;
    while (
      tail < a.length - head &&
      tail < b.length - head &&
      a[a.length - 1 - tail] === b[b.length - 1 - tail]
    ) {
      tail += 1;
    }
    const midA = a.slice(head, a.length - tail);
    const midB = b.slice(head, b.length - tail);
    const dp = [];
    for (let i = 0; i <= midA.length; i += 1) {
      dp.push(new Uint16Array(midB.length + 1));
    }
    for (let i = midA.length - 1; i >= 0; i -= 1) {
      for (let j = midB.length - 1; j >= 0; j -= 1) {
        dp[i][j] =
          midA[i] === midB[j]
            ? dp[i + 1][j + 1] + 1
            : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const common = head + tail + dp[0][0];
    if (common / Math.max(a.length, b.length, 1) < MIN_INLINE_SIMILARITY) {
      return null;
    }
    const left = [];
    const right = [];
    const push = (list, text, changed) => {
      const last = list[list.length - 1];
      if (last && last.changed === changed) {
        last.text += text;
      } else {
        list.push({ text, changed });
      }
    };
    for (let k = 0; k < head; k += 1) {
      push(left, a[k], false);
      push(right, b[k], false);
    }
    let i = 0;
    let j = 0;
    while (i < midA.length && j < midB.length) {
      if (midA[i] === midB[j]) {
        push(left, midA[i], false);
        push(right, midB[j], false);
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        push(left, midA[i], true);
        i += 1;
      } else {
        push(right, midB[j], true);
        j += 1;
      }
    }
    while (i < midA.length) {
      push(left, midA[i], true);
      i += 1;
    }
    while (j < midB.length) {
      push(right, midB[j], true);
      j += 1;
    }
    for (let k = tail; k > 0; k -= 1) {
      push(left, a[a.length - k], false);
      push(right, b[b.length - k], false);
    }
    return { left, right };
  }

  function buildInlineMarks(lines) {
    const marks = new Map();
    const kinds = lines.map(diffLineKind);
    let pairBudget = MAX_INLINE_PAIRS;
    let index = 0;
    while (index < lines.length) {
      if (kinds[index] !== "removed" && kinds[index] !== "added") {
        index += 1;
        continue;
      }
      const start = index;
      while (
        index < lines.length &&
        (kinds[index] === "removed" || kinds[index] === "added")
      ) {
        index += 1;
      }
      if (index - start > MAX_INLINE_BLOCK_LINES || pairBudget <= 0) {
        continue;
      }
      const dels = [];
      const adds = [];
      for (let i = start; i < index; i += 1) {
        (kinds[i] === "removed" ? dels : adds).push(i);
      }
      // Git unified patch 里一次改写是「连续的 - 行」后接「连续的 + 行」，
      // 按位置顺序配对才对应乌龟两栏里同一行的左右两侧；全局找最相似
      // 反而会把相邻的、内容相近的两行凑错对。
      const count = Math.min(dels.length, adds.length);
      for (let k = 0; k < count && pairBudget > 0; k += 1) {
        const delIndex = dels[k];
        const addIndex = adds[k];
        const score = diffLineSimilarity(
          lines[delIndex].slice(1),
          lines[addIndex].slice(1)
        );
        if (score < MIN_INLINE_SIMILARITY) {
          continue;
        }
        const segments = inlineDiffSegments(
          lines[delIndex].slice(1),
          lines[addIndex].slice(1)
        );
        if (!segments) {
          continue;
        }
        pairBudget -= 1;
        marks.set(delIndex, segments.left);
        marks.set(addIndex, segments.right);
      }
    }
    return marks;
  }

  function renderDiff(diff) {
    const lines = String(diff || "").split(/\r?\n/);
    const marks = buildInlineMarks(lines);
    return lines
      .map((line, index) => {
        const kind = diffLineKind(line);
        const className = kind === "context" ? "" : kind;
        const segments = marks.get(index);
        // 配对成功的行算 modified line：整行换成中性底色，只有变化片段上色。
        const inline = segments ? " inline" : "";
        let content = escapeHtml(line || " ");
        if (segments) {
          const markClass =
            kind === "removed" ? "diff-inline-del" : "diff-inline-add";
          content = `<span class="diff-marker">${escapeHtml(
            line[0] || " "
          )}</span>${segments
            .map((segment) =>
              segment.changed
                ? `<mark class="${markClass}">${escapeHtml(segment.text)}</mark>`
                : escapeHtml(segment.text)
            )
            .join("")}`;
        }
        return `<span class="diff-line ${className}${inline}">${content}</span>`;
      })
      .join("");
  }

  // ---- 提交文件并排对照（TortoiseGit 风格） ----
  // 上方左右两栏是该提交的父版本 / 当前版本全文；下方是工作区最新文本的编辑器，
  // 保存复用 GET/POST /file 的 SHA-256 冲突检测，不与主预览区的 editor 共用状态。
  const MAX_SIDE_DIFF_LINES = 1200;

  function splitSideDiffLines(text) {
    const normalized = String(text || "").replaceAll("\r\n", "\n");
    const lines = normalized.split("\n");
    if (lines.length && lines[lines.length - 1] === "") {
      lines.pop();
    }
    return lines;
  }

  // 整行 LCS 对齐：相等行同排，删除/插入行分列；相邻的删除/插入块再按
  // 词级相似度配对成 modified 行，沿用 renderDiff() 的高亮语义。
  function buildSideBySideRows(beforeText, afterText) {
    const beforeLines = splitSideDiffLines(beforeText);
    const afterLines = splitSideDiffLines(afterText);
    const truncated =
      beforeLines.length > MAX_SIDE_DIFF_LINES ||
      afterLines.length > MAX_SIDE_DIFF_LINES;
    const a = beforeLines.slice(0, MAX_SIDE_DIFF_LINES);
    const b = afterLines.slice(0, MAX_SIDE_DIFF_LINES);
    const n = a.length;
    const m = b.length;
    const dp = [];
    for (let row = 0; row <= n; row += 1) {
      dp.push(new Uint16Array(m + 1));
    }
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i][j] =
          a[i] === b[j]
            ? dp[i + 1][j + 1] + 1
            : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        ops.push({ type: "equal", left: a[i], right: b[j], leftNo: i + 1, rightNo: j + 1 });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: "remove", left: a[i], right: "", leftNo: i + 1, rightNo: 0 });
        i += 1;
      } else {
        ops.push({ type: "add", left: "", right: b[j], leftNo: 0, rightNo: j + 1 });
        j += 1;
      }
    }
    while (i < n) {
      ops.push({ type: "remove", left: a[i], right: "", leftNo: i + 1, rightNo: 0 });
      i += 1;
    }
    while (j < m) {
      ops.push({ type: "add", left: "", right: b[j], leftNo: 0, rightNo: j + 1 });
      j += 1;
    }

    const rows = [];
    let index = 0;
    let pairBudget = MAX_INLINE_PAIRS;
    while (index < ops.length) {
      if (ops[index].type === "equal") {
        const op = ops[index];
        rows.push({
          kind: "equal",
          left: { no: op.leftNo, text: op.left },
          right: { no: op.rightNo, text: op.right }
        });
        index += 1;
        continue;
      }
      const start = index;
      while (index < ops.length && ops[index].type !== "equal") {
        index += 1;
      }
      const block = ops.slice(start, index);
      const removes = [];
      const adds = [];
      block.forEach((op, offset) => {
        (op.type === "remove" ? removes : adds).push({ op, offset });
      });
      const used = new Set();
      const count = Math.min(removes.length, adds.length, pairBudget);
      for (let k = 0; k < count; k += 1) {
        const left = removes[k];
        const right = adds[k];
        if (
          diffLineSimilarity(left.op.left, right.op.right) < MIN_INLINE_SIMILARITY
        ) {
          continue;
        }
        const segments = inlineDiffSegments(left.op.left, right.op.right);
        if (!segments) {
          continue;
        }
        used.add(left.offset);
        used.add(right.offset);
        pairBudget -= 1;
        rows.push({
          kind: "modified",
          left: { no: left.op.leftNo, text: left.op.left, segments: segments.left },
          right: { no: right.op.rightNo, text: right.op.right, segments: segments.right }
        });
      }
      block.forEach((op, offset) => {
        if (used.has(offset)) {
          return;
        }
        rows.push(
          op.type === "remove"
            ? { kind: "removed", left: { no: op.leftNo, text: op.left }, right: null }
            : { kind: "added", left: null, right: { no: op.rightNo, text: op.right } }
        );
      });
    }
    return { rows, truncated, beforeCount: beforeLines.length, afterCount: afterLines.length };
  }

  function renderSideDiffColumn(rows, side) {
    return rows
      .map((row) => {
        const cell = row[side];
        if (!cell) {
          return `<div class="side-diff-row side-diff-row-empty"><span class="side-diff-num"></span><span class="side-diff-code"></span></div>`;
        }
        let content = escapeHtml(cell.text || " ");
        if (cell.segments) {
          const markClass = side === "left" ? "diff-inline-del" : "diff-inline-add";
          content = cell.segments
            .map((segment) =>
              segment.changed
                ? `<mark class="${markClass}">${escapeHtml(segment.text)}</mark>`
                : escapeHtml(segment.text)
            )
            .join("");
        }
        return `<div class="side-diff-row side-diff-row-${row.kind}"><span class="side-diff-num">${
          cell.no || ""
        }</span><span class="side-diff-code">${content}</span></div>`;
      })
      .join("");
  }

  function renderCommitFileModal() {
    const model = state.commitFileModal;
    if (!model || state.modalType !== "commit-file-diff") {
      return;
    }
    const statusLabel =
      COMMIT_FILE_STATUS_LABELS[model.status] || model.status || "变更";
    const header = `
      <div class="side-diff-toolbar">
        <span class="diff-file" title="${escapeHtml(model.path)}">${escapeHtml(
      model.path
    )}</span>
        <span class="diff-kind">${escapeHtml(statusLabel)} · ${escapeHtml(
      model.hash.slice(0, 7)
    )}</span>
      </div>
    `;
    if (model.error) {
      elements.modalBody.innerHTML = `${header}
        <div class="preview-placeholder preview-error">
          <strong>提交文件读取失败</strong>
          <span>${escapeHtml(model.error)}</span>
          <span>请确认后端服务已重启到最新版本后重试。</span>
        </div>`;
    } else if (model.loading) {
      elements.modalBody.innerHTML = `${header}
        <div class="preview-placeholder"><strong>正在读取提交前后版本…</strong></div>`;
    } else {
      const aligned = buildSideBySideRows(
        model.before?.text || "",
        model.after?.text || ""
      );
      const beforePane = model.before?.exists
        ? `<pre class="side-diff-code-pane">${renderSideDiffColumn(
            aligned.rows,
            "left"
          )}</pre>`
        : `<div class="side-diff-empty">父提交中没有这个文件（新增文件）</div>`;
      const afterPane = model.after?.exists
        ? `<pre class="side-diff-code-pane">${renderSideDiffColumn(
            aligned.rows,
            "right"
          )}</pre>`
        : `<div class="side-diff-empty">此提交中没有这个文件（已删除）</div>`;
      const editor = model.latestError
        ? `<div class="preview-placeholder preview-error">
             <strong>工作区文件不可编辑</strong>
             <span>${escapeHtml(model.latestError)}</span>
           </div>`
        : `<textarea class="code-editor commit-file-textarea" id="commitFileEditorInput" spellcheck="false">${escapeHtml(
            model.content
          )}</textarea>`;
      elements.modalBody.innerHTML = `${header}
        ${
          aligned.truncated
            ? `<p class="form-help">文件超过 ${MAX_SIDE_DIFF_LINES} 行，并排视图只显示前 ${MAX_SIDE_DIFF_LINES} 行；下方编辑器仍是完整内容。</p>`
            : ""
        }
        <div class="side-diff-panes">
          <section class="side-diff-pane">
            <header class="side-diff-pane-head">父提交（旧） · ${
              aligned.beforeCount
            } 行</header>
            <div class="side-diff-scroll">${beforePane}</div>
          </section>
          <section class="side-diff-pane">
            <header class="side-diff-pane-head">当前提交（新） · ${
              aligned.afterCount
            } 行</header>
            <div class="side-diff-scroll">${afterPane}</div>
          </section>
        </div>
        <section class="commit-file-editor">
          <div class="commit-file-editor-head">
            <strong>最新文件内容（工作区）</strong>
            <span class="editor-dirty" data-commit-file-dirty>${
              model.dirty ? "未保存" : "已同步"
            }</span>
          </div>
          ${editor}
        </section>`;
    }
    updateCommitFileFooter();
  }

  function updateCommitFileFooter() {
    const model = state.commitFileModal;
    const save = elements.modalFooter.querySelector(
      '[data-modal-action="commit-file-save"]'
    );
    const revert = elements.modalFooter.querySelector(
      '[data-modal-action="commit-file-revert"]'
    );
    if (save) {
      save.disabled = !model || Boolean(model.latestError) || !model.dirty;
    }
    if (revert) {
      revert.disabled = !model || !model.dirty;
    }
  }

  function handleCommitFileEditorInput(event) {
    const model = state.commitFileModal;
    if (
      state.modalType !== "commit-file-diff" ||
      !model ||
      event.target?.id !== "commitFileEditorInput"
    ) {
      return;
    }
    model.content = event.target.value;
    model.dirty = model.content !== model.originalContent;
    const badge = elements.modalBody.querySelector("[data-commit-file-dirty]");
    if (badge) {
      badge.textContent = model.dirty ? "未保存" : "已同步";
      badge.classList.toggle("dirty", model.dirty);
    }
    updateCommitFileFooter();
  }

  function openCommitFileDiff(context, filePath, status) {
    const now = Date.now();
    // dblclick 与 click(detail>=2) 双通道可能都触发，短时去重。
    if (!context || !filePath || now - state.commitFileOpenedAt < 800) {
      return;
    }
    state.commitFileOpenedAt = now;
    const repoId = context.repoId || state.selectedId;
    if (!repoId) {
      return;
    }
    const hash = context.hash;
    const requestId = ++state.commitFileRequest;
    state.modalType = "commit-file-diff";
    state.commitFileModal = {
      repoId,
      hash,
      path: filePath,
      status: status || "",
      before: null,
      after: null,
      content: "",
      originalContent: "",
      latestHash: "",
      lineEnding: "\n",
      dirty: false,
      loading: true,
      error: "",
      latestError: ""
    };
    openModal({
      eyebrow: "提交文件对照",
      title: filePath,
      wide: true,
      body: `<div class="preview-placeholder"><strong>正在读取提交前后版本…</strong></div>`,
      footer: `
        <button class="button button-quiet" type="button" data-modal-action="commit-file-revert" disabled>放弃修改</button>
        <button class="button button-primary" type="button" data-modal-action="commit-file-save" disabled>保存最新内容</button>
        <button class="button button-quiet" type="button" data-action="close-modal">关闭</button>
      `
    });
    renderCommitFileModal();

    Promise.all([
      api(
        `/api/repositories/${repoId}/commit-file?hash=${encodeURIComponent(
          hash
        )}&path=${encodeURIComponent(filePath)}`
      ),
      api(
        `/api/repositories/${repoId}/file?path=${encodeURIComponent(filePath)}`
      ).catch((error) => ({ latestError: error.message }))
    ])
      .then(([versions, latest]) => {
        if (
          requestId !== state.commitFileRequest ||
          state.modalType !== "commit-file-diff" ||
          elements.modalBackdrop.hidden
        ) {
          return;
        }
        const model = state.commitFileModal;
        model.before = versions.before;
        model.after = versions.after;
        if (latest.latestError) {
          model.latestError = latest.latestError;
        } else {
          model.content = latest.content;
          model.originalContent = latest.content;
          model.latestHash = latest.hash;
          model.lineEnding = latest.lineEnding;
        }
        model.loading = false;
        renderCommitFileModal();
      })
      .catch((error) => {
        if (
          requestId !== state.commitFileRequest ||
          state.modalType !== "commit-file-diff" ||
          elements.modalBackdrop.hidden
        ) {
          return;
        }
        state.commitFileModal.loading = false;
        state.commitFileModal.error = error.message;
        renderCommitFileModal();
      });
  }

  async function saveCommitFileFromModal(button) {
    const model = state.commitFileModal;
    if (
      !model ||
      model.latestError ||
      !model.dirty ||
      state.modalType !== "commit-file-diff"
    ) {
      return;
    }
    await withModalButton(button, async () => {
      const result = await api(`/api/repositories/${model.repoId}/file`, {
        method: "POST",
        body: {
          path: model.path,
          content: model.content,
          expectedHash: model.latestHash,
          lineEnding: model.lineEnding
        }
      });
      model.latestHash = result.hash;
      model.originalContent = model.content;
      model.dirty = false;
      if (result.summary && model.repoId === state.selectedId && state.detail) {
        state.detail.summary = result.summary;
        state.summaries.set(model.repoId, result.summary);
        renderGlobalSummary();
        renderRepoList();
      }
      renderCommitFileModal();
      showToast("文件已保存", model.path, "success");
    });
  }

  function revertCommitFileFromModal() {
    const model = state.commitFileModal;
    if (!model || !model.dirty) {
      return;
    }
    model.content = model.originalContent;
    model.dirty = false;
    renderCommitFileModal();
    showToast("已放弃修改", model.path, "success");
  }

  async function handleModalAction(button) {
    const action = button.dataset.modalAction;
    if (action === "commit-file-save") {
      await saveCommitFileFromModal(button);
      return;
    }
    if (action === "commit-file-revert") {
      revertCommitFileFromModal();
      return;
    }
    if (action === "log-refresh") {
      await withModalButton(button, () => loadLogPanel(logRequest));
      return;
    }
    if (action === "browse" || action === "browse-scan") {
      openDirectoryPicker(
        action === "browse" ? "addRepositoryPath" : "scanRoot",
        action === "browse" ? "选择仓库目录" : "选择扫描目录",
        { multiple: action === "browse" }
      );
      return;
    }
    if (action === "open-scan") {
      const input = document.getElementById("addRepositoryPath");
      openScanModal(input?.value.trim() || "");
      return;
    }
    if (action === "add-repository") {
      await addRepositoryFromModal(button);
      return;
    }
    if (action === "scan") {
      await scanFromModal(button);
      return;
    }
    if (action === "scan-select-all" || action === "scan-invert-selection") {
      const selectAll = action === "scan-select-all";
      for (const input of scanRepositoryInputs()) {
        input.checked = selectAll ? true : !input.checked;
      }
      updateScanSelectionUI();
      return;
    }
    if (action === "add-scan-results") {
      await addScanResults(button);
      return;
    }
    if (action === "create-branch") {
      await createBranchFromModal(button);
      return;
    }
    if (action === "create-history-ref") {
      await createHistoryRefFromModal(button);
      return;
    }
    if (action === "save-stash") {
      await saveStashFromModal(button);
      return;
    }
    if (action === "save-workspace-name") {
      await saveWorkspaceName(button);
      return;
    }
    if (action === "delete-branches") {
      await deleteSelectedBranches(button);
      return;
    }
    if (action === "confirm") {
      await runModalConfirmation(button);
    }
  }

  // 一次批量添加的上限：避免「全选」把 500 个目录同时灌进 git 进程。
  const MAX_DIRECTORY_BATCH_ADD = 50;

  function openDirectoryPicker(targetInputId, title, options = {}) {
    state.directoryTargetInputId = targetInputId;
    state.directoryMultiple = Boolean(options.multiple);
    state.directorySelected.clear();
    state.directoryCurrentPath = "";
    state.directoryListing = null;
    state.directoryRequest += 1;
    elements.directoryPickerTitle.textContent = title;
    elements.directoryPickerBackdrop.hidden = false;
    const target = document.getElementById(targetInputId);
    loadDirectory(target?.value.trim() || "");
  }

  async function loadDirectory(directoryPath) {
    const requestId = ++state.directoryRequest;
    state.directoryLoading = true;
    elements.directoryPickerBody.innerHTML = `
      <div class="directory-loading">
        <div class="spinner"></div>
        <span>正在读取目录</span>
      </div>
    `;
    elements.directoryPickerFooter.innerHTML = `
      ${
        state.directoryMultiple
          ? `<span class="directory-selection-path">已选 ${state.directorySelected.size} 个仓库</span>`
          : ""
      }
      <button class="button button-quiet" type="button" data-directory-action="close">取消</button>
      <button class="button button-primary" type="button" disabled>
        ${state.directoryMultiple ? "添加选中仓库" : "选择当前目录"}
      </button>
    `;

    try {
      const listing = await api("/api/directories/list", {
        method: "POST",
        body: { path: directoryPath || "" }
      });
      if (requestId !== state.directoryRequest) {
        return;
      }
      state.directoryListing = listing;
      state.directoryCurrentPath = listing.currentPath;
      renderDirectoryPicker();
    } catch (error) {
      if (requestId !== state.directoryRequest) {
        return;
      }
      elements.directoryPickerBody.innerHTML = `
        <div class="directory-error">
          ${icon("alert")}
          <strong>无法读取这个目录</strong>
          <span>${escapeHtml(error.message)}</span>
          <button class="button button-secondary" type="button" data-directory-action="open" data-directory-path="">
            返回可访问位置
          </button>
        </div>
      `;
      elements.directoryPickerFooter.innerHTML = `
        <button class="button button-secondary" type="button" data-directory-action="close">关闭</button>
      `;
    } finally {
      if (requestId === state.directoryRequest) {
        state.directoryLoading = false;
      }
    }
  }

  function renderDirectoryPicker() {
    const listing = state.directoryListing;
    if (!listing) {
      return;
    }
    const roots = listing.roots
      .map(
        (root) => `
          <button
            class="directory-chip ${root.path === listing.currentPath ? "active" : ""}"
            type="button"
            data-directory-action="open"
            data-directory-path="${escapeHtml(root.path)}"
          >${escapeHtml(root.label)}</button>
        `
      )
      .join("");
    const directories = listing.directories
      .map((directory) => {
        const selected = state.directorySelected.has(directory.path);
        // button 内不能嵌套交互元素，所以复选框是行内的兄弟节点，
        // 只有右侧的「进入目录」按钮带 data-directory-action。
        const checkbox = state.directoryMultiple
          ? `
            <label
              class="directory-check ${directory.isRepository ? "" : "is-disabled"}"
              title="${directory.isRepository ? "选择此仓库" : "不是 Git 仓库，可进入后继续选择"}"
            >
              <input
                type="checkbox"
                data-directory-check="${escapeHtml(directory.path)}"
                ${selected ? "checked" : ""}
                ${directory.isRepository ? "" : "disabled"}
                aria-label="选择 ${escapeHtml(directory.name)}"
              />
            </label>
          `
          : "";
        return `
          <div class="directory-row${selected ? " selected" : ""}">
            ${checkbox}
            <button
              class="directory-row-open"
              type="button"
              data-directory-action="open"
              data-directory-path="${escapeHtml(directory.path)}"
              title="${escapeHtml(directory.path)}"
            >
              <span class="directory-row-icon">${icon("folder")}</span>
              <span class="directory-row-name">${escapeHtml(directory.name)}</span>
              ${directory.isRepository ? '<span class="directory-repo-badge">Git 仓库</span>' : ""}
              ${icon("chevron-right", "directory-chevron")}
            </button>
          </div>
        `;
      })
      .join("");
    const selectionBar = state.directoryMultiple
      ? `
        <div class="directory-selection-bar">
          <span class="directory-selection-count" id="directorySelectionCount">
            已选 ${state.directorySelected.size} 个仓库
          </span>
          <button type="button" data-directory-action="select-all">全选 Git 仓库</button>
          ${
            listing.isRepository
              ? `<button type="button" data-directory-action="select-current">加入当前目录</button>`
              : ""
          }
          <button
            id="directoryClearButton"
            type="button"
            data-directory-action="clear-selection"
            ${state.directorySelected.size ? "" : "disabled"}
          >清空</button>
        </div>
      `
      : "";
    const helpText = state.directoryMultiple
      ? "勾选多个 Git 仓库可一次添加；点击文件夹继续进入，切换目录后已勾选的仓库仍会保留。"
      : "点击文件夹继续进入，或直接选择当前目录。权限不足的目录会显示错误，不会卡住页面。";

    elements.directoryPickerBody.innerHTML = `
      <div class="directory-path-row">
        <button
          class="icon-button"
          type="button"
          data-directory-action="up"
          data-directory-path="${escapeHtml(listing.parentPath || "")}"
          ${listing.parentPath ? "" : "disabled"}
          aria-label="上一级"
          data-tooltip="上一级"
        >
          ${icon("corner-down-left")}
        </button>
        <input
          id="directoryPathInput"
          type="text"
          value="${escapeHtml(listing.currentPath)}"
          spellcheck="false"
          aria-label="目录路径"
        />
        <button class="button button-secondary" type="button" data-directory-action="go">
          前往
        </button>
        <button
          class="button button-secondary directory-favorite-add"
          id="directoryFavoriteAdd"
          type="button"
          data-directory-action="favorite-add"
        >${icon("plus")}<span>添加为常用目录</span></button>
      </div>
      <div class="directory-context-row">
        <div class="directory-root-list">${roots}</div>
        ${listing.isRepository ? '<span class="directory-current-repo">当前目录是 Git 仓库</span>' : ""}
      </div>
      <div class="directory-favorites" id="directoryFavoriteList">
        ${directoryFavoritesHtml(listing.favorites, listing.currentPath)}
      </div>
      ${selectionBar}
      <div class="directory-list" role="list">
        ${
          directories ||
          `<div class="directory-empty">${icon("folder")}<span>这里没有子目录</span></div>`
        }
      </div>
      <p class="directory-help">${helpText}</p>
    `;
    const selectedCount = state.directorySelected.size;
    elements.directoryPickerFooter.innerHTML = `
      <span class="directory-selection-path" title="${escapeHtml(listing.currentPath)}">
        ${escapeHtml(listing.currentPath)}
      </span>
      <button class="button button-quiet" type="button" data-directory-action="close">取消</button>
      ${
        state.directoryMultiple
          ? `<button class="button button-secondary" type="button" data-directory-action="select">选择当前目录</button>`
          : ""
      }
      <button
        class="button button-primary"
        id="directoryPrimaryButton"
        type="button"
        data-directory-action="${state.directoryMultiple ? "add-selected" : "select"}"
        ${state.directoryMultiple && !selectedCount ? "disabled" : ""}
      >
        ${icon(state.directoryMultiple ? "plus" : "check")}${
          state.directoryMultiple
            ? directoryPrimaryLabel(selectedCount)
            : "选择当前目录"
        }
      </button>
    `;
    updateDirectoryFavoriteAdd();
    window.requestAnimationFrame(() => {
      document.getElementById("directoryPathInput")?.focus();
    });
  }

  // 常用目录：完全由用户添加，服务端持久化在 data/favorite-directories.json。
  // 这里只做展示与增删请求，不注册任何后台刷新。
  function directoryFavoriteKey(value) {
    return String(value || "")
      .trim()
      .replace(/[\\/]+$/, "")
      .toLowerCase();
  }

  function directoryFavoritesUnavailable() {
    return !Array.isArray(state.directoryListing?.favorites);
  }

  function directoryFavoritesHtml(favorites, currentPath) {
    if (!Array.isArray(favorites)) {
      // 老后端只有 quickPaths：明确提示重启，不能伪装成「还没有常用目录」。
      return `<span class="directory-favorites-empty is-error">
        服务仍是旧版本，缺少常用目录数据。请关掉窗口重新运行一次 .\\start.cmd。
      </span>`;
    }
    if (!favorites.length) {
      return `<span class="directory-favorites-empty">
        还没有常用目录，浏览到目标目录后点「添加为常用目录」
      </span>`;
    }
    return favorites
      .map((favorite) => {
        const active =
          directoryFavoriteKey(favorite.path) ===
          directoryFavoriteKey(currentPath);
        const missing = favorite.exists === false;
        const title = `${favorite.path}${missing ? "（目录暂不可用）" : ""}`;
        return `
          <span class="directory-favorite${active ? " active" : ""}${missing ? " is-missing" : ""}">
            <button
              class="directory-favorite-open"
              type="button"
              data-directory-action="open"
              data-directory-path="${escapeHtml(favorite.path)}"
              title="${escapeHtml(title)}"
            >${icon("folder")}<span>${escapeHtml(favorite.label)}</span></button>
            <button
              class="directory-favorite-remove"
              type="button"
              data-directory-action="favorite-remove"
              data-directory-path="${escapeHtml(favorite.path)}"
              title="从常用目录移除"
              aria-label="移除常用目录 ${escapeHtml(favorite.label)}"
            >${icon("x")}</button>
          </span>
        `;
      })
      .join("");
  }

  function renderDirectoryFavorites() {
    const container = document.getElementById("directoryFavoriteList");
    if (!container || !state.directoryListing) {
      return;
    }
    container.innerHTML = directoryFavoritesHtml(
      state.directoryListing.favorites,
      state.directoryCurrentPath
    );
    updateDirectoryFavoriteAdd();
  }

  function updateDirectoryFavoriteAdd() {
    const button = document.getElementById("directoryFavoriteAdd");
    if (!button || !state.directoryListing) {
      return;
    }
    const favorites = Array.isArray(state.directoryListing.favorites)
      ? state.directoryListing.favorites
      : [];
    const alreadyAdded = favorites.some(
      (favorite) =>
        directoryFavoriteKey(favorite.path) ===
        directoryFavoriteKey(state.directoryCurrentPath)
    );
    const unavailable = directoryFavoritesUnavailable();
    button.disabled = state.directoryFavoriteBusy || alreadyAdded || unavailable;
    button.innerHTML = alreadyAdded
      ? `${icon("check")}<span>已在常用目录</span>`
      : `${icon("plus")}<span>添加为常用目录</span>`;
    button.title = unavailable
      ? "服务仍是旧版本，请重新运行 start.cmd"
      : alreadyAdded
        ? "当前目录已在常用目录中"
        : "把当前浏览的目录加入常用目录，下次可一键跳转";
  }

  function applyDirectoryFavorites(favorites) {
    if (!state.directoryListing) {
      return;
    }
    state.directoryListing.favorites = Array.isArray(favorites)
      ? favorites
      : [];
    renderDirectoryFavorites();
  }

  function directoryFavoriteError(error) {
    const message = String(error?.message || error || "未知错误");
    // 新接口在旧后端上是 404：明确要求重启，避免用户以为「没保存成功」。
    if (/404|请求失败 \(404\)|接口不存在|Unexpected token/i.test(message)) {
      return `${message}\n服务可能仍是旧版本，请关掉窗口重新运行一次 .\\start.cmd 加载新后端。`;
    }
    return message;
  }

  async function addCurrentDirectoryFavorite() {
    const directoryPath = state.directoryCurrentPath;
    if (!directoryPath || state.directoryFavoriteBusy) {
      return;
    }
    const requestId = state.directoryRequest;
    state.directoryFavoriteBusy = true;
    updateDirectoryFavoriteAdd();
    try {
      const result = await api("/api/directories/favorites", {
        method: "POST",
        body: { path: directoryPath }
      });
      if (requestId !== state.directoryRequest || !state.directoryListing) {
        return;
      }
      applyDirectoryFavorites(result.favorites);
      showToast("已添加常用目录", `${directoryPath} 已加入，下次可一键跳转`);
    } catch (error) {
      showToast("添加常用目录失败", directoryFavoriteError(error), "error");
    } finally {
      state.directoryFavoriteBusy = false;
      if (requestId === state.directoryRequest) {
        updateDirectoryFavoriteAdd();
      }
    }
  }

  function closeDirectoryFavoriteConfirm() {
    if (!elements.directoryConfirmBackdrop.hidden) {
      elements.directoryConfirmBackdrop.hidden = true;
    }
    state.directoryFavoriteRemovePath = "";
  }

  function requestRemoveDirectoryFavorite(directoryPath) {
    if (
      !directoryPath ||
      state.directoryFavoriteBusy ||
      directoryFavoritesUnavailable() ||
      !elements.directoryConfirmBackdrop.hidden
    ) {
      return;
    }
    const favorites = Array.isArray(state.directoryListing?.favorites)
      ? state.directoryListing.favorites
      : [];
    const favorite = favorites.find(
      (item) =>
        directoryFavoriteKey(item.path) === directoryFavoriteKey(directoryPath)
    );
    if (!favorite) {
      return;
    }
    state.directoryFavoriteRemovePath = favorite.path;
    elements.directoryConfirmMessage.innerHTML =
      `即将从常用目录移除 <strong>${escapeHtml(favorite.label)}</strong>：` +
      `<code>${escapeHtml(favorite.path)}</code>`;
    elements.directoryConfirmBackdrop.hidden = false;
    // 默认焦点落在「取消」，连按 Enter 也不会误删。
    window.requestAnimationFrame(() => {
      elements.directoryConfirmBackdrop
        .querySelector('[data-directory-action="favorite-remove-cancel"]')
        ?.focus();
    });
  }

  async function removeDirectoryFavorite(directoryPath) {
    if (!directoryPath || state.directoryFavoriteBusy) {
      return;
    }
    const requestId = state.directoryRequest;
    state.directoryFavoriteBusy = true;
    updateDirectoryFavoriteAdd();
    try {
      const result = await api("/api/directories/favorites", {
        method: "DELETE",
        body: { path: directoryPath }
      });
      if (requestId !== state.directoryRequest || !state.directoryListing) {
        return;
      }
      applyDirectoryFavorites(result.favorites);
      showToast(
        "已移除常用目录",
        `${directoryPath} 已从常用目录移除，磁盘目录未改动；需要时可重新添加`
      );
    } catch (error) {
      showToast("移除常用目录失败", directoryFavoriteError(error), "error");
    } finally {
      state.directoryFavoriteBusy = false;
      if (requestId === state.directoryRequest) {
        updateDirectoryFavoriteAdd();
      }
    }
  }

  function handleDirectoryAction(button) {
    const action = button.dataset.directoryAction;
    if (action === "close") {
      closeDirectoryPicker();
      return;
    }
    if (action === "up") {
      if (button.dataset.directoryPath) {
        loadDirectory(button.dataset.directoryPath);
      }
      return;
    }
    if (action === "open") {
      loadDirectory(button.dataset.directoryPath || "");
      return;
    }
    if (action === "go") {
      const input = document.getElementById("directoryPathInput");
      loadDirectory(input?.value || "");
      return;
    }
    if (action === "favorite-add") {
      addCurrentDirectoryFavorite();
      return;
    }
    if (action === "favorite-remove") {
      requestRemoveDirectoryFavorite(button.dataset.directoryPath || "");
      return;
    }
    if (action === "favorite-remove-cancel") {
      closeDirectoryFavoriteConfirm();
      return;
    }
    if (action === "favorite-remove-confirm") {
      const pendingPath = state.directoryFavoriteRemovePath;
      closeDirectoryFavoriteConfirm();
      if (pendingPath) {
        removeDirectoryFavorite(pendingPath);
      }
      return;
    }
    if (action === "select") {
      chooseCurrentDirectory();
      return;
    }
    if (action === "select-all") {
      selectAllVisibleRepositories();
      return;
    }
    if (action === "select-current") {
      selectCurrentDirectoryAsRepository();
      return;
    }
    if (action === "clear-selection") {
      state.directorySelected.clear();
      syncDirectoryRowChecks();
      updateDirectorySelectionUI();
      return;
    }
    if (action === "add-selected") {
      addSelectedDirectories(button);
    }
  }

  function directoryPrimaryLabel(count) {
    return count ? `添加 ${count} 个仓库` : "添加选中仓库";
  }

  function handleDirectoryCheck(input) {
    const directoryPath = input.dataset.directoryCheck;
    if (!directoryPath) {
      return;
    }
    if (input.checked) {
      state.directorySelected.add(directoryPath);
    } else {
      state.directorySelected.delete(directoryPath);
    }
    input.closest(".directory-row")?.classList.toggle("selected", input.checked);
    // 只更新计数与按钮文案，不重建列表（滚动位置与性能都要保住）。
    updateDirectorySelectionUI();
  }

  function syncDirectoryRowChecks() {
    for (const input of elements.directoryPickerBody.querySelectorAll(
      "input[data-directory-check]"
    )) {
      const checked = state.directorySelected.has(input.dataset.directoryCheck);
      if (input.checked !== checked) {
        input.checked = checked;
      }
      input.closest(".directory-row")?.classList.toggle("selected", checked);
    }
  }

  function updateDirectorySelectionUI() {
    if (!state.directoryMultiple) {
      return;
    }
    const count = state.directorySelected.size;
    const counter = document.getElementById("directorySelectionCount");
    if (counter) {
      counter.textContent = `已选 ${count} 个仓库`;
    }
    const primary = document.getElementById("directoryPrimaryButton");
    if (primary) {
      primary.disabled = count === 0;
      primary.innerHTML = `${icon("plus")}${directoryPrimaryLabel(count)}`;
    }
    const clear = document.getElementById("directoryClearButton");
    if (clear) {
      clear.disabled = count === 0;
    }
  }

  function selectAllVisibleRepositories() {
    for (const input of elements.directoryPickerBody.querySelectorAll(
      "input[data-directory-check]:not(:disabled)"
    )) {
      state.directorySelected.add(input.dataset.directoryCheck);
    }
    syncDirectoryRowChecks();
    updateDirectorySelectionUI();
  }

  function selectCurrentDirectoryAsRepository() {
    if (!state.directoryListing?.isRepository || !state.directoryCurrentPath) {
      return;
    }
    state.directorySelected.add(state.directoryCurrentPath);
    updateDirectorySelectionUI();
  }

  async function addSelectedDirectories(button) {
    const paths = [...state.directorySelected];
    if (!paths.length) {
      showToast("没有选择仓库", "先勾选至少一个 Git 仓库目录。", "warning");
      return;
    }
    if (paths.length > MAX_DIRECTORY_BATCH_ADD) {
      showToast(
        "一次最多添加 50 个仓库",
        `当前选了 ${paths.length} 个，请分批添加。`,
        "warning"
      );
      return;
    }

    await withModalButton(button, async () => {
      const added = [];
      const failures = [];
      for (const repositoryPath of paths) {
        try {
          const result = await api("/api/repositories", {
            method: "POST",
            body: {
              path: repositoryPath,
              workspaceId: state.activeWorkspaceId
            }
          });
          upsertRepository(result.repository);
          added.push(result.repository);
          state.directorySelected.delete(repositoryPath);
        } catch (error) {
          failures.push(`${repositoryPath}：${error.message}`);
        }
      }

      if (failures.length) {
        // 失败项留在选择集里，方便修好路径后直接重试。
        syncDirectoryRowChecks();
        updateDirectorySelectionUI();
        showToast(
          "部分仓库添加失败",
          `成功 ${added.length} 个，失败 ${failures.length} 个。${failures[0]}`,
          "error"
        );
      } else {
        closeDirectoryPicker();
        closeModal();
        showToast(
          "仓库已加入",
          `已添加 ${added.length} 个仓库，可多选后批量同步。`,
          "success"
        );
      }
      if (added.length) {
        await refreshAllSummaries({ quiet: true });
        await selectRepository(added[0].id);
      }
    });
  }

  function chooseCurrentDirectory() {
    const directoryPath = state.directoryCurrentPath;
    if (!directoryPath) {
      return;
    }
    const target = document.getElementById(state.directoryTargetInputId);
    if (target) {
      target.value = directoryPath;
      target.dispatchEvent(new Event("input", { bubbles: true }));
    }
    closeDirectoryPicker();
  }

  function closeDirectoryPicker() {
    closeDirectoryFavoriteConfirm();
    state.directoryRequest += 1;
    elements.directoryPickerBackdrop.hidden = true;
    elements.directoryPickerBody.innerHTML = "";
    elements.directoryPickerFooter.innerHTML = "";
    state.directoryTargetInputId = "";
    state.directoryCurrentPath = "";
    state.directoryListing = null;
    state.directoryLoading = false;
    state.directoryFavoriteBusy = false;
    state.directoryMultiple = false;
    state.directorySelected.clear();
  }

  async function addRepositoryFromModal(button) {
    const input = document.getElementById("addRepositoryPath");
    const repositoryPath = input?.value.trim();
    if (!repositoryPath) {
      showToast("需要仓库路径", "请选择或输入一个 Git 仓库目录。", "warning");
      input?.focus();
      return;
    }
    await withModalButton(button, async () => {
      const result = await api("/api/repositories", {
        method: "POST",
        body: {
          path: repositoryPath,
          workspaceId: state.activeWorkspaceId
        }
      });
      upsertRepository(result.repository);
      closeModal();
      showToast("仓库已添加", result.repository.name, "success");
      await selectRepository(result.repository.id);
      refreshAllSummaries({ quiet: true });
    });
  }

  async function scanFromModal(button) {
    const root = document.getElementById("scanRoot")?.value.trim();
    const depth = Number(document.getElementById("scanDepth")?.value || 3);
    if (!root) {
      showToast("需要扫描目录", "请选择或输入要扫描的上级目录。", "warning");
      document.getElementById("scanRoot")?.focus();
      return;
    }
    await withModalButton(button, async () => {
      const result = await api("/api/discover", {
        method: "POST",
        body: { root, depth }
      });
      state.scanRoot = root;
      state.scanResults = result.repositories;
      elements.modalBody.innerHTML = renderScanModalBody(result.repositories);
      elements.modalFooter.innerHTML = `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button button-secondary" type="button" data-modal-action="scan">
          ${icon("scan")}重新扫描
        </button>
        <button class="button button-primary" type="button" data-modal-action="add-scan-results" ${
          result.repositories.length ? "" : "disabled"
        }>
          ${icon("plus")}添加选中仓库
        </button>
      `;
      updateScanSelectionUI();
      if (!result.repositories.length) {
        showToast("没有发现仓库", "可以换一个目录，或提高扫描深度。", "warning");
      }
    });
  }

  async function addScanResults(button) {
    const selected = [
      ...elements.modalBody.querySelectorAll(
        'input[name="scan-repository"]:checked'
      )
    ].map((input) => input.value);
    if (!selected.length) {
      showToast("没有选择仓库", "勾选至少一个扫描结果。", "warning");
      return;
    }

    await withModalButton(button, async () => {
      const added = [];
      for (const repositoryPath of selected) {
        const result = await api("/api/repositories", {
          method: "POST",
          body: {
            path: repositoryPath,
            workspaceId: state.activeWorkspaceId
          }
        });
        upsertRepository(result.repository);
        added.push(result.repository);
      }
      closeModal();
      showToast(
        "仓库已加入",
        `已添加 ${added.length} 个仓库，可多选后批量同步。`,
        "success"
      );
      await refreshAllSummaries({ quiet: true });
      if (added[0]) {
        await selectRepository(added[0].id);
      }
    });
  }

  async function createBranchFromModal(button) {
    const branchName = document.getElementById("newBranchName")?.value.trim();
    if (!branchName) {
      showToast("请输入分支名", "例如 feature/multi-repo。", "warning");
      return;
    }
    await withModalButton(button, async () => {
      closeModal();
      await performRepoAction(state.selectedId, "createBranch", {
        name: branchName
      });
    });
  }

  async function saveStashFromModal(button) {
    const message = document.getElementById("stashMessage")?.value.trim() || "";
    await withModalButton(button, async () => {
      closeModal();
      await performRepoAction(state.selectedId, "stashSave", { message });
    });
  }

  // 顶栏 Log：批量操作的 toast 只展示第一条错误，完整失败记录与服务日志
  // 在这里逐条摊开，方便排查「哪几个仓库、各自为什么失败」。
  function formatLogTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value || "")
      : date.toLocaleString("zh-CN", { hour12: false });
  }

  function renderLogPanel(data) {
    const errors = Array.isArray(data?.errors) ? data.errors : [];
    const server = Array.isArray(data?.server) ? data.server : [];
    const errorItems = errors.length
      ? errors
          .map(
            (entry, index) => `
              <details class="log-entry"${index === 0 ? " open" : ""}>
                <summary>
                  <span class="log-time">${escapeHtml(formatLogTime(entry.time))}</span>
                  <span class="log-badge">HTTP ${escapeHtml(String(entry.status ?? ""))}</span>
                  <strong>${escapeHtml(
                    entry.repository || entry.path || "接口请求"
                  )}${entry.action ? ` · ${escapeHtml(entry.action)}` : ""}</strong>
                </summary>
                <pre class="log-detail">${escapeHtml(entry.message || "")}${
                  entry.path
                    ? `\n\n接口：${escapeHtml(entry.method || "")} ${escapeHtml(entry.path)}`
                    : ""
                }</pre>
              </details>`
          )
          .join("")
      : `<p class="form-help">暂无记录的操作错误。之后失败的 Git 动作会连错误全文一起写在这里。</p>`;

    elements.modalBody.innerHTML = `
      <p class="log-hint">操作错误保存在 <code>data/errors.log</code>，服务日志保存在 <code>data/server.log</code>；两者都只落在本机，内容可能包含仓库路径。操作错误从新后端启动后开始记录，之前的失败不会回溯补写。</p>
      <h4 class="log-section">操作错误（最近 ${errors.length} 条）</h4>
      <div class="log-errors">${errorItems}</div>
      <h4 class="log-section">服务运行日志（最近 ${server.length} 条）</h4>
      ${
        server.length
          ? `<pre class="log-server">${escapeHtml(server.join("\n"))}</pre>`
          : `<p class="form-help">服务运行日志为空。</p>`
      }
    `;
  }

  async function loadLogPanel(requestId) {
    try {
      const data = await api("/api/logs?limit=100");
      if (requestId !== logRequest || elements.modalBackdrop.hidden) {
        return;
      }
      renderLogPanel(data);
    } catch (error) {
      if (requestId !== logRequest || elements.modalBackdrop.hidden) {
        return;
      }
      elements.modalBody.innerHTML = `<p class="form-help">读取日志失败：${escapeHtml(
        error.message
      )}。若提示接口不存在，请关掉窗口重新运行一次 <code>start.cmd</code> 加载新后端。</p>`;
    }
  }

  async function openLogPanel() {
    const requestId = ++logRequest;
    openModal({
      eyebrow: "运行日志",
      title: "错误日志",
      wide: true,
      body: `<p class="form-help">正在读取 data/errors.log 与 data/server.log…</p>`,
      footer: `
        <button class="button button-quiet" type="button" data-modal-action="log-refresh">刷新</button>
        <button class="button button-secondary" type="button" data-action="close-modal">关闭</button>
      `
    });
    await loadLogPanel(requestId);
  }

  function showConfirm({
    eyebrow,
    title,
    message,
    confirmLabel,
    danger = false,
    bodyExtra = "",
    extraWide = false,
    onConfirm
  }) {
    openModal({
      eyebrow,
      title,
      extraWide,
      body: `
        <p class="confirm-copy">${message}</p>
        ${
          danger
            ? `<div class="danger-callout">${icon("alert")}<span>此操作会修改或删除本地内容，请确认目标无误。</span></div>`
            : ""
        }
        ${bodyExtra}
      `,
      footer: `
        <button class="button button-quiet" type="button" data-action="close-modal">取消</button>
        <button class="button ${danger ? "button-danger" : "button-primary"}" type="button" data-modal-action="confirm">
          ${escapeHtml(confirmLabel)}
        </button>
      `
    });
    state.modalType = "confirm";
    state.modalAction = onConfirm;
  }

  async function runModalConfirmation(button) {
    if (!state.modalAction) {
      closeModal();
      return;
    }
    const action = state.modalAction;
    await withModalButton(button, async () => {
      await action();
      closeModal();
    });
  }

  function openModal({ eyebrow, title, body, footer, wide = false, extraWide = false }) {
    state.previousFocus = document.activeElement;
    state.modalAction = null;
    elements.modalEyebrow.textContent = eyebrow || "";
    elements.modalTitle.textContent = title || "";
    elements.modalBody.innerHTML = body || "";
    elements.modalFooter.innerHTML = footer || "";
    elements.modalPanel.classList.toggle("modal-wide", wide);
    elements.modalPanel.classList.toggle("modal-extra-wide", extraWide);
    elements.modalBackdrop.hidden = false;
    document.body.classList.add("modal-open");
    window.requestAnimationFrame(() => {
      const focusable =
        elements.modalPanel.querySelector(
          "input:not([disabled]), textarea:not([disabled]), select:not([disabled])"
        ) ||
        elements.modalPanel.querySelector(
          "[data-modal-action]:not([disabled]), [data-action]:not([disabled])"
        ) ||
        elements.modalPanel.querySelector("button:not([disabled])");
      focusable?.focus();
    });
  }

  function closeModal() {
    if (state.modalType === "commit-file-diff" && state.commitFileModal?.dirty) {
      showToast(
        "有未保存的修改",
        "请先保存，或点「放弃修改」后再关闭。",
        "warning"
      );
      return;
    }
    // 让在途的提交文件请求失效，并释放编辑器状态。
    state.commitFileRequest += 1;
    state.commitFileModal = null;
    if (!elements.directoryPickerBackdrop.hidden) {
      closeDirectoryPicker();
    }
    elements.modalBackdrop.hidden = true;
    elements.modalBody.innerHTML = "";
    elements.modalFooter.innerHTML = "";
    // 让仍在读取的日志请求失效，避免它回填到之后打开的其他弹窗。
    logRequest += 1;
    state.modalAction = null;
    state.modalType = "";
    state.historyRefDraft = null;
    // 让仍在读取的差异请求失效，避免它回填到之后打开的其他弹窗。
    state.commitPatchRequest += 1;
    document.body.classList.remove("modal-open");
    if (state.previousFocus instanceof HTMLElement) {
      state.previousFocus.focus();
    }
  }

  async function withModalButton(button, callback) {
    if (!button || button.disabled) {
      return;
    }
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner" style="width:14px;height:14px"></span>处理中`;
    try {
      await callback();
    } catch (error) {
      if (!error?.alreadyReported) {
        showToast("操作失败", error.message, "error");
      }
    } finally {
      if (button.isConnected) {
        button.disabled = false;
        button.innerHTML = original;
      }
    }
  }

  function requestRemoveRepository(repoId) {
    const repository = state.repositories.find((item) => item.id === repoId);
    if (!repository) {
      return;
    }
    showConfirm({
      eyebrow: "维护工作区",
      title: "从当前工作区移出？",
      message: `只会从 GitDeck 工作区列表移除 <strong>${escapeHtml(repository.name)}</strong>，不会删除磁盘目录、仓库文件或 Git 历史。`,
      confirmLabel: "从工作区移出",
      danger: true,
      onConfirm: async () => {
        const result = await api("/api/repositories/remove", {
          method: "POST",
          body: {
            workspaceId: state.activeWorkspaceId,
            ids: [repoId]
          }
        });
        const removedIds = new Set(result.removedIds);
        const updated = (result.updated || []).find(
          (item) => item.id === repoId
        );
        if (updated) {
          repository.workspaceIds = updated.workspaceIds;
          repository.orders = updated.orders;
        }
        state.repositories = state.repositories.filter(
          (item) => !removedIds.has(item.id)
        );
        if (removedIds.has(repoId)) {
          state.summaries.delete(repoId);
          state.errors.delete(repoId);
          state.selectedIds.delete(repoId);
          state.drafts.delete(repoId);
        }
        if (removedIds.has(state.selectedId)) {
          state.selectedId = null;
          state.detail = null;
          const next = getActiveRepositories()[0];
          if (next) {
            await selectRepository(next.id);
          } else {
            render();
          }
        } else {
          render();
        }
        showToast(
          removedIds.has(repoId) ? "仓库已移除" : "已从当前工作区移出",
          removedIds.has(repoId)
            ? repository.name
            : `${repository.name} 仍保留在其他工作区`,
          "success"
        );
      }
    });
  }

  function upsertRepository(repository) {
    if (
      !Array.isArray(repository.workspaceIds) ||
      !repository.workspaceIds.length
    ) {
      repository.workspaceIds = [state.activeWorkspaceId];
    }
    repository.orders = repository.orders || {};
    for (const id of repository.workspaceIds) {
      const value = repository.orders[id];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        repository.orders[id] = Number.MAX_SAFE_INTEGER;
      }
    }
    const existingIndex = state.repositories.findIndex(
      (item) => item.id === repository.id
    );
    if (existingIndex >= 0) {
      state.repositories[existingIndex] = repository;
    } else {
      state.repositories.push(repository);
    }
    renderRepoList();
  }

  function showToast(title, message, type = "success") {
    const toast = document.createElement("div");
    // 多行错误详情（例如 index.lock 占用进程清单）要完整展示并留足阅读时间，
    // 不能被 toast 默认的 3 行截断和 5 秒自动消失吞掉。
    const detailed = typeof message === "string" && message.includes("\n");
    toast.className = `toast ${type}${detailed ? " has-detail" : ""}`;
    const iconName = type === "error" || type === "warning" ? "alert" : "check";
    toast.innerHTML = `
      ${icon(iconName)}
      <span class="toast-copy">
        <span class="toast-title">${escapeHtml(title)}</span>
        <span class="toast-message">${escapeHtml(message || "")}</span>
      </span>
      <button type="button" data-close-toast aria-label="关闭提示">${icon("x")}</button>
    `;
    elements.toastRegion.appendChild(toast);
    elements.screenReaderStatus.textContent = `${title}。${message || ""}`;
    window.setTimeout(() => toast.remove(), detailed ? 20000 : 5200);
  }

  function formatRelative(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (seconds < 45) {
      return "刚刚";
    }
    if (seconds < 3600) {
      return `${Math.round(seconds / 60)} 分钟前`;
    }
    if (seconds < 86400) {
      return `${Math.round(seconds / 3600)} 小时前`;
    }
    if (seconds < 86400 * 7) {
      return `${Math.round(seconds / 86400)} 天前`;
    }
    return new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit"
    }).format(date);
  }

  function formatDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function icon(name, className = "") {
    return `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
})();
