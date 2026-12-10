# 功能清单

适用于 `tx_live` 的默认变体，也注明同一源码中由其他变体、桌面平台、Server 扩展、版本或许可证启用的功能。入口和状态说明以 `e310cd71` 的实现为准。 [总体架构](architecture.md) · [基线配置](../config/baseline.ts)

| 功能条件             | 可用范围                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| 本地                 | 工作台、用户设置、场地和图层编辑、本地节目导入与基础分析。在线底图取决于瓦片服务连通性。         |
| 连接 Skybrush Server | 实时机队、外设和通道状态，以及设备指令、任务上传、RTK 和飞行日志。各入口还会判断相应的设备能力。 |
| 构建变体或实验开关   | 通用任务编辑器、云端示例入口、机库界面和部分演出高级入口。                                       |
| Electron 原生能力    | 本地 Server 进程、桌面 TCP、局域网自动发现、节目文件监听及系统文件操作。                         |

下文的**机位**指节目轨迹或任务的槽位，**无人机 ID** 来自设备。地面站用映射关联两者，同一台设备在不同节目或任务中可以对应不同槽位。 [机位状态](../src/features/mission/slice.ts)

## 演出、场地与机队准备

默认工作台包含演出控制、灯光、无人机列表、地图、3D、时钟、地点和图层。时间轴按 `showControl` 注册，侧栏入口还要求开启实验功能。默认启用演出控制，`Mission` 变体启用航点编辑并关闭演出控制，`Light` 变体关闭演出控制、3D 和地图要素等入口。云端节目入口默认关闭，网页演示变体打开该入口并附带一个示例。功能开关决定客户端入口是否可见，连接后探测到的 Server 扩展、版本和许可证决定相应能力能否使用。 [默认布局](../src/features/perspectives/common.ts) [工作台注册](../src/workbench.tsx) [功能开关](../src/utils/configuration.ts) [基础配置](../config/baseline.ts) [Mission 变体](../config/mission.ts) [Light 变体](../config/light.ts) [网页演示变体](../config/webapp-demo.tsx)

### 节目导入与校验

- 演出面板以本地 `.skyc` 为主要入口。客户端通过 worker 调用 `@skybrush/show-format` 提取节目数据，Redux 保存解析结果与原始文件的 Base64 表示。内部也支持加载 Base64，供节目适配等流程返回结果时复用。启用云端入口时，现有列表来自配置中的节目 URL。客户端读取 URL 并解析，网页链接和 Git 仓库两个选项卡在该对话框中处于禁用状态。 [文件入口](../src/views/show-control/LoadShowFromFileButton.tsx) [导入动作](../src/features/show/actions.ts) [节目解析 worker](../src/workers/functions/load-show.ts) [云端入口](../src/views/show-control/LoadShowFromCloudDialog.tsx)
- 节目模型包含机群、轨迹、元数据、环境、提示点和分段。导入建立任务机位，以轨迹首末点生成起飞和降落位置。原节目名称等内容原样显示，缺少标题时界面生成名称。Electron 可根据文件路径报告外部改动并重读现有文件。 [节目状态](../src/features/show/slice.ts) [节目选择器](../src/features/show/selectors/core.ts) [轨迹选择器](../src/features/show/selectors/trajectory.ts) [文件监听](../src/views/show-control/ShowFileWatcher.tsx)
- 加载状态校验检查解析是否成功、文件是否已加载及起飞点和降落点间距。室外围栏阶段另检查节目轨迹凸包与围栏的包含关系。飞行前检查、上传结果和本地授权在各自阶段单独表达。全航段碰撞和实机适航性需要相应的节目验证与现场验证。 [节目基本校验](../src/features/show/selectors/js-core.js) [阶段计算](../src/features/show/stages.ts) [围栏选择器](../src/features/mission/selectors/geofence.js)

### 坐标系、自动拟合与机位映射

- `show` 保存室内和室外场地设定。室外使用节目原点、方向、海拔基准和起飞航向设置，将节目局部坐标转换到场地。室内可设置房间边界，在 3D 场景显示。室内节目导入将默认启动方式设为自动。另有独立的地图平地坐标系，供地图坐标显示和 3D 使用。 [节目场地状态](../src/features/show/slice.ts) [室外场地编辑](../src/views/show-control/OutdoorEnvironmentEditor.tsx) [室内场地编辑](../src/views/show-control/IndoorEnvironmentEditor.tsx) [地图坐标原点](../src/features/map/origin.ts)
- `auto-fit` 在室外节目有机位且存在活动无人机时开放估算入口。选择器准备有定位的无人机位置、可用航向和节目起点，算法在 worker 中拟合场地原点与方向。成功后更新节目坐标系、参考海拔和机位映射。地图坐标系尚未指定时，可用拟合结果初始化。拟合只使用可用观测，现场机位确认仍有自己的阶段状态。 [拟合输入和条件](../src/features/auto-fit/selectors.ts) [拟合动作](../src/features/auto-fit/actions.ts) [拟合算法](../src/features/auto-fit/algorithm.ts)
- `mission` 的机位索引和无人机 ID 属于不同标识体系，由映射表关联。常规机位编辑会处理已有占用，整表替换入口检查映射长度。无人机列表提供机位编辑、补齐或重新分配，文本文件可导入导出映射。自动匹配通过 worker 执行，保留现有映射的补齐与先清空再计算的重算是不同入口。起飞区状态同时反映操作确认、空机位及已映射但当前缺失的无人机。 [机位操作](../src/features/mission/actions/actions.js) [映射更新](../src/features/mission/actions/ts-actions.ts) [机位工具](../src/views/uavs/MappingToolsMenu.tsx) [起飞区对话框](../src/views/show-control/TakeoffAreaSetupDialog.tsx)
- 起飞区的虚拟无人机入口取决于已连接 Server 提供的 `virtual_uavs` 扩展。该路径还要求室外节目及已确定的节目原点，由 Server 创建和管理模拟无人机，客户端使用同一套机位与遥测界面。 [虚拟无人机动作](../src/features/mission/actions/actions.js) [Server 能力选择器](../src/features/servers/selectors.ts)

### 上传、检查与启动状态

