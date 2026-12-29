# OpenCode Go 额度

一个很小的 DSH Go / DSH Web / DSH Desktop 插件，用于查看当前 OpenCode Go 订阅的 **5 小时、周、月** 三个额度窗口的用量与余量。

> 这是一个第三方、非官方的社区插件，与 OpenCode 没有关联，也未获得 OpenCode 的认可或背书。

## 功能

- **输入框上方状态条（DSH Go）**：显示如 `已用5时2% 周22% 月45%` 的一行摘要。
- **圆盘面板（DSH Go）**：三个绿色圆环分别显示三个窗口的余量百分比，下方保留已用百分比和重置时间，支持手动刷新。
- **设置页（DSH Web / DSH Desktop）**：在设置中的「Go 额度」页显示同样的三个余量圆盘、已用百分比、重置时间和刷新按钮。
- 数据全部只用百分比展示，不做金额换算。

## 数据来源

插件只读取 OpenCode Go 官方用量接口：

```
GET https://opencode.ai/zen/go/v1/usage
```

该接口返回 5 小时滚动窗口、周窗口和月窗口的已用百分比及重置时间。接口不提供金额数据，因此本插件也不显示金额。

## 密钥

插件不内置任何密钥，也不会在视图、网页响应或日志中返回密钥值。密钥按以下顺序从 DSH 凭据服务读取，读不到时再尝试同名的环境变量：

1. `CUSTOM_ZY_GO_API_KEY`
2. `OPENCODE_GO_API_KEY`
3. `OPENCODE_API_KEY`

读取到的密钥只用于向 `opencode.ai` 发起点数量请求。

## 安装

- 在 DSH Go 的插件市场或 DSH Desktop 的插件管理中安装 `dsh-opencode-quota-rings`。
- 也可以在本机执行：

```sh
dsh plugin --profile web add dsh-opencode-quota-rings
```

安装或更新后，如宿主提示需要重启引擎，请重启对应引擎。

## 使用

- **DSH Go**：输入框上方的状态条会显示摘要；点按状态条，或在「插件」页签 / 「全部功能」打开「Go 额度」面板。
- **DSH Web / Desktop**：打开设置，进入「Go 额度」。

## 性能

- 单文件宿主代码 + 单文件浏览器代码，零运行时依赖，不打包 `node_modules`。
- 只在状态条、原生面板或设置页被订阅时取数；关闭后清理定时器。
- 每 5 分钟刷新一次，宿主侧有 60 秒缓存，并发请求合并为一次。
- 浏览器设置页卸载时清理定时器。

## 已知限制

- 接口只返回百分比，不提供金额换算。
- 使用 DSH Go 原生面板需要较新的 DSH Go App 与桥接版本；旧 App 可能退化显示为普通进度条或不显示面板。

## 兼容性

宿主版本要求见 `package.json` 的 `engines.dsh`。插件同时提供：

- `dsh.bundle.patch`：宿主组合入口；
- `dsh.client`：DSH Web / Desktop 浏览器半侧；
- `dshGo`：DSH Go 原生状态条与面板声明。

## 许可证

MIT
