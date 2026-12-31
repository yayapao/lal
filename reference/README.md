# Reference

[返回 README](../README.md) · [开发与贡献](CONTRIBUTING.md) · [English](README.en.md)

## 项目配置

例如，已有 Vite 项目可配置为目录 `~/Projects/my-web`、命令 `npm run dev`、地址 `http://localhost:5173`。自动识别不明确时，可在项目根目录创建 `.lal.json` 指定访问地址：

```json
{
  "url": "http://localhost:5173"
}
```

Monorepo 可在同一项目内声明多个进程，共用项目目录、Git 信息和 `package.json` 任务：

```json
{
  "url": "http://localhost:3000",
  "cleanPaths": ["apps/web/.next/cache"],
  "cleanTargets": ["web"],
  "launchTargets": [
    {"id": "web", "name": "Web", "command": "npm run dev:web", "url": "http://localhost:3000", "default": true},
    {"id": "api", "name": "API", "command": "npm run dev:api", "url": "http://localhost:3001", "default": true}
  ]
}
```

添加项目时自动读取；已有项目在编辑配置中的“项目进程 → 从项目读取”导入并保存。每个项目最多16个进程，ID 唯一，由字母、数字、下划线或连字符组成，最多64位；命令在项目根目录执行。进程选择保存后以 LAL 配置为准，不会随声明文件变化自动覆盖。

在服务模块切换到 Monorepo 视图，选择项目后直接查看平铺的服务列表。通过“项目操作（…）→ 配置默认启动”勾选多个服务并保存，“启动默认”启动保存的组合；运行中也可调整默认组合，下次默认启动时生效。每个服务可独立启停与打开访问地址。

项目的主启动按钮与批量启动使用默认组合，停止项目会停止其全部受管进程；重启和清缓存保留实际运行组合。配置 `cleanPaths` 后，LAL 直接删除项目目录内的相对路径；配置 `cleanTargets` 后，清缓存只停止并重启列出的进程，留空则沿用全部活动进程。默认组合可为空，此时 Monorepo 的“启动默认”禁用，可重新配置或逐个启动服务。已运行进程不重复启动，单个失败不停止其他进程；进程之间的依赖与就绪顺序由项目自行处理。

各进程保留状态、端口检查与日志；项目资源合计所有受管进程组。点击服务行与切换日志进程会同步选中状态，也可查看“全部日志”。一次性的统一构建通过根项目脚本执行，选进程启动不会自动重复构建。缓存清理脚本需适配实际目录，生产包应只清缓存，保留构建产物。退出 LAL 时清理所有受管进程，外部端口占用不自动接管。配置版本10兼容旧单进程项目，不会自动合并此前添加的独立项目。

游戏还可以声明正式启动和构建导出命令：

```json
{
  "url": "http://localhost:18040/index.html",
  "releaseCommand": "'dist/macos/Game.app/Contents/MacOS/Game'",
  "buildCommand": "python3 -u tools/build_release.py",
  "buildBeforeLaunch": true,
  "buildMatrix": {
    "command": "python3 -u tools/build.py --archive",
    "outputRoot": "dist/packages/{distribution}/{advertising}",
    "systems": [
      {"id": "macos", "name": "macOS", "args": ["--platform", "macos"]},
      {"id": "web", "name": "Web", "args": ["--platform", "web"]}
    ],
    "distributions": [
      {"id": "standalone", "name": "通用", "args": ["--distribution", "standalone"]},
      {"id": "taptap", "name": "TapTap", "args": ["--distribution", "taptap"]}
    ],
    "languages": [
      {"id": "zh", "name": "中文", "args": ["--lang", "zh"]},
      {"id": "en", "name": "English", "args": ["--lang", "en"]}
    ],
    "advertising": [
      {"id": "none", "name": "无广告", "args": ["--ads-provider", "none"]},
      {"id": "taptap", "name": "TapTap 广告", "args": ["--ads-provider", "taptap"], "systems": ["web"]}
    ]
  }
}
```

“构建”按钮只执行构建并导出；勾选“正式启动前构建并导出”后，正式启动先执行构建，退出码为 0 才启动正式包。构建失败或取消时不启动旧包，Debug 直接运行源码。构建期间显示实时日志，可取消；需先停止游戏才能单独构建。构建是否复用未变化的产物由项目脚本决定。

配置 `buildMatrix` 后，“构建”打开四个独立选择：系统、发布平台、语言、广告。LAL 按选择顺序将每项 `args` 作为独立 shell 参数追加到基础 `command`，再追加 `--output-root`；生成命令只预览，不执行，确认“构建并打包”后才运行。`outputRoot` 可用 `{system}`、`{distribution}`、`{language}`、`{advertising}`，分别替换为所选 ID。参数标志与发布平台规则由项目自己的构建脚本实现，LAL 不内置 Godot 或 TapTap 命令。TapTap 发布与 TapTap 广告可以独立选择。选项的 `systems` 可限制适用系统，切换系统会重选不适用项，执行时再次校验。

