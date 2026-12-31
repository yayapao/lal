# Reference

[Back to README](../README.en.md) · [Development and contributing](CONTRIBUTING.en.md) · [简体中文](README.md)

## Project configuration

For example, an existing Vite project might use the folder `~/Projects/my-web`, command `npm run dev` and URL `http://localhost:5173`. If automatic detection is inconclusive, create `.lal.json` in the project root to declare its URL:

```json
{
  "url": "http://localhost:5173"
}
```

A monorepo can declare multiple processes under one project directory:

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

New projects read the declaration automatically. For existing projects, use **Project processes → Read from project** in the editor and save. Up to16 processes share the directory, Git context and root package tasks. IDs must be unique, at most64 characters, and contain letters, digits, underscores or hyphens. Saved LAL configuration takes precedence over later manifest edits.

Switch to Monorepo in the service module and choose a project to see its flat service list. Open the project actions (...) and select “配置默认启动” (Configure default startup), select multiple services and save. “启动默认” (Start defaults) launches that combination. Defaults can be changed while services are running and apply to the next default start. Each service has independent controls and a URL.

The main and batch start actions use saved defaults. Stopping a project stops all its managed processes; restart and cache cleanup preserve the running combination. `cleanPaths` removes only relative paths inside the project without a shell; `cleanTargets` limits cache cleanup restarts to listed processes, while an empty list keeps all active processes. Empty defaults disable Start defaults in the Monorepo view; configure a new selection or start services individually. Running processes are not duplicated, and a failure does not stop its siblings. The project handles dependencies and readiness order.

Selecting a service row or changing the log filter keeps both selections in sync. Choose all logs for the complete project. Resource usage sums all managed process groups. Run a shared build once through the root package task panel: selecting processes does not trigger repeated builds. Adapt cleanup commands to the project; production cleanup should retain built artifacts. Configuration version10 preserves existing single-process projects and games without automatically merging old project records. Exiting LAL stops owned processes; foreign listeners are not taken over automatically.

Games can also declare Release launch and build/export commands:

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

The Build button builds and exports without launching. With build-before-launch enabled, Release startup runs the build first and launches only after exit code 0. Failure or cancellation never launches the previous artifact. Debug runs source directly. Builds stream logs and can be cancelled; stop a running game before building separately. Project scripts decide whether unchanged artifacts can be reused.

With `buildMatrix`, Build opens independent system, distribution, language and advertising selectors. LAL appends each selected option's `args` as separate shell arguments to `command`, then appends `--output-root`. Preview does not execute anything; “构建并打包” runs the generated command. `outputRoot` supports `{system}`, `{distribution}`, `{language}` and `{advertising}`, replaced with selected IDs. The project's build script implements argument flags and distribution rules; LAL has no built-in Godot or TapTap command presets. TapTap distribution and advertising are independent. Optional `systems` restricts an option to listed system IDs; changing systems resets unsupported choices, and execution validates them again.

Edit a game to change the base command or output directory, or use “从项目读取” to refresh the four option lists from `.lal.json`. Each list supports 1–16 options with unique IDs (1–64 letters, digits, underscores or hyphens); generated commands may not exceed 2,000 bytes. Builds run one at a time, with the active combination and actual command in the card and logs. On upgrade, a valid project matrix replaces legacy profiles while startup settings remain intact; later project edits require an explicit reimport. Projects without a matrix retain legacy `buildProfiles` or the single default Build action.

When adding a project, LAL reads `.lal.json` into the form; saved LAL settings take precedence afterward. Edit the game to change commands or build-before-launch. Declaring a build command without `buildBeforeLaunch` defaults to enabled. Detection only parses data; commands run only after the user clicks Build or Start.

To open a local page on your phone, view and copy your LAN IPv4 address and gateway in LAL, or expand the network interface details.

## Local data and command execution

