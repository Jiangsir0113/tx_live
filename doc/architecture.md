# 整体架构

天璇航宇编队表演地面站是基于 Skybrush Live 的 Web 与 Electron 客户端。客户端负责操作界面、节目文件导入、场地准备、任务发起和实时监看。Skybrush Server 负责设备通信、服务端能力和执行状态，设备完成相应的机载动作。 [项目说明](../README.md) · [连接管理器](../src/components/ServerConnectionManager.jsx)

## 分层与运行边界

```mermaid
flowchart LR
    App[React 工作台] --> State[Redux 应用状态]
    State --> Effects[Thunk 和 Saga]
    Effects --> Hub[Flockwave 消息中心]
    Effects --> Worker[节目解析和计算 Worker]
    Hub <-->|Socket.IO WebSocket| Server[Skybrush Server]
    Hub <-->|桌面 TCP| Server
    Server <--> Devices[无人机、定位设备和外设]
    App -->|window.bridge| Native[Electron 预加载与主进程]
    Native -->|发现或启动| Server
    State --> Persist[浏览器或桌面本地存储]
```

| 层         | 职责和关键入口                                                                                                                                                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 展示       | React 和 Material UI 负责视图、表单和提示。工作台用 `react-flexible-workbench` 和 GoldenLayout 管理面板。OpenLayers 渲染二维地图，A-Frame 渲染三维场景。 [工作台](../src/workbench.tsx) · [主题](../src/theme.ts) · [地图](../src/views/map/MapView.jsx) · [三维](../src/views/three-d/ThreeDView.tsx) |
| 应用状态   | 领域 slice 保存配置和运行状态，selector 组合状态，thunk 和 Saga 承担 I/O 及长时间流程。共享状态由根 reducer 汇总。 [Store](../src/store/index.js) · [根 reducer](../src/store/reducers.ts) · [根 Saga](../src/sagas/index.js)                                                                          |
| 设备与协议 | `Flock` 管理无人机模型和事件，`MessageHub` 统一消息封装、请求关联、异步回执及主动通知。业务查询和操作使用同一个消息中心。 [机群模型](../src/model/flock.ts) · [协议](../src/flockwave/messages.ts) · [查询](../src/flockwave/queries.ts) · [操作](../src/flockwave/operations.ts)                      |
| 平台适配   | 网页使用浏览器存储、文件交互及 WebSocket。Electron 加入原生窗口、TCP、SSDP、磁盘文件监听、系统休眠控制和本机 Server 进程管理。 [桥接类型](../src/desktop/bridge.d.ts) · [预加载](../src/desktop/preload/index.mjs) · [本机 Server](../src/desktop/launcher/local-server.mjs)                           |

## 启动与工作台

1. Web 入口初始化 i18next 并渲染启动页，主应用通过动态导入加载。Electron 主进程创建窗口和 IPC，再加载同一个 React 入口。开发桌面版从 HTTPS 开发服务加载渲染器，生产版从安装包加载本地 HTML 和预加载模块。 [入口](../src/index.jsx) · [启动页](../src/splash.jsx) · [桌面入口](../src/desktop/launcher/index.mjs) · [Electron 开发配置](../webpack/electron.config.js)
2. `PersistGate` 等待本地状态恢复，并将布局交回工作台。恢复完成后注册上传作业类型并启动根 Saga。连接、RTK、语言、缩放、任务进度和节目文件变化等监听器挂在应用壳上，独立于个别面板是否打开。 [应用根组件](../src/app.jsx) · [作业注册](../src/upload-jobs.ts)
3. 工作台通过面板注册表选择组件，通过透视配置组织面板并恢复用户布局。侧栏负责入口，页签标题随语言更新。分离面板继续使用应用的 Store 和主题上下文。默认透视的左侧是地图、无人机列表和三维，右侧是时钟、地点、图层、表演和灯光。 [注册表](../src/workbench.tsx) · [默认透视](../src/features/perspectives/common.ts) · [独立窗口](../src/features/detachable-panels/ExternalWindow.jsx)

## 连接、遥测与指令

`ServerConnectionManager` 管理连接和本机子进程的生命周期。浏览器和桌面均可使用 Socket.IO 的 WebSocket 传输。桌面另有通过桥接的 TCP，按换行划分 JSON 消息，根据应用层心跳确认连接。连接后的初始化会读取版本、连接、时钟、信标和机库信息，探测扩展及端口，获取许可证并同步受支持的演出设置。Server `>=2.61.0` 时可订阅共享状态事件。认证要求和当前用户由连接到的 Server 提供。 [连接管理](../src/components/ServerConnectionManager.jsx) · [TCP](../src/desktop/preload/tcp-socket.mjs) · [事件订阅](../src/features/servers/subscriptions.ts) · [认证](../src/features/servers/saga.ts)