- 演出准备面板依次呈现文件、场地、起飞区、室外围栏、上传、机载与人工检查以及启动设置。阶段选择器计算成功、告警、错误和下一步提示。按钮可以根据自身条件决定是否可用。上传按映射为各台无人机构造节目配置，经统一上传模块记录逐机结果和重试状态，再由 Server 完成设备侧传输。阶段状态可区分全部成功、部分完成及失败。 [准备面板](../src/views/show-control/ShowControlPanelUpperSegment.tsx) [阶段计算](../src/features/show/stages.ts) [节目上传](../src/features/show/upload.js) [上传队列](../src/features/upload/saga.ts)
- `preflight` 管理可在设置中编辑的人工检查组与项目，默认项目涵盖天气、资质与许可、设备及场地。机载检查汇总已映射机队报告的状态和错误。操作确认分别记录在 `show` 的人工及机载检查时间戳。复用的检查清单定义可持久化，勾选结果与节目确认属于当前现场状态。现有数据结构中，操作人身份、节目版本和审批历史没有与这些时间戳绑定。 [清单状态](../src/features/preflight/slice.ts) [人工检查设置](../src/components/dialogs/app-settings/PreflightTab.tsx) [机载检查](../src/views/show-control/OnboardPreflightChecksDialog.tsx) [节目状态](../src/features/show/slice.ts) [持久化配置](../src/store/index.js)
- 启动设置支持遥控和自动模式，时间可采用绝对 UTC 或 Server 提供的参考时钟。客户端通过 saga 收发启动方式、时刻、授权及自动启动机号，并记录同步成功、处理中或失败。面板按本地授权切换准备页与执行页，阶段指示再区分本地授权与 Server 已同步。授权按钮的阶段禁用条件当前被注释，前端阶段提示不构成服务端强制审批。具体执行约束需在部署的 Server 和设备侧核实。 [时间设置](../src/views/show-control/StartTimeDialog.tsx) [启动状态同步](../src/features/show/saga.ts) [授权按钮](../src/views/show-control/AuthorizationButton.tsx) [授权选择器](../src/features/show/selectors/core.ts)
- 执行页复用无人机操作入口，区分选中机和广播范围，并呈现相关确认与反馈。客户端命令、Server 响应、设备遥测和屏幕状态处在不同环节。演出文件、授权、检查签核和上传结果随会话维护，Redux 持久化仅保留节目环境与上传设置等选定字段。 [执行面板](../src/views/show-control/LargeControlButtonGroup.tsx) [上传状态](../src/features/upload/slice.ts) [持久化配置](../src/store/index.js)

## 场地适配、集体返航与灯光

- `show-configurator` 在独立对话框中编辑场地布局与灯光适配参数，拥有独立坐标表示、选区和撤销历史。地图上的移动、旋转及起飞点调整先作用于工作副本。适配动作把原文件与此工作副本形成的变换提交给 Server 的 Studio 接口，结果可审阅、保存为节目文件或确认后重新载入。通过 Skybrush Viewer 打开预览依赖 Electron 桥接和外部查看器。 [配置器界面](../src/features/show-configurator/ShowConfiguratorDialog.tsx) [配置器地图](../src/features/show-configurator/ShowConfiguratorMap.tsx) [配置器状态](../src/features/show-configurator/slice.ts) [Server 调用及结果处理](../src/features/show-configurator/actions.ts)
- 默认的室外适配入口检查节目已加载、节目原点、节目分段、Server 已连接和 `studio` 扩展。启用实验功能会把主按钮切换到集体返航方案对话框，带分段时仍可从旁边的按钮打开场地适配。 [适配入口](../src/views/show-control/ShowConfiguratorButton.tsx) [条件与扩展](../src/features/servers/selectors.ts)
- `collective-rth` 管理请求计算、进度、错误和等待确认等状态。它使用通用任务模块把当前节目提交给 Server，Redux 保留任务摘要与结果引用，大文件由任务载荷存储保存。对结果的确认会载入带返航方案的节目，另外提供保存和放弃。节目端对返航方案有单独校验与汇总，时间轴可读取有效方案。 [集体返航对话框](../src/features/collective-rth/CollectiveRTHDialog.tsx) [结果动作](../src/features/collective-rth/actions.ts) [计算任务](../src/features/tasks/actions/rth-plan.ts) [方案校验](../src/features/show/validators.ts)
- 演出执行页的暂停、恢复和集体返航操作需要启用实验功能、Server 加载 `show_pro` 扩展并满足版本和操作条件。集体返航还要求当前节目含有效方案。 [实验入口](../src/views/show-control/LargeControlButtonGroup.tsx) [高级操作条件](../src/views/show-control/ProControlButtonGroup.tsx) [版本选择器](../src/features/servers/selectors.ts)
- `light-control` 是工作台的机队灯光控制面板，管理当前颜色及开关，打开后向 Server 提交纯色或关闭效果，并响应 Server 的灯光配置事件。此状态与节目自身的灯光编排、场地适配中的灯光参数以及单机识别灯属于不同数据流。 [灯光面板](../src/views/light-control/LightControlPanel.tsx) [灯光同步](../src/features/light-control/actions.ts) [灯光事件](../src/features/light-control/slice.ts)

## 地图、地图要素与场地数据

