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

成功返回 `data.prizeContent`、`data.prizeType`。`prizeType = 3` 是实物奖品，需要在 App 内选择收货地址，否则会失效。

## jlyh.js 逻辑

1. 签到成功后读取 `sign/add` 响应里的 `data.mysteryBoxPops[]`，逐个调用 `openMysteryBox`
2. 再调用 `getBaseData`，找出 `userMysteryBoxId` 存在且 `mysteryBoxOpenState != 1` 的盲盒补开
3. 已签到的日期也会执行第 2 步，避免 App 或之前脚本签到后漏开盲盒
4. 每开一个盲盒间隔 1 秒，开箱结果写入日志