- Set `LAL_CONFIG_PATH` to an absolute path for an isolated development or test configuration. By default, projects and Workspaces are saved in `~/Library/Application Support/LAL/config.json`. LAL requires no account or cloud sync; projects you launch may make their own network requests.
- Startup commands run through zsh in the project folder and load `~/.zshrc`. Add projects you trust, and review startup and cache cleanup commands before running them.
- You configure cleanup commands. The default `rm -rf .next/cache` clears only the Next.js cache. Prefer `cleanPaths` when the development directory and lock files must remain; Monorepos can use `cleanTargets` to restart only affected processes.
- Logs receive best-effort masking of common credential fields, authorization headers, URL credentials and private keys before display or export. Custom application secrets may remain; review logs before sharing.
- Normal stop actions and shutdown cleanup target processes started by LAL in the current session. External port owners are shown for diagnosis and are not stopped automatically. When the project folder matches, you can confirm stopping the external process before starting the project through LAL.
- Git configuration edits affect only the current repository's local configuration, leaving global and system settings unchanged.

## Status and engines

The UI status “可访问” means the **TCP port at the configured address is reachable**. It does not confirm HTTP or application health. LAL distinguishes external processes from those it starts; stopping an external process requires explicit confirmation in the UI.

Native game launch state is tracked separately from Web preview readiness. Install Godot or Unity yourself; LAL does not bundle game engines. Games and services have separate views; starting all services does not launch games.

## Recording demos

The README currently uses static screenshots; this repository has no screen recordings yet. Record actual interactions and use short GIFs for core workflows, with an MP4 video when narration is useful.

### Open-source tools

| Tool | Best for | Formats and features | License |
| --- | --- | --- | --- |
| [Kap](https://getkap.co/) · [Source](https://github.com/wulkano/Kap) | Recording macOS desktop apps; recommended for LAL | GIF, MP4, WebM and APNG; trimming and click highlights | MIT |
| [gifcap](https://gifcap.dev/) · [Source](https://github.com/joaomoreno/gifcap) | Recording in a browser without installing software | GIF export, cropping and trimming; recordings are processed locally without uploading | GPL-3.0 |
| [OBS Studio](https://obsproject.com/) · [Source](https://github.com/obsproject/obs-studio) | Longer demos, narration and multiple scenes | Video recording for full walkthroughs; GIF needs separate conversion | GPL-2.0-or-later |

Install Kap with `brew install --cask kap`. Select the area containing the LAL window, record, trim the beginning and end, then export GIF and MP4 versions. Use gifcap when you only need a short GIF.

### What to record

| Demo | Suggested length | Sequence |
| --- | --- | --- |
| Service lifecycle | 15–25 seconds | Add a demo project → review command and URL → start → inspect status and logs → stop |
| Game entry points | 10–15 seconds | Switch to Games → start a demo project → show the preview or editor shortcut → stop |

Use separate demo projects and configuration. Keep only LAL and any necessary preview window in frame. Start GIF exports at 960–1280 pixels wide and 10–15 fps, keeping text readable. Aim for 5 MB or less; shorten the sequence or use video if it becomes too large.

### Adding media to the README

- Store GIFs in `assets/readme/` and replace the matching screenshot references in both READMEs after recording. Short GIFs play automatically and suit launch actions and changing logs.
- Prefer H.264 for MP4. For GitHub inline playback, upload the video through an Issue / PR editor, then put the returned attachment URL on its own line in the README. A direct link to a repository `.mp4` may not play inline. Uploads send the file to GitHub immediately; see [GitHub's attachment documentation](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files).
- Share the same media between the Chinese and English READMEs, with captions in each language.

## Existing assets

Screenshots show the actual frontend using demo projects and data. The UI and feature diagram are primarily in Chinese.

- [Monorepo workbench](../assets/readme/monorepo.png)
- [Default startup selection](../assets/readme/default-launch.png)
- [Service overview](../assets/readme/services.png)
- [Game library and build profiles](../assets/readme/games.png)
