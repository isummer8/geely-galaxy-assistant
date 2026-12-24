# App 2.0 新网关适配记录

## 网关信息
- 新网关：`https://iov-service-galaxy.geely.com`
- 控制路径前缀（银河 App）：`/vc/app/...`
- 鉴权仍然是 `x-ca` 签名体系，但需要 App 2.0 新的 AppKey/AppSecret/appcode
- 请求头增加 `x-ca-stage: RELEASE`
- 新版 `status` 请求体需要 `clientType`、`statusType: "local"`、`dataTypeList: ["all"]`、`vin`、`openUserId`

## 仍在旧网关的接口
- `POST /vc/app/v1/vehicle/control/myList`：新网关返回 404，车辆列表仍走旧网关
- `POST /vc/api/v1/carAdapter/getDeviceInfo`：旧车机适配接口
- 新 App 自身的哨兵文件列表仍使用旧基址；驻车图片接口已经可在新网关使用

## 路径坑
新 App 根据 App 类型选择路径。银河 App（`com.geelygalaxy.customer`）：

- 功能开关状态：`/vc/app/v1/vehicle/switch/status`
- 吉利 App 才是：`/vc/app/v1/vehicle/control/switch/status`

之前测试误用吉利路径导致 404，改为银河路径后正常。

## 控制参数要点
- 后备箱：`position: null`, `target: 1`, `value: null`, `type: 1`；旧的 `value: "trunk"` 会连带解锁四门
- 车窗微开：`position: [4]`, `type: 1`；关闭：`position: [1]`, `type: 2`
- 方向盘加热、座椅加热/通风：`/vc/app/v1/vehicle/control/temperature`，方向盘 `paaSw: 1/0`，座椅用 `paaHeat`/`paaVentilation` + 档位值
- 车端状态回传延迟约 20–60 秒，脚本用状态锁+延迟同步避免 HomeKit 状态被旧值覆盖

## Token 共享问题
`geely-mqtt` 和社区发布器 `publish.js` 如果共用同一个 `refreshToken`，其中一方刷新后另一方旧 access token 会失效（`user-login-invalid-expired`）。

修复：
- 发布器只在有到期文章或到 6 小时互动回采时才刷新 token
- `jlyh.js` 在 MQTT 命令、按钮、周期状态更新前强制刷新 token

所有 AppSecret/appcode 已改为环境变量，配置模板见项目根目录 `geely.env.example`。