```mermaid
flowchart LR
    Server[Server 遥测与通知] --> Hub[Flockwave 消息中心]
    Hub --> Flock[内存机群模型]
    Hub --> Other[连接、时钟、外设及通知状态]
    Flock --> Map[二维和三维位置更新]
    Flock --> Batch[按设备合并状态更新]
    Batch --> Redux[Redux 遥测快照]
    Redux --> Panels[列表、筛选、状态摘要和检查项]
    Redux --> Map
```

- **实时数据有两条消费路径。** 地图与三维物体直接订阅机群增删改事件以更新位置，Saga 合并同一设备的连续更新，再把可用于列表、筛选、选择和告警的快照送入 Redux。遥测老化按最近一次更新时间和时钟偏差计算。 [消息分发](../src/message-hub.ts) · [遥测 Saga](../src/features/uavs/saga.js) · [地图数据源](../src/views/map/sources/ActiveUAVsLayerSource.tsx) · [三维机群](../src/aframe/components/drone-flock.js)
- **请求结果可能立即返回，也可能异步完成。** 消息中心依据消息引用关联答复，长操作以回执跟踪进度和结果，支持协议规定的取消或恢复。切换或丢失连接时处理未完成请求，界面据结果更新状态。加入协议功能时，先明确请求、主动通知、回执和取消各自对应的状态。 [消息与回执](../src/flockwave/messages.ts)
- **位置坐标带有明确语境。** 地图底图坐标、地图本地坐标、节目相对坐标和室内定位数据通过不同转换路径使用。节目位置改变后，相关展示、机位和上传结果都要随之更新。 [地图坐标 selector](../src/selectors/map.ts) · [节目轨迹](../src/features/show/selectors/trajectory.ts) · [地理工具](../src/utils/geography.ts) · [演出动作](../src/features/show/actions.ts)

## 演出和任务数据流

导入入口取得 `.skyc` 文件后交给 Worker，使用 `@skybrush/show-format` 解析节目规格并按需保留原始文件数据。客户端根据节目规格初始化演出环境、轨迹和机位映射，派生状态驱动地图、时间轴和流程灯。编辑场地或映射后，影响上传有效性的变更会使旧结果失效。Worker 池还用于机位分配和节目坐标系估算。 [节目导入](../src/features/show/actions.ts) · [Worker](../src/workers/pool.ts) · [Worker 任务](../src/workers/functions/index.ts) · [阶段状态](../src/features/show/stages.ts)

演出规格、机位映射、每架设备的上传结果和 Server 的开演配置是独立状态。`show` 保存当前规格与场地，`mission` 保存编配，`upload` 记录批量作业，演出 Saga 分别拉取和推送启动时间、方式、授权及参与对象。流程灯根据检查结果和同步状态提示。移动保障规则或改变授权流程时，应一并核查 Server 与设备侧的实际约束。 [演出状态](../src/features/show/slice.ts) · [机位状态](../src/features/mission/slice.ts) · [上传状态](../src/features/upload/slice.ts) · [演出同步](../src/features/show/saga.ts) · [授权按钮](../src/views/show-control/AuthorizationButton.tsx)

| 执行模型     | 负责的工作                                                                                       | 生命周期                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 通用批量作业 | 表演或任务上传、参数上传和一致性检查、固件版本核对及固件更新。类型注册提供负载、执行及结果显示。 | 同时管理一个批量作业，按目标记录进度，并发数可配，符合条件的失败可重试。 [注册表](../src/upload-jobs.ts) · [作业框架](../src/features/upload/jobs.ts) · [调度](../src/features/upload/saga.ts) |
| 独立后台任务 | 单机飞行日志下载、机体测试、返航计划请求。不同界面可观察同一个任务。                             | 按任务标识避免重复启动，某些任务可恢复或清除，回执或回调按各自类型管理。 [任务入口](../src/features/tasks/actions/core.ts) · [任务设计](../.agents/docs/tasks/overview.md)                     |

## 持久化和恢复