- `map` 分别管理视图中心、缩放、旋转、平地坐标原点、图层和绘图工具。主视图由 OpenLayers 及 React 绑定渲染，`MapViewManager` 将定位、缩放等应用请求转换为地图视图动作。显示视图、地图平地坐标系、室外节目局部坐标系分别有自己的状态。机群、机位和轨迹通过选择器与渲染图层汇合。 [主地图](../src/views/map/MapView.jsx) [地图管理器](../src/views/map/MapViewManager.ts) [地图状态](../src/features/map/slice.ts) [任务图层](../src/views/map/layers/mission-info.tsx)
- 默认有底图、经纬网、信标、地图要素、任务信息和无人机图层。注册表还提供瓦片服务、轨迹尾迹、影像、GeoJSON、热力图、网格、本机位置等图层，具体可见性取决于配置、当前图层及数据。影像图层可直接使用。 [默认图层](../config/baseline.ts) [图层类型](../src/model/layers.ts) [图层注册](../src/views/map/layers/index.js)
- 默认底图为高德卫星地图。升级时，内置底图原为 OpenStreetMap 的配置会切换到高德，已选的其他来源仍可使用。高德瓦片直接从国内图源加载，渲染时对齐 GPS 坐标。海外部分区域没有卫星影像，可在图层设置中切回 OpenStreetMap。 [底图来源](../src/components/map/layers/base/presentation.tsx) [坐标转换](../src/components/map/layers/base/amap-projection.ts)
- `map-features` 管理点、多段线和多边形及其命名、可见性、样式、属性和所有权。绘制、选区、修改、变换、挖洞等交互通过地图、要素列表和编辑器更新同一份几何数据。Shapefile 可从要素面板导入，GeoJSON 图层有独立数据输入。地图锁限制绘图工具、拖拽变换及地图菜单中的改动入口，进入锁定时会退出编辑工具。缩放、浏览及选择仍有各自的交互。 [要素数据](../src/features/map-features/slice.ts) [要素操作](../src/features/map-features/actions.js) [文件导入](../src/views/features/FeaturePanelToolbar.tsx) [GeoJSON 图层](../src/views/map/layers/geojson.jsx) [地图工具状态](../src/features/map/tools.ts) [地图菜单连接](../src/views/map/MapContextMenu.tsx)
- 工具箱的离线地图支持导入 XYZ 瓦片 ZIP，存到当前设备并切换底图显示。选择服务器缓存时，瓦片加载器检查本地开关、Server 的 `map_cache` 能力和 HTTP 地址，再经 Server 请求瓦片。 [离线瓦片](../src/features/map-caching/OfflineTilesPanel.tsx) [缓存对话框](../src/features/map-caching/MapCachingDialog.jsx) [底图瓦片加载](../src/components/map/layers/base/connected.tsx)
- `saved-locations` 保存地点名称、备注、中心坐标、地图旋转和缩放，初始地点来自配置。选择地点会导航地图视口，地点数据和编辑状态由 Redux 管理。场地原点仍通过地图或演出场地设置维护。 [地点状态](../src/features/saved-locations/slice.ts) [地点模型](../src/features/saved-locations/types.ts) [地点列表](../src/views/locations/SavedLocationList.tsx) [地点编辑](../src/features/saved-locations/SavedLocationEditorDialog.jsx)
- `measurement` 带有工具箱中的坐标平均对话框。测量 saga 仅在有活动测量时消费无人机更新，按机维护采样数量、均值及离散程度。操作员可暂停、恢复、重启、复制结果，将选中结果的中心设为地图原点，或选两个已有平均结果的测量点查看距离与方位。它消费既有遥测，其结果与 RTK 基站测量状态分别维护。 [工具箱入口](../src/components/header/ToolboxMenu.tsx) [测量对话框](../src/features/measurement/CoordinateAveragingDialog.jsx) [采样任务](../src/features/measurement/saga.js) [测量动作](../src/features/measurement/actions.ts) [方位计算](../src/features/measurement/BearingCalculator.jsx)

## 围栏与通用航点任务

- `safety` 管理围栏生成选项和任务安全参数。自动围栏输入因任务类型而异，可从节目轨迹或航点任务几何生成边界并附加边距，且可采用人工绘制的多边形。围栏设置页由 `geofence` 开关控制，额外的电池阈值和返航参数设置页由 `safetySettings` 控制，后者默认关闭，Mission 变体启用。前端编辑的围栏和安全配置在各自任务上传时由组包逻辑使用。 [安全对话框](../src/features/safety/SafetyDialog.jsx) [安全状态](../src/features/safety/slice.ts) [围栏计算](../src/features/safety/selectors.ts) [节目上传](../src/features/show/upload.js) [航点任务上传](../src/features/mission/upload.ts)
- 航点任务编辑器默认关闭，Mission 变体启用编辑面板及地图添加航点工具。任务模型定义指令种类、参数和校验，并与编队演出共享机位、映射、起降位置和部分围栏模型。面板能编辑、排序、删除任务条目、显示距离和时长估算并导入导出任务数据，选择状态可和地图互动。 [Mission 配置](../config/mission.ts) [任务模型](../src/model/missions.tsx) [任务状态](../src/features/mission/slice.ts) [任务面板](../src/views/mission-editor/MissionOverviewPanel.tsx) [任务操作](../src/features/mission/actions/actions.js)
- 任务规划器属于 Server 能力。客户端查询任务类型和参数描述，用表单和地图选中的坐标、对象或要素准备参数，由 Server 返回任务项和可能的多机起点。结果进入本地可编辑航点任务，按 Server 返回的起点或当前选机建立映射。上传前会将当前飞行区域、围栏和安全参数补进对应任务项，运行进度来自已映射、可用无人机的设备树订阅。 [规划器界面](../src/features/mission/MissionPlannerDialog.tsx) [参数上下文](../src/features/mission/parameter-context.js) [规划和结果更新](../src/features/mission/actions/actions.js) [组包与上传](../src/features/mission/upload.ts) [任务进度](../src/features/mission/MissionProgressObserver.jsx)

## 三维、时间轴、时钟与天气

- `three-d` 保存场景导航和相机状态，视图使用 A-Frame 展示实时机群、起降标记、选中轨迹、房间与坐标轴。机群实体直接订阅 Flock 的添加、移除及变化信号，相机动作由 saga 交给 A-Frame 控件，位姿变化也可回写状态。地图坐标系缺失时 3D 给出设置提示。A-Frame 模块还负责发光材质、相机同步和场景销毁时的 WebGL 资源清理。 [三维视图](../src/views/three-d/ThreeDView.tsx) [三维外层](../src/views/three-d/ThreeDTopLevelView.tsx) [相机动作](../src/features/three-d/saga.js) [A-Frame 注册](../src/aframe/index.js) [机群实体](../src/aframe/components/drone-flock.js)
- `timeline` 根据已加载文件按时间采样节目轨迹，由图表显示机群高度范围、离各自起点的距离范围、预估返航时长，以及提示点、节目段和返航方案标记。当前选择器选择主节目段展示，图表可配置数据集、左右轴和标记行。它从节目规格生成分析图。实时机群由前述地图和 3D 视图显示。 [图表模型](../src/features/timeline/types.ts) [时间轴数据](../src/features/timeline/selectors.ts) [时间轴界面](../src/features/timeline/TimelinePanel.tsx)
- `clocks` 接收 Server 初次连接时返回的时钟列表与后续状态通知，记录时钟的时基、速率与显示属性。客户端估计 Server 与本机的时间差，显示及启动设置按时钟类型使用相关校正。`lcd-clock` 则存储用户配置的显示器、所选时钟和外观预设，默认有 Server 时钟和节目时钟两个位置。时钟值属于会话数据，显示配置与之分别持久化。 [Server 连接与时钟发现](../src/components/ServerConnectionManager.jsx) [时钟消息模型](../src/model/clocks.ts) [时钟格式](../src/features/clocks/utils.ts) [LCD 初始状态](../src/features/lcd-clock/slice.ts) [LCD 面板](../src/views/lcd-clock/LCDClockPanel.tsx)
- `weather` 的顶部组件显示基于地图中心和当前日期计算的日出、日落。连接时，后台任务还按地图中心向 Server 查询天气与地磁信息，并维护加载、失败和刷新状态。详细信息可显示 Kp 指数、磁偏角及时间等环境信息。天气状态不参与演出授权的前置条件计算，默认人工清单仍有各自的天气与地磁检查项。 [天气请求](../src/features/weather/saga.ts) [日照和地磁选择器](../src/features/weather/selectors.ts) [天气顶部组件](../src/features/weather/WeatherHeaderButton.tsx) [详细信息](../src/features/weather/WeatherDetailsMiniList.tsx) [人工检查定义](../src/features/preflight/slice.ts)

