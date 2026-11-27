# 拾时笺

拾时笺是一款本地优先的 Windows 桌面日程便签。多个液态玻璃纸笺可独立摆放在桌面，支持今日或固定日期视图、便签内直接编辑、工作日/自定义星期重复、到点提醒、开机自启动、图形化备份，以及带 Wallpaper Engine 本地工坊扫描的图片/视频壁纸库。

## 技术栈

- Electron：桌面窗口、托盘、提醒调度、开机自启动和本地文件
- React + TypeScript + Vite：界面与开发构建
- JSON：本地数据持久化，原子写入并保留一份备份
- Koffi + Win32 `SetWindowPos`：将便签沉到普通窗口下方的桌面层
- electron-builder：Windows x64 NSIS 安装包与单文件便携版

## 功能清单

- 今日日程新增、单击编辑、失焦自动保存、完成和删除
- **全部日程总览**：独立窗口按日期分组查看所有日程，支持全部/今天/未来 7 天/重复/已完成筛选与全文搜索
- 总览内可直接新增、编辑、完成、删除日程，重复日程按当前 occurrence 勾选
- **一句话新增**：输入“明天下午3点开会，提前10分钟提醒”即可识别日期、时间、重复、提醒和备注
- 一句话新增支持中文数字与财务大写数字，例如“十一月二十五号”“贰零贰陆年拾贰月”
- 日期、开始/结束时间、标题、备注、提醒提前量
- 不重复、每天、工作日、自定义星期和重复截止日期
- 每日/重复日程的完成状态按 occurrence 日期独立记录
- 最多 12 个独立便签，每个便签可改名、隐藏、删除并显示“今日”或固定某一天
- 多便签共享同一份日程数据，各自记忆窗口位置与尺寸
- 无边框透明便签、拖动、八方向缩放和位置尺寸记忆
- **桌面层显示（默认）**：便签位于普通程序下方，打开任意软件覆盖便签区域时不会被便签遮挡
- 可选普通窗口层级与窗口置顶模式
- 系统托盘新建便签、逐个显示/隐藏、显示全部、设置和退出
- 自绘提醒弹窗、提示音、知道了、5/10/15/30 分钟稍后提醒
- **开机后立即提醒**：启动时优先弹出今天最近一条即将开始、未完成的日程
- 同一日程 occurrence 只提醒一次，提醒状态和稍后提醒持久化；开机提醒每日仅弹一次
- 当前用户开机自启动开关
- 便签与设置界面独立背景，支持 PNG/JPG/WebP/GIF/MP4/WebM
- 本地壁纸库：多文件导入、视频悬停预览、一键应用到便签或软件界面
- 自动发现 Steam 中的 Wallpaper Engine 工坊目录，读取本地项目并收录普通视频壁纸
- **液态玻璃界面**：半透明材质、背景模糊、折射光斑、边缘高光与玻璃颗粒
- 便签与设置界面拥有各自独立的玻璃配置，可分别选择材质、颜色和光感
- 液态玻璃、柔雾玻璃、细腻纸质三种材质预设
- 玻璃浓度、背景模糊、折射强度、边缘高光、玻璃染色和圆角均可独立调节
- 设置页操作按钮与便签标题栏图标使用统一的玻璃胶囊/玻璃圆角样式
- 日程密度支持舒适/紧凑，设置页支持双栏/单栏布局
- 背景不透明度、模糊、填充方式、字体大小和主题色
- 设置页图形化 JSON 备份导出，支持合并导入和覆盖导入
- 主进程及渲染进程异常日志

## 环境要求

- Windows 10/11 x64
- Node.js 22 LTS（建议 22.12 或更高）
- npm 10 或更高
- 首次安装依赖和打包需要网络连接

## 安装依赖

在项目目录执行：

```bash
npm install
```

如果 Electron 官方二进制下载受限，可在当前终端使用镜像后重新安装。PowerShell：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install
```

## 开发运行

```bash
npm run dev
```

该命令生成应用图标、编译主进程并启动 Vite 和 Electron。修改 `src` 下界面代码支持热更新；修改 `electron` 或 `shared` 后，请停止并重新执行 `npm run dev`。

## 检查与测试

```bash
npm run typecheck
npm test
npm run build
```

- `typecheck`：TypeScript 静态检查
- `test`：总览分组与筛选、中文/大写数字一句话解析、开机提醒选择、提醒去重、重复规则、多便签、双面液态玻璃、旧数据迁移、备份导入及 Wallpaper Engine 工坊扫描测试
- `build`：生成 `dist` 与 `dist-electron`，验证生产构建

## 打包 Windows 安装程序

```bash
npm run dist
```

安装包输出到：

```text
release/ShiShiJian-Setup-1.7.0.exe
```

仅验证免安装目录构建：

```bash
npm run dist:dir
```

输出在 `release/win-unpacked`。

生成单文件便携版 exe（无需安装，双击运行）：

```bash
npm run dist:portable
```

输出为 `release-portable/ShiShiJian-Portable-1.7.0.exe`。便携版首次启动会解包到临时目录，启动略慢；日程和设置仍保存在 `%APPDATA%\拾时笺\`，不会跟随 exe 文件。

首版安装包未配置商业代码签名证书，Windows SmartScreen 可能显示未知发布者提示；正式发布时建议配置代码签名。

若打包机下载 electron-builder 二进制失败，可在 PowerShell 中设置：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
npm run dist
```

## 数据与日志

默认保存在当前用户目录：

