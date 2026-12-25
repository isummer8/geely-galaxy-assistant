# 吉利银河青龙脚本

## 功能介绍
- 查询车辆信息（位置、电量、温度等）
- 打开/关闭哨兵模式
- 每日签到获取积分
- 签到成功后自动开启盲盒并领奖；已签到时也会补开之前未开启的盲盒
- 查询积分
- 车辆远程控制（车锁、后备箱、车窗、空调、座椅、方向盘加热等）
- 支持 MQTT 服务，可接入 HomeAssistant / HomeKit
- 可选社区定时发布器（`community/publish.js`）

## 依赖要求
- Node.js（建议 18+）
- `mqtt`、`got@11.8.6`、`tough-cookie`、`crypto-js`、`iconv-lite`
- 运行 `npm install` 安装（见 `package.json`）

## 使用说明

### 1. 环境变量配置
- 变量名 `jlyh`：值为 `refreshToken&deviceSN`（青龙面板里原本就使用的变量）
- 其余 AppKey/AppSecret 不写进代码，统一由环境变量提供；模板见 `geely.env.example`：

```bash
cp geely.env.example geely.env
chmod 600 geely.env
# 编辑 geely.env，填入真实值
```

必填变量：
- `JLYH_SECRET_204453306`、`JLYH_SECRET_204167276`、`JLYH_SECRET_204168364`、`JLYH_SECRET_204179735`、`JLYH_SECRET_204195485`
- `JLYH_SECRET_204853711`：App 2.0 新网关的 AppSecret
- `JLYH_NEW_GATEWAY_CODE`：App 2.0 新网关 appcode
- `JLYH_OPEN_USER_ID`：新版网关状态接口要求的 openUserId
- `JLYH_VIN`：车辆 VIN（新版本不再请求旧网关 myList）

可选变量：
- `JLYH_ARTICLE`：签到前自动点赞的社区文章 ID（不填用内置默认值）
- `JLYH_SIGN_ADDRESS_ID`：可选，签到盲盒实物奖品自动绑定的收货地址 ID（从 App 收货地址列表里取 addressId）
- `QINGLONG_DB`：`get_token.py` 读取的青龙数据库路径
- `JLYH_SERIES_CODE`：车型系列码（可选，日志/兼容用）

systemd 服务通过 `EnvironmentFile=/home/isummer/geely/geely.env` 加载；青龙面板则在环境变量里配置同名变量，或在执行前 `source geely.env`。

> 注意：`geely.env` 已在 `.gitignore` 中忽略，不要把真实密钥提交到 Git。

#### 获取 refreshToken / deviceSN
- 抓 `https://galaxy-user-api.geely.com/api/v1/login/refresh?refreshToken=` 后面的值
- 或抓短信登录包 `https://galaxy-user-api.geely.com/api/v1/login/mobileCodeLogin` 返回体中的 `refreshToken`
- 两者都需要拼上 `&` 和请求头里的 `deviceSN`
- 吉利银河 App 异地登录会互相顶掉，重新登录后需要更新 `jlyh` 变量

### 2. 定时任务配置
任务名称 `jlyh`，执行命令 `jlyh.js`。支持参数：

- `jlyh.js all` - 执行所有功能
- `jlyh.js mqtt` - 开启 MQTT 监听（需单独运行）
- `jlyh.js info` - 仅执行信息获取
- `jlyh.js sign` - 仅执行签到
- `jlyh.js opensentry` / `closesentry` - 打开/关闭哨兵
- `jlyh.js opendoor/closedoor` - 控制车锁
- `jlyh.js opentrunk/closetrunk` - 解锁/上锁后备箱（上锁受云端限制，通常只能解锁尾门锁扣）
- `jlyh.js search` - 闪灯鸣笛
- `jlyh.js aconopen/aconclose` - 控制空调
- `jlyh.js defrostopen/defrostclose` - 控制除霜
- `jlyh.js purifieropen/purifierclose` - 控制空气净化
- `jlyh.js sunroofopen/sunroofclose` - 控制天窗
- `jlyh.js sunshadeopen/sunshadeclose` - 控制遮阳帘
- `jlyh.js windowslightopen` - 微开车窗
- `jlyh.js windowfullopen` - 全开车窗
- `jlyh.js windowclose` - 关闭车窗
- `jlyh.js steerwheelheaton/steerwheelheatoff` - 方向盘加热开/关
- `jlyh.js seatheatfl/seatheatfr [level]` - 主驾/副驾座椅加热（level=0~3，不填默认 3）
- `jlyh.js seatventfl/seatventfr [level]` - 主驾/副驾座椅通风（level=0~3，不填默认 3）
- `jlyh.js rapidheat/rapidcool` - 极速升温/降温
- `jlyh.js engineon` - 远程启动引擎（云端不提供远程熄火）