## 连接、机队与批量作业

### 服务器连接与 Flockwave 协议

- `features/servers` 管理目标地址、连接状态、认证、版本、功能扩展、授权信息和时钟状态。浏览器通过 Socket.IO 的 WebSocket 传输连接服务器。桌面版可通过 Electron 桥使用原生 TCP，借助 SSDP 在局域网发现服务器，也可选用 WebSocket。浏览器可根据配置或页面地址推断服务器。桌面版只有在启用本地服务管理、连接目标为本机且检测到可执行文件时，才由启动器管理外部 Server 进程。 [连接管理器](../src/components/ServerConnectionManager.jsx) · [服务器发现](../src/components/ServerDetectionManager.jsx) · [本地 Server 条件](../src/features/local-server/selectors.ts)
- 建连后，客户端读取 Server 版本，与其同步连接通道、时钟、信标、机库和演出配置，并探测服务端口、许可证及 `show`、`virtual_uavs`、`map_cache`、`studio` 等扩展。Server **2.61.0 及以上**支持本客户端使用的事件订阅，客户端会先订阅，再拉取共享状态，降低多客户端同时修改时漏收事件的机会。断开时清理相关连接数据、认证相关状态、任务和 RTK 统计，并让 Flockwave 中等待的请求尽快失败。无人机遥测失效另由机队老化逻辑处理。 [建连和断开处理](../src/components/ServerConnectionManager.jsx) · [事件订阅](../src/features/servers/subscriptions.ts) · [功能判断](../src/features/servers/selectors.ts)
- 客户端查询 Server 支持的认证方式和当前身份。Server 声明必须认证时，客户端使用可用的 JWT 尝试认证，或者显示认证对话框。认证和服务器许可证是独立的状态。许可证面板 `license-info` 查询并显示持有人、期限和权限。演出暂停、恢复和集体返航控制检查 Server 加载的扩展和版本。 [认证 Saga](../src/features/servers/saga.ts) · [授权信息面板](../src/features/license-info/LicenseInfoPanel.tsx) · [演出控制条件](../src/views/show-control/ProControlButtonGroup.tsx)
- `MessageHub` 以请求 ID 匹配应答，用异步回执跟踪长操作，向调用方报告进度、暂停、恢复及超时。入站通知由全局消息中心分发给机队模型、连接、时钟、信标、机库、系统消息和共享事件。设备树订阅由同一消息中心维护，以接口约定管理订阅和取消订阅。业务层通过 `query`、`execute` 及异步请求接口访问 Server。Flockwave 代码还负责消息构造、应答校验、错误码分类及日程解析。 [应用消息中心](../src/message-hub.ts) · [协议生命周期](../src/flockwave/messages.ts) · [查询](../src/flockwave/queries.ts) · [操作](../src/flockwave/operations.ts) · [日程](../src/flockwave/schedule.ts)
- 时间同步基于请求往返时间估算地面站和 Server 的时钟偏差。偏差告警、重新测量和 Server 时钟调整各有入口。它为演出时间显示和遥测新鲜度计算提供参考，具体时钟是否接受调整由 Server 响应。 [时钟计算](../src/flockwave/timesync.ts) · [时间同步界面](../src/components/dialogs/TimeSyncDialog.jsx)

### 机队监视、对象与选择