```text
%APPDATA%\拾时笺\
├─ data.json              # 日程、多便签布局、壁纸库元数据、设置、提醒记录
├─ data.json.backup       # 上一次成功保存的数据
├─ backgrounds\           # 旧版直接导入的背景文件
├─ wallpapers\            # 壁纸库复制保存的图片/视频
├─ wallpaper-cache\       # 工坊预览图缓存
└─ logs\main.log          # 运行异常日志
```

`window-state.json` 仅作为 v1.0 旧版窗口位置的迁移来源，v1.1 起位置尺寸保存在 `data.json` 的便签配置中。保存采用“临时文件写入后替换”的方式，避免写入中断直接破坏主数据文件。

设置页“备份与数据”可图形化导出 JSON，包含日程、便签布局和常规设置。备份不包含背景图片/视频本体，导入时保留本机现有壁纸库和背景，避免跨电脑路径失效。合并导入保留当前设置并合并数据，覆盖导入会替换日程、便签和常规设置。

## Wallpaper Engine 兼容说明

拾时笺的壁纸库参考了 AnimeLogon 的本地导入体验，但采用独立实现，不复制其代码，也不破解 Wallpaper Engine 的专有资源。

### 支持的合规导入方式

1. **本地壁纸文件**：在“设置 → 壁纸库”点击“导入壁纸文件”，可多选 PNG/JPG/WebP/GIF/MP4/WebM，复制到拾时笺自己的壁纸目录。
2. **本地工坊视频项目**：点击“扫描 Wallpaper Engine”。应用会从注册表与常见 Steam 路径发现 `steamapps/workshop/content/431960`，读取每个项目公开的 `project.json`、`preview` 和普通 `video` 文件。
3. 若自动发现失败，可点击“手动选择工坊目录”，选择 Steam 的 `431960` 目录、Steam 库目录或单个壁纸项目目录。
4. 对可导入视频点击“收录到壁纸库”，应用会复制该 MP4/WebM，之后可一键应用到便签或软件界面。

### 不支持的格式

- `.pkg`、`scene.json` 等 Wallpaper Engine 专有场景资源不会被解包、解密或渲染。
- 互动场景、网页壁纸、粒子效果及依赖 Wallpaper Engine 运行时的项目不能直接等价导入。
- 这类项目会显示“需导出”，并保留工坊预览图。请在 Wallpaper Engine 中合法导出视频或截图，再通过“导入壁纸文件”加入。

本功能只读取当前用户已经下载、且以普通媒体文件存在的本地内容，不调用 Wallpaper Engine 私有 API，不修改 Steam 文件，也不绕过任何授权或 DRM。视频壁纸静音循环播放，资源占用取决于分辨率和码率。

## 项目结构

```text
electron/
  main.ts             多窗口、托盘、IPC、壁纸导入、备份导入导出
  wallpaper-scanner.ts Steam 工坊发现与普通视频项目扫描
  desktop-layer.ts    Win32 桌面层 Z 序控制
  preload.ts          安全的渲染进程桥接 API
  store.ts            JSON 校验、迁移、持久化与备份
  scheduler.ts        纯函数提醒调度
  logger.ts           本地日志
shared/               共享类型、日期/重复规则与本地一句话意图解析
src/
  components/         背景、壁纸库、玻璃控件、开关、一句话日程编辑器、多便签管理
  lib/appearance.ts   液态玻璃 CSS 变量与材质计算
  lib/overview.ts     全部日程筛选、统计与日期分组
  pages/              便签、设置、全部日程、提醒窗口
  styles.css          应用视觉样式与液态玻璃材质
scripts/              图标与便携版构建脚本
tests/                一句话解析、重复规则、多便签、双面玻璃、迁移、壁纸扫描与持久化测试
```

## 桌面层说明

Electron 原生只提供“始终置顶”，没有 Windows “始终置底” API。v1.1 在 Windows 上通过 Koffi 调用 `user32.dll` 的 `SetWindowPos(HWND_BOTTOM)`，把便签沉到普通顶层窗口下方；便签仍可点击、拖动和编辑。

- 打开任意普通软件覆盖便签区域时，软件会显示在便签上方，不被便签遮挡。
- 点击桌面并显示便签后，可直接编辑；编辑完点击其他软件，便签会重新沉到底层。
- 若本地原生模块加载失败，应用自动降级为“普通非置顶窗口”，仍不会主动遮挡其他程序，并在 `logs/main.log` 记录原因。
- 任务栏、开始菜单等系统界面层级由 Windows 管理，本功能不修改系统文件或注入其他进程。

## 当前版本边界

支持单机、最多 12 个便签，所有便签共享日程数据；暂不提供按便签隔离的独立清单、云同步和背景媒体随备份迁移。壁纸库最多 100 项，支持普通图片和视频，不支持 Wallpaper Engine 专有场景运行时。液态玻璃完全由 CSS/SVG 在本地渲染，不依赖系统 Mica/Acrylic，也不会上传外观设置。一句话新增由本地规则解析，不调用网络或云端大模型；识别结果会先填入表单，保存前仍可修改，支持中文数字、财务大写数字及中阿混写日期。全部日程总览统计的是日程定义，不把未来每一次重复展开成多行；重复日程会显示起始日期、重复规则和当前日期完成状态。开机立即提醒需要拾时笺随 Windows 启动才会真正发生在开机时；若只启用了“开机后立即提醒”而未开启“开机自启动”，则会在下次手动打开拾时笺时弹出。该提醒每天每条 occurrence 只弹一次，不会吞掉原定提醒。应用退出后无法弹出提醒，需保持托盘运行。
