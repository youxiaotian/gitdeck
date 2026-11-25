"use strict";

const assert = require("node:assert/strict");
const childProcess = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const SHELL_PATH = require.resolve("../src/shell");

test(
  "openVSCode 用 Code.exe 直接打开当前仓库目录",
  { skip: process.platform !== "win32" ? "仅 Windows 支持 VS Code 启动" : false },
  async () => {
    const fakeLocalAppData = path.join(
      ROOT,
      ".workbuddy",
      "scratch",
      "vscode-open-probe"
    );
    const fakeCodeExe = path.join(
      fakeLocalAppData,
      "Programs",
      "Microsoft VS Code",
      "Code.exe"
    );
    const repositoryPath = path.join(
      ROOT,
      ".workbuddy",
      "scratch",
      "repo with spaces & co"
    );
    const spawnCalls = [];
    const originalSpawn = childProcess.spawn;
    const originalStat = fs.stat;
    const originalLocalAppData = process.env.LOCALAPPDATA;

    childProcess.spawn = (command, args, options) => {
      spawnCalls.push({ command, args, options });
      return { unref() {} };
    };
    fs.stat = async (target) =>
      target === fakeCodeExe
        ? { isFile: () => true }
        : originalStat(target);
    process.env.LOCALAPPDATA = fakeLocalAppData;
    delete require.cache[SHELL_PATH];

    try {
      const { openVSCode } = require(SHELL_PATH);
      await openVSCode(repositoryPath);

      assert.equal(spawnCalls.length, 1, "应只启动一次 VS Code");
      assert.equal(
        spawnCalls[0].command,
        fakeCodeExe,
        "应使用常见安装位置里的 Code.exe"
      );
      assert.deepEqual(
        spawnCalls[0].args,
        [repositoryPath],
        "仓库目录必须作为独立参数传入，不能拼成 shell 命令字符串"
      );
      assert.equal(spawnCalls[0].options.detached, true);
      assert.equal(spawnCalls[0].options.shell, undefined);
    } finally {
      childProcess.spawn = originalSpawn;
      fs.stat = originalStat;
      if (originalLocalAppData === undefined) {
        delete process.env.LOCALAPPDATA;
      } else {
        process.env.LOCALAPPDATA = originalLocalAppData;
      }
      delete require.cache[SHELL_PATH];
    }
  }
);