- `flock` 是运行时无人机模型的单例。`UAV-INF` 更新单机状态并发出增删改信号，机队 Saga 将普通更新按机合并后批量写进 Redux，新增和移除即时处理。遥测更新年龄用于区分活跃、无遥测和离线，是否自动移除离线对象由设置决定。列表和顶部摘要通过选择器消费状态快照，地图和 3D 还直接订阅原始机群的位置事件。 [机队单例](../src/flock.tsx) · [状态模型](../src/model/flock.ts) · [单机模型](../src/model/uav.ts) · [遥测 Saga](../src/features/uavs/saga.js) · [老化设置](../src/features/settings/selectors.ts)
- `features/uavs` 和无人机视图提供可虚拟化的列表/网格、排序与筛选、任务编号、已分配机和备用机归类、空槽位、状态徽标、地图联动和单机详情。详情面板和弹窗共用机载飞前检查、校准与测试、消息、飞行日志视图。查看飞前检查可轮询单机结果，列表摘要则主要使用已有遥测。测距组件代码已能订阅设备树，当前无人机详情页的已注册标签未接入该组件。 [无人机列表](../src/views/uavs/UAVList.tsx) · [虚拟列表](../src/views/uavs/VirtualizedUAVListBody.tsx) · [详情页](../src/views/uav-details/UAVDetailsPanelBody.tsx) · [飞前状态](../src/features/uavs/PreflightStatusPanel.tsx) · [测距组件](../src/features/uavs/RangefinderPanel.jsx)
- `selection` 用全局对象 ID 同步地图、列表和工作台的选中项，各面板再投影到无人机、信标、机库或地图要素。选择组可以保存和恢复，当前选中项属于会话状态。无人机列表中的槽位编号与物理机 ID 有独立含义，槽位到物理机的对应关系由任务映射保存。 [选择状态](../src/features/selection/slice.ts) · [类型筛选](../src/features/selection/selectors.ts) · [选择组界面](../src/features/selection/SelectionGroupMiniList.tsx) · [对象 ID](../src/model/identifiers.ts)
- 换机支持立即换机和按顺序处理换机队列，输入可引用物理机或表演槽位。队列在最新任务映射上逐对模拟，全部成功后一次写入。授权生效、上传运行或映射计算时会阻止换机。前端可为仍在映射且槽位变化的无人机准备后续上传，即使目标暂时离线。换机队列不随重启保留。 [换机预览和条件](../src/features/uavs/swapping/selectors.ts) · [换机提交](../src/features/uavs/swapping/actions.ts) · [换机实现说明](../.agents/docs/uav-swapping/overview.md)
- `connections` 记录 Server 报告的连接通道及其状态变化，供连接面板、顶部通道摘要和状态角标使用。它与地面站连到 Server 的会话状态独立。`beacons` 保存信标状态和属性，供地图、列表及选择联动使用。启用信标能力后，Saga 会补查缺失的基础属性。`objects` 接收 Server 的通用对象删除事件，目前由信标和机库数据处理。 [连接模型与界面](../src/features/connections/slice.ts) · [连接列表](../src/views/connections/ConnectionList.tsx) · [信标状态与补查](../src/features/beacons/saga.ts) · [信标列表](../src/views/beacons/BeaconList.tsx) · [删除通知](../src/features/objects/actions.ts) · [对象消息处理](../src/model/objects.ts)
- `docks` 接收机库对象及其服务器状态并提供列表、地图联动和详情入口。基础配置关闭机库功能，任务变体可开启，侧边栏入口还要求启用实验性功能。详情内的门、充电、排程、磁盘和视频为固定样例，侧栏按钮与模式切换也未接入实时控制。实际机库状态以接收到的对象数据为准。 [默认开关](../config/baseline.ts) · [任务变体](../config/mission.ts) · [侧边栏条件](../src/features/sidebar/Sidebar.tsx) · [机库列表](../src/views/docks/DockList.tsx) · [详情样例](../src/features/docks/DockDetailsDialogBody.jsx) · [侧栏样例](../src/features/docks/DockDetailsDialogSidebar.jsx)
- `alert` 汇总遥测故障变化形成的客户端告警，顶部按钮可确认待处理告警或切换静音。声光提示、机载检查列表及地图状态都是对接收数据的显示与提醒，显示状态本身不证明设备满足飞行条件。 [告警状态](../src/features/alert/slice.ts) · [告警按钮](../src/components/header/AlertButton.jsx) · [故障变化检测](../src/features/uavs/saga.js)

### RTK、消息与日志

- `rtk` 提供 Server 差分源选择、RTK 预设管理、天线位置测量、已保存坐标恢复和差分状态监视。面板展示卫星数量和信号强度、RTCM 消息速率、接收及发送带宽、基站位置和测量进度。Updater 只在已连接且有组件订阅时统一轮询，断开清空统计。测量相关入口取决于 Server 报告的支持状态，坐标可在经纬度和 ECEF 表示之间切换。客户端只持久化已保存的天线坐标，预设的实际读写和差分转发由 Server 提供。 [状态刷新](../src/features/rtk/RTKStatusUpdater.tsx) · [差分源](../src/features/rtk/RTKCorrectionSourceSelector.tsx) · [配置和测量](../src/features/rtk/RTKSetupDialog.tsx) · [坐标处理](../src/features/rtk/actions.ts) · [持久化规则](../src/store/index.js)
- `messages` 在单机详情和独立消息面板显示无人机消息、指令应答和临时输入历史。无发送者的系统消息通过通知层展示，带发送者的数据进入该无人机消息记录。`log` 则用于应用事件列表和本地 Server 进程转入的日志，支持查看和清理。消息、命令历史和事件日志都不会随客户端重载保留。 [消息面板](../src/components/chat/MessagesPanel.tsx) · [消息状态](../src/features/messages/slice.ts) · [系统消息分流](../src/message-hub.ts) · [日志面板](../src/views/log/LogPanel.tsx) · [日志状态](../src/features/log/slice.ts)
- 无人机飞行日志由 Server 返回元数据清单并按需下载。下载进度和结果由单机任务记录，正文存入会话内存，用户保存后才写普通文件。客户端识别文本、ArduPilot、ULog 等格式，未知格式以通用日志处理。飞行日志下载结果不会进入持久化状态，历史任务也不构成集中审计记录。 [日志下载任务](../src/features/tasks/actions/log-download.ts) · [日志格式转换](../src/model/flight-logs.ts) · [下载和保存界面](../src/features/uavs/UAVLogListItem.tsx)

### 控制入口与独立任务

- `uav-control` 保存地图目标对话框的状态，并将所选目标和位置交给通用无人机操作层。工具栏、详情页和演出面板可通过通用操作层提交设备指令。指令是否按选择发送、使用广播或备用通道，由调用界面和任务设置决定。客户端确认、广播提示和返回结果用于场务交互。实际执行与安全互锁取决于 Server 和飞控实现。 [目标对话框](../src/features/uav-control/actions.js) · [工具栏命令入口](../src/components/uavs/UAVOperationsButtonGroup.tsx) · [确认和结果汇总](../src/utils/messaging.ts)
- `tasks` 处理跨面板长期跟踪的单机工作，也支持不绑定单机的单例任务。当前登记飞行日志下载、单机测试校准和集体返航方案计算。任务按类型、可选机号及任务 ID 标识，活动任务去重。Redux 持有状态、进度及结果索引，回执恢复回调和较大的结果保存在进程内存。服务器可暂停某些校准，恢复使用原来的异步操作，窗口切换不会重启任务。断开连接会清理任务状态。飞行日志正文在会话内缓存，集体返航方案正文会在重新计算或清理任务时移除上一次结果。 [任务入口](../src/features/tasks/actions/core.ts) · [异步测试](../src/features/tasks/actions/uav-test.ts) · [计算任务](../src/features/tasks/actions/rth-plan.ts) · [负载存储](../src/features/tasks/payload-store.ts) · [任务实现说明](../.agents/docs/tasks/overview.md)
- 批量控制有两条执行链路。通用消息链直接创建多对象协议操作，汇总各目标的成功和失败。独立任务链会为选中的每架无人机启动任务，详情页与批量入口可共用校准进度。任务链按所选无人机展开，汇总还会计入已在执行而跳过的任务。任务链当前未接入广播和通用任务取消。两条链路共用前端确认和汇总通知。 [消息链](../src/utils/messaging.ts) · [批量任务链](../src/features/tasks/operations.ts)