编辑游戏可修改基础命令和产物目录，通过“从项目读取”更新 `.lal.json` 的四组选项。每组支持 1–16 项，ID 唯一且为 1–64 位字母、数字、下划线或连字符；组合命令最多 2000 字节。同一游戏串行执行，卡片与日志显示当前组合及实际命令。升级时会从项目导入有效的组合配置，替换旧打包方案，保留正式启动配置；后续修改需手动重新读取。未配置组合构建的项目仍可使用 `buildProfiles` 名称／完整命令列表，或单条默认构建命令。

首次添加项目时读取 `.lal.json` 并填入配置，确认保存后以 LAL 中的配置为准；编辑游戏可修改命令与启动前构建开关。声明构建命令而省略 `buildBeforeLaunch` 时默认开启。项目检测仅解析数据，不执行命令；命令只在用户点击构建或启动后执行。

要在手机上打开本地页面，可在 LAL 中查看和复制局域网 IPv4、网关，并展开网络接口详情。

## 本地数据与执行边界

- 可用绝对路径 `LAL_CONFIG_PATH` 指定独立配置，用于开发或测试；默认项目列表与 Workspace 保存到 `~/Library/Application Support/LAL/config.json`。LAL 不要求账号或云同步；启动你自己的项目仍可能产生该项目的网络请求。
- 启动命令在项目目录中通过 zsh 执行，并加载 `~/.zshrc`。只添加你信任的项目，运行前检查启动命令与缓存清理命令。
- 清理命令由你配置；默认值 `rm -rf .next/cache` 只清理 Next.js 缓存。需要保留开发目录和锁文件时，优先配置 `cleanPaths`；Monorepo 可用 `cleanTargets` 只停止并重启受影响的进程。
- 日志在进入界面与导出前，会对常见凭据字段、授权头、URL 账号密码和私钥做尽力脱敏；无法保证识别所有业务自定义秘密，分享前仍需检查。
- 常规停止与退出清理针对本次由 LAL 启动的进程。外部端口占用会先展示诊断，不会自动停止；目录匹配时可确认停止后交由 LAL 启动。
- Git 配置编辑只写当前仓库的 local 配置；不修改 global / system 配置。

## 状态与引擎

状态中的“可访问”表示配置地址对应的 **TCP 端口可连接**，不代表 HTTP 接口或业务健康检查已通过。外部进程与 LAL 启动的进程会区分展示；停止外部进程需要在界面中明确确认。

原生游戏的启动状态与 Web 预览服务独立判断。Godot 或 Unity 需要自行安装；LAL 不包含游戏引擎。游戏与服务分别展示，“全部启动服务”不会启动游戏。

## 操作演示制作

当前 README 使用静态截图，仓库尚未包含操作录屏。建议录制真实操作，用短 GIF 展示核心流程，需要讲解时补充 MP4 视频。

### 开源工具

| 工具 | 适用场景 | 格式与特点 | 许可证 |
| --- | --- | --- | --- |
| [Kap](https://getkap.co/) · [源码](https://github.com/wulkano/Kap) | macOS 桌面应用录屏，LAL 首选 | 支持 GIF、MP4、WebM、APNG，裁剪时长与点击高亮 | MIT |
| [gifcap](https://gifcap.dev/) · [源码](https://github.com/joaomoreno/gifcap) | 不想安装软件，直接在浏览器录屏 | 导出 GIF，支持裁剪与截取时段；在本地浏览器处理，不上传录制内容 | GPL-3.0 |
| [OBS Studio](https://obsproject.com/) · [源码](https://github.com/obsproject/obs-studio) | 较长演示、旁白或多场景录制 | 视频录制，适合制作完整演示；GIF 需另行转换 | GPL-2.0-or-later |

Kap 可通过 `brew install --cask kap` 安装。打开后选择 LAL 窗口区域，录制并裁剪首尾，再分别导出 GIF 与 MP4。gifcap 适合只需要短 GIF 的场景。

### 录制内容

| 演示 | 建议时长 | 操作顺序 |
| --- | --- | --- |
| 服务启停 | 15–25 秒 | 添加演示项目 → 确认命令与地址 → 启动 → 查看运行状态与日志 → 停止 |
| 游戏入口 | 10–15 秒 | 切换“游戏” → 启动演示项目 → 展示预览或编辑器入口 → 停止 |

使用独立演示项目与配置录制，画面只保留 LAL 和必要的预览窗口。导出 GIF 时可从宽 960–1280 像素、10–15 fps 开始，优先保留可读文字；目标体积不超过 5 MB，过大则缩短流程或改用视频。

### 接入 README

- GIF 放在 `assets/readme/`，录制完成后替换中英文 README 对应的截图引用。短 GIF 可自动播放，适合展示启停与日志变化。
- MP4 建议使用 H.264 编码。需要 GitHub 内嵌播放时，在 Issue / PR 的编辑框上传视频，取得附件 URL，再将该 URL 单独一行放入 README；直接链接仓库中的 `.mp4` 不保证内嵌播放。上传文件会立即传到 GitHub，操作说明见 [GitHub 附件文档](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files)。
- 中英文 README 使用同一份媒体素材，分别维护说明文字。

## 现有素材

界面截图来自实际前端，使用演示项目与演示数据；界面和功能示意图主要为中文。

- [Monorepo 工作台](../assets/readme/monorepo.png)
- [默认启动多选配置](../assets/readme/default-launch.png)
- [服务总览](../assets/readme/services.png)
- [游戏库与打包方案](../assets/readme/games.png)
