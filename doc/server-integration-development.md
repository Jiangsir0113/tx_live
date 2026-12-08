# TX Live 与 Skybrush Server 集成开发指南

## 目标与开发基线

把 Skybrush Server 纳入 `tx_live/server/`，让团队在一个 Git 仓库维护表演地面站和后台服务。Windows x64 用户安装一个 TX Live 安装包，打开应用后即可使用内置 Server。在应用内通过「服务器管理」配置扩展、虚拟无人机和通信参数。

集成以 Live 2.16.1（`e310cd71`）、Server 2.65.0（`0f643977a95ad2393a28041d3fdb471957e8fee5`）和 Server 锁定的 WebUI 1.2.0 为基线。Server 已从相邻的 `tx-skybrush-server` 导入 `server/`。 [Live 版本](../package.json) · [Server 锁文件](../server/uv.lock#L2934) · [WebUI 官方发行包](https://pypi.fury.io/skybrush/-/ver_1K19V6/skybrush_ext_webui-1.2.0-py3-none-any.whl)

## 构建入口

在原生 Windows x64 上准备 Node.js、Git 和 `uv`。安装根目录锁定的 npm 依赖后，在仓库根运行 `npm run bundle:server:win` 生成 `dist-server/skybrushd/`，或运行 `npm run package:win` 从源码构建完整 NSIS 安装包。发行脚本固定 Python、PyInstaller 和 Electron Builder 的版本，并负责记录安装包的 SHA-256。开发本机 Server 时在 `server/` 使用 `uv`。 [发行脚本](../etc/scripts/release-windows.mjs) · [冻结配置](../etc/packaging/skybrushd.spec) · [Server 开发说明](../server/README.md)

## 2.16.2 维护操作

- 右上角插头的自动检测列表直接列出内置服务器，局域网扫描仍用于发现其他实例。切换内置仿真配置时，Live 会使用当前虚拟机队快照刷新遥测，并清理已从该仿真实例离开的旧机位。 [服务器发现](../src/components/ServerDetectionManager.jsx) · [仿真机队同步](../src/features/local-server/virtual-fleet.ts)
- 在「工具箱 → 离线地图」导入 XYZ 瓦片 ZIP，目录格式为 `z/x/y.png`、`.jpg` 或 `.webp`。点击「在地图显示」会切换底图并定位到瓦片范围，瓦片由当前设备存储。
- 在「工具箱 → 飞行观察报告」开始记录，可导出 Live 收到的起飞、降落、已着陆标记，以及告警和故障变化。CSV 和 JSON 使用 UTC 接收时间，导出后可作为现场记录。
- 在 Windows「工具箱 → USB 批量更新 APJ 固件」选择内置 `arducopter.apj` 或同格式文件。设备进入兼容的 USB 启动加载器模式后，勾选串口并校验整批设备。内置固件对应板型 `789`，升级前软件会核对板型、修订号和可写容量，写入后核对 CRC。 [USB 更新界面](../src/features/firmware-update/UsbFirmwareDialog.tsx) · [APJ 维护程序](../server/src/flockwave/server/tx_apj.py)
- Windows 一体版验证了自动检测发现内置服务器、仿真从 1 架改为 20 架后全部就绪、重启后恢复 20 架，以及内置 APJ 读取。USB 模拟验证覆盖了批量写入、板型不符和 CRC 失败。实机 USB 更新仍待验证，无线更新仍待接入设备端升级协议。
- 一体版提供本地离线瓦片、影像图层和飞行观察报告。协同返航、暂停与恢复、场地重编排和 MIDI 时码仍依赖对应的后端扩展或设备协议。 [服务器可选依赖](../server/pyproject.toml) · [接口能力判断](../src/features/servers/selectors.ts)
- 影像图层由 Live 本地加载。演出暂停、恢复、协同返航和场地适配根据实际连接的服务端能力启用。大型机队的实际同步吞吐仍需按现场链路和设备配置验收。 [图层选择器](../src/selectors/layers.ts) · [能力判断](../src/features/servers/selectors.ts)

## 流程与职责

```mermaid
flowchart LR
    Operator[操作员] --> Live[TX Live 表演工作台]
    Live -->|插头图标 → 服务器连接 → 服务器管理| Manager[独立管理窗口]
    Electron[Electron 主进程] -->|启动与托管| Server[skybrushd 子进程]
    Electron -->|创建和关闭| Manager
    Live <-->|Flockwave TCP 或 Socket.IO| Server
    Manager <-->|WebUI HTTP| Server
    Server <-->|启动读取和 WebUI 保存| Config[用户目录中的 JSONC 配置]
```

- **Electron 主进程**持有内置子进程和管理窗口的生命周期，记录当前实例、实际端口、启动结果和日志。Live 使用现有连接和消息中心处理遥测与表演操作。 [主进程入口](../src/desktop/launcher/index.mjs) · [本机 Server 托管](../src/desktop/launcher/local-server.mjs) · [连接管理](../src/components/ServerConnectionManager.jsx)
- **Server**继续负责扩展加载、设备链路、配置应用和落盘。管理窗口与表演工作台指向同一实例。扩展是否可用取决于安装的依赖、许可证和当前加载状态。 [官方扩展管理文档](https://docs.skybrush.io/public/skybrush-server-doc/latest/extensions/index.html)

## 实施顺序

### 1. 迁入 Server 源码

1. 以基线提交的 Git 跟踪文件为导入范围，把源码、`pyproject.toml`、`uv.lock`、配置样例、测试、部署脚本、隐藏配置和许可证放入 `server/`。保留文件模式，记录来源仓库和完整提交号。以 `tx_live` 作为工作树的 Git 根。
2. Live 在仓库根使用 npm，Server 在 `server/` 使用 `uv` 和自己的锁文件。将 `/server/` 加入根 `.prettierignore`，保留上游格式。需要合仓 CI 时，从根 `.github/workflows/` 配置 Server 的工作目录及依赖文件路径。 [Live 开发脚本](../package.json) · [格式忽略规则](../.prettierignore)
3. 核对导入的 381 个文件与来源提交一致，包含 `etc/scripts/docker.sh` 的可执行位。Server 源码导入单独提交，便于以后同步上游；提交遵循 `feat`、`fix`、`chore`、`doc` 等前缀，提交主题说明与正文使用中文。

### 2. 打通 Windows 一体安装与本机托管

1. 产出固定版本的 Server Windows x64 运行目录，包含 `skybrushd.exe`、Python 运行时、原生依赖、扩展注册元数据及 WebUI 静态资源。首包以社区版依赖为基线。发行顺序为生成 Server 运行目录、执行 Live 的 `bundle:electron`、生成 NSIS 安装包。用 Electron Builder 的 `extraResources` 收录 Server 目录，主进程从 `process.resourcesPath/server/skybrushd.exe` 启动。记录两个组件的版本和源码提交、构建工具版本及安装包校验值。 [Live 打包脚本](../package.json#L7) · [Windows NSIS 配置](../electron-builder.json)
2. 内置模式首次运行时，在 Electron `userData` 下建立可写的 `skybrush.jsonc`，使用绝对路径传给 `--config`，并通过 `--log-style json` 接收日志。已有用户配置随升级继续使用。仿真和实机分别使用独立配置，界面标明当前模式，内置客户端通信和管理接口使用回环地址。已有外部 Server 用户保留其连接选择。
3. 用 `--port` 指定 Server 基准端口时，默认 HTTP 与该端口相同，TCP 为基准端口加一。基准值 `5000` 对应管理页 HTTP `5000` 和桌面 TCP `5001`。当前启动器接收 Live 的 `port` 参数却未使用，需要让启动参数、预期地址和 Server 实际监听保持一致。为管理窗口使用 `SYS-PORTS` 上报的 HTTP 端口或显式配置的管理地址，沿用目标的 HTTP 或 HTTPS 设置。端口待确认时显示探测状态。 [启动参数](../src/desktop/launcher/local-server.mjs#L134) · [端口查询](../src/flockwave/queries.ts#L443) · [现有 HTTP 地址选择器](../src/features/servers/selectors.ts#L112)
4. 主进程按实例串行处理启动、重启与停止。先验证启动进程与监听端口的归属，再完成 Flockwave 就绪探测。独立探测 WebUI 的 HTTP 就绪，分别提示端口占用、启动失败或管理页不可用。关闭管理窗口、连接组件卸载和 TCP 重连由各自的生命周期处理，Server 进程继续由主进程托管。应用明确退出时执行有期限的清理，补上终止超时后的清理分支。演出已授权或正在进行时，把可能中断服务的操作留到演出结束后应用。 [连接组件卸载](../src/components/ServerConnectionManager.jsx#L146) · [本机终止流程](../src/desktop/launcher/local-server.mjs#L370)

### 3. 在 Live 内打开完整扩展管理页

1. 使用右上角带状态点的插头图标。进入「服务器连接」弹窗，在当前连接信息下方添加带文字的「服务器管理」按钮。按钮在断线时仍能打开本机状态和诊断。连接和断开按钮沿用现有流程。 [插头按钮](../src/components/header/ServerConnectionSettingsButton.tsx) · [服务器连接弹窗](../src/components/dialogs/ServerSettingsDialog.jsx)
2. 主进程打开一个独立的大窗口，重复点击时聚焦现有窗口。窗口标题和状态明确标出正在管理的实例。将该实例的 `/webui/extensions` 加载到独立会话的 `WebContentsView`，启用沙箱和上下文隔离，让 WebUI 保持浏览器权限。导航限定在已确认的管理地址。Server 断线或切换时，清除原实例的管理页面，等待新实例确认后再加载。 [Electron 独立视图](https://www.electronjs.org/docs/latest/api/web-contents-view) · [Electron 权限说明](https://www.electronjs.org/docs/latest/tutorial/security)
3. 从 Live preload 增加窄范围 IPC，由主进程根据当前实例解析地址并验证请求来源。显式跟踪 Live 主窗口，修正当前按窗口列表最后一项定位主窗口的逻辑。关闭管理窗口时释放其视图和事件处理，表演工作台保持原布局和连接。 [桌面 IPC](../src/desktop/launcher/ipc.mjs) · [桌面桥类型](../src/desktop/bridge.d.ts) · [主窗口定位](../src/desktop/launcher/main-window.mjs)
4. 首版管理地址使用 Server 本机回环接口。外部 Server 仍可用于表演连接，管理入口根据实际可达性显示状态。若部署需要开放远程管理，应为管理服务提供明确的授权和传输边界。WebUI 1.2.0 的 `public` 开关会放宽本机访问限制，部署配置默认保留本机访问。 [WebUI 发行包中的 `config.py`](https://pypi.fury.io/skybrush/-/ver_1K19V6/skybrush_ext_webui-1.2.0-py3-none-any.whl)

### 4. 用 WebUI 接口做原生中文配置

完整的 WebUI 扩展清单作为首版覆盖范围。Live 原生页先做虚拟无人机，再接入 RTK、MAVLink 和常用网络参数。复用现有 RJSF/MUI 表单与 i18n。扩展清单和字段定义读取 WebUI，复杂字段保留配置编辑和回读校验入口。完整扩展视图继续承载低频模块。 [参数表单示例](../src/features/mission/MissionParameterEditor.jsx) · [简体中文资源](../src/i18n/zh-Hans.json)

**虚拟无人机的首条流程**为选择仿真配置、启用 `virtual_uavs`、设置数量与编号、原点与朝向、队形与间距、应用配置、在 Live 地图看到遥测、保存并重开软件验证。Live 现有「放置虚拟无人机」可按节目机位写入运行配置，原生管理页需在这条操作之后回读扩展，显示服务器当前值。虚拟编队的 `explicit` 坐标模式需要保留往返能力，因为现有 Live 支持该模式，基础 schema 的布局枚举只列出常用形状。 [现有虚拟机位联动](../src/features/mission/actions/actions.js#L304)

## WebUI 1.2.0 接口约定

下表用默认 `webui.route` 路径 `/webui`。产品在启动配置中更改前缀时，管理窗口和接口请求使用同一个前缀。 [锁定版 WebUI 发行包中的 `extension.py` 和 `utils.py`](https://pypi.fury.io/skybrush/-/ver_1K19V6/skybrush_ext_webui-1.2.0-py3-none-any.whl)

| 功能             | HTTP 接口                                            | 界面处理                                                                             |
| ---------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 管理状态         | `GET /webui/api/state`                               | 读取 `canSaveConfig` 和 `restartRequested`，决定可执行的操作。                       |
| 扩展清单         | `GET /webui/api/extensions`                          | 读取 `extensions`，展示已加载及未加载模块、版本和状态。                              |
| 扩展详情         | `GET /webui/api/extensions/<name>`                   | 读取 `config`、`schema` 及依赖关系，以 `loaded` 显示启用状态。                       |
| 启用、停用和重载 | `POST /webui/extensions/<name>/{load,unload,reload}` | 加载或重载时可传 `application/json` 请求体 `{"config": {...}}`。其余操作可用空对象。 |
| 保存启动配置     | `POST /webui/config/save`                            | 只有 `canSaveConfig` 为真时提供原位保存。成功后提示写入当前实例的配置文件。          |
| 查看或导出配置   | `GET /webui/config/{full,compact}`                   | 返回 JSON。追加 `.json` 或 `.toml` 下载对应格式的配置。                              |

- **应用与保存。** 加载或重载使扩展采用运行时配置。「保存」用当前精简 JSON 覆盖 Server 最后载入的 JSON 或 JSONC 文件，原文件的注释和排版会被覆盖。使用 TOML 或当前配置不可保存时，提供导出。分别处理 HTTP 错误、非 JSON 响应和 JSON 业务结果。POST 以 `result === true` 判定成功，保存失败时显示错误。加载或重载在执行前会先写入配置快照，操作失败后也要重新查询配置和状态。 [官方保存与导出说明](https://docs.skybrush.io/public/skybrush-server-doc/latest/extensions/index.html)
- **状态同步。** 应用后回读扩展状态和详情，更新 Live 的 Server 能力。通过现有事件注册机制接入 `ext_manager:status` 与 `ext_manager:config`。缺少事件支持时，在窗口关闭和重新聚焦时主动回读。丢弃切换实例之前发出的请求结果，直接回读新状态以绕开扩展列表的五秒缓存。 [Live 事件注册](../src/model/events.ts#L32) · [Server 事件订阅](../src/features/servers/subscriptions.ts) · [Live 扩展查询](../src/flockwave/queries.ts#L535) · [官方事件说明](https://docs.skybrush.io/public/skybrush-protocol-spec/latest/messages/evt.html)

## 交付验收

| 验收项       | 可观察结果                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 源码与产物   | 克隆 `tx_live` 能取得两端源码。交付件是一个 Windows x64 安装包，内含对应版本的 Server 运行目录及 WebUI。                                                                   |
| 新机启动     | 在未安装 Python 或 Skybrush Server 的 Windows 电脑上离线安装并启动 TX Live，覆盖含空格或中文的安装和用户路径。软件自动启动内置 Server 并连接，能区分 TCP 与 WebUI 的状态。 |
| 管理入口     | 点击插头进入连接弹窗，再用「服务器管理」打开独立窗口。窗口显示当前实例的完整扩展列表。关闭管理窗口后可继续使用原表演工作台。                                               |
| 扩展与持久化 | 在仿真模式配置并启用虚拟无人机，Live 收到遥测。停用后状态刷新。重新启用并保存，退出后再次打开应用，之前保存的数量、布局和开关仍生效。导出的文件可用于恢复配置。            |
| 异常与共存   | 核对端口被占用、进程启动失败、WebUI 不可达、配置不可保存、外部 Server 切换、重复打开管理窗口和升级。界面给出对应状态，进程清理只作用于 Live 托管的实例。                   |
| 现场流程     | 用仿真配置完成演出工作流验证。实机验收使用独立的公司设备配置，核对飞控与 RTK 兼容性、现有外部连接和场上管理操作的限制。                                                    |