### 上传、检查和批量维护

- `upload` 是一次运行统筹多目标的作业框架。业务声明作业类型、目标范围、可选单机数据选择器和执行器，框架管理等待、排队、执行、成功、失败及取消状态。作业目标可以来自已知机队、任务映射、当前单机或 Server 返回的兼容对象，界面还支持限制为全局选择。已有等待项时优先执行等待队列，过滤造成目标隐藏时界面会提醒。 [作业规范](../src/features/upload/jobs.ts) · [目标选择](../src/features/upload/selectors.ts) · [队列状态](../src/features/upload/slice.ts)
- 默认调度器用可配置数量的 Saga 工作协程并发处理单机任务，同一时刻只运行一种作业。单机数据选择器抛出的错误不参与自动重试，执行阶段失败可在本次运行内重试。取消需要执行器配合，已完成的部分结果仍会入历史，关闭对话框不会自动取消作业。结果与历史属于会话，持久化只保留上传设置。作业后置动作在历史提交后运行，以便结果面板读取一致的结果。 [并发和取消](../src/features/upload/saga.ts) · [作业历史](../src/features/upload/utils.ts) · [上传设置持久化](../src/store/index.js) · [上传实现说明](../.agents/docs/upload/overview.md)
- 当前注册演出上传、任务项上传、参数上传、固件更新、参数一致性检查和固件版本检查六类。演出以任务映射选目标并为每架机生成数据。任务项上传由任务领域生成相应格式。固件更新先由 Server 查询更新对象和固件目标，再为预期目标显示兼容对象并分发用户选择的固件文件。 [作业注册](../src/upload-jobs.ts) · [演出作业](../src/features/show/upload.js) · [任务项作业](../src/features/mission/upload.ts) · [固件更新](../src/features/firmware-update/upload.ts) · [兼容对象查询](../src/features/firmware-update/actions.ts)
- Windows 一体版提供独立的 USB 批量 APJ 更新。选择固件和端口后，维护程序先核对每个引导加载器报告的板型、修订号和可写容量，经确认后逐台写入并核对 CRC。 [USB 更新窗口](../src/features/firmware-update/UsbFirmwareDialog.tsx) · [APJ 维护程序](../server/src/flockwave/server/tx_apj.py)
- 飞行观察报告可从工具箱开始和停止记录，并导出收到的起降状态、告警和故障事件。CSV 和 JSON 使用 UTC 接收时间。 [报告窗口](../src/features/flight-observation/FlightObservationDialog.tsx)
- `parameters` 管理参数清单、文件导入、按机覆写及可选的上传后重启。Server **2.34.1 及以上**走每架机的批量参数设置接口，旧版本逐项设置。`consistency-check` 逐机读取指定参数，再以同名值分布、错误和最常见值汇总偏差，平票不提供自动修复建议。选择修复后，参数写入通过上传作业执行。`firmware-check` 使用同一结果框架比较固件及软件版本，结果面板以诊断为主。 [参数执行器](../src/features/parameters/upload.ts) · [参数设置面板](../src/features/parameters/ParameterUploadSetupDialog.tsx) · [一致性检查](../src/features/consistency-check/consistency-check.ts) · [修复入口](../src/features/consistency-check/actions.ts) · [版本检查](../src/features/firmware-check/firmware-check.ts)
- `upload-support` 提供作业准备对话框、文本清单解析、结果归并、差异展示与修复选择。具体能力由上层业务接入。两类一致性检查复用值分布和结果面板，只有参数检查注册写回入口。工具箱将这些功能连接到工作台。 [准备对话框](../src/features/upload-support/setup-dialog/UploadSetupDialog.tsx) · [归并与偏差分析](../src/features/upload-support/value-consistency/analysis.ts) · [结果面板注册](../src/upload-jobs.ts) · [工具箱](../src/components/header/ToolboxMenu.tsx)

## 客户端界面与通用功能

