# 签到盲盒自动开箱说明

来源：吉利银河 App 2.0 内置 H5 签到页（`https://galaxy-h5.geely.com/galaxy-app-h5/pages/signIn/signIn`）。

## 接口

### 获取盲盒基础数据

```http
GET https://galaxy-app.geely.com/app/v1/sign/getBaseData
```

返回 `data.boxVos[]`，关键字段：

- `id`：盲盒模板 ID
- `title`：盲盒名称
- `mysteryBoxType`：1 循环盲盒，2 一次性盲盒
- `mysteryBoxState`：1 表示已产生可开启的盲盒
- `mysteryBoxOpenState`：1 表示已经开启
- `userMysteryBoxId`：用户盲盒实例 ID，开启时作为 `id` 传入

### 开启盲盒

```http
POST https://galaxy-app.geely.com/app/v1/sign/openMysteryBox
```

请求体：

```json
{"id": 9194212}
```

额外请求头（H5 签到页会带）：

```text
methodType: 7
appVersion: 2.0.0
use_security: true
```

成功返回 `data.prizeContent`、`data.prizeType`。`prizeType = 3` 是实物奖品，需要在 3 天内绑定收货地址，否则会失效。

### 绑定实物奖品收货地址

```http
POST https://galaxy-app.geely.com/app/v1/sign/updateSignPrizeAddress
```

请求体：

```json
{"addressId":"<收货地址ID字符串>","id":<盲盒ID>}
```

`addressId` 是 App 收货地址里的地址 ID（字符串，避免长整型精度丢失）；`id` 是刚开启的盲盒 ID。

jlyh.js 里通过可选环境变量 `JLYH_SIGN_ADDRESS_ID` 配置；`prizeType = 3` 时自动绑定。账号没有地址时先通过 `GET /api/v1/address/paging?pageNo=1` 查现有地址，缺少再用 `POST /api/v1/address/create` 创建。

## jlyh.js 逻辑

1. 签到成功后读取 `sign/add` 响应里的 `data.mysteryBoxPops[]`，逐个调用 `openMysteryBox`
2. 再调用 `getBaseData`，找出 `userMysteryBoxId` 存在且 `mysteryBoxOpenState != 1` 的盲盒补开
3. 已签到的日期也会执行第 2 步，避免 App 或之前脚本签到后漏开盲盒
4. 每开一个盲盒间隔 1 秒，开箱结果写入日志