### 3. 通知设置
- `Notify = 0` 默认通知；`Notify = 1` 强制开启；`Notify = 2` 强制关闭
- 命令行：`jlyh.js notify=1` / `jlyh.js notify=2`
- `sendNotify.js` 当前是占位实现，需要其它通知渠道时自行实现

### 4. MQTT 配置
1. 修改脚本里的 MQTT 地址、端口和状态更新间隔（默认 60 秒）
2. HomeAssistant 添加 MQTT 代理并配置 MQTT 客户端
3. 启动 `jlyh.js mqtt` 后会自动发现实体

#### MQTT 支持的功能
- 实时监控：车内外温度、电池电量/充电状态、车内 PM2.5、总里程/续航、各种车门/车窗/后备箱/座椅/方向盘状态等
- 远程控制：哨兵模式、车锁、后备箱解锁/上锁、空调（含温度调节）、除霜、空气净化、天窗、遮阳帘、车窗、闪灯鸣笛、极速升温/降温、方向盘加热、主/副驾座椅加热/通风、远程启动引擎、车辆端充电启停、充电上限设置
- HomeKit 通过 HomeAssistant 实体桥接；切换后端网关不需要改 HomeKit 配置

### 5. 社区定时发布器（可选）
`community/publish.js` 按 `queue.json` 中的 `scheduledAt` 发布动态，并每 6 小时回采一次互动数据。

```bash
cp community/queue.example.json community/queue.json
# 按 queue 格式填入文章、topicId、scheduledAt
```

- 与 `jlyh.js` 共用 `jlyh` 环境变量和 `geely.env`
- 没有到期文章、也没有到 6 小时互动回采时，只输出 `NO_WORK`，不会刷新登录 token
- 定时器示例：`deploy/geely-community.timer`（每 5 分钟检查一次）

### 6. systemd 部署（N1 / Linux）
把文件放到 `/home/isummer/geely/`（路径不同时自行修改 service 里的路径），例如：

```text
/home/isummer/geely/
  jlyh.js
  get_token.py
  sendNotify.js
  package.json
  geely.env            # 本地私密，不提交
  community/publish.js
  community/queue.json # 本地私密，不提交
```

安装服务：

```bash
cp deploy/geely-mqtt.service ~/.config/systemd/user/
cp deploy/geely-community.service ~/.config/systemd/user/
cp deploy/geely-community.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now geely-mqtt.service
systemctl --user enable --now geely-community.timer
```

`get_token.py` 默认从 `/opt/docker/qinglong/ql/db/database.sqlite` 读取青龙的 `jlyh` 变量，可通过 `QINGLONG_DB` 覆盖。

## 2026-12 更新
- 适配吉利银河 App 2.0 新版网关 `https://iov-service-galaxy.geely.com`：状态、能力、车锁/后备箱、车窗、空调、除霜、净化、方向盘、座椅、极速升降、哨兵、驻车图片、SOC 查询等全部车控请求都走新网关。
- 不再调用旧网关：`myList` 改用 `JLYH_VIN` 环境变量；`deviceinfo` 在新版网关没有对应接口，已停用旧 `carAdapter` 调用。
- 修复 App 2.0 签到前要求先完成社区内容点赞（`USER_SIGN_000026`）：签到前自动确保文章已点赞。
- 签到流程增加每日盲盒自动开箱：处理 `sign/add` 返回的 `mysteryBoxPops`，并查询 `getBaseData` 补开历史未开启盲盒；开箱结果（`prizeContent` / `prizeType`）写入日志。
- 性能：盲盒开箱间隔从 1 秒降到 100 毫秒；车辆状态刷新将 `controlstatus`/`switchstatus`/`getLastSoc` 改为并发请求，缩短状态刷新和 MQTT 启动时间。
- 后备箱参数按 App 2.0 修正为 `target=1`、`position=null`、`value=null`，只解锁尾门锁扣，不再误解锁四门。
- 修复社区定时发布脚本和 `geely-mqtt` 共用 `refreshToken` 时偶发 `user-login-invalid-expired`，导致 HomeKit 命令无反应的问题：发布器无任务不再刷新 token，MQTT 命令/状态更新前强制刷新 token。
- 方向盘加热/座椅加热/通风添加状态锁和延迟同步，避免云端 20–60 秒状态回传延迟覆盖刚设置的状态。
- 新增状态：引擎盖、加油口盖、交流/直流充电口盖、驻车舒适模式；电池维温状态沿用现有实体。
- 新增车辆端充电启停按钮和充电上限 number 实体；预约充电查询接口已实测可返回，当前无计划时 `chargingTask` 为空。

## 免责声明
- 本脚本仅供学习交流使用，请勿用于商业用途
- 使用本脚本所造成的一切后果，与作者无关
- 请遵守相关法律法规，不得用于非法用途

## 作者与来源
- 本项目基于 [suyunkai/geely-galaxy-assistant](https://github.com/suyunkai/geely-galaxy-assistant) 修改而来，原作者：suyunkai。
- 本仓库的修改与维护：isummer8。
- 感谢原项目提供的原始实现。