- **启动与恢复。** 浏览器和 Electron 共用 React 渲染器。入口加载语言资源和字体，启动页在工作台加载及本地状态恢复后收起。恢复流程装载上次布局、注册上传任务类型并启动后台 Saga。根界面挂载工具条、工作台、连接管理器、弹窗和通知。 [渲染器入口](../src/index.jsx) · [启动页](../src/splash.jsx) · [应用壳](../src/app.jsx) · [根 Saga](../src/sagas/index.js)
- **顶部工具条。** 默认分组显示无人机状态、选组、电池、距离、高度、速度、RTK、天气、连接、认证、安全、广播、工具箱、应用设置和告警。有到期时间时出现会话倒计时。可固定的状态面板进入工作台后，再点固定按钮可把它切到前台。工具箱提供坐标平均、离线地图、固件检查与更新、参数检查与上传、许可证和帮助。许可证入口需要已连接服务器，认证、安全及其他工具各有启用条件。 [顶部配置](../config/baseline.ts) · [顶部工具条](../src/components/header/Header.tsx) · [固定面板](../src/components/header/PinnableTooltipContents.tsx) · [工具箱](../src/components/header/ToolboxMenu.tsx)
- **侧边栏与工作台。** 左侧模块栏支持点击或拖放，将地图、无人机、演出、灯光、时钟、保存地点、图层、现场笔记、事件日志等模块放进工作区。默认布局包含地图、无人机列表、三维视图、时钟、保存地点、图层、演出和灯光。机库入口受构建时机库开关和用户实验功能开关控制，时间线侧边栏入口需要演出控制和实验功能。工作台由 GoldenLayout 管理，Redux 记录布局快照供下次恢复。布局锁定或隐藏面板标题时，模块栏隐藏。 [模块栏](../src/features/sidebar/Sidebar.tsx) · [面板注册](../src/workbench.tsx) · [默认布局](../src/features/perspectives/common.ts) · [工作台状态](../src/features/workbench/slice.ts) · [工作台选择器](../src/features/workbench/selectors.ts)
- **预设视图与独立窗口。** 顶部可切换构建时给定的视图布局，布局支持行、列和标签栈，可指定是否锁定和显示标题。当前视图栏未开放新增或编辑预设。带分离能力的面板可从标签弹出，关闭子窗口或点击归位按钮即可回到工作台。子窗口用 React portal 共用应用状态和快捷键并跟随样式，浏览器需要允许打开弹窗。分离状态只保留到当前运行结束。 [视图预设](../src/perspectives.ts) · [视图栏](../src/features/perspectives/PerspectiveBar.tsx) · [独立窗口](../src/features/detachable-panels/ExternalWindow.jsx) · [分离管理](../src/features/detachable-panels/DetachedPanelManager.jsx)
- **快捷键。** 键位分全局与演出配置器作用域，快捷键弹窗展示公开键位。支持选择与导航、坐标复制、全屏、常用无人机操作和广播切换。待输入浮层识别无人机编号、范围、演出槽位和组编号，超时自动清除。地图锁定时会拦截快捷键中的地物和任务项删除。平台修饰键随系统变化。 [键位定义](../src/features/hotkeys/keymap.ts) · [快捷键绑定](../src/features/hotkeys/AppHotkeys.jsx) · [编号输入](../src/features/hotkeys/actions.ts) · [输入超时](../src/features/hotkeys/saga.ts)
- **应用设置。** 显示页包含语言、主题、坐标格式、地图组件、平面坐标系、单机和触控模式、实验功能，桌面另有 UI 缩放。三维页可调场景、光照、网格、画质及辅助显示。无人机页可调状态老化、电池显示、相关阈值、操作确认和上传并发。预检页编辑手动检查项。API 密钥页设置地图供应商。本机服务器页仅在 Electron 显示。主题默认跟随系统，实验功能默认关闭，用户设置保存在本地。 [设置窗口](../src/components/dialogs/app-settings/AppSettingsDialog.tsx) · [显示设置](../src/components/dialogs/app-settings/DisplayTab.tsx) · [初始设置](../src/features/settings/slice.ts) · [本地存储](../src/store/index.js)
- **连接与认证入口。** 顶部可查看连接状态、切换服务器地址和端口、登录或退出。桌面用 SSDP 查找局域网服务器并支持 TCP 和 Socket.IO/WebSocket，浏览器采用 Socket.IO/WebSocket。服务器发现和手动设置各受变体开关约束。时钟偏差较大时显示警告，时间同步对话框显示本机与服务器时间，可重新测量或向服务器请求调整。飞往目标点、图层和地物属性也有相应弹窗。 [连接设置](../src/components/dialogs/ServerSettingsDialog.jsx) · [服务器发现](../src/components/ServerDetectionManager.jsx) · [登录](../src/components/dialogs/AuthenticationDialog.jsx) · [时钟对话框](../src/components/dialogs/TimeSyncDialog.jsx) · [全局弹窗入口](../src/app.jsx)
- **现场笔记。** 可在原生文本区编辑本地 Markdown，支持粗体和斜体快捷键。每次编辑同步更新笔记状态，关闭面板后再打开可接着编辑。导出文件带时间戳，桌面使用系统保存对话框，浏览器使用下载。初始示例正文仍为英文，可直接编辑。 [笔记面板](../src/views/field-notes/FieldNotesPanel.tsx) · [笔记状态](../src/features/field-notes/slice.ts) · [文件导出](../src/utils/filesystem.ts)
- **确认、通知与异常。** 通用弹窗支持确认和 JSON Schema 表单，调用方可等待返回结果，取消或被下一次弹窗替换时以空结果结束。通知可按主题更新或关闭，支持等级、倒计时、按钮和常驻显示。异常可进入日志、通知或全局错误弹窗。React 错误边界提供重新加载和经确认清除全部本地状态的恢复入口。 [确认弹窗](../src/features/prompt/PromptDialog.tsx) · [请求与返回](../src/features/prompt/actions.ts) · [通知](../src/features/snackbar/actions.tsx) · [错误处理](../src/error-handling.tsx) · [错误状态](../src/features/error-handling/slice.ts) · [全局错误弹窗](../src/components/dialogs/GlobalErrorDialog.tsx)
- **会话、广播与休眠。** 会话状态保存当前广播和开发者模式等临时数据。广播默认关闭，顶部默认广播按钮启用后五秒自动关闭。限时变体启用会话计时，根据配置上限和 URL 中 JWT 的到期时间取较早者，时间到达后断开服务器并显示到期界面。默认变体无会话时间上限。Electron 在连接成功后请求系统阻止显示器休眠，断开后释放。 [会话状态](../src/features/session/slice.ts) · [会话计时](../src/features/session/saga.js) · [广播按钮](../src/components/header/BroadcastButton.jsx) · [广播时长](../src/features/settings/constants.ts) · [休眠条件](../src/features/power-saving/selectors.ts) · [电源管理](../src/desktop/launcher/power-saving.mjs)
- **版本显示。** 侧边栏展示 Webpack 从 Git 注入的构建标识，安装器及桌面原生关于窗口使用应用包版本 2.16.2。旧版组件版本网格当前返回空内容，工具箱入口已注释。固件版本检查有独立入口。 [构建标识](../webpack/base.config.js) · [应用版本](../package.json) · [版本网格](../src/features/version-check/VersionCheckGrid.jsx) · [工具箱](../src/components/header/ToolboxMenu.tsx)

## 平台、配置与交付

### 浏览器与桌面能力

| 能力       | 浏览器                                          | Electron                                                         |
| ---------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| 应用状态   | LocalForage 保存客户端状态                      | Electron Store 保存客户端状态                                    |
| 文件       | 通过文件选择器读取，使用浏览器下载导出          | 主进程处理原生打开和保存对话框，桥接提供读取、临时文件和文件监听 |
| 连接与发现 | Socket.IO/WebSocket，候选地址可由配置或页面推断 | 原生 TCP、SSDP、反向 DNS，兼容 Socket.IO/WebSocket               |
| 窗口与系统 | 浏览器窗口、弹窗和全屏                          | 系统窗口和菜单、电源阻止、UI 缩放及子窗口继承                    |

[状态存储](../src/store/index.js) · [文件接口](../src/utils/filesystem.ts) · [预加载桥接](../src/desktop/preload/index.mjs) · [桌面 TCP](../src/desktop/preload/tcp-socket.mjs) · [桌面窗口](../src/desktop/launcher/index.mjs) · [缩放同步](../src/desktop/launcher/ui-scale.mjs)