| 状态             | 恢复规则                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 用户偏好         | 保存语言、显示与单位、布局、地图、保存地点、选择组、现场笔记等。浏览器通过 localForage，桌面通过 `electron-store` 接入 `redux-persist`。 |
| 当前运行         | 连接、认证会话、实时遥测、事件日志、消息、后台任务和告警从新会话重新建立。人工检查勾选和节目文件数据在刷新时清空。                       |
| 分片保留         | 演出仅保存环境，上传仅保存设置，RTK 仅保存坐标预设。任务状态中已持久化的起飞机位和任务项会恢复，落点、起飞航向及临时恢复数据会丢弃。     |
| 旧版本与临时会话 | 存储版本带迁移和自定义合并，避免用户删除的默认条目在重启后重新出现。临时配置或指定初始状态入口会跳过历史状态恢复。                       |

[持久化配置](../src/store/index.js) · [迁移](../src/store/migrations.js) · [合并策略](../src/store/reconciler.js)

公司级多场演出档案、人员签核记录和历史遥测回放需单独设计。现有现场笔记和设备飞行日志可供导出，内置时间轴用于查看当前节目规格和参考进度。 [现场笔记](../src/views/field-notes/FieldNotesPanel.tsx) · [日志任务](../src/features/tasks/actions/log-download.ts) · [时间轴](../src/features/timeline/selectors.ts)

## 配置和交付

- **三类开关分别生效。** `SKYBRUSH_VARIANT` 在编译期选择对基线的覆盖配置，数组整组替换，回退到默认值的特性通常可见。用户设置控制语言、布局、显示、实验功能和连接偏好。Server 返回的扩展、版本、认证与许可证决定设备相关入口是否可用。 [Webpack 别名](../webpack/base.config.js) · [配置合并](../config/index.ts) · [客户端设置](../src/features/settings/slice.ts) · [服务能力](../src/features/servers/selectors.ts)
- **桌面桥的接口是进程边界。** 渲染器通过 `window.bridge` 请求原生能力，主进程与 preload 管理 IPC，渲染端仅向 preload 提供特定 Store 动作和订阅。生产构建把渲染器、launcher 和 preload 放入 `build/`。 [桌面 IPC](../src/desktop/launcher/ipc.mjs) · [桥接声明](../src/desktop/bridge.d.ts) · [Store 的桌面接入](../src/store/index.js) · [构建脚本](../package.json)
- **当前分支交付前端。** `bundle` 生成静态 Web 产物，`bundle:electron` 另外生成 Electron 主进程和预加载入口。`electron-builder.json` 描述 Windows x64 简体中文 NSIS、macOS DMG 和 Linux x64 DEB。安装器封装需另行调用 electron-builder，Skybrush Server 可执行文件是独立部署物。现有 GitHub Actions 负责格式、ESLint 和 TypeScript 检查。 [打包配置](../electron-builder.json) · [Webpack 发行渲染器](../webpack/dist.config.js) · [CI](../.github/workflows)
- **公司品牌与中文资源分层。** 产品名读取包元数据，启动与窗口图标和安装器图标由各平台入口使用。渲染端 i18next 默认简体中文，已有语言偏好会恢复。桌面端维护简中与英文原生资源，并由渲染端同步语言。 [包元数据](../package.json) · [基线配置](../config/baseline.ts) · [语言切换](../src/i18n/LanguageWatcher.tsx) · [原生翻译](../src/desktop/launcher/localization.mjs)

## 二次开发的入口

| 变更方向                       | 现有接入点                                                                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 公司品牌、默认工作区与显示选项 | 在 `config/` 增加变体或维护基线，沿用注册表中的面板 ID 和默认透视。产品元数据与安装图标按打包配置同步。 [变体示例](../config/mission.ts) · [工作台](../src/workbench.tsx)                                                                         |
| 新业务面板或持久状态           | 界面挂到 workbench 或全局对话框，模块内维护 action、slice 和 selector。把可跨会话恢复的字段显式纳入持久化，必要时迁移现有数据。 [应用壳](../src/app.jsx) · [根 reducer](../src/store/reducers.ts) · [持久化](../src/store/index.js)               |
| 机型、外设、新服务或协议       | 首先确定 Skybrush Server 能力与设备接口。客户端以查询、操作、通知处理和能力选择器接入，能同时沿用桌面与 Web。 [协议操作](../src/flockwave/operations.ts) · [主动通知](../src/message-hub.ts) · [能力选择器](../src/features/servers/selectors.ts) |
| 导入格式或批量工作             | 节目格式处理沿用导入 thunk 和 Worker。每架设备的批量工作沿用作业规格、调度和结果面板。 [节目导入](../src/features/show/actions.ts) · [作业注册](../src/upload-jobs.ts)                                                                            |
