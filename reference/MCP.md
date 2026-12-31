# 通过 MCP 配置 LAL

LAL 的 macOS 应用内置 stdio MCP 服务。Codex 接入时，运行一次下面的命令，然后开启新会话。

```bash
codex mcp add lal -- "$HOME/Applications/LAL.app/Contents/MacOS/LAL" mcp
codex mcp get lal
```

其他支持 stdio 的客户端可以使用同一个可执行文件和 `mcp` 参数。客户端配置中的命令路径使用绝对路径。如果使用了 `scripts/build-macos.sh --no-install`，可以将命令路径指向仓库下的 `build/bin/LAL.app/Contents/MacOS/LAL`。

接入后，可以直接说「把 `~/Projects/my-web` 加到 LAL 的前端 Workspace，再告诉我识别到的启动命令和端口」，或「把 LAL 里这个 Monorepo 的默认进程设为 Web 和 API」。

## 工具

- `lal_list_projects` 列出保存的配置、项目 ID 和 Workspace。
- `lal_detect_project` 读取目录元数据，预览识别结果。
- `lal_create_project` 从目录识别并添加服务、Monorepo 或游戏，`settings` 可以覆盖识别值。原生 Godot 和 Unity 项目默认进入游戏模块，Phaser 等 Web 游戏可传 `module: "game"`。
- `lal_update_project` 只修改提供的字段，支持名称、目录、命令、访问地址、启动进程、缓存路径和游戏打包配置。`cleanPaths` 使用项目目录内的相对路径，由 LAL 直接删除；`cleanTargets` 限制 Monorepo 清理时需要停止并重启的进程。数组字段整体替换，传空数组可清空；传 `clearBuildMatrix: true` 可清除组合构建配置。
- `lal_delete_project` 移除已停止项目的 LAL 登记，项目文件保留在磁盘上。
- `lal_move_project` 修改单个项目的 Workspace，传空名称可取消分组。项目运行中也可修改。
- `lal_save_workspace_layout` 一次保存 Workspace 列表与全部项目的分组，`assignments` 需要包含所有项目 ID。
- `lal_set_default_launch_targets` 保存 Monorepo 下次默认启动的进程 ID，传空数组可清空。项目运行中也可修改。
- `lal_preview_game_build` 根据系统、发布平台、语言和广告选项预览组合构建命令与产物目录。

MCP 与桌面端使用同一份 LAL 项目配置。新版桌面端打开时，MCP 写入会立即反映到界面；完全退出桌面端后，MCP 仍可读写配置。升级前如有旧版桌面端在运行，请先退出旧版再让 MCP 写入同一份配置。

默认配置位于 `~/Library/Application Support/LAL/config.json`。可以给 MCP 和桌面端设置相同的绝对 `LAL_CONFIG_PATH`，使用独立配置。上述工具保存配置或预览命令，启动与构建命令由 LAL 的运行入口执行。