- **桌面权限边界。** 渲染器通过 `window.bridge` 访问预加载脚本公开的能力。预加载把部分操作交给主进程的命名 IPC。可从预加载调用的 Redux 动作和订阅由渲染器显式登记。窗口沿用框架的上下文隔离，允许预加载脚本使用 Node 模块。主进程只允许删除由自己登记创建的临时文件。窗口禁用后台节流以维持遥测界面的定时更新。 [窗口配置](../src/desktop/launcher/index.mjs) · [IPC 注册](../src/desktop/launcher/ipc.mjs) · [临时文件](../src/desktop/launcher/filesystem.mjs) · [Redux 桥接](../src/store/index.js)
- **本机 Skybrush Server。** 默认自动连接所选服务器，本机子进程的自动启动默认关闭。Electron 设置页提供搜索路径、扫描结果、重新扫描和启动参数。托管要求目标为本机、连接已启用、已找到 `skybrushd` 且选中自动启动。服务端可执行文件需单独安装，按用户指定目录、应用附近的常用安装目录、系统 `PATH` 顺序搜索。桌面只管理一个子进程，路径及参数相同时复用。运行日志进入地面站，停止管理或退出应用时请求终止。连接端口设置用于客户端连接，当前启动器使用用户填写的参数和 Server 自身配置决定监听端口。 [本机服务器设置](../src/components/dialogs/app-settings/ServerTab.tsx) · [托管条件](../src/features/local-server/selectors.ts) · [搜索 Saga](../src/features/local-server/saga.ts) · [连接管理](../src/components/ServerConnectionManager.jsx) · [子进程](../src/desktop/launcher/local-server.mjs)
- **持久化边界。** 布局、显示设置和现场笔记等保留。连接、会话、临时窗口、实时遥测、告警、操作消息等从当前会话重新建立。演出切片只保留场地环境，已加载演出在刷新时卸载。预检勾选也会清除。`ephemeral` 变体和带值的 `?pristine` 查询参数会让客户端从干净状态启动。 [持久化配置](../src/store/index.js) · [数据迁移](../src/store/migrations.js)

### 变体与简体中文

- **配置变体。** `SKYBRUSH_VARIANT` 在构建时选择 `config/` 的覆盖项，未指定时沿用基线，覆盖项中的数组整体替换。默认显示演出功能，机库、云端加载、任务编辑和安全设置页显式关闭。`mission` 启用机库、任务编辑和安全设置并关闭演出控制，使用任务布局。`light` 使用精简界面、固定代理地址和临时状态。`webapp-demo` 提供随包演出示例，从页面地址推断服务器并限制会话为一小时。配置开关影响本地入口，服务端扩展、设备能力、认证和许可证决定对应请求是否可用。 [配置合并](../config/index.ts) · [配置基线](../config/baseline.ts) · [功能判断](../src/utils/configuration.ts) · [任务变体](../config/mission.ts) · [精简变体](../config/light.ts) · [演示变体](../config/webapp-demo.tsx)
- **汉化与切换。** 渲染器通过 i18next 加载资源，基线默认简体中文 `zh-Hans`，缺键回退英文，已有用户的语言设置继续保留。切换语言会更新文档语言、工作台面板标题和 Electron 主进程。主进程加载简中和英文资源，用于原生对话框及菜单。macOS 动态更新应用菜单。NSIS 安装器语言由打包配置指定。服务器返回的原始内容、设备名和用户文件保留原文。 [渲染器资源](../src/i18n/index.ts) · [简中资源](../src/i18n/zh-Hans.json) · [英文资源](../src/i18n/en.json) · [语言同步](../src/i18n/LanguageWatcher.tsx) · [桌面资源](../src/desktop/launcher/localization.mjs) · [安装器配置](../electron-builder.json)
- **地图服务配置。** 用户可在应用设置覆盖可用供应商的默认密钥，默认值由 Webpack 在构建时从 `.env` 注入客户端。供应商选项还受变体、密钥及部分服务端许可证条件约束。 [密钥来源](../src/APIKeys.ts) · [环境变量示例](../.env.example) · [地图源](../src/model/sources.ts) · [密钥设置](../src/components/dialogs/app-settings/APIKeysTab.tsx)

### 构建、安装包与维护入口

- **产物结构。** `bundle` 脚本生成可静态部署的 `build/` 目录，含 HTML、渲染器和加载资源。`bundle:electron` 在同一目录增加 Electron 主进程和预加载 bundle，供 electron-builder 包装。Web 和 Electron 各有开发配置，桌面开发模式的渲染器从 HTTPS 开发服务器加载。 [npm 脚本](../package.json) · [生产渲染器](../webpack/dist.config.js) · [桌面开发](../webpack/electron.config.js) · [主进程构建](../webpack/launcher.config.js) · [预加载构建](../webpack/preload.config.js)
- **天璇航宇安装包。** 应用名称由 `package.json` 提供，产品图标用于启动页、网页标签、桌面窗口和安装器。electron-builder 配置 Windows x64 NSIS、macOS DMG 和 Linux x64 DEB。Windows 使用 `com.tianxuanhangyu.live` 与简体中文安装界面，允许选择安装目录，当前版本产物名为 `TX-Live-2.16.1-win-x64-setup.exe`。打包输入包含 `build/`、包元数据、许可证及图标资源，electron-builder 由交付环境提供，当前仓库没有安装包发布流水线。 [产品元数据](../package.json) · [安装器配置](../electron-builder.json) · [桌面窗口图标](../src/desktop/launcher/index.mjs)
- **开发依赖与检查。** README 的 Node 20 示例早于锁文件中的依赖要求。Webpack 开发服务器声明 Node ≥22.15.0，`which@7` 的范围为 `^22.22.2 || ^24.15.0 || >=26.0.0`。npm 安装后应用 patch-package 补丁，覆盖工作台布局、弹窗样式、三维环境、快捷键和持久化。现有 GitHub Actions 仅在 `main`、`dev` 的推送和相应拉取请求运行格式、lint 与类型检查。 [锁文件](../package-lock.json) · [补丁](../patches/) · [依赖备注](../DEPENDENCIES.md) · [格式检查](../.github/workflows/format-check.yml) · [Lint 检查](../.github/workflows/lint-check.yml) · [类型检查](../.github/workflows/type-check.yml)
- **维护辅助。** 仓库带有使用 Deno 和 Puppeteer 截图的开发脚本，以及供开发者存放本机资料的 `etc/dev/`。`build/`、`dist/` 和 `.env` 默认由 Git 忽略。 [截图脚本](../etc/scripts/app-screenshot.mjs) · [本机开发目录](../etc/dev/README.md) · [忽略规则](../.gitignore)
