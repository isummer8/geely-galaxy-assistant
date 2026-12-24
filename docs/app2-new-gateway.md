# App 2.0 新网关适配记录

## 网关信息
- 新网关：`https://iov-service-galaxy.geely.com`
- 控制路径前缀（银河 App）：`/vc/app/...`
- 鉴权仍然是 `x-ca` 签名体系，但需要 App 2.0 新的 AppKey/AppSecret/appcode
- 请求头增加 `x-ca-stage: RELEASE`
- 新版 `status` 请求体需要 `clientType`、`statusType: "local"`、`dataTypeList: ["all"]`、`vin`、`openUserId`

## 旧网关依赖的收口
- `POST /vc/app/v1/vehicle/control/myList`：新网关返回 404，已不再调用；VIN 改为 `JLYH_VIN` 环境变量，车型码用 `JLYH_SERIES_CODE`
- `POST /vc/api/v1/carAdapter/getDeviceInfo`：新版网关没有对应接口，`deviceinfo` 已停用旧调用
- 新 App 自身的哨兵文件列表仍使用旧基址，但本脚本未使用该接口；驻车图片接口已经在新网关验证通过
- 当前脚本所有车控/状态请求均走 `iov-service-galaxy.geely.com`，`galaxy-vc.geely.com` 仅在历史代码/文档中出现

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


## 充电相关接口实测（2026-12-24）
- 预约充电查询：`POST /vc/app/v1/reservation/charge/query`
  - body: `{"clientType":2,"udId":null,"vin":"..."}`
  - 返回 `data.chargingTask`；车端没有预约计划时各字段为 null
- 车辆端充电启停：`POST /vc/app/v1/reservation/charge/start`
  - body: `{"clientType":2,"chargeState":"start|stop","vin":"...","chargeModel":1}`
  - 返回 `code:0`；如刚下发过其它指令会返回 `VC05602`（有正在执行的指令），等待约 8 秒重试即可
  - 当前车辆状态未实际插枪充电时，启动/停止指令可返回成功但电池电流不变
- 充电上限：`POST /vc/app/v1/reservation/charge/config`
  - body: `{"clientType":2,"udId":null,"vin":"...","setting":1,"soc":"90"}`
  - 实测设置为 90 后 `/vc/app/v1/reservation/getLastSoc` 的 `targetSOCVal` 变为 90，再设置 100 恢复
- 新增 HA 实体：`number.geely_<vin>_charge_limit`、`button.../chargeon`、`button.../chargeoff`
