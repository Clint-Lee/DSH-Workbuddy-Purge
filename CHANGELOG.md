## 1.9.27 — 离线模型表补齐当前 Hy4 模型 ID

v1.9.26 的读取时别名迁移只在目录里存在新 id 时生效；离线 fallback 表仍只有旧 hy4free，所以断网或拉目录失败时看不到 hy4flash-free。本版把当前上游 id（hy4std / hy4flash-free / hy4flash）补进内置表，同时保留 hy4free 兼容旧网关。

发同事的包：dist/DSH-Workbuddy-Purge-v1.9.27.zip。

---
## 1.9.26 — 上游模型改名 hy4free → hy4flash-free 自动迁移

### 根因与修复

上游把免费模型 id 从 hy4free 改成了 hy4flash-free。已保存的 enabledModelIds 里仍是旧 id，旧的 isible() 按字面过滤，导致新 id 被隐藏、卡片显示“内置列表（离线）/ 没读到网关模型表”。

现在 isible() 做读取时迁移：仅当旧 id 在当前目录里不存在、且新 id 存在时，把旧 id 自动替换为新 id；旧网关仍提供旧 id 时保持原样。用户无需手改配置，同事的旧配置也能自动适配。

### 分发包

- dist/DSH-Workbuddy-Purge-v1.9.26.zip
- dist/DSH-Workbuddy-Purge-v1.9.26-linux.sh

---
## 1.9.25 — 死号复活改用 chat 探活，修复「检测正常、一发消息就失效」

### 根因

v1.9.23 的 5 分钟自动复活用 etchCredits（billing 域）验证，但账单接口成功不代表 chat 域可用：被上游限制的账号可以读积分、chat 却 401。于是探活把死号放回池子 → 下一个请求撞上它 → 再标 dead，死循环，表现为“检测时正常、一发消息就变红”。

另外 web-status 正常分支也在 etchCredits 成功时清 dead 标记，同样把“账单可用但 chat 不可用”的账号误复活。

### 修复

- 新增 UpstreamClient.probeChat(credential, modelId)：发一条 max_tokens: 1 的最小 chat 请求并立即中断，只认 HTTP 200。
- 5 分钟自动复活改用 probeChat；只有 chat 真能用才清死标记。
- web-status 正常分支不再用 etchCredits 成功清 dead 标记（只刷新积分显示）。
- session_dead 处理仍保留：401 时强制刷新一次 token，刷新失败/不变 → 标 dead 轮换下一账号。

### 分发包

- dist/DSH-Workbuddy-Purge-v1.9.25.zip
- dist/DSH-Workbuddy-Purge-v1.9.25-linux.sh

---
## 1.9.24 — 静态目录补 reasoning 档位，修复 UNSUPPORTED_REASONING_EFFORT "max"

### 根因

上游拉取模型目录失败（如账号被拒导致 401）时，插件退回静态 fallback 目录；该表没有 supportedEfforts，host 侧对 profile 默认 easoningEffort: max 的校验直接抛 UNSUPPORTED_REASONING_EFFORT——即使真实模型支持 max。

### 修复

静态目录为实测支持 reasoning 的模型补上真实档位（deepseek-v4.1-flash / glm-5.3 / glm-5.3-flash = low/high/max，hy4-preview / hy4free = high），fallback 时 effort 校验不再错杀。

同时：WorkBuddy 可执行文件探测支持注入"运行进程"来源并新增测试（运行进程 > 注册表 > 推测），pp-location 测试套件同步更新。

### 分发包

- dist/DSH-Workbuddy-Purge-v1.9.24.zip
- dist/DSH-Workbuddy-Purge-v1.9.24-linux.sh

---
## 1.9.23 — 凭据失效自动恢复 + 后台任务不再扣 DSH 余额

### 这次修的根因（对照 dsh-xdpool 与原 dsh-workbuddy-connect 源码）

1. **重新登录后仍显示「登录已被拒绝」**
   - 根因一：`poolWebStatus` 对 dead 账号完全跳过探测，而唯一能清死标记的 `fetchCredits` 成功路径因此永远跑不到 → 死锁。
   - 根因二：dead 标记清零只在 `isFresher()` 为真时执行；当插件自己的 `refreshed` 副本按签发时间压过桌面端重新登录的 live 文件时，新 token 永远用不上。
   - 修复：
     - 扫描时：dead 账号只要 live 文件里的 token 发生变化，就立即采用并清死标记（不再被 refreshed 副本挡住）。
     - 卡片状态轮询时：dead 账号每 5 分钟做一次只读探活（`fetchCredits`），成功即自动复活，失败保持。参考 dsh-xdpool 的 `reviveBenched` 思路。
     - 点「重新检测账号」/`rescan`：清密钥失败缓存 + 清全部 sticky 死标记，立即重扫。
2. **用 WorkBuddy 模型却持续扣 DSH 充值余额**
   - 根因：模型池本身 `cost: NO_COST` + `INERT_AUTH` + loopback shim 三件套不扣 DSH 余额；但 DSH 的**会话标题与压缩摘要**是后台 LLM 调用，默认继承「当前请求路由」，首条消息在默认模型仍是 `deepseek-account` 时会落到官方账号，持续扣 DSH 余额。
   - 修复：在 bundle 的 `cordis.patch.yml` 里把 `session-title-llm` 与 `compaction-basic` 的 provider/model 固定到 WorkBuddy 池的免费模型（`workbuddy-xdpool` / `hy4flash-free`）。若池里暂无账号，标题退回确定性标题，不扣费。
3. 测试：新增 `tests/credential-dead-revival.test.ts`，全量 41 个测试文件 / 470 个用例通过。

### 分发包

- Windows 一键 zip 更新到 `dist/DSH-Workbuddy-Purge-v1.9.23.zip`。
- Linux / macOS 自解压安装器更新到 `dist/DSH-Workbuddy-Purge-v1.9.23-linux.sh`。
- 旧版 v1.9.20–v1.9.22 安装包从 `dist` 移除。

---

## 1.9.22 — 一键安装强制覆盖旧副本，解决别人装完仍报图片错误

### 这次修的是什么

1.9.21 的包本身已经包含图片请求与国际版 11128 修复，但别人机器上 DSH 仍可能通过 `%USERPROFILE%\.dsh` 下的旧 `node_modules` / `.pnpm` / 旧解压目录副本加载旧的 `lib/index.js`。结果是：一键脚本显示安装成功，实际发图片仍报 `maxImageBytes` 或 11128。

1.9.22 做三件事：

1. **安装包自检**：一键脚本安装前校验包版本 >= 1.9.22，并校验 `requestImageBudgetCount`、国际版会话头、`dsh-purge` 按钮对比度修复标记。旧包直接失败，不再假装安装成功。
2. **强制覆盖旧副本**：在 `%USERPROFILE%\.dsh` 全目录搜索所有 `dsh-workbuddy-xdpool/lib/index.js` 与 `dsh-purge/client.js`，用新包内容覆盖，确保 DSH 无论从 junction 还是旧副本解析，拿到的都是修复版。
3. **同步 Linux/macOS 脚本**：自解压安装器同样做版本校验和旧副本覆盖。
4. **修复安装脚本编码**：`install.ps1` 恢复为带 BOM 的 UTF-8，避免 Windows PowerShell 5.1 按 GBK 解码中文注释导致语法错误。覆盖列表同时包含主 `lib/client.js`、`lib/bin.js`、`cordis.patch.yml`、purge 的 `cordis.patch.yml` 与两份 `package.json`。
5. **默认无需用户打开 WorkBuddy**：插件对已安装客户端做有界递归搜索（国内版 / 国际版 / 中文与常见安装目录），并用无界面的 `ELECTRON_RUN_AS_NODE` 方式向 `WorkBuddy.exe` 读取内置密钥；不需要打开 WorkBuddy UI，也不需要设置 `WORKBUDDY_APP_EXECUTABLE`。只有真正找不到客户端时才在凭据跳过原因里提示“客户端未安装或不在可自动识别路径”。点「重新检测账号」会清除密钥失败缓存并立即重试。

---

## 1.9.21 — 修复图片上传与国际版 11128，并修正 dsh-purge 按钮白底白字

### 这次修的三个问题

1. **发图片报 `Image request maxImageBytes must be a positive integer.`**
   - DSH 0.3.0-rc.2 的 `dsh-llm-pi-ai` 需要 `requestImageBudgetCount`；插件 profile 缺这一项时，单图字节预算会算成 `NaN`。
   - 现在在 adapter 请求配置里补上 `requestImageBudgetCount: 20`。
2. **国际版模型返回 `400 / 11128 request illegal`**
   - 国际版网关要求官方客户端的会话请求头，并要求首条消息是 `system`。
   - 现在 chat 请求会生成并附带 `X-Conversation-ID` / `X-Conversation-Request-ID` / `X-Conversation-Message-ID` / `X-Request-ID`，并确保首条消息为 `system`。
   - 国际版路由不再把 system 指令降级成 user 消息，避免再次触发 11128。
3. **dsh-purge 样式：按钮白色看不见**
   - 根因：深色主题下 primary 按钮背景取 `label-primary`，文字又固定 `#fff`，形成白底白字。
   - 现在新增 `--dshp-on-accent`，深色主题下按钮文字改为深色，浅色主题保持白色，按钮可读。

### 分发包

- Windows 一键 zip 更新到 `dist/DSH-Workbuddy-Purge-v1.9.21.zip`。
- Linux / macOS 自解压安装脚本更新到 `dist/DSH-Workbuddy-Purge-v1.9.21-linux.sh`。
- 两个包都包含修复后的 `lib/index.js` 与 `packages/dsh-purge/client.js`。

---

## 1.9.20 — Hy4 保存后立刻出现在模型选择器，dist 增加 Linux 一键安装

### 这次修的是什么

截图里的现象：插件设置里 **Hy4 / `hy4free` 已经勾选并保存（已启用 4 / 16）**，
但对话的模型选择器里只有 WorkBuddy XD Pool（国内版 / 国际版）下的
DeepSeek-V4.1-Flash、GLM-5.3、GLM-5.3-Flash，没有 Hy4。

三个原因叠在一起：

1. **宿主按 provider 缓存模型列表。** `applyConfigFromSource()` 只更新了插件自己的
   `WorkBuddyCatalog`，没有让两个 adapter 的 profile 失效；宿主下一次问
   `listModels(provider)` 时仍返回旧列表。现在保存配置时直接
   `invalidateCatalog()`，下一次打开选择器就是新列表，不用重启 DSH。
2. **双区选择不同步。** 设置卡片按 CN / 国际版分 tab，而 DSH 选择器会分别问
   `workbuddy-xdpool` 与 `workbuddy-xdpool-global`。保存当前 tab 时现在同时把
   同一份 `enabledModelIds / imageModelIds / contextBudgets` 镜像到另一个区，
   避免一个 provider 仍停留在旧选择上。
3. **离线兜底表缺少真实网关 id。** 网关给的是 `hy4free`，内置表原来只有
   `hy4-preview`。首次拉模型表失败 / 尚未拉到时，已勾选的 `hy4free` 会被过滤掉。
   现在静态表补上 `Hy4 / hy4free`（960K 上下文、64K 输出、免费），并在卡片上
   标明当前使用的是内置列表。

### 分发包

- Windows 一键 zip 更新到 `dist/DSH-Workbuddy-Purge-v1.9.20.zip`。
- 新增 Linux / macOS 一键安装：`dist/DSH-Workbuddy-Purge-v1.9.20-linux.sh`，
  自解压后执行 `bash install-linux.sh` 即可；脚本也会放进 Windows zip，
  方便一份包覆盖两种系统。
- `install-linux.sh` 用 symlink 替代 Windows junction，注册 profile 依赖与
  bundles，回读校验 JSON（无 BOM），并清理历史独立 `dsh-purge` Loader 条目。

### 验证

- `pnpm run build`（Node 22）：`lib/client.js`、`lib/index.js`、`lib/bin.js`、
  `lib/index.d.ts` 全部重建。
- `pnpm exec tsc -p tsconfig.json --noEmit` / `pnpm exec tsc -p tsconfig.client.json --noEmit`：通过。
- `pnpm exec vitest run --reporter=dot`：40 个测试文件 / 468 个用例通过。
- Windows zip、Linux 自解压包均包含修复后的 `lib/client.js` 与 `lib/index.js`。

## 1.9.19 — 新版 DSH 不再报 unknown prompt variable "{{cwd}}"

同事那边装的是较新的 DSH 宿主，不管选哪个 WorkBuddy 模型，每一轮都在开头直接失败：

```
unknown prompt variable "{{cwd}}" in section "deployment:persona-suffix";
registered variables: provider, model
```

本机 DSH 0.2.0-rc.2 一直正常，所以之前没复现出来。

### 根因：宿主把 `cwd` 变量删了，插件还在写 `{{cwd}}`

- `@deepseek-ai/dsh-agent-loop` 从 `0.2.1-alpha.2` 起不再调用
  `ctx.systemPrompt.variable("cwd", ...)`，变量表只剩 `provider` / `model`。
  `0.2.0-rc.2` 及更早是三者都注册（本机就是这一档）。
- `@deepseek-ai/dsh-system-prompt` 的 `interpolate()` 遇到未注册变量不是跳过而是
  **直接 throw**：`throw new Error(\`unknown prompt variable "{{${name}}}" in ${kind} "${input.name}"; registered variables: ...\`)`。
  `renderPrompt()` 对每个 section 都跑一遍（`interpolate: false` 的段除外），整轮请求因此挂掉。
- 我们 bundle 的 `cordis.patch.yml` 里写了
  `personaSuffix: Your working directory is {{cwd}}.`，段名正是
  `deployment:persona-suffix` —— 截图里报错的那一段。这段是合并 dsh-purge 破甲时带进来的；
  参考项目 `XDTrees/dsh-xdpool` 的 `cordis.patch.yml` 全仓没有 `{{cwd}}`，本身不受影响。
- 只改这一行还不够：`packages/dsh-purge/lib/identity.js` 运行时的
  `overlayOfficialIdentity()` / `stripHarnessPersona()` 也会把带 `{{cwd}}` 的官方身份句
  重新塞回 assembly，用户自己的 `prompt-inject.md`、别的插件、宿主旧 preset 同样可能带。

### 修法：两层，且都无条件生效

1. **配置层**：根 `cordis.patch.yml` 与 `packages/dsh-purge/cordis.patch.yml` 的
   `personaSuffix` 都改成 `""`，不再让宿主插这段。
2. **组装出口按宿主真实变量表清洗**（`packages/dsh-purge/lib/identity.js`）：
   `rewritePromptAssembly()` 在返回前，对**所有** sections 与 contexts 走一遍
   `sanitizeVariablesInText(text, assembled.variables, cwd)`：
   - 已注册的变量（`{{provider}}`、`{{model}}`）原样保留；
   - `{{cwd}}` 用 `cwdOfContext(context)` 取到的真实工作目录字面替换
     （取不到时退 `[workspace]`）；
   - 其它任何未注册变量改写成 `{ {name}}`，不会变成 live token；
   - `interpolate: false` 的段宿主本来就不检查，保持不动。
   `escapeDshInterpolation()` 也改成先物化再拆非法 `{{`。
   这条路径走 `system-prompt/assemble` 钩子，插件一加载就生效，且
   `rewriteLiveAssembly()` 在破甲开关关闭时仍然调用它 —— 不依赖「应用补丁」按钮，
   不依赖用户做任何操作。

没有去给宿主的 `interpolate()` 加降级补丁：`cordis.patch.yml` 里
`autoApplyOnStart: false`，用户不点 Apply 就不生效，而在新版宿主上 pattern 对不上
还会挂一条永久 pending —— 那正是要避免的新问题。

### 测试

新增 `tests/purge-cwd-prompt.test.ts` 12 例：物化单次/多次/`[workspace]` 兜底、
保留 `{{model}}`/`{{provider}}`、未知变量降级、变量表缺失回退、`cwdOfContext` 取值链，
以及按 0.2.1 形状构造的 assembly（只有 `provider`/`model`）经
`rewritePromptAssembly()` 后所有段与上下文都不含 `{{cwd}}`、含真实 CWD、不改原对象、
第三方段同样被清洗。全量 **40 个测试文件 / 466 例通过**，`tsc --noEmit` 干净。

### 升级

完全退出 DSH → 用「立即更新」或重装本版 zip → 重开即可，不用重新登录 WorkBuddy 账号，
`~/.dsh/.workbuddy-xdpool/accounts.json` 不受影响。0.2.0-rc.2 的老宿主同样兼容
（`{{cwd}}` 现在被插件自己填成字面路径，不再交给宿主插值）。

---

## 1.9.18 — 并发扫描不再覆盖 roster，账号离池会留日志

1.9.17 把账号清单落盘之后，还有一条**能把账号从这个清单里弄丢**的路径，这一版堵掉。

### 问题：`scan()` 可以被同时跑两份

触发扫描的地方不止一处：卡片每轮轮询状态（`src/web-status.ts:636`）、启动时拉模型目录
（`src/index.ts:602`）、再拉一次目录（`src/index.ts:1199`）、取消忽略后（`src/index.ts:1021`）、
手动「重新检测」（`src/index.ts:1052`），还有 `acquire()` 发现池里没有可用账号时
（`src/accounts.ts` 内两处 `await this.scan()`）。同一时刻进来两个扫描时，两者都各自在
**开始时**读 roster，各自合并、各自写回：慢的那个写完，就用自己那份更旧的画面覆盖掉
快的那个刚写进去的账号——而之后每一次扫描都会从这份更短的清单读起，账号就永久没了。

### 修法

- **`scan()` 改为 single-flight**：正在跑的时候，后来的调用直接 `await` 同一个 Promise，
  一段时间内只有一次真正的扫描。是消除交叠，而不是去调和两次写入。
  失败时也会清掉 in-flight 标记，一次坏扫描不会把后续每次扫描都堵住。
  实现上是公开的 `scan()` 只做去重包装，真正的逻辑搬到私有 `scanOnce()`。
- **roster 缩水会点名打日志**：
  `dsh-workbuddy-xdpool: N account(s) left the pool and were removed from the roster: <ids>. An account only leaves when it is ignored or its refresh window has closed.`
  缩水本身是合法的（用户点了「移出池子」，或者该账号 refresh 窗口已经关闭），但它和当初
  那个 bug 的表现完全一致；留一行日志，下次再有人说「又少了一个号」，看日志就能分清是
  策略还是缺陷。

### 测试

`tests/account-store.test.ts` 增加 3 个用例（共 15 例）：并发四连 `scan()` 拿到的是同一次
运行的结果、「磁盘只剩当前登录账号」时连发扫描后 roster 里仍然是两个账号、以及把账号
移出池子后必须点名报告离开的 id。全量 39 个测试文件 / 454 例通过。

---

## 1.9.17 — 账号清单落盘：第二天重启不再丢号

朋友那边复现得很稳定：同一台机器登录两个 WorkBuddy 账号，第一天池里两个都在，
自动签到也跑得动；**第二天再打开 DSH 只剩一个账号，另一个要重新登录**。卸载重装、
重新登两个号，第三天照样掉一个。

### 根因：池里只持久化了 token，没有持久化「账号清单」

WorkBuddy 桌面端在 `…/CodeBuddyExtension/Data/Public/auth/` 下只保留**当前登录**那个
`workbuddy-desktop.info`，切换登录时旧账号被写成时间戳快照，之后随时可能被清掉。
插件这边的 `scan()` 每次都只从这些文件里重新发现账号，而唯一写盘的东西是
`refreshed/<id>.info`——它只在 **refresh token 成功续期之后**才落盘。

于是没被续期过的账号（比如当天只是登录进池、还没轮到它跑任务的那个）**只活在内存里**，
DSH 一重启就消失。本机能一直看到两个号，纯粹是因为这台机器的 auth 目录里恰好还留着
另一个账号的历史快照文件；新装的机器没这些快照，第二天必掉。跟我们自己的 token 有效期
无关（实测那几个 `refreshExpires` 都在 2027 年，第二天远没到期）。

### 修法：`$DSH_HOME/.workbuddy-xdpool/accounts.json` 记一份账号清单

新增 `src/account-store.ts`，`scan()` 每次扫完把整池（连凭据）写进 roster，扫之前再从
roster 把磁盘上已经没有的账号**召回**：

- **召回不设「池子为空才召回」的门控**。参考实现踩过这个坑：只要还有一个 `.info` 在，
  这种"部分账号有文件、部分没有"的**正常状态**就会跳过 roster，然后拿这次扫到的子集
  覆盖写回，没有文件的那个账号被从磁盘上抹掉（对应上游 issue #117，6 账号池丢了
  2299 积分的最高余额账号）。
- **roster 里的副本永远比不过磁盘上的真文件**。召回项的 `sourcePath` 指向 roster 自身，
  `compareFreshness` 里加了一条最高优先级的判定：来源是 roster 的一律排在真实 auth 文件
  之后。所以重新登录拿到的新 token 一定赢，不会被旧副本按回去。
- **过期的副本不再召回**：`isRosterEntryUsable()` 要求 access token 没过期，或者
  refresh 窗口还开着；两个都过期就丢掉这一条，而不是让池里挂个必然 401 的死号。
- **无变化不写盘**：`rosterSignature()` 对比 id/label/accessToken/refreshToken/expiresAt/
  lastRefreshAt，两次扫描结果一样就跳过写入（实测第二次启动 roster 字节数不变），
  不会在每次 `scan()` 都触发一次磁盘写。
- 坏 JSON、缺字段、非数组一律降级成空清单并从下一次扫描自愈；被「移出池子」（ignored）
  的账号不会被 roster 复活。

CLI 和网页卡片看的是同一份 roster（`createCore()` 传 `persistent: true`），
所以 `dsh-workbuddy-xdpool status` 里也能看到已经不在磁盘上的老账号。

> 这个文件里存的是 token 明文，和 `refreshed/<id>.info` 一直以来的做法一致 ——
> 都在 `%USERPROFILE%\.dsh\.workbuddy-xdpool\` 下，属于当前用户的私有目录。
> 桌面端的 `.info` 从 5.6.0 起是加密的，但插件要能在重启后还原账号，就必须持有
> 可用的凭据；删掉这个目录只会让下次启动少召回几个账号，不影响桌面端登录。

### 测试

新增 `tests/account-store.test.ts`（12 例），钉住了六条契约：没有 `.info` 的账号跨重启
仍在、只扫到 live 文件时 roster 不缩水、roster 不压过磁盘凭据、坏 roster 降级为空、
ignored 不复活、双窗口都过期的条目被丢弃。全量 39 个测试文件 / 451 例通过。

> **升级后要完全退出 DSH 再打开**（不是关窗口，是退出进程）。第一次启动会把现有账号
> 写进 `~/.dsh/.workbuddy-xdpool/accounts.json`，之后每次启动都从这份清单补齐。

---

## 1.9.16 — GitHub 连不上时，「检查更新」走镜像重试

朋友的机器上 `pnpm add https://github.com/...` 直接报了
`ERR_PNPM_GIT_RESOLVE_FAILED`，同一台机器上 `raw.githubusercontent.com` 和
`codeload.github.com` 也连不通 —— 这是网络，不是插件。但插件里那个更新按钮在
这种环境下会一起失效，问题就变成"插件自己也没法自救"。

### 装的时候

安装这一步由 DSH 调 pnpm 完成，`git ls-remote` 连不上就是连不上，插件管不到。
两条出路写在 README 里了：给 git/pnpm 配代理，或者退回 zip 一键脚本。

### 更新的时候（这一版修的）

原来 `checkForUpdate` 和 overlay 下载都只认一个直连地址，连不上就整条失败。
现在两个地址都改成**先直连、失败后按顺序试镜像**：

```
https://gh-proxy.com/<原 URL>
https://ghproxy.net/<原 URL>
```

- 直连成功就只用直连，**不碰任何第三方**（能上网的人不受影响，也不会多绕一跳）
- 直连抛异常才换镜像；镜像返回非 2xx 会记下来继续试下一个，最后一个答案才算数
- 测试钉住了这两条：一条证明直连失败后会打到 `UPDATE_MIRRORS[0]`，
  一条证明直连成功时 `fetch` 只被调用一次

> 为什么不用 api.github.com：未认证调用在本机直接 403
> （`API rate limit exceeded`），这条路从一开始就没法用。

---

## 1.9.15 — 默认推荐链接安装：一个包，装完自己就能查更新

这一版没有改代码逻辑，改的是**别人该怎么装、装完怎么更新**这件事的说法 ——
因为之前 README 把「一键脚本」写成推荐方式，而实际上链接安装早就能拿到完整能力了，
而且更新按钮在链接安装的快照上已经实测可用（1.9.13 修的那条路）。

### 安装章节整体重排

「方式 A：在 DSH 客户端里粘贴仓库链接」升为第一推荐，「方式 B：一键脚本」降为第二。

链接安装的具体说明：

1. 设置 → 插件 → 添加插件，粘贴 `https://github.com/Clint-Lee/DSH-Workbuddy-Purge`
2. **完全退出 DSH 再打开**（桌面宿主没有 hmr，插件安装永远是 `restart-required`）
3. 积分池和破甲同时到位 —— purge 的文件本来就在仓库里（`packages/dsh-purge/`），
   挂载关系由本包自己的 `cordis.patch.yml` 负责，不需要再单独装一次 `dsh-purge`
4. 以后更新不用再碰链接：聊天顶栏点 **WorkBuddy 积分池** → 检查更新 → 立即更新

> DSH 的插件管理器本身没有更新功能 —— `@deepseek-ai/dsh-plugin-manager` 只有
> `runPnpm(["add", ...])` 和 `runPnpm(["remove", ...])`，重复粘同一条链接会因为
> lockfile 已钉住 commit 而判定「没有变更」并抛 `ambiguous-install`。
> 所以顶栏那个按钮是链接安装唯一的更新入口，这也是为什么值得把它说清楚。

### 链接安装的更新路径是怎么走的

`installKind` 看安装目录里有没有 `.git`：

- **有 `.git`**（一键脚本的 junction 指向 git 工作副本）→ `git pull --ff-only origin main`
- **没有 `.git`**（pnpm 快照，链接安装）→ 从 `codeload.github.com` 下 tarball，
  校验 5 个必需文件都在 → 旧 `lib` / `packages` / `assets` 和 8 个单文件 `rename` 进
  `update-backup-<时间戳>/` → 拷回新的。只保留最近 2 份备份。

第二条路就是 1.9.13 修的那条（原来用外部 `tar`，被 `一键安装.bat` 的中文名卡住整包失败）。

### 实测

真实链接安装快照（1.9.10，无 `.git`）走完整流程：

```
before: 1.9.10
check : latestVersion 1.9.14, upToDate false
apply : mode overlay, from 1.9.10 → to 1.9.14, restartRequired true
after : 1.9.14
```

更新后 `node_modules` 幸存、`lib/index.js`、`lib/client.js`、`cordis.patch.yml`、
`一键安装.bat`、`packages/dsh-purge/lib/index.js`、`redteam/package.json`、
`client.js` 全部在位；备份目录里是更新前的 11 项。

---

## 1.9.14 — 「有 1 个凭据文件读不出来」其实是误报

截图里那行琥珀色警告，说的是一个**已经加载成功的账号**。用户两个号都刚重新登录过，却被告知
登录已过期 —— 这不是信息不足，是错误信息。

### 为什么会出现

WorkBuddy 桌面端的 `auth` 目录是**只追加**的：每次登录都写一个新文件，
旧文件永远不删。所以同一个账号在磁盘上通常有好几份：

| 文件 | 账号 | 令牌到期 | refresh 窗口 |
|---|---|---|---|
| `...2026-10-11T01-50-53...info` | 丶Clint | 11-08 已过期 | **11-10 01:50 已关** |
| `...2026-11-10T06-26-16...info` | 丶Clint（同一个 uin） | 12-10 | 2027-01-09 |

1.9.9 起，refresh 窗口已关的文件会被明确跳过并标成 `expiredRefresh` —— 这个诊断本身是对的，
之前它会伪装成「不是凭据文件」。但**判断标准错了**：一个被跳过的文件不代表有问题，
如果那个账号已经从另一份更新的文件里成功加载，这份旧快照就只是一具历史尸体。

于是「2 个账号 · 0 个冷却中」下面挂着「登录已过期 —— 重新登录一次」，
指向一个正在正常工作的账号。

### 怎么修的

跳过列表里，只有**该账号没有从任何其他文件加载成功**时才保留。实现上：
扫描完拿到已加载的 id 集合，对每条 skipped 记录用 `cheapIdentityIdFromFile`
（只读明文的 `uin`/`uid`，不解密、不再 spawn 桌面端）算出它属于哪个账号，
id 已在集合里就丢弃这条记录。

两个方向都写了测试（`tests/account-discovery.test.ts` 新增 2 项）：

- 同一账号有旧死文件 + 新活文件 → 加载 1 个账号，**0 条警告**；
- 只有一个只存在于死文件里的账号 → 仍然警告，理由是 `expiredRefresh`，
  且带 `refreshExpiredAtMs`。

第二个方向是有意保留的：真正丢了授权必须说出来，不能为了让界面干净而闭嘴。

## 1.9.13 — 让「立即更新」在链接安装的机器上真的能用

1.9.11 加的更新按钮有两条路：仓库安装（有 `.git`）走 `git pull`，链接安装（pnpm 快照，没有 `.git`）
走 tarball 覆盖。第二条路**在这台机器上从来没成功过**，而我当时只测了第一条。

### 坏在哪

覆盖路径原来调 `tar -xzf` 解 GitHub 的 tarball。Windows 自带的是 bsdtar 3.8.8，它碰到
`一键安装.bat` 和 `packages/dsh-purge/` 下的中文文档名，直接整包 abort：

```
DSH-Workbuddy-Purge-main/一键安装.bat: Invalid empty pathname: Unknown error
tar: Error exit delayed from previous errors
```

注意它**不是跳过那一个条目，是整包失败**。所以凡是用链接安装的人，点「立即更新」永远只会拿到一句
`tar failed`，一个文件都不会被替换。我自己是 junction 安装，走的是 git 那条路，所以从没撞上。

### 怎么修的

不再调外部 `tar`，改成在进程内解。`node:zlib` 的 `gunzipSync` 去 gzip 头，然后自己按 512 字节块
走 tar 结构：

- 支持 pax 扩展头（`x`/`g`，GitHub 就用这个装长文件名和非 ASCII 名）、GNU longname（`L`）、
  以及 ustar 的 `prefix` 字段。
- 只写 `typeflag` 为 `0`/`\0` 的普通文件；目录靠 `mkdir` 按需建。
- 剥掉 GitHub 的 `<repo>-<branch>/` 顶层目录 —— 顺带删掉了原来那段"取第一层再进一层"的探测代码。
- **只落白名单**：`lib/`、`packages/`、`assets/` 三个目录和 8 个具名单文件。tarball 里带
  `tests/`、`src/`、`.github/` 也不会写到磁盘上。
- 含 `..` 的路径直接丢弃。

安全性没有退步：仍然是「先下到临时文件 → 解到临时目录 → 校验 5 个必需文件都在 → 才动现场」，
失败时安装目录一个字节都不变。

### 验证

- 新增 5 项测试（`tests/update-source.test.ts` 的 `extractTarballEntries`）：中文名解包、
  剥顶层、白名单过滤、拒绝路径穿越、未压缩 tar。第二项第一次跑是红的，原因是我自己造的 pax
  记录用字符数当字节数算了（`一键安装` 是 4 个字符 12 个字节），已改成按 Buffer 长度算。
- **真实网络端到端**：造一个没有 `.git` 的伪快照（版本 1.9.0），跑 `applyUpdate`：
  `1.9.0 → 1.9.13`，`mode: overlay`，备份目录生成，14 个关键文件全部到位，
  scope guard 内容正确，`src/`/`tests/` 没有泄漏。

## 1.9.12 — 把 1.9.11 搞出来的界面卡死修掉

1.9.11 有个致命 bug，是我写的：打开 DSH 之后整个界面点不动，只能点标题栏的叉号关掉。
原因在聊天顶栏那个「WorkBuddy 积分池」标签的实现里。

### 为什么会卡死

1.9.11 用 `MutationObserver` 盯着 `document.body`（`childList` + `subtree`），一有变动就把标签
重新摆一遍。而「摆一遍」这个动作**本身就是一次 childList 变动** —— 于是它观察到了自己。

单靠这一点还不至于死，真正让它死的是第二步：DSH 在流式输出时每个 token 都会重建顶栏的标签节点，
所以下一趟里「最后一个原生标签」是个**新元素**，判断成立、于是又摆一次。输出一直在流，重排就一直不停，
渲染主线程被 100% 占满 —— 界面还在重绘（所以看起来是"活着"的），但点击事件永远排不进去。
唯一还能用的是操作系统画的标题栏，所以只能关掉软件。

另一个 AI 当时给它加了 250ms 节流，能救急但**没有真正修好**：节流只限速，宿主在两次窗口之间重渲染，
循环照样永远转下去。

### 怎么修的

- **把 `MutationObserver` 整个删掉**，只留一个 1 秒的 `setInterval`。
- 每一趟开头加一道 O(1) 的闸门：**只有当「标签行节点换了」或「芯片被宿主摘掉了」才真正干活**。
  稳态下一趟只读一次 `isConnected`，**零 DOM 写入**。闸门靠的是节点身份而不是变动事件，
  所以重排永远不可能再喂自己。
- 顺带给设置页导航图标那处（`installNavIcon`，同样盯着 `document.body` 但只改属性不改结构，
  本身不会自喂）也加固了：`setAttribute` 改成先 `hasAttribute` 判断，标记行还是目标行就直接返回。
  它每趟都跑，流式输出时白白重扫整条导航没有意义。
- 新增 `tests/update-chip-watchdog.test.ts`（9 项）把这个结构性约束钉住：
  **本文件不许出现 `new MutationObserver` / `.observe`**、必须有 interval、必须有身份闸门、
  弹框三条关闭路径（scrim / ✕ / Esc）都必须存在且是 `remove()` 而不是藏起来。
  弹框是全屏 `position: fixed`，万一没被移除就是"看不见但吃掉所有点击"的第二种死法。

### 更新按钮（1.9.11 加的，本次未改）

- 「检查更新」读 `raw.githubusercontent.com/.../main/package.json` 的 `version` 与本地比。
  **刻意不用 `api.github.com`** —— 未认证请求会被限流（实测 403 `API rate limit exceeded`）。
- 「立即更新」按安装方式走两条路：仓库安装（有 `.git`）走 `git pull --ff-only origin main`；
  链接安装的快照走 codeload tarball 覆盖（先校验 5 个必需文件都在，再把旧的 `lib`/`packages`/`assets`
  和 8 个单文件 rename 进 `update-backup-<时间戳>/`，只留最近 2 份备份）。
- 更新完必须重启 DSH 才生效（桌面宿主没有 HMR）。
# Changelog

本项目的所有重要变更都会记录在此文件。

版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## 1.9.11 — 聊天顶栏的标签页，和它里面的更新按钮

以前这个插件的入口只有一个：设置面板最右边那个标签页。但「已经装好之后，想确认自己是不是最新版」是个天天会发生的小事，而为了它跑一趟设置、再记住「链接安装要先卸载再重新粘一遍」是个反复收费的摩擦。

这一版做了两件事：

### 聊天主界面顶栏多了一个标签

就是 `对话 / 上下文 / 编队` 那一排的最右边。跟 purge 的标签并排，样式复刻宿主自己的标签（13px / 500 / `padding: 0 0 9px`、行 gap 36px，所以不加水平内边距）。点它开一个弹框。

### 弹框里是「这个插件是什么」+「检查更新 / 立即更新」

- **是什么**：版本号、安装方式（仓库安装 / 链接安装）、以及本包内含的两个插件。
- **检查更新**：读 `raw.githubusercontent.com` 上 `main` 分支的 `package.json` 取 `version`。**刻意不用 `api.github.com`** —— 未认证请求实测直接被限流成 403，用它等于给所有人做一个必定失败的按钮。弹框一打开就自动检查一次，因为打开它的动机本来就是「有没有新版」。
- **立即更新**：两条路，按安装形态自动选：
  - 有 `.git`（一键脚本 + `git clone`、或直接在本仓库里跑）→ `git pull --ff-only origin main`。用 `--ff-only` 是因为这是按按钮触发的无人值守操作，产生合并冲突会留下一棵用户看不见的树。
  - 没有 `.git`（DSH 粘链接装出来的 pnpm 快照）→ 下载 `codeload.github.com/.../tar.gz/refs/heads/main`，解到临时目录，**先断言 `package.json` / `lib/index.js` / `cordis.patch.yml` / `packages/dsh-purge/lib/index.js` / `packages/dsh-purge/lib/redteam/package.json` 都在**，再把现有的 `lib`/`packages`/`assets` 和几个单文件 `rename` 进 `update-backup-<时间戳>/`，最后从暂存目录拷回来。下载或校验失败时磁盘上什么都没动；替换途中失败则备份目录就是回滚点。备份只留最新 2 份。

更新完必须重启 DSH（宿主在启动时快照 client bundle，`restartRequired: true` 会明说）。

这就是「DSH 自己不会自动更新插件」的补丁：宿主 `dsh-plugin-manager` 里没有 update 方法，设置页 UI 里 `update`/`更新` 一次都没出现；粘同一条链接连 `pnpm add` 都会因为 lockfile 钉死了 commit 而报 `ambiguous-install`。更新按钮把这套绕过去了。

### 一个版本比较的坑

`compareVersions` 必须按数字段比，不能按字符串：字符串序会认为 `1.9.9 > 1.9.10`，于是刚更新完就立刻又提示「有新版」。另外遇到第一个非数字段就停，否则 `1.9.9-rc.1` 会被解析成 `[1,9,9,0,1]` 而**高于** `1.9.9`，等于把预发布当成升级推送。

## 1.9.10 — 一个包，一条链接：purge 并进来了

以前要装两个插件才有完整能力：`dsh-workbuddy-xdpool`（积分池）+ `dsh-purge`（破甲）。从 DSH 客户端粘 GitHub 链接安装时，pnpm 只装**一个**包，所以粘链接的人一向只有积分池、没有破甲 —— 而 zip 一键脚本会同时建两条 junction，两边能力不一样。

现在根 `cordis.patch.yml` 自己把 purge 挂进来了：五条 Loader 行（`dsh-purge` + 三条 redteam）以**相对路径**指向 `./packages/dsh-purge/…`，被 `anchorInsertedPluginNames` 转成 `file:` URL。粘一条链接装完，purge 的面板、红队、破甲规则全都在。

### 为什么这样能行（三条机制，都实测过）

- **`insert` 不校验 `name`**：`applyEntryPatches` 只在 override 补丁里比对 `name`，`- insert:` 不带 `id` 时无条件追加。所以可以在本包的 patch 里塞别人的条目。
- **相对 `name` 自动锚定**：patch 文件里写 `./packages/…`，加载时按 patch 文件所在目录解析成绝对 `file:` URL，换机器、换解压路径都不用改。
- **前端靠 `package.json` 发现**：`dsh-client-modules` 从 Loader 行的文件往上找最近的 `package.json`，读它的 `dsh.client` 和 `exports["./client"]`。`lib/index.js` 往上就找到 `packages/dsh-purge/package.json`，purge 的前端因此被正确挂载。

### 顺带修掉的坑：同一个包名不能挂两条 Loader 行

三条 redteam 行的相对路径也会往上找到同一个 `packages/dsh-purge/package.json`，于是四条行都报 `packageName: dsh-purge`，`reconcilePackage` 直接抛 `resolves from multiple active Loader sources`，整个 purge 前端不加载（界面看起来就是「破甲面板没了」，而且没有任何报错弹窗）。

解法是给 `packages/dsh-purge/lib/redteam/` 放一个 `package.json` 哨兵：只声明 `name`/`type`，**不含** `dsh`、`dsh.client`、`exports`、`main`。三条 redteam 行因此解析到这个哨兵，`resolveMeta()` 返回 `null`，它们照常作为 Loader 行加载但不再抢前端归属。

**这个哨兵会被 purge 自己的自动更新删掉** —— `lib/update.js` 的 `COPY_NAMES` 里有 `"lib"`，覆盖方式是 `rm -rf lib` 再拷。所以每次宿主启动都会检查一次，缺了就补回来（`src/purge-guard.ts`，写失败只 warn，绝不阻断启动）。

### 迁移

- **一键脚本**：重跑即可，它会建 `dsh-purge` 的 junction（兼容旧装法），但把它从 `dsh.profile.bundles` 里摘掉并校验摘干净了 —— 同时启用两条会撞上面那个多源冲突。
- **粘链接装过旧版的**：先 remove 再 add（DSH 不允许对同一链接重复安装）。
- **手上有旧 profile 的**：把 `dsh-purge` 从 `dependencies` 和 `dsh.profile.bundles` 里去掉，purge 的 patch 条目也不用再在 profile 的 `cordis.patch.yml` 里重复写。
## 1.9.9 — 账号「隔天就没了」：自动化会刷新令牌了，刷新的结果也存盘了

> 症状：第一天两个号都能自动跑完；第二天只剩一个；在 WorkBuddy 里重新登一次那个号，又好了；第三天又只剩一个。令牌到期时间明明写着下个月初。

三个缺陷叠在一起才长出这个现象：

### 1. 自动化从不刷新令牌（根因）

刷新只发生在 shim（API 转发收到 401 时）。自动化是定时器驱动的，跑的时候距离上次动令牌已经过去几小时，access token 早过期了，而 shim 那时是闲的、收不到 401 —— 于是那个号的每个任务都 401 失败，只留一行 `warn`，重启后连这行都没了。

现在 `runJob` 在每个账号动手之前先 `pool.refreshAccount(account.id)`。刷不出来就算这个号这一轮失败，下一个号照跑。

### 2. 刷新结果只留在内存（让「重启」变成「丢号」）

桌面端的 `.info` 属于另一个程序，这里只读；里面的令牌永远是**登录那一刻**写的。刷新拿到的新令牌只存在内存里，DSH 一重启就没了，只能回读盘上的旧令牌。而上游**每次刷新都会轮换 refresh token** —— 盘上那份早就被消费掉了，于是重启后必然 `invalid_grant`，看起来就像账号自己消失了。

现在刷新结果写到 `~/.dsh/.workbuddy-xdpool/refreshed/<accountId>.info`，写成桌面端同样的 `{auth, account}` 形状，走同一个解析器读回。合并规则也改了：**签发时间（`lastRefreshTime`）现在优先于「是不是 live 文件」**，否则刚刷新的副本永远被盘上的旧快照压过。两个都不是刷新副本时，仍然 live 优先 —— 用户在 App 里重新登录，永远赢过插件的副本。

### 3. 过期凭据被静默丢弃，还被报成「不是凭据文件」

`refreshExpiresAt` 一过，`parseWorkBuddyAuth` 直接 `return undefined`，不留任何痕迹；`skipReasonFor` 因为 JSON 是好的，把它归成 `malformed`，界面上显示「不是凭据文件」。用户看到这句话只会去怀疑文件坏了，而真正该做的事是「重新登录一次」。

现在抛 `WorkBuddyRefreshExpiredError`，`skippedFiles` 多一个 `expiredRefresh` 原因并带上截止时间，卡片上直接写「登录已过期 —— 重新登录一次」。

### 顺带修掉的两处

- `AccountStatus` 接口缺 `disabled` 字段，而 1.9.2 起代码一直在写它 —— 此前没跑过 `typecheck`，所以没被发现。
- 账号使用模式的五个芯片改回单行 flex 换行（1.9.0 改版时退回了 `repeat(auto-fit,minmax(120px,1fr))` 栅格，第五个芯片会被单独甩到一行）；选中态换成卡片自己的语言：抬起表面 + 左侧 3px 中性竖条。

### 测试

新增 `tests/refreshed-credential.test.ts`（6 项）：过期原因外泄、正常凭据照常加载、刷新后落盘、**模拟重启读到新 refresh token**（没有 store 时会读到已作废的旧值）、App 里重新登录仍然优先、显式 `authDirs` 时不写真实用户目录。

同时修掉 6 个此前就红的测试（与本版功能无关，是 1.9.4 国际版逻辑改动和 1.9.0 样式改版没跟着更新）：`vitest run` 现在 398 项全绿。

## 1.8.7 — 界面重排：一整块面板，一个数字，界面里不再出现包名

> 1.8.6 只把颜色改对了，骨架还是「五个灰盒子」——每个区块各是一张带圆角和投影的灰卡片，整页像线框图，也像任何一个后台设置页。这一版换掉骨架。

### 骨架：从「五个盒子」到「一整块面板」

- **页面只有一个面**。原来每张卡片各自带边框、圆角、投影，五个盒子叠起来，视线找不到入口。现在整列是一块连续面板：白底（暗色用 `layer-2`），四周一条边框，内部用**细分隔线**切分区。区块属于同一个物件，而不是五个各自为政的东西。
- **取消整片灰底**。上一版为了让卡片「看得见」把面板底混成 12% 灰——结果每个元素都被染色，没有任何东西比别的东西更重，反而更廉价。现在面板是纯白，灰只出现在**被选中**和**被测量**的地方（选中的模式芯片、总计划面、悬停行）。
- **投影几乎清零**。卡片不再各带阴影，只在平面顶部留 1px 高光。设置页里每块都浮起来，是最典型的廉价感来源。
- **账号不再是盒中盒**。账号行原来自己是带边框圆角的卡片，装在卡片里；现在由一条细线和一个标题行界定，五个账号不需要再多五个矩形。
- **「当前账号」改成左侧竖线 + 渐变晕染**，不再是独立胶囊：它原来是面板里的第二个「头部」，看起来像重复的标题栏。
- **自动化区块**原本是深色内凹板，在白面板上像贴了块灰砖；改成一条细分隔线带起的小节。
- **模型目录**从「带边框的列表盒」改成通栏表格，行之间只有细分隔线。

### 文案：界面里不再出现 `dsh-workbuddy-xdpool`

- 卡片标题由 `WorkBuddy XD Pool (dsh-workbuddy-xdpool)` 改成 **`WorkBuddy 积分池`**。
- 健康提示里的 ` · http://127.0.0.1:19387/plugins/dsh-workbuddy-xdpool` 整段删除：那是内部路由，而且把包名带到了界面上。现在只显示状态本身。
- 包名仍保留在路由、CSS id、`dataset` 与日志里——那些不会渲染成文案。

### 顺带

- 标题 `text-wrap:balance`，说明 `text-wrap:pretty`。
- 账号 id、模型 id、被移除账号 id 统一等宽字体：这些是标识符，不是散文。
- 徽标类 chip 的底色改成不透明混入面板色。半透明混色会随底下是什么变深浅，暗色主题下曾把 chip 变成浅底浅字（1.4:1）。
- `model-meta-tag` 的标签文字升到 `--wbx-text-1`：`text-2` 放在任何带底色的 chip 上都到不了 4.5:1。

### 验证

同一套无头 Chromium 校验：41 个文字角色 × 亮/暗两主题，全部 ≥4.5:1（大字 ≥3:1）。另外加了结构性检查——面板是不是真的白底、轨道是不是比面板深、选中芯片是不是比轨道亮。

## 1.8.6 — 亮色主题下的卡片终于看得见了，状态色也真的跟着主题走

> 这一版只动样式，一行逻辑没改。两件事：一是亮色主题下卡片跟页面几乎同色、选中态看起来像凹陷；二是所有状态色（正常/冷却/失效）其实一直停在一套写死的兜底值上，从没跟主题走过。

### 修：亮色主题的层次

DSH 亮色主题里 `--dsw-alias-bg-layer-1/2/3` **全是纯白**，而卡片原来是 `color-mix(layer-2, label 7%)`，在白底上只算出约 3% 的灰——卡片和页面一个色，只剩一圈淡淡的边框。

现在按主题分开校准：

- 亮色卡片推到 12%（`#e6e6e7`），暗色仍是 7%——暗色的 `layer-2` 本身已经是 `#2c2c2e`，12% 会把它冲淡。
- **抬起的方向反了过来**。原来「抬起的面」跟暗色一样是"往标签色靠"，于是在亮色下比卡片更暗，选中的分段控件看起来像个坑。亮色下 `layer-3` 本来就是 `#fff`，抬起就是把白色画回来。
- 分段控件的轨道反向压深到 16%，白色页签才站得起来。
- 每条发丝线、每处黑色阴影、总计数字的绿色光晕，全部按主题缩放（`--wbx-line*` / `--wbx-shadow-a`），不再共用一套暗色参数。

### 修：状态色根本没在跟主题

DSH 里**没有** `--dsw-alias-state-warning-primary` 这个 token（真名是 `state-warn-primary`），也**完全没有** `*-subtle` 系列。插件原来引用这两个名字，浏览器一律取不到值，于是状态色一直是用写死的兜底值渲染的。改用真名之后暴露出第二层问题：`success-primary` 在亮暗两种主题下**是同一个绿**（`#22c55e`），当文字色放在白卡片上只有 2.0:1。

所以每个状态拆成两种角色：

| 角色 | 变量 | 用途 |
| --- | --- | --- |
| 填充 | `--wbx-ok` / `--wbx-warn` / `--wbx-err` | 圆点、发光、渐变、边框 |
| 文字 | `--wbx-ok-ink` / `--wbx-warn-ink` / `--wbx-err-ink` | 卡片上的状态文字 |
| 胶囊文字 | `--wbx-*-pill-ink` | 落在带色胶囊上的文字，要压得比文字色更深 |
| 胶囊底 | `--wbx-*-tint` | 混进卡片色，不是混进透明 |

最后一列是关键：原来 `color-mix(fill 16%, transparent)` 的半透明琥珀，落在胶囊里会合成出近乎实心的 `rgb(243,155,12)`，上面的文字直接没了。混进卡片色之后色相还在，对比度也回来了。

签到按钮同理：亮色下白字配 `#22c55e` 是 2.1:1，改用压深的填充（5.8:1）；暗色下反过来用亮绿配近黑字（8.3:1）。

### 验证方式

不是「看着还行」。`qa-card.mjs`（在 workspace 的 `.scratch` 里）用 Chromium 无头浏览器，按上面这些**真实 token 值**分别渲染亮/暗两个主题，逐条算 41 个文字角色的对比度，并要求正文 ≥4.5:1、大字 ≥3:1。当前两套主题全部通过，报告写在 `.scratch/qa/report.json`。

### 顺带修的排版

- 账号卡片里那条 `border-top` 会横着切穿整张卡，把账号劈成两半——改成两列之间的竖线。
- 账号头部条不再是「42% 的透明叠加」（亮色下会出现一条脏灰带），改成卡片本身的抬起面。
- 总计面板顶部那条 2px 绿色渐变条去掉了：它横跨圆角卡片的整个宽度，看着像卡边底下压了条飘带。
- 标题 `text-wrap:balance`、说明文字 `text-wrap:pretty`；页签强制单行省略号，切换区域时整条控件不再跳动。
- `model-id` 不再额外淡化 12%——它是用户要复制进配置的值，掉了 0.6 的对比度不值得。
- 老引擎（无 `color-mix`）走 `@supports not` 分支，退回宿主的平面色，两种主题都声明。

## 1.8.3 — 快过期的积分先花掉，失效的登录别再刷屏

> 这一版有两件事。一件是新的第五种账号使用方式：让积分包最快过期的那个账号先上，别把积分放过期了。另一件是修一个看着很吓人的毛病——账号失效之后，卡片上会顶着一大段英文，把整个面板撑爆，而且每刷新一次就再撞一次墙。

### 新增：第五种模式「先花快到期的」

积分有两种：**月度包**每月自动刷新，永远不会过期；**一次性包**有明确截止日，到点没用完就归零。以前插件不知道这个区别，轮着用谁都是随机——结果就是某个账号的一次性积分包在角落里静静过期，而你还在用另一个账号刷。

现在多了一个选项：**优先使用积分包最快过期的账号**。

- 数据直接来自上游本来就返回的 `nearestExpiryMs` 字段，**没有为这个模式多发任何一次请求**。
- 月度包不参与排序——它不会过期，算它「紧急」纯属瞎紧张。
- 没读过积分的账号排在最后。理由很简单：「没看过」不等于「有截止日」，拿未知去压真实截止日是错的。
- 积分花完或过期之后，那个截止日会被**擦掉**，不是一直记着。否则池子会死死钉在一个积分已经空了的账号上，跟这个模式的目的正好相反。
- 读不到任何到期信息时，行为退回「优先」模式。放心开。

默认仍然是「优先」，没有偷偷改任何人的设置。

### 模式选择换了排版：五个并排，说明放下面

第五个模式一加进来，原来那个「两列网格 + 最后一个跨整行」的排版就散了：五个格子掉成两行，最后一个还孤零零撑满一行，看着像掉出了网格。

现在改成**一行可换行的芯片**：

- 面板放得下的时候，五个模式**一行排开**，宽度自动均分。设置面板常见的 700px 宽度也还读作一行选择，而不是在 760px 处突然塌成两列。
- 真的放不下了才换行，换行后最后那个会自动撑满整行——这是 flex 的天然行为，不需要任何「最后一项跨行」的补丁规则，也就不会出现「明明第一行还装得下、却把第五个挤到第二行」的怪事。
- 每块芯片里**只剩模式名**。五句话塞进五个小方块会让选择器变成五段散文，所以说明改成**行下方一行字，只讲当前选中的那个模式**。

### 修：网关 401 不再打印一整段英文

有人的卡片上，三个失效账号每个都顶着这么一段：

```
the WorkBuddy gateway rejected this credential (http 401). This usually means
the account is using a stale sign-in the upstream no longer accepts: sign in
again in the WorkBuddy desktop app, then pick the account on the plugin card.
Run `dsh-workbuddy-xdpool doctor` to list every credential found.
```

话说得没错，但**它出现在面板正文里**，三个账号就是三段，把卡片撑到没法看。

现在：

- 这段文字折叠成一个**红色短标记**，完整原文进鼠标悬停提示。要看细节还在，不想看的时候不占地方。
- 更关键的是**它现在真的会被当成「登录已失效」**。以前只有「刷新 token 被拒」才会判死，而如果凭据文件里写的过期时间还在未来，刷新那一步根本不会跑——于是每次卡片刷新都老老实实再撞一次 401，撞完再显示一次红字。现在只要**网关返回那段 HTML 拒绝页**，就按失效处理：账号进冷却、退出轮换。
- 失效的账号**不再多吃一次签到探测**。以前每个死账号刷新时会被打两次（积分一次、签到一次），现在只打一次——签到那步直接跳过。
- 会**自我纠正**：只要某次积分读成功了，就说明登录其实是好的，死标立刻清掉。不用手动点任何按钮。

### 关于那三个账号

顺带说一句：本机实测那三个报 401 的账号**是真的失效了**，不是插件误判——强制刷新时上游明确回 `session_dead (http 401): 12153:refresh token is invalid`。要恢复它们，去 WorkBuddy 桌面端重新登录，再回卡片点「重新检测账号」。

## 1.8.2 — 免费的那个被限流了，旁边那个收费的同款还能用

> 免费模型被限流的时候，插件以前只会说一句「所有账号都在冷却」。这句话没错，但它让用户以为自己只剩一条路：等。其实同一个模型往往还有一条**收费的**产品行，而且在限流器眼里它们是两个不同的模型——免费行被关小黑屋的时候，收费行通常毫发无伤。这个版本就是把这个「另一条路」写出来。

### 同一个模型，凭什么有两行

上游把一条产品线按**多行**卖，每行有自己的 id、自己的价格、自己的限流额度，但**显示名字是一样的**。实测两个网关：

| 网关 | 免费行 | 收费行 |
| --- | --- | --- |
| 国际版 | `deepseek-v4.1-flash`（x0.00） | `deepseek-v4.1-flash-sg`（x0.03） |
| 国内版 | `hy3`（x0.00） | `hy3-x`（x0.05） |

注意 `-sg` 和 `-x` 跟免费行**没有任何前缀关系**，能把它们认成一家的只有那个相同的显示名。所以匹配是按名字来的，不是按 id 猜的。

### 现在会怎么提示

- **模型列表**：免费行后面挂一个小灰标「付费同款 deepseek-v4.1-flash-sg（0.03x）」，鼠标悬停解释「免费档先被限流；同一个模型的付费行不受这个限制影响」。灰的、低调的——这一行现在仍然是免费的那个，标签只是告诉你退路在哪，不是催你花钱。
- **429 报错**：以前是「every account is rate-limited for model deepseek-v4.1-flash (4/4 cooling, tried 0)」，现在后面会接一句「deepseek-v4.1-flash-sg is the same model on a paid row (x0.03 credits) and is rate-limited separately; switch to it to keep going」。
- **账号卡片**：某个账号上「`hy4-preview` cooling to 10:14」这种小标后面，也会跟上「→ 收费行的 id（倍率）还能用」。

### 刻意没做的事

- **收费行不标标签。** 只有倍率等于 0 的行才找孪生兄弟。否则「GLM-5.3」这种本身收费、又恰好有个更便宜的闪速版的模型，也会被挂上一个标签，最后满屏都是提示，等于没提示。
- **没有收费同款就不说话。** 独苗模型（整条线只有它自己）不会有任何多余文字，也不会留下一个孤零零的分隔符。
- **不把另一个免费行当退路。** 两个免费行是一起被限流的，切过去纯属换个人排队，说了等于骗人。
- **倍率未知的行不算数。** 上游没给价格的兄弟行不能被承诺成「那个收费的」——用户切过去以为知道价钱，结果未必。

### 顺带说清楚：国际版没有「每天领 30 积分」

上一版已经查过一遍，这次把话说完整。国际版（`www.workbuddy.ai`）**没有**签到活动，也**没有** `daily-checkin` 这条路由：

- `POST /v2/billing/meter/checkin-activity-status` 返回 200，但 `active: false`（字段在，活动没开）；
- `GET /v2/billing/meter/get-user-resource` 直接 404（国内版才有这个接口）；
- `/v2/billing/meter/checkin`、`/daily-checkin-activity`、`/checkin-activity` 全是 404。

国际版真正有的是另一套东西：**成长任务板**（5 条：完成一次对话、安装技能、绑定微信、召唤专家、使用模板）和 **streak 连续打卡**（7 天 / 14 天 / 28 天档位，分别给 0 / 50 / 150 积分）。但它的字段形状跟国内版不一样（没有 credit / energy / target / current），插件目前解析不了，所以**没有**为国际版开自动化——没有可领的东西，开了也只是每天准时去撞 404。

国内版的签到是正常的，多账号逐个领取的链路本来就有，不受本次改动影响。

## 1.8.1 — 一个过期的登录状态，不再拖着整个池子陪跑

> 有人的卡片上，好几个账号下面顶着一大段红色英文，大意是「上游不认这个登录了，去桌面端重新登录」。话说得没错，可问题是：它只说了结论，没解决过程——那几个账号明明已经废了，每次请求还是要挨个撞一遍，撞得头破血流，旁边几个好端端的账号一次都轮不上。

### 事情是怎么变成这样的

上游吊销一个登录状态时，**不会顺手把凭据文件里的过期时间改掉**。于是本机留着一份「看起来还有效」的凭据：过期时间写着 11 月 4 日，今天才 10 月，一切正常。

插件就信了。它把这三个账号当成健康账号，按顺序一个一个试：

1. 拿账号 A 去请求，上游回 401；
2. 插件想「可能是 token 过期了」，于是刷新 token；
3. 上游回答「这个 refresh token 早就没了」（`invalid_grant: Offline user session not found`）；
4. 插件刷新失败，但**没有记仇**，转头又拿 A 去试；
5. 八次重试名额（`maxAttempts`）就这么全喂给了同一个死账号，健康账号一次都没被碰过。

所以现象是「明明还有能用的账号，请求却一直失败」，外加卡片上一片红。

### 现在怎么处理

给账号加了第三种状态：**判死**（前两种是「正常」和「限流冷却」）。

- **只有上游亲口说死才算死。** 判据是 `invalid_grant` / `Offline user session not found` 这类明确答复。网络超时、DNS 抽风、5xx 一律不算——否则一次网络抖动就会把好账号关进小黑屋半小时，那比原来的 bug 还难查。
- **判死的账号立刻退出轮换**，不再参与 `acquire` 的选择，请求当场换健康账号继续，不用等到八次重试耗尽。
- **想复活有两条路**：在 WorkBuddy 桌面端重新登录该账号（插件发现 refresh token 变了，自动放行），或者点卡片上的「清除所有冷却」手动再给它一次机会。
- **全池都死了的时候**，返回的不再是含含糊糊的「你还没登录」，而是 401 `session_dead`：`N/M WorkBuddy account(s) for this gateway were rejected by the upstream (their sign-in was revoked); sign in again in the WorkBuddy desktop app to restore them`。「等待」和「重新登录」是两种完全不同的处置方式，不能混着报。

### 卡片上的红字也收拾了一下

- 原来那段整段英文报错**直接铺在「积分包」面板里**，把面板撑得老长，右边的「合计」都被挤出屏幕。现在折叠成一个红色小标「**登录已被拒绝**」，鼠标悬停才显示原文。
- 账号行上加了红色的「登录已被拒绝」标签，下面补一句「请在 WorkBuddy 桌面端重新登录该账号以恢复」——红色是故意的，用琥珀色会让人以为「等一会儿就好」，而这个状态等多久都不会好。
- 判死的账号**不再参与卡片刷新时的积分 / 签到探测**。以前每刷新一次卡片，就对每个死账号白打两个必定 401 的请求，刷新越勤越热闹。

### 已知边界

- 判死状态记在内存里，重启后重新判定。也就是说重启后的第一次请求还会再试一次那个账号，然后才把它请出去——这一次的代价是必要的，否则「重启一下就好了」的临时故障会被误判成永久失效。
- 国际版每日签到活动（`checkin-activity-status`）实测当前是 `active: false`，所以「多账号自动领 30 积分」目前没有可领的东西；国内版的活动是正常的，逐账号领取的链路本来就有。

## 1.8.0 — 四种模式，终于排得像个样子了

> 上一版加了第四种模式「每对话固定」，功能是好的，排版是坏的。坏得很实在：格子还是按三个排的，第四个只好委屈地掉到下一行，占着半个身位，像个插班生。

### 问题出在哪

「账号使用方式」这一块本来写着 `grid-template-columns: repeat(3, ...)`——三列。模式从三个变成四个之后，没人去改这个数字。

于是：

- 第四张卡被挤到第二行，左边空出一大块，右边孤零零一张；
- 每张卡只剩大约 190 像素宽，中文说明被折成两三行，长短参差不齐，眼睛没法竖着扫；
- 更尴尬的是，**测试全绿、构建全过**——因为没有任何一个测试会去数 CSS 里的网格列数。这种错只能靠眼睛发现。

### 现在长什么样

- **两列排布**，四张卡正好 2×2，方方正正；窄窗口下自动变成一列，每张卡独占一行，说明文字不再折行。
- **顶部多了一个「当前：每对话固定」的小徽章**，不用在四张卡里自己找哪张亮着。
- **选中的那张卡明显抬高**：底色提亮一层，左侧加一条竖色条，一眼就能认出来。
- 「推荐」不再塞进标题文字里（`每对话固定（推荐）`这种写法会让标题长度不齐），改成一个**独立的小绿标**挂在卡片右上角。

### 配色上的一点坚持

这次参考了 `dingminhua/dsh-connect-workbuddy` 的界面，它的思路很清楚：给「当前项」一条竖色条 + 抬高的底色。这套手法我们借来了。

但**颜色没借**。它用的是宿主品牌蓝 `#5686fe`——那是 DSH 自己的颜色，不是这张卡片的。我们的卡片有自己的一套：底色用和上面区域切换按钮选中时同一个「抬升表面」色，竖色条用中性色，和宿主保持一致但不冒充宿主。

绿色只留给「推荐」徽章，因为卡片下方那个绿点已经在表示「账号健康」了，别让两种绿打架。

### 已知边界

- 这次只动了样式和排版，**分发逻辑一行没改**——四种模式的行为和 1.7.9 完全一样。
- 布局测试是**读源码文本**断言的（比如「网格必须是两列」「选中态不许出现 brand-primary」），能防住改错，但防不住视觉上「两列也不好看」。真正的判断还得靠眼睛。

## 1.7.9 — 一个对话只用一个账号，新对话才换人

> 有人反馈：除了「优先模式」，换别的模式都会掉命中率、掉速度。这个观察是对的，而且原因不在你的网络——在账号切换本身。所以这次加了一种新模式，专门解决这件事。

### 为什么换个模式就会掉命中率

上游的 prompt 缓存是按**账号**隔离的，不是按你这个人。

所以「轮换模式」和「均衡模式」每发一条消息都可能换一个账号，对上游来说就是换了一个租户——**整段对话的缓存全部作废，从第一个字重新算**。命中率当然掉，首字延迟当然涨。

而「优先模式」把这一切都押在一个账号上：缓存稳了，速度好了，代价是这个账号的额度会被你一个人用完。

一句话：以前你只能在「额度分摊」和「缓存命中」之间选一个。

### 新增「每对话固定」模式

现在可以两个都要。

规则很简单：**一个对话从头到尾只用一个账号；你新开一个对话，才轮到下一个账号。**

- 同一个对话的每一轮都打同一个账号 → 上游缓存一直是热的 → 命中率和速度都是优先模式的水平。
- 新对话按顺序铺到下一个账号 → 额度还是分散在几个账号上，不会只烧一个。

卡片上「账号使用方式」里多了一个「每对话固定（推荐）」，点一下就能切。

**默认值仍然是「优先模式」，没有偷偷改你的设置。** 想试新模式，自己点一下；不满意，再点回来。

### 账号被限流或被你关掉，会自动换绑

绑定不是死契。如果这个对话的账号：

- 被上游限流了（只针对当前模型，别的模型照用），
- 被你在卡片上关掉了，
- 或者积分到了你设的保留线，

那么这个对话下一轮会自动换到一个能用的账号，并且**以后就固定在新的那个账号上**——不会每轮都重新挑，也不会因为一个账号打盹就让整个对话报错。

### 四种模式怎么选

- **每对话固定**：多个对话同时用，既想省额度又想保住命中率。推荐先试这个。
- **优先模式**：就一个对话，或者只有一个账号额度够用。缓存最稳。
- **轮换模式**：不在乎速度，只想让几个账号的积分严格平均地掉。
- **均衡模式**：随机抽，闲置越久的账号越容易被选中；比轮换更不容易被一个不健康的账号拖住。

### 已知边界

- 绑定只存在内存里，重启 DSH 后就忘了。影响很小：重启只是让每个对话重新认一次账号，之后照样固定。
- 绑定按**对话的第一条用户消息**区分。两个对话如果第一句话一字不差，会被当成同一个对话、共用账号。这种情况很少见，共用了也没有坏处，只是共享一份缓存。
- 最多记住 200 个对话的绑定，超了会淘汰最久没用过的那个。被淘汰的对话下一轮重新绑定一次，仅此一次，行为不受影响。

## 1.7.8 — 说清楚卡片在哪儿、以及我们支持到哪个版本

> 这次没有功能问题，全在「声明」上：一处把你引到不存在的路径，一处让你以为装错了版本。

### README 的入口路径是 0.1.x 时代的，0.2.0 上按它找不到

README 一直写着「设置 → 插件 → DSH WorkBuddy XD Pool」。**0.2.0 起没有这条二层路径了。**

实际位置是：**打开设置面板 → 顶部平级标签里的「XD Pool」**（排在 `通用设置 / 模型 / 内置插件 / Agent 预设` 后面）。开设置面板的方式是**侧边栏左下角的齿轮**，或快捷键 `Ctrl+Alt+,`。

已把 README 三处改掉，并且**补上了开面板的方法**——只写「切到 XD Pool」而不说怎么开设置，等于没写。老路径保留一句「0.1.x 时代叫这个」，方便升级上来的人理解自己的习惯为什么突然不灵了。

### `engines.dsh` 写着 `<0.2.0`，可它在 0.2.0 上跑得好好的

这个声明的问题不在于"保守"，而在于**它会把人带偏**：任何人按 `engines` 做兼容判断，第一反应都是"这插件不支持 0.2.0"，然后往错误的方向排查。反馈里就有一位因此走了一大圈。

现在放宽到 `<0.3.0`，并且**把三个 host peer 依赖（`dsh-llm` / `dsh-llm-pi-ai` / `dsh-settings`）一起对齐**——它们约束的是同一批宿主包，只改一个反而制造新的不一致。

放宽不等于"什么都接受"：上界仍然卡在 `<0.3.0`，**没测过的大版本不该被默认声称支持**。

### 导航图标匹配不上时，现在会说话

`installNavIcon()` 靠选择器找设置面板里那一行。**找不到时它完全静默** —— 表现就是"图标没出来"，没有任何线索。这次排查里它不是故障点，但它是最贵的一环：**看起来什么都没发生**。

现在连续匹配失败会 `console.warn` 一次，带上选择器、期望的标签、以及**当前导航里实际有什么**：

```
[dsh-workbuddy-xdpool] the settings nav row could not be found, so the icon was not applied.
selector="[role=\"dialog\"] nav button" expectedLabel="XD Pool" rowsPresent=["通用设置","模型",...]
This is cosmetic only — the card itself still works. Please report this line…
```

**不是每次都喊**：设置面板没打开时找不到是**正常的**（那一行压根不在 DOM 里），每次都喊只会让人学会忽略它。所以只在"面板开着、却连续 N 次找不到"时才报一次，且每轮只报一次。

### 关于那份"0.2.0 删了 slots 服务"的报告

反馈者**自己撤回了**那个结论，我更正一下：**不成立**。

他后来实测到：`__DSH_BOOT__.entries` 含本插件、`importErrors` 为空、客户端 fiber 状态是 ACTIVE、卡片 DOM 完整渲染、`installNavIcon` 正常生效。而且**把 `dsh.client.inject` 改掉再测，行为完全一致** —— 所以那两个包的声明**不会阻断加载，不需要改**。

他复盘出的两个方法论坑，我认为值得原样记下来，因为它们非常容易重犯：
- 只用正则扫「谁 `provide("name")` 了服务」，漏掉别的声明写法，就宣布服务被删了 —— **典型的假阴性**；
- 在**会话页**（设置面板没开）dump DOM 搜插件节点，0 命中当成故障证据 —— 而 `settings.section` **只在面板打开时才进 DOM**，0 命中是必然的。

`slots` 和 `settings.section` 在 0.2.0 里都健在，渲染方是 `dsh-client-ui-settings-general` 的 `renderSlot("settings.section", …)`。

### 验证

- 类型检查全绿，测试 **332 项全绿**（+7）。
- 新增 `tests/compatibility-declaration.test.ts`：`engines.dsh` 必须容纳 0.2.x、**上界仍要卡住没测过的大版本**、三个 host peer 与 `engines.dsh` 保持一致、README **不得再把老路径当指引**（但允许作为历史说明出现）、必须写出开设置面板的方法。
- **反向验证**：把 `engines` 退回 `<0.2.0` → 2 项变红；把 README 退回老路径 → 1 项变红。
- 本机核对宿主代码：`renderSlot("settings.section", { close }, { only: active })` 确为**平级渲染**，插件注册 `order: 440`（排最后），与反馈的实测描述一致。

### 一点说明

我本机是 DSH Desktop 2.0.15（内核 0.1.7-rc.2），**不是 0.2.0-rc.2**，所以我**没法在本地复现 0.2.0 的渲染行为**。本次改动依据的是反馈者提供的实测数据，外加我对本机宿主代码里 `renderSlot` 调用的核对。放宽 `engines` 这个结论我是采信的，但没有在 0.2.0 上亲手验过。

## 1.7.7 — 别再让你为了一个「等一会儿」去重新登录

> 报错说「API 密钥无效」，于是你跑去重新登录 —— 但密钥根本没问题，只是那个模型暂时限流了。

### 问题一：限流被说成了「密钥无效」

**你会看到**：国际版用 hy4 时，偶尔弹出「API 密钥无效」。你重新登录、换账号，都不一定管用。

**为什么**：看日志就清楚了（时间连着三行）：

```
14:50:22  qingche526  rate-limited on hy4-preview-f  → cooling + rotating
14:50:23  aosi526     rate-limited on hy4-preview-f  → cooling + rotating
14:50:25  401: "no WorkBuddy credential found; sign in on the desktop app"
```

两个账号的 hy4-preview-f 都被限流**冷却**了（一小时），于是池子里暂时没有可用账号。可插件判断「有没有被限流」用的是**本次请求内**的临时记录 —— 上次请求造成的冷却，它看不见。于是它以为「一个账号都没有 → 你没登录」→ 报 **401**。

DSH 把 401 显示成「API 密钥无效」。**你被派去修一个根本没坏的东西。**

**怎么修的**：不再靠本次请求的临时记录猜，而是**直接问账号池「为什么现在没有可用账号」**，然后按真实原因报对应的错：

| 真实情况 | 以前 | 现在 |
|---|---|---|
| 模型限流中 | 401 密钥无效 | **429 该模型限流中**（等一会儿即可）|
| 账号全被关/移出 | 401 密钥无效 | **403 账号全部已关闭**（去卡片打开）|
| 积分低于保留线 | 401 密钥无效 | **402 积分不足** |
| 确实没登录 | 401 | 401（这个才是对的）|

四种情况**需要完全相反的处理**，以前却都推给你「重新登录」。现在只有真的该重新登录时才这么说。

### 问题二：上下文「压缩」把目标设得比原文还大

日志里抓到的：

```
context overrun on deepseek-v4.1-flash (~791793 tokens); compacting to ~797952
                                  ↑ 原文 79.1 万                    ↑ 目标 79.7 万
```

**压缩目标比要压缩的东西还大** —— 等于什么都没压，重试当然又超限。而日志看起来还挺像"我处理过了"。

**为什么**：目标值是按**目录里写的窗口**算的（`deepseek-v4.1-flash` 标称 1M），取 80% → `797952`。但**标称 1M 是宣传值，不是真实生效上限** —— 否则它就不会被拒了。

**怎么修的**：**正在超限的那个请求本身就是证据**。既然它太大了，目标就必须明显小于它。现在取「按窗口算」和「按原文一半」的较小值：

```
原文 791793 → 目标 395896      （真正压掉一半）
```

### 顺便：这类报错终于有线索了

上游的 `model_param_invalid` 里 **`param` 字段是空的** —— 它只说「参数不符合要求」，不说是哪个参数。你之前贴的那条 11133 就是这样，等于没有线索。

现在遇到 400 时，日志会记下**请求的形状**（顶层参数名、各角色的消息条数、工具数量、内容字符数）：

```
rejected the request as invalid (model deepseek-v4.1-flash) —
keys=[max_tokens messages model reasoning_effort stream temperature tool_choice tools top_k top_p]
messages=122 (system:1 user:61 assistant:30 tool:30) tools=77 contentChars=481233
```

**只有形状，没有内容**（对话是你的，不该进日志）。下次再遇到，日志里就能看出是哪个参数/哪个维度不对。

### 我排查时的事

我一开始想直接复现 11133，试了：采样参数（`top_k`/`repetition_penalty`/`temperature`/`top_p`）、推理档位（`minimal` 到 `max`，还试了无效档位）、各种消息形状（回放 `reasoning_content`、工具调用链）、消息数量（最多 362 条）、77 个工具 + 长会话、超长 prompt ——**国内版和国际版全部返回 200**。

**我没能复现它**，所以没有针对 11133 写"修复"（那会是猜测）。改的都是**从日志里坐实的**问题：那两个是确凿的。这个 11133 加上刚加的形状日志，下次出现时就能定位了。

### 验证

- 类型检查全绿，测试 **325 项全绿**（+12）。
- 新增 `tests/pool-availability.test.ts`（7 项）：池能正确区分「无人登录 / 模型限流 / 账号全关 / 积分保留 / 可用」、**限流时返回 429 且文案不含「sign in」**、真没登录时仍是 401、**不把另一个 region 的账号算进来**、过期冷却自动视为可用。
- 新增 `tests/context-budget-budget.test.ts`（5 项）：**目录窗口远大于原文时目标必须更小**（用日志里那组真实数字）、窗口未知时减半、窗口小于原文时也不放大、目标不为零。
- **反向验证**：把 429 分支禁用、退回原来的 401 → 测试变红。

## 1.7.6 — 一个读不出来的凭据文件，不再带走整个账号池

> 你切了 4 个账号登录，界面显示 4 个；重启之后只剩 2 个 —— 不是账号没了，是它们被一个文件拖累了。

**你会看到**：用 WorkBuddy Switch 切换登录几个国内版账号后，卡片上账号数对不上——重启少了两个。

**为什么**：认证目录里**同时存在好几种文件**：明文的老格式、5.6.0+ 起的加密格式、写到一半的、还有插件不认识的版本。这些**混在一起是常态**，不是错误。

但旧代码里，只要**碰到一个加密又打不开的文件**（WorkBuddy 没运行、或者取不到它的密钥），就会**抛异常终止整个扫描** —— 于是那些**明明读得好好的账号也被一起丢掉**。一个坏文件，带走整个池。

我复现了这个行为：3 个正常文件 + 1 个打不开的，结果**不是返回 3 个，而是整个扫描抛错、0 个账号**。

**怎么修的**：

- **单个文件失败只跳过它自己**，不会连累其他账号。这是核心修复；
- **跳过的文件会被记录并显示在卡片上**：现在账号区会明确写「有 N 个凭据文件读不出来」，并**列出文件名和原因**。其中「已加密 — 启动一次 WorkBuddy 才能取到密钥」是可操作的；而"不是凭据文件"就只是个无关文件。区分开很重要，不然你会去修一个压根修不好的东西。

这样账号数就**可信了**：不会再出现「磁盘上 4 个文件，界面显示 2 个账号」这种说不清的落差。

### 顺带修的第二个问题：pi-ai 跨代误用

另一份反馈报的是「每轮对话必崩，报 `Cannot read properties of undefined` 且不可重试」。根因是**同一条调用链上混用了两代 pi-ai** —— 插件用 0.85.x 组装 provider，宿主适配器用 0.87.x 消费事件流，两代对终态消息的形状约定不同，接缝处直接抛异常。而宿主把它归为不可重试的 `PI_AI_ERROR`，栈还被丢弃，所以极难排查。

**为什么 `package.json` 的范围拦不住**：旧的 peer 声明是 `>=0.82.1 <0.85.0`，**上界把宿主的 0.87 代际整个排除在外** —— 等于把「跨代混用」变成了一种**合法的安装组合**。版本范围只能描述"我能接受什么"，描述不了"机器上实际装的是哪一份"。

**所以改成两条**：

- **放开上界**（`>=0.82.1`），不再把宿主代际排除成非法组合；
- **加载时实测并告警**：比对插件这份与宿主那份 pi-ai 的代际，**不一致就在日志里点名两个版本并给出修法**（用 pnpm `overrides` 把代际对齐宿主）。

只告警、**不阻止启动** —— 版本不一致也可能是无害的，因为一个猜测就让插件拒绝加载会更糟。

### 验证

- 类型检查全绿，测试 **313 项全绿**（+9），**连续两次全量运行稳定**。
- 新增 `tests/account-discovery.test.ts`（7 项）：单个坏文件不拖垮扫描、**全部文件都坏时也不抛错**、跳过的文件带原因上报、坏文件不会被算成账号、非 JSON / 结构不对的文件同样只跳过。
- 新增 `tests/pi-ai-generation.test.ts`（9 项）：代际归约（补丁差异不算跨代）、**0.85 / 0.87 分裂能被识别**、任一侧解析不到时判为未知、告警文案包含两个版本与修法。
- **反向验证**：把「加密错误重新抛出」放回 → 4 项变红，确认测试确实能抓住这个缺陷。
- 构建后校验产物**已内联**代际检测模块（无外部 `.ts` 引用），并直接加载 `lib/index.js` 确认可运行。

### 已知未覆盖

「每轮必崩」的那份报告里，还建议了**宿主侧**两处加固（`mapStopReason` 对空 `content` 加守卫、`classifyPiAiError` 保留原始 `error.stack`）。那是 DSH 宿主的代码，不在这个插件仓库内，需要另开 issue 到 DSH。

## 1.7.5 — 模型列表会告诉你「现在用哪个不花钱」

> Hy4 preview 晚上 23 点到早上 8 点免费，Hy3 一直在免费期 —— 现在卡片上直接看得出来。

**你会看到**：模型列表里，**当前免费的排在最上面**并带标记：

```
[免费]              hy3                  x0.00
                    auto
(23:00 起免费 · 活动至 10-31)  hy4-preview   x0.29
                    hy3-x                x0.05
```

到了晚上 23 点，同一行会变成：

```
[免费至 08:00 · 活动至 10-31]  hy4-preview   x0.29
[免费]              hy3                  x0.00
```

**为什么需要专门做**：因为**上游接口不说这件事**。我拉了真实的国内版接口逐字段核对：

| 信息 | 上游提供吗 |
|---|---|
| Hy3 限免 | ✅ 提供 —— `credits: "x0.00"`，倍率本身就是 0，我们一直在正确显示 |
| Hy4 preview **夜间**限免 | ❌ **不提供** —— 倍率恒为 `x0.29`，**没有任何时段字段** |
| Hy4 preview **新用户 14 天**额度 | ❌ **不提供** —— 积分包里也没有这类条目 |

所以夜间限免这条规则，只能由插件自己带。我把它写成一张**规则表**（`src/promo.ts`），包含「哪个平台、哪些 id 前缀、哪些小时、有效期到哪天」。

**几个刻意的设计**：

- **规则区分平台**。这是**国内版活动**，所以规则里带 `region: 'cn'`，**国际版完全不受影响** —— 国际版的 `hy4-preview-f` 显示「免费」是因为**上游倍率真的是 0**（客观事实），不是我们套了活动规则；
- **免费状态是「此刻」的，不是模型固有属性**。所以同一天里 `hy4-preview` 的标记会变 —— 这才是真实情况；
- **窗口外只给一个低调的虚线提示**（`23:00 起免费`），**不给「免费」徽章**。因为它此刻**确实要花积分**，标成免费会让你花错钱；
- **只有「此刻免费」的才置顶**。窗口外的模型不置顶，否则就是把一个要花钱的模型举到最前面，误导性更强；
- **标出活动截止日**（`活动至 10-31`）。方便你安排什么时候用 —— 而且活动一旦延期，改日期就能看到，不用翻更新日志；
- **规则带过期日期**，到 10 月 31 日之后**自动失效**，不需要有人记得来删代码；
- **`hy4-preview` 用前缀匹配**，因为上游有 `hy4-preview` 和 `hy4-preview-x` 两个 id，是同一款产品。

### 关于「新用户 14 天免费额度」——明确没做

你提到「新用户没用过 Hy4 preview，还能免费 14 天，要区分出来」。**这个我做不到，而且硬做会更糟**：

上游**完全不记录**「这个账户有没有用过 Hy4 preview」—— 模型目录里没有、积分包里也没有（我实测过，44 个积分包里没有一个试用额度条目）。

唯一能猜的办法是「插件自己记住第一次调用的时间」。但这有个致命问题：**它只知道「用本插件之后」的历史**。你之前要是在官方客户端用过 Hy4 preview，插件照样会以为你是新用户，然后给你标一个**假的「免费」** —— 而你会因此放心去用，结果**扣了积分**。

**给你一个假的「免费」，比不给你标记更糟**，因为它直接改变你的花钱决定。所以这条留白，不做推测。

如果你确实需要，可行的做法是**你自己确认**：卡片上显示的是客观事实（倍率 + 夜间窗口），你清楚自己是不是新用户，看一眼就知道该不该用。

### 验证

- 类型检查全绿，测试 **297 项全绿**（+19）。
- 新增 `tests/promo.test.ts`：23:00–08:00 窗口内/外的判定、跨午夜（23 点在窗口内、8 点不在）、窗口关闭时间（`免费至 08:00`）、下次开启时间（`23:00 起免费`）、同族 id（`hy4-preview` 与 `hy4-preview-x`）、零倍率模型全天免费且不误入夜间规则、**到期自动失效**（10/31 有效、11/1 失效）、**免费置顶只认「此刻」免费**、**活动截止日随状态带出**、**国际版不受活动影响**（但零倍率模型在两边都算免费）。
- **反向验证**：清空夜间小时 → 7 项变红；删掉过期日期 → 2 项变红；**移除平台过滤 → 「国际版不受影响」变红**。确认测试真的能抓住这三类缺陷。
- 用**两个平台的真实清单**（国内版 16 个 / 国际版 24 个）跑卡片渲染逻辑，在 12:00 与 23:30 核对：国内版 `hy4-preview` 正确显示活动徽章与截止日，**国际版完全不受活动规则影响**。

## 1.7.4 — 装在中文文件夹里的 WorkBuddy，终于找得到了

> 「腾讯」两个字，让插件整整看不见一个装好、登录着、正在运行的 WorkBuddy。

**你会看到**：插件卡片报「找不到 WorkBuddy 桌面端，无法取得密钥」，可你明明：程序装着、还开着、凭据文件就在那儿躺着。中文 Windows 上，只要**安装路径里带中文**（比如 `D:\ruanjian\anzhuang\腾讯\WorkBuddy\`）就会中招——国内用户把软件装进中文目录太常见了。

**为什么**：插件去注册表里问「WorkBuddy 装哪儿了」，用的是 `reg.exe`，而 `reg.exe` 按**系统控制台代码页**输出——中文系统就是 GBK（936）。我们这边却当成 UTF-8 去读。于是：

```
实际路径：D:\ruanjian\anzhuang\腾讯\WorkBuddy\WorkBuddy.exe
读出来：  D:\ruanjian\anzhuang\��Ѷ\WorkBuddy\WorkBuddy.exe   ← 存的什么鬼
```

`腾讯` 变成 `��Ѷ`，这个路径当然**不存在**。所有候选路径全部落空，插件就得出「没装」的结论。可笑的是它其实**探到了**注册表记录，只是**读成了乱码**。

这个坑和之前那个「装到非系统盘」是两回事——那个是找不到记录，这个是找到了但读不对。

**怎么修的**：

- **改走 PowerShell 读注册表**（主路径）。`Get-ItemProperty` 直接调注册表 API，**根本不过控制台代码页那一关**，中文路径原样拿到；
- **保留 `reg.exe` 作后备**（万一机器上 PowerShell 不可用），但**不再假定 UTF-8**：按字节读进来，逐个尝试各种编码，并且**用「这个路径是否真的存在」来判定哪个解码是对的**——这是唯一能区分「正确字节」和「看着像那么回事的乱码」的办法。

**顺带修了报告里提到的两点**：

- `DisplayIcon` 和 `InstallLocation` **两个字段都读**（不少安装包的 `InstallLocation` 是空的，只有 `DisplayIcon` 有值），并且清理 `",0` 后缀的逻辑保持不变；
- `doctor` **现在会把探测到的每一条路径原样列出来**，前面标 `✓`/`·` 表示存不存在。以前它压根不显示这些路径——而这恰恰是排查「装了却找不到」最该看的东西。**乱码路径现在一眼就能看见**，不用再靠猜。

### 验证

- 类型检查全绿，测试 **278 项全绿**（+2）。
- 新增 `tests/windows-registry-encoding.test.ts`：在本机**真实创建**一个含中文的目录（`D:\...\腾讯\WorkBuddy\WorkBuddy.exe`）并写进真实注册表，然后跑插件的真实探测逻辑，断言**拿到的路径与真实路径完全一致、且文件确实存在**。
- **反向验证**：把修复撤掉、退回「`reg.exe` + UTF-8」，含中文的路径**读不出来**（0 条），测试变红——确认这个测试真的能抓住这个 bug。
- 实测 `doctor` 输出：`✓ D:\DSH\_doc_check\腾讯\WorkBuddy\WorkBuddy.exe`，中文完整、存在性正确。

### 给中招的人（在你升级之前，或者万一还有别的编码）

临时指路，设完**完全退出 DSH 再启动**：

```powershell
[Environment]::SetEnvironmentVariable("WORKBUDDY_APP_EXECUTABLE",
  "D:\ruanjian\anzhuang\腾讯\WorkBuddy\WorkBuddy.exe", "User")
```

写进 `$DSH_HOME/.env` 也一样有效（不用注销，更省事）。

## 1.7.3 — 模型不会因为一次网络抖动就消失

> 开机那一秒网络还没起来，插件就把模型列表「降级」了，然后一整天都不再试第二次。

**你会看到**：某次重启后，国内版的模型从 16 个变成 10 个，`deepseek-v4.1-flash` 之类凭空消失（国际版没事）。更麻烦的是你之前勾选过那个模型，于是**依赖这个 provider 的东西开始报错**（`has no configured model "deepseek-v4.1-flash"`），会话被悄悄切到国际版的同名模型上，而你根本不知道为什么。

界面**没有任何提示** —— 只有日志里一条不起眼的 `[W]`。点卡片上的「重新检测账号」？**没用**。唯一的恢复方式是重启 DSH。

**为什么**：启动时去拉模型列表，那一次**失败了**（日志显示同一秒里有好几个独立组件都报 `fetch failed`，而 0.7 秒后国际版就成功了 —— 典型的开机网络还没就绪）。失败之后：

1. **不重试**，一次就放弃；
2. **静默回退**到插件内置的那张静态表 —— 那张表里没有 `deepseek-v4.1-flash`，于是「拉取失败」在你眼里就是「模型被删了」；
3. 「重新检测账号」这个按钮**只重新扫描账号**，压根不碰模型列表。名字起得太容易让人误会，你会以为它能修好，实际什么都不做。

**怎么修的**：

- **拉取失败自动重试**（1 秒 / 3 秒 / 8 秒，最多 3 次）。开机抖动基本一次就能救回来。重试会写日志并标明第几次，所以「列表为什么慢」是可查的。**一个 region 的重试不影响另一个** —— 两个网关是独立主机，没理由同归于尽；
- **新增「重新获取模型」按钮**，并把它和「重新检测账号」分清楚：前者只管模型，后者只管账号，而且**后者现在也会顺带刷新模型**（因为大家都会去点它）；
- **卡片会明说**：当前列表是「内置列表（离线）」时，模型区标题旁挂一个橙色标记，告诉你在看的是兜底表而不是完整清单，旁边就是重试按钮；
- **兜底表按真实上游数据重建**。这是顺手挖出来的一个更严重的问题：旧表**几乎全部过时** —— `hy3` 的窗口写着 32K（实际 192K）、`kimi-k3` 这个 id 上游早就不用了（实际是 `kimi-k3-1`），而 `deepseek-v4.1-flash`、`kimi-k2.6/2.7/2.8`、`glm-5v-turbo`、`hy3-x` 全都不在表里。我是**直接拉了国内版的真实接口**逐条核对后重写的，包含窗口大小和倍率。过时的兜底表比短表更糟 —— 它看起来权威，实际是错的。

### 一个差点修反的地方（顺手修了，免得白干）

改完重试我差点以为完事，结果发现：「刷新失败」会把一个**本来正常的**列表也打回兜底状态。也就是说，如果当前用的是实时列表、只是这次刷新没成功，卡片反而会显示「离线」。这是**修反了** —— 所以现在**刷新失败保留现有列表**，只有真的没有实时数据时才标记为兜底。

### 明确没做的

- **不做定时自动重拉**。开机失败已有重试兜底，而正常运行时定期轮询模型接口只会增加无谓的上游请求；真要更新，点按钮即可。
- **不做「缓存上次成功的列表到磁盘」**。这能彻底消灭回退问题，但会把模型清单持久化，涉及与 settings 文档的版本兼容；本轮先修「抖动即降级」这个主因，不夹带更大的改动。

### 验证

- 类型检查全绿，测试 **274 项全绿**（原 262 + 新增 13，另删掉 1 项一次性探针）。
- 新增 `tests/catalog-resilience.test.ts` 覆盖：首次失败第二次成功的恢复、用尽重试后抛错、**被调用方主动取消的请求不重试**（否则会在被要求停止后继续干活）、重试写日志、兜底表含关键模型且无重复 id、窗口值均有效。
- **反向验证**：把重试去掉 → 3 项变红；把「刷新失败降级」的错误改法放回去 → 1 项变红。确认测试真的能抓住这两个缺陷。
- 拉取国内版**真实接口**核对兜底表：共 16 个模型，已全部按实测数据录入。

## 1.7.2 — 自动化不再「一跑跑一天」

> 定好几点跑，就几点跑。之前是定好几点跑，然后从那一刻起每个整点都跑，跑到你睡觉。

**你会看到**：把签到配成 9 点，它 9 点跑了；然后 10 点又跑、11 点又跑、13 点、14 点、15 点……**每个整点准时跑一次，一直跑到第二天零点**。配了 `[9]` 的签到，一天能跑 8 次。猫猫旅行同理，满勤。

最诡异的是**有的任务正常、有的不正常**：活跃上报配的是 10 点，它就老老实实只跑一次。同样的代码、同样的时刻、同样的配置格式，凭什么它就能安分？

**为什么**：一个字段被当成两种意思用了。

闸门那边问的是「**配置的那个小时**花掉了没」——比如签到的 9 点，它去找的记号是 `今天的9点`。而跑完之后记账那边写的是「**现在几点**」——10 点 35 分跑完，写的就是 `今天的10点`。

**两边的答案几乎永远对不上**。于是闸门永远是开的，任务每小时都能再跑一次。至于为什么最后变成「每个整点一次」而不是每分钟一次——还有一道「同一小时内不许重复」的节流挡着，所以最密也就是每小时一发。

**那个「正常」的任务恰恰是证据**：上报配的是 10 点，而那次补跑碰巧发生在 10 点 35 分（同一小时内），它写下的记号**正好**是闸门要找的那个，于是就锁住了。纯粹是撞上的——换任何一个别的时刻，它照样失控。

还有两个更隐蔽的变体，**即使在正确的时间点触发也会失效**：

- **一天跑两次的任务**（猫猫旅行配 `[9, 21]`）：字段只有一个，存不下两个时间点。晚上 21 点跑完写下 `21`，早上那个 `9` 的记号就被顶掉了——于是它又「欠着」，22 点、23 点接着跑；
- **跑得久的任务**：记的是**跑完**那一刻。11:58 开始、12:01 结束，就记成了 `12 点`——哪怕它是准时触发的。

**怎么修的**：把「花掉的时间点」和「什么时候跑的」彻底拆开，而且花掉的时间点用**集合**记（因为一天可能有好几个）。

- **闸门**改成只认「被花掉的那个配置小时」，一次一个，最早优先；
- **节流**（同一小时不重复）改用单独的字段，不再和记账混在一起；
- **手动点「立即运行」不再吃掉当天的排期**——它是「额外再跑一次」，不是「今天就算完事了」。所以 10 点 35 分按一下按钮，不会把晚上 21 点的猫猫旅行取消掉。

### 顺手修了一个让我很惭愧的地方：卡片一直瞒着我们

这次的问题**本该一眼看出来**，但卡片上每个任务只显示日期：

```
每日签到   09:00    2026-09-28 · 2
```

那个 `2026-09-28` 是**日期**，不是时刻。所以一天跑 1 次还是 8 次，卡片上**是同一句话**——肉眼看不出任何区别，只能去翻日志才发现。这就是它能活这么久的原因。

修复：卡片改显示**真实运行时刻**（用的是本来就采集、本来就传输、就是没渲染的那个 `lastRunAtMs`）。数据链路一直是通的，就差最后打印出来那一步。

### 还没有做的（说清楚，免得以为都好了）

**运行记录仍然不落盘**，重启后当天「已跑过」的记忆会清空。所以如果你在 15:00 重启一次，已经跑过的 9/10/11 点会被认为「还没跑」，补跑一轮——**这是刻意保留的补跑设计**（笔记本睡过 10 点，醒来当天仍要跑），不是 bug。但它意味着「重启几次就补跑几次」，这点没有改变。

真要连这个也记住，得把「花掉的时间点」和收益账本一样持久化。这次没做，因为补跑本身是对的、而每次重启补跑一轮的代价是可接受的（任务都是幂等的）；把它一起改了反而会让「睡过头当天不跑」。**先说明白，不夹带。**

### 验证

- 类型检查全绿，测试 **259 项全绿**（原 248 + 新增 11）。
- 新增 `tests/automation-schedule.test.ts` 锁住四个场景：补跑后当日不再重复、一天两次的任务各跑一次且中间安静、跨整点仍记在被消耗的那个时间点上、手动运行不吃掉当天排期。
- **反向验证**：把修复**完整撤回**成原始写法后，这 5 个关键用例全部变红（含「每整点重复执行」那条）——确认测试确实能抓住这个 bug，而不是闭着眼睛也绿。

## 1.7.1 — 你存进去的设置，终于在重启后真的生效了

> 顺带让那些甩不掉的失效账号可以永久请出去。

这一版修的都是社区朋友报的问题（[#17](https://github.com/XDTrees/dsh-workbuddy-xdpool/issues/17)、[#18](https://github.com/XDTrees/dsh-workbuddy-xdpool/issues/18)、[#19](https://github.com/XDTrees/dsh-workbuddy-xdpool/issues/19)），症状各不一样，但核心都是同一句话：**「我明明设置过了，它当没看见。」**

### 一、重启一次，设置就白设一次

**你会看到**：把账号使用方式调成「轮换模式」、把积分自动化打开、模型只勾了三四只…… 配置明明写进文件了，重启 DSH 一看 —— 模式跳回「优先」，自动化显示「已关闭」，模型**全部打勾**。改一次、重启一次、退一次，堪称赛博西西弗斯。

**最关键的线索**（也是报问题那位朋友观察得最准的地方）：**同一张卡片上，「今日自动化」的收益账本能正常显示**（签到 +200、猫猫旅行 +26 都在）。

账本读得出来、开关却是关的 —— 说明配置**读得到**，只是**没人去用它**。就好比你钥匙插得进去，但没人转那一下。

**为什么**：负责把配置写到「池子 / 模型目录 / 自动化」这三个地方的那个函数，只在**两个事件回调**里被调用：设置变更时（0.1.5）和热更新时（0.1.7）。

问题就在这儿 —— 这俩都是**事件**，开机那一刻谁都不响。而 0.1.7 上那个 `configure({auto})` 只管登记「这个插件有个设置页」，**既不读值也不写值**。于是三条线全停在出厂默认值上，配置文件孤零零躺在磁盘上，写得一丝不苟，就是没人理它。

顺带这也解释了一个「灵异现象」：为什么**退回旧版反而正常** —— 旧版走的是另一条路（`onChange`），开机时会被触发一次。

**怎么修的**：开机时老老实实调用一次，就一行。回归测试专门盯着「这行必须是开机就执行的独立语句」，防止以后有人手滑把它挪回回调里。

### 二、自动化开关亮着「已开启」，实际一个任务都不跑

**你会看到**：开关明明开着，界面也没报错，但**所有任务永远不会触发**。一个安静的、什么都不做的自动化。薛定谔的积分。

**为什么**：一条自我强化的四段链条，每一环都在帮倒忙：

1. 配置结构里把时间表写成了「可选数组」，于是**「没设置」被自动填成了空数组 `[]`** —— 从此「我没配」和「我故意配成空」长得一模一样；
2. 调度器看到 `[]` 觉得「这是个有效值」，欣然采纳，**内置的默认时间表永远用不上**；
3. 判断「该不该跑」时看到空数组，直接回一句「不跑」—— **永远地**；
4. 卡片在回写配置时**漏掉了「猫猫旅行」的时间**，还把空数组原样写了回去。

于是文件被**固化**成空的，而且**你在界面上怎么点都修不好** —— 因为界面永远只会写回空数组。死循环。

**怎么修的**：空数组一律当作「没设置」，回落到默认时间表（签到 9 点、上报 10 点、任务 11 点、连登 12 点，猫猫旅行早晚各一趟 9 点和 21 点）；三个地方都改（构造、应用配置、卡片回写），并把时间表抽成**两端共用的一份** —— 宿主和浏览器代码没法互相引用，写两份迟早会漂移，那种漂移还特别隐蔽。顺手把「猫猫旅行永远写不回去」也修了。

### 三、模型选择一丢，就给你「全选」

**你会看到**：本来精挑细选勾了三四只模型，某天打开一看 —— **全勾上了**，而且**真正生效的也真的变成了全部**。你的精简清单变成了自助餐。

**为什么**：「没有选择」和「选择丢了」这两种情况，在代码里长得**一模一样**（都是 `undefined`）。而它的兜底是个**空对象**，空对象翻译过来恰好是**「全部启用」**。

所以一旦选择丢失，系统不是「保持不变」，而是**朝最离谱的方向** —— 把你有意关掉的模型全放出来。

**怎么修的**：兜底改成「**沿用现在正在生效的那份选择**」。丢了就丢了，至少不会变成「全开」。丢失只会原地不动，不会放飞自我。

### 四、失效账号终于可以彻底请出去

**这个不是 bug，是缺功能**。池子里混着国内版和国际版账号，国际版更容易触发风控。一旦某个号废了，它就一直赖在池子里 —— 而且**没有任何办法把它彻底弄走**。

现有三条路都不行：「停用」只是让它不参与轮换（**账号还在卡片上、凭据文件还会被读取**）；命令行 `remove` 只对你手动导入的快照有效；`disabledAccountIds` 同样是「排除轮换」，不是「移除」。

最要命的是：**只要你在桌面 App 里再登一次这个号，它就又回来了**。打地鼠。

**怎么修的**：新增**「移出池子」**，和「暂时停用」明确分开：

- **卡片**上每个账号多了个「移出池子」按钮，下面还有一块「**已移出的账号**」—— 每条都能**恢复**。移除不是单向门，点错了能找回来；
- **命令行**同步支持 `ignore` / `unignore` / `ignored`，`accounts` 也会列出已移出的号（不然账号凭空消失，你还以为插件坏了）；
- 被移出的账号**连凭据都不再读取**，所以它**不会在你重新登录后又偷偷溜回来**。

关于「为什么不干脆把凭据文件删掉」：那个文件就是桌面 App 当前登录的凭证，删了会把 App 一起登出；而且下次登录它还会生成回来。属于既伤人、又没用。

移出名单存在插件自己的文件里（`~/.dsh/.workbuddy-xdpool/ignored.json`），这样**命令行和卡片读写的是同一份** —— 不然会出现「卡片能改、终端改不了」的尴尬。

### 五、国际版模型的「倍率」和「免费」标记回来了

**你会看到**：国际版那几个模型的倍率（`x0.79` 这种）和「免费」标签不见了。光秃秃一行模型名，看着像没人管的弃儿。

**为什么**（这个是拉了真实接口逐字段对出来的，两个毛病叠加）：

1. 上游**明明发了** `tags` 字段，但我们的解析代码**从头到尾就没读它** —— 读的时候没读，转换的时候又丢一次。所以卡片的标签逻辑**对两个平台的所有模型都不可能命中**，白写了；
2. 「免费」一直在等一个叫 `free` 的标签出现，而**两个平台从来没发过这种标签**（实测标签是 `craft`、`text-to-image` 这类东西）。真正的「免费」写法是 **`credits: "x0.00"`** —— 国际版有三只模型就是零费率，它们一直免费，我们一直不知道。

**怎么修的**：把 `tags` 老老实实读进来传下去；「免费」改成**看倍率是不是 0**（谁也不会为了 0 费率专门发个标签）；倍率是 0 的时候**不再显示「x0.00 积分」** —— 零费率的免费模型旁边挂个 0，还不如干脆说「免费」。

另外给「静态兜底列表」也补上了倍率：以前上游一抽风就回退到那份没倍率的列表，表现就是「倍率突然全没了」，你还以为是插件坏了，其实只是网络打了个嗝。

### 六、顺便修了一个让我很尴尬的事

上一版我说「可以了」，结果有人（其实就是我）改完代码**只改了源码仓库，忘了同步到 DSH 真正加载的那个目录**。所以怎么重启都看不到新按钮 —— 代码在隔壁房间好好地跑着，你在这边找。

这版已经同步部署，并留了备份可以回退。

### 验证

- 类型检查全绿，测试 **248 项全绿**（原 222 + 新增 26）。
- 新增的两个测试文件**逐项做了反向验证**：把修复**撤回**去，测试必须变红（撤回一处 → 1 项红；撤回另一处 → 2 项红；撤回忽略过滤 → 1 项红；撤回标签读取 → 3 项红）。确认这些测试不是「闭着眼睛也全绿」的装饰品。
- 拿**真实构建产物**跑端到端：空时间表能解析出默认值、被移出的账号在**凭据文件还在的情况下不会被重新扫描进来**、恢复后能回来。
- 拿**真实的国际版接口数据**跑完整解析链，确认倍率和免费标记的实际渲染结果（20 个模型有倍率、3 个正确识别为免费）。

### 最后

感谢 [@hmtime](https://github.com/hmtime) 提交 #17 / #18。报告里「配置读得到、但没被应用」和「账本能显示、开关却是关的」这两句几乎是直接指向了根因 —— 光看现象的话，很容易一头扎进「肯定是写入失败了」的坑里查半天。这样的报告质量，值得一版单独的更新日志来谢。

## 1.7.0 — 同一构建通吃 DSH 0.1.5 / 0.1.7，设置入口搬进左栏

一句话：**这一版终于能在 DSH 0.1.7 上活下来了，顺带把设置入口搬进了左栏、把页面重新排了一遍。**

以前一个构建只能伺候 0.1.5 那条线，0.1.7 上是真的会出事 —— 不是"卡片不显示"这种小事，是整个 DSH 直接退出。现在两条线一个构建通吃。

### 一、0.1.7 上一启用插件，DSH 就原地去世

先说症状，因为它实在太有迷惑性了：用户装好插件、点启用、**进程直接没了**。

桌面端只留下一句 `DSH Host exited (1)`。日志？日志里最后一行还是个无关紧要的 warning，然后就**戛然而止**，一个 error 都没有。

这种"日志被齐刷刷截断"的样子，其实是宿主的一个设计在作祟：DSH 装了 `installFailLoud`，进程里**任何**没被捕获的异常、任何没接住的 Promise rejection，都会让它当场 `exit(1)`。而那句真正的死因只写进 stderr —— 打包版 Windows 应用压根没有控制台，于是它就悄无声息地消失了。查了半天日志找不到错，别怀疑自己，它真的没写进去。

那么是谁抛的？**三个坑叠在一起**，而且全在插件这边，内核无辜：

**坑 1：宿主那边的 API 换了个名字，老代码还在敲旧门。** 0.1.7 把 `settings.installSection(...)` 整个删了，换成了 `configure({auto}, owner)`。我们的代码虽然做了"先看看有没有"的判断，但问题是 —— 判断失败时它只是 **warn 一声就算了**，设置页从此永远不出现；而万一服务真在场，它就**直接裸调**，在 0.1.7 上"啪"地从 `apply()` 里抛出去。宿主一看：未捕获异常，走你。

**坑 2：客户端 `inject` 里写了两个"有你没我"的服务名。** 0.1.5 提供 `settingsScope`，0.1.7 换成了 `configForms`。而 cordis 的依赖闸门是**硬**的：`inject` 里只要有一个服务不存在，`apply` 就**永远不会被执行**，fiber 就永远挂在那里 PENDING。桌面端报 `renderer boot failed (plugins: dsh-workbuddy-xdpool)`，然后拒绝打开。它不报错，它就是不开。

**坑 3：卡片注册的那个槽位，0.1.7 里根本不存在。** `settings.plugin.item` 是 0.1.5 的专属座位。0.1.7 的设置左栏只认 `settings.section`（内置的通用 / 模型 / 插件页都坐那儿）。我们一直往一个不存在的座位上放东西，于是卡片安安静静地不显示 —— 不报错、不警告，就是不出现。

**怎么修的：** 一律改成"先探路、再走"，不猜。

- 宿主侧：有 `installSection` 就用它（0.1.5），没有就用 `configure({auto:true})`（0.1.7），两个都没有才 warn。写入时的命名空间也得跟着线路换 —— 0.1.5 用自己起的名字，0.1.7 得用**宿主给这个插件分配的条目 id**（`ctx.fiber.entry.options.id`）。这里猜错的代价是每次保存都报 `No configurable plugin entry`。
- 客户端：`inject` 只留两条线**都**有的 `slots` / `locale`，设置服务改用 `ctx.get()` 软探测（服务不在就返回 undefined，不抛）。
- 顺手声明 `engines.dsh: ">=0.1.5-rc.1 <0.2.0"`，让插件市场把两条线都认成兼容；另外把 `dsh.client.inject` 里早就停更的 `dsh-client-runtime` 噪声清掉了。

### 二、0.1.7 上保存没反应，或者说"没保存成功"

0.1.7 有个硬门禁：**schema 里一个 `volatile` 字段都没标的条目，直接拒收**。`write()` 抛 `has no volatile fields`，`describe()` 干脆跳过它 —— 页面就是一片空白。我们的 Config 当时一个都没标，于是保存必炸、页面必空。

还有个更阴的：0.1.7 把 volatile 字段以**活引用** `{get(): T}` 的形式交回来（这样改设置不用重挂载就能生效）。我们直接拿它去比较 —— 拿一个对象比一个字符串，结果就是**刚存进去的值，读回来是"没设置"**。

对，这就是那个"我明明填了保留积分，重开又变回 0"的元凶。不是没存进去，是读错了。

**怎么修的：** Config 全部 12 个字段都过一遍 `asVolatile()` —— schemastery 3.18.3+ 会调 `.volatile()`；0.1.5 那条线是 3.18.2，压根没这个方法，那就退化成什么都不做（不能手写 `meta.volatile`，那会绕过 schemastery 自己的摆放校验，塞给 0.1.5 一个它看不懂的东西）。读取则统一走 `unwrapVolatileDeep()` 把活引用剥开。另外监听 `loader/volatile-update`，保存后运行中的实例立刻重读，不用重启。

### 三、设置入口搬进左栏 + 页面重新排了一遍

- **入口**：改注册到 `settings.section`，左栏现在多出一行，名字叫 **XD Pool**。
- **图标**：这个槽位的注册契约只投影 `id` / `order` / `label`，**没有 icon 字段** —— 宿主对不认识的 id 一律画个齿轮。想换图标只能自己动手：照着 `dshmarket` 的做法，按 label 在 DOM 里认出自己那一行、打个标记，再用 CSS 把宿主的 svg 藏起来，用 `mask-image` + `currentColor` 把自己的图标盖上去（颜色跟着主题走）。外加一个 `MutationObserver` 盯着 —— 切语言、切主题时行元素会被重建，标记会掉。
- **页面**：以前要点一下才展开，现在**整页直接铺开**，并且重新排成分区卡片：页头（图标 / 标题 / 描述，右边放「重新检测账号」「清除冷却」）、状态卡片（地区切换 + 状态灯 + 汇总 + 账号使用方式）、自动化卡片、账号卡片、模型卡片。顺带修了个陈年小毛病：原来有个 `if (!open) return`，意思是**没展开就一次都不去拉状态** —— 所以你刚点开永远是空的，得傻等一轮轮询。现在挂载即拉。

### 四、顺手修的几件小事（都来自 0.1.7 真机排查）

- **取密钥的超时 10 秒 → 30 秒。** 那个子进程是拿 WorkBuddy 的 Electron 二进制当普通 Node 跑，冷启动第一次 spawn 实测就要 4.5 秒。碰上同时在跑 pnpm install、或者杀毒软件在全盘扫描，10 秒预算直接被击穿 → 所有加密凭据被读成"未登录"，还要再背 60 秒负缓存。成功结果本来就是进程级缓存，加长预算最多只付一次。
- **补上盘符根目录。** `D:\workbuddy\`、`D:\workbuddyai\` 是真实安装位置，可我们只扫 `Program Files`，一级扫描永远够不着它们。
- **顶层 IIFE 补 `.catch()`。** 那个 IIFE 里的 `await` 一旦失败就变成 unhandled rejection，在 `installFailLoud` 下同样是直接杀宿主。
- **保存收益账本失败不再拖垮宿主。** 这条来自社区反馈：以前 scheduler 把「写 settings」的调用放在 `try` 里但**没 await** —— 而 `try/catch` 只抓得住同步抛错，Promise 的 rejection 会直接漏成 unhandled rejection，在 `installFailLoud` 下就是 `exit(1)`。那位朋友遇到的正是这个：打开设置页 → 读状态 → 滚动收益账本 → 写盘失败 → 整个 DSH 起不来。他把原因归到「写入方法名从 `set()` 改成了 `update()`」，那确实是当时那一次抛错的直接原因（我们 1.6.0 已经改过了），但**结构上的隐患当时还在**：只要保存以任何理由失败（服务缺失、文件被锁、校验不通过），宿主照样会崩。现在给持久化回调的返回值挂上 rejection 处理，同时保留同步抛错的原有兜底 —— 保存失败只会记一条 warning，账本继续在内存里服务卡片，绝不影响已经领到的奖励。

### 验证

- `typecheck` / `typecheck:client` 全绿；vitest **222 用例全绿**（原 198 + 新增 24）。
- 新增 `tests/host-compat.test.ts`：两条线的注册分支互斥且都不抛、两个 API 都没有时只 warn、全部字段都标了 volatile、活引用的浅 / 深解引用、`inject` 不含互斥服务名、注册槽位是 `settings.section`、0.1.7 用条目 id / 0.1.5 用 namespace、整页无折叠且轮询不再依赖展开状态、左栏名称与图标注入、异步持久化失败不产生 unhandled rejection（该用例经反向验证：还原成旧写法时它会失败）。
- 拿**真实的 0.1.7 schemastery 3.18.4** 解析**真实的 Config**（12 个字段全部变成活引用、schema 校验无异常）；再用假宿主加载真实产物 `lib/index.js` / `lib/client.js`，确认 `apply()` 在 0.1.7 / 0.1.5 / 两个服务都没有 这三种情形下都不抛异常。
- `lib/` 与 `src/` 同步重建（不然从 GitHub 源码装的人拿到的还是旧产物）。

### 最后

这一版由用户在本机 DSH Desktop 2.0.14（内核 0.1.7-rc.1）实测确认：**入口出来了、卡片显示了、名字和图标都对了。**

感谢反馈问题的朋友 —— 那个"日志戛然而止"的现象描述得非常关键，否则光看日志根本无从下手。

## 1.6.1 (2026-09-24)

### 同机双桌面 build：凭据按各自 keyId 解开

国内 `WorkBuddy.exe` 与国际版 `WorkBuddyAI.exe` 各自独立密钥，每个加密字段的
envelope 里带 keyId。同机双 build 时，旧 opener 假设"全局唯一一把密钥"，
keyId 不匹配就报 `ciphertext 错误 / 找不到账号`。

修法：`encryptedFieldOpener` 先预热密钥缓存，再返回同步闭包，按字段
`envelope.keyId` 用 `atRestKeyFor` 选对应 build 的密钥；无 build 能提供该
keyId 时报"此字段无可用密钥"而非静默空串。

回归测试 +3（全仓 198）：不同 keyId 各用自身密钥解开、无 build 提供时抛错、
错误密钥在场仍命中正确 key。

## 1.6.0 (2026-09-24)

这一版修的都是「已装、已登录，插件却说找不到 App / 存不进去」这一类误报。

### 一、WorkBuddy 装在非系统盘时找不到 App（社区反馈 + 本机复现）

报错：`holds encrypted credentials but the desktop app could not provide the key`，
但 App 明明装着并在运行。

根因：Windows 只探测四个固定在**系统盘**的路径，而实际安装位置是自定义盘符 ——
本机实测两个 App 都在非默认位置，且**国际版的文件名都不一样**：

```
D:\workbuddy\WorkBuddy.exe        国内版 5.5.3
D:\workbuddyai\WorkBuddyAI.exe    国际版 5.6.2   ← 文件名都不同
```

修法（三层，按可靠性排序）：

1. **读注册表**（最权威）——安装器自己记录的 `DisplayIcon` / `InstallLocation`，
   不管装在哪个盘、目录叫什么、可执行文件叫什么都能找到；
2. 环境变量 `WORKBUDDY_APP_EXECUTABLE`（用户显式指定，优先级最高）；
3. 兜底枚举：`ProgramFiles` / `ProgramW6432` / `ProgramFiles(x86)` / `LOCALAPPDATA`，
   **外加所有固定盘符**的 `Program Files`，再向下扫一层匹配 `workbuddy*` 目录。

同时补上国际版可执行文件名 `WorkBuddyAI.exe` —— 它此前从未进过候选，
所以哪怕路径对了也找不到。

**实测验证**：注册表方案在本机正确发现两个 App，且用国内版 App 派生的密钥
能解开国际版凭据（两个 App 共用同一个构建期密钥，`keyId` 完全匹配）。

### 二、报错文案不再误导

原文案暗示「去装 App」，而用户 App 就装着。现在区分两种情况，并给出真正可执行的指引：
设置 `WORKBUDDY_APP_EXECUTABLE` 指向实际路径，并明说**重新登录无效**
（凭据本身是好的，缺的是密钥）。

### 三、读账号很慢 / 重新检测账号也报错

每次读凭据都会 spawn App 并等待 10 秒超时；一旦失败，逐个凭据文件再来一遍。
新增**失败负缓存**（60 秒）：一次失败后短期内不再重试，
既让「扫描账号」瞬间返回，也保证装上/启动 App 后无需重启 DSH 就能恢复。

### 四、「保留积分」保存报 `settings service unavailable; creditReserves was not saved`

**这是我 1.5.0 引入的 bug**：校验写入了不存在的 API。
本版 `dsh-settings` 暴露的是**按命名空间**的写入方法，没有 `set(key, value)`：

```
update(ns, patch, expectedRevision)    // 把 patch 合并进该命名空间的用户层
replace(ns, section, expectedRevision)
mutate(ns, ops, expectedRevision)
```

现在改用 `update(ns, { [key]: value })`。**「await + 回读校验」的理念保持不变**
（它确实抓到了问题，只是抓错了原因）——写入后仍然回读文档比对，不一致就报错。

### 测试

188 → 195（新增 `app-location.test.ts` 7 例：注册表优先、override 优先、
多盘符与文件名变体、macOS 仍走 bundle 而不碰注册表）。

## 1.5.3 (2026-09-24)

### 内核依赖对齐 DSH 实际版本，消除「需要 0.1.7」的歧义

`devDependencies` 里十个 `@deepseek-ai/dsh-*` 包原先钉在最老的版本
（`0.1.1-rc.2` / `0.1.2-rc.1`），而插件实际运行在 DSH Desktop 2.0.13 捆绑的
**`0.1.5-rc.2`** 上——开发环境与运行环境不一致，正是姊妹项目踩过的那类坑
（用旧类型构建、或反过来用新类型构建跑在旧内核上）。

现在钉到 **`0.1.5-rc.2`**，与实际运行内核一致。`dsh-client-runtime` 例外：该包
已停止发布（最后版本 `0.1.1-rc.2`），保持不动。

**peerDependencies 未改**，仍是最宽的 `>=0.1.1-rc.1 <0.2.0`。实测（semver）该范围
同时接受 `0.1.5-rc.2` 与 `0.1.7-rc.1`，比 `^0.1.5-rc.1`、`^0.1.5-0` 都广，所以
插件本身从来没有版本不兼容——市场页面上那句「需要 DSH >=0.1.7-rc.1」是市场对
预发布范围的判定方式所致，不是插件声明有误。

内核 `0.1.7-rc.1` 目前只在 npm 的 `next` 通道（`latest` 仍是 `0.0.1-rc.1`），
属于预发布；内核版本由 DSH Desktop 应用捆绑，需等官方发新版桌面端才能跟进。

### 测试

仍为 188 通过（本次只改依赖声明，无代码改动）。

## 1.5.2 (2026-09-24)

### 修掉测试对运行时区的依赖（发布流程在 CI 上红了）

1.5.0 把签到的小时判定改成显式 `Asia/Shanghai` 之后，测试却仍在用
`new Date(2026, 8, 7, 10, 30)` 构造时刻——那是**本机时区**的 10:30。本机在 UTC+8 时
恰好等于北京时间 10:30，所以本地全绿；换到 UTC 的 CI 上，同一时刻变成北京时间 18:30，
于是 `isFireHour(..., [10])` 返回 false，四个用例集体变红。

**代码没问题，是测试的构造方式错了**：用一个「运行机器时区」的输入去断言一个
「固定北京时区」的实现，结论必然随机器而变。

修法：测试里所有时刻改用 `beijing(y, m, d, h, min)` 显式构造（`Date.UTC(h - 8)`），
并新增一条用例专门钉住「同一个瞬间在任何时区下判出同一个小时」。

验证：`UTC` / `America/New_York` / `Asia/Shanghai` / `Europe/London` **四个时区各跑一遍，
均 188 通过**。

（顺带修好一处漏掉的 `AUTOMATION_JOB_KINDS` import——它让「卡片与调度器任务列表一致」
那条用例在 UTC 下失败。）

## 1.5.1 (2026-09-24)

### 「保留积分」改成填完点保存，并且告诉你存没存上

上一版修好了写入不落盘却报成功的问题，但交互仍然不好：输入框**一失焦就自动提交**，
你既没有明确的「保存」动作，也不知道到底有没有生效——失败了只在卡片顶上飘一行提示，很容易错过。

现在：
- 输入框只是草稿，**不再失焦自动提交**（回车或点「保存」才会写入）。
- 「保存」按钮只在草稿与已存值不同时可用，避免误点与空提交。
- 结果**就地显示在按钮旁边**：保存中… / 已保留 N 积分 / 保存失败，请重试。
- 保存成功后本地立刻定格新值，不用等下一次轮询——这是「重开又不显示」观感的直接解法。
- 输入框加了聚焦态（绿色描边），宽度从 76px 调到 84px。

### 测试

187 通过（本次为客户端交互改动，未新增用例）。

## 1.5.0 (2026-09-24)

这一版修四处实报问题，其中第一处直接决定 Mac 用户能不能用。

### 一、Mac 上 WorkBuddy 5.6.2「获取不到账号」——桌面端加密了凭据

现象：Mac 上 App 装着、也登录着，插件却一个账号都列不出来。

根因不在路径，在**加密**。WorkBuddy 桌面端从 **5.6.0 起**把 auth 文件里的
`accessToken` / `refreshToken` / `nickname` 从纯字符串改成了加密信封
（`{"$wbEncrypted":1,"envelope":"…"}`，AES-256-GCM），而且 **macOS 与 Windows
同样如此**——此前「只有 Windows 加密」的判断是错的。原来的读取代码是
`typeof auth.accessToken === 'string'`，遇到信封对象直接判定「没有凭据」，于是
把「已登录」误报成「未登录」。

修法（`src/at-rest.ts` 新增 + `src/accounts.ts` 接入）：
- 向**本机已安装的 App 自己**索取字段密钥：用 `ELECTRON_RUN_AS_NODE` 跑它的原生绑定
  (`electron_browser_workbuddy_storage.loggerGet()`)，就地派生密钥。插件不内置任何密钥
  副本，密钥只在进程内存缓存、不落盘。
- 二进制定位改为**问 bundle 自己**：macOS 的 `CFBundleExecutable` 是 `Electron`
  而不是 `WorkBuddy`，按 App 名拼路径永远找不到 App。候选含国际版 `WorkBuddy AI.app`，
  并支持 App 被归入 `/Applications/子目录/`，扫到的候选先用 `CFBundleIdentifier`
  确认身份才执行（每个 Electron 应用的二进制都叫 `Electron`，只按名字匹配有风险）。
- **「未登录」与「登录信息读不出来」不再共用一句话**：加密但拿不到密钥时抛
  `WorkBuddyEncryptedCredentialError`，文案指向「装 App / 用 `WORKBUDDY_APP_EXECUTABLE`
  指定位置」，并明说**重新登录没用**——因为凭据本身是好的。

### 二、签到到点不跑

两个独立原因，都会让 09:00 的签到静默错过：
- **时区**：判定用 `date.getHours()`（本机时区）。活动窗口按北京时间定义，机器时区不是
  北京时就会错点。现改为显式 `Asia/Shanghai`（`AUTOMATION_TIME_ZONE`）。
- **错过不补**：原来要求「当前小时正好等于配置小时」。DSH 在 09:00 没运行（或笔记本睡过去了），
  10:00 再启动时 `10 ∉ [9]`，当天就再也不跑。现改为**补跑**：只要配置的小时已过、且该时段
  当天未跑过，下一次 tick 立即执行。

### 三、字体太淡 + 时间显示不全

- 自动化面板里时间戳（`上次运行` 那列）被左侧名称以固定 `72px` 挤掉，且没有 `nowrap`，
  长日期会被换行/截断。现给该列独立的宽度策略与 `white-space:nowrap`。
- 一批文字用了过淡的 `#8a97b5`（`auto-hint` / `auto-total-label` / `earned-label` /
  `auto-switch` 等）与 11px 字号，对比度不足。统一提到次级色 `#c6c9d0`、字号 12px。

### 四、「保留积分」填了数值、重开还是 0

根因是**写入没有校验**。`setSetting` 原来是 fire-and-forget：不 await、不问结果，
于是「settings 服务 resolve 了但值没落盘」这种失败会**被报告成保存成功**，卡片显示已保存，
下次读取又变回 0——用户无法判断到底有没有生效。

修法：`setSetting` 改为 async，**await 写入 + 回读文档校验**，不一致就抛错，
由路由返回失败、卡片显示出来。比较用忽略键序的深比较（`stableJsonEqual`），
否则两个内容相同、键序不同的对象会被误判为「没落盘」。四处写入（保留积分、账号启停、
模型选择、积分台账）全部走这条路径。

### 测试

新增 16 例，总数 171 → **187**：加密凭据 7 例（含「不可解密必须报 ENCRYPTED 而不是未登录」、
「密钥不对不能返回垃圾」）、落盘校验 6 例（含「setter resolve 但没存必须抛错」）、
签到补跑 2 例、以及既有的调度/凭据用例随语义更新。

### 溯源

`src/at-rest.ts` 移植自 [dingminhua/dsh-connect-workbuddy](https://github.com/dingminhua/dsh-connect-workbuddy)
（MIT, Copyright (c) 2026 LaoDing）——该模块最先定位并修复了「5.6.0 起 macOS 也加密凭据」
（其 issue #15 真机取证）。移植保留其全部判定逻辑，未作改动。

## 1.4.1 (2026-09-24)

### 修了：hy3 超长对话还是会弹 400

1.4.0 让溢出消息能被 Harness 认出、并给 shim 加了本地压缩，但 hy3 仍然会爆。根因是
**窗口值写错了**：catalog 里 hy3 的 `contextWindow` 填的是 `200_000`，而它真实上限远小于
此。shim 压缩时按「估算 token 数的一半」设预算（约 100K），DSH 压力触发也按 200K 算，
两侧都以为 200K 够用，所以压缩到 100K 仍远超真实窗口，重试再次溢出。

修法：
- catalog 里 hy3 的窗口改为真实值 `32_000`（同步把 `maxOutputTokens` 从 128K 调到 8K）；
- `recoverFromContextOverrun` 不再用「估算一半」，而是用模型**真实**窗口算预算
  （`realWindow * 0.8 - 2048`），并在调用处把 catalog 的窗口传进去。

这样无论 DSH 外层还是 shim 内层，都按真实窗口压缩，不会再把压过的 prompt 发到真实窗口之外。
- 新增 `context-budget-real-window.test.ts` 钉住这个回归（含「hy3 不再声明 200K」）。

## 1.4.0 (2026-09-24)

### 长对话不再撞死在上下文上限上

以前聊到一定长度，就会弹出一个 `400 context_length_exceeded` 然后被送回主页，只能重开会话。
现在会自动收缩上下文继续跑，不再打断你。

这里其实有两层保险，各自管不同的情况：

**第一层是 Harness 自带的。** DSH 本来就装了 `compaction-basic`，它会在发请求之前先算一遍 token
压力，超了就摘要、重试。问题是它认错误的方式是「看这段文字像不像上下文溢出」，而插件原来报的是
一句友好英文 —— `the conversation exceeds <模型名>'s context window` —— 恰好是它唯一认不出来的
那种写法。于是它以为这是个普通的坏请求，跳过了恢复，直接把 400 抛给你。

（顺带一个坑：上游 WorkBuddy 自己那句 `input length too long`／业务码 `11115`，同样不在它的
识别清单里。所以「把上游原话原样透传」这条路也走不通，必须主动改写成它认得的措辞。）

现在溢出时会输出它认得的写法，Harness 的自动摘要就接上了。

**第二层是插件自己的。** 就算 Harness 那层没兜住（比如窗口值报得不准，或者你一口气粘了个巨大
文件），插件会自己压缩一遍再重试一次：先丢最旧的回合，保留 system 和最近几轮；还放不下就把被丢
掉的回合交给模型做个摘要塞回去；再不行才硬截断。摘要这一步哪怕失败也只会降级成直接截断，绝不
会反过来让你的这一轮请求失败。

### 「API 密钥无效」不再把所有账号卡死在第一个上

账号池的本意是：某个号不行就换下一个。但错误分类里有个漏洞 —— HTTP 401 只有在响应体里恰好
出现两条特定标记之一时，才会被认成「登录态失效」（可刷新、可轮换）。上游换个说法，比如
「api密钥无效」、`invalid api key`、`unauthorized`，就掉进了兜底的 `client` 类。

而 `client` 在轮换循环里是**终态**：直接 `break`，不再试后面的号。结果就是一个坏掉的号把整个池
钉死在第一个账号上，2/3/4 号全都白装着。

现在 401 和 403 无条件算「登录态失效」—— 刷新 token 然后换下一个号。另外把常见的中英文失效措辞
也补进了标记清单，这样即便状态码不是 401（比如被包在 200 信封里）也还能认出来。

### 其它

- 顺手修了个压缩逻辑里的真 bug：它用同一个变量同时表示「留下来的」和「被丢掉的」，结果明明已经
  砍到只剩几条，却报告「没有变化」，导致摘要功能整个跳过、根本没执行。
- 新增两组测试：`context-overflow-contract.test.ts` 逐字复刻了 Harness 的错误匹配规则（它将来改
  措辞时这个测试会变红，提醒你同步改）；`upstream-error-classification.test.ts` 钉住了上面那个
  401 分类回归。

## 1.3.0 (2026-09-23)

上一版把八类任务链接了进去，这一版修的是**「接进去了但你看不见」**的问题——功能在跑，界面上却没显示，等于白做。

### 猫猫旅行一天只跑一趟，等于坏了一半

旅行的流程是「派出去 → 回来领奖」，需要**两趟**。原来默认时段只配了 12:00 一个点，意味着猫早上出去之后，**要等到第二天**才有人管它。

改成 **09:00 + 21:00 两趟**（早上派出去，晚上回来领）。同时把每个任务的「今天跑过了」判断从**按日期**改成**按时间点**——按日期判断会把晚上那趟直接吞掉，这个守卫跟多时点本身是冲突的。单时点任务（签到、上报、任务奖励、连登）行为不变，同一小时内重复检查仍然不会重复跑。

> 参考项目的默认值就是 `[9, 21]`，注释里写的理由是「一趟派出 + 一趟领奖闭环」。

### 卡片现在告诉你「具体领到了什么」

原来每个任务只显示「日期 · 账号数」，回答不了「我最在意的那个任务领到了没」。

现在会**列出这一轮实际领到的奖励名**：

- 任务奖励 → 列出台任务标题（如「体验设计创意模式」「召唤 3 次专家团」）
- 每日签到 → `签到 +100`
- 猫猫旅行 → `猫猫旅行 +10`

连登奖励还没到解锁天数时，会显示**还差几天**（如 `7d in 4d`）——所有档位都是未解锁属于正常状态，但只写「未解锁」会让人以为坏了。

### 修掉「猫猫旅行永远不显示」

有个真 bug：积分自动化面板里只显示签到 / 上报 / 任务 / 连登四行，**猫猫旅行那行永远不出现**，尽管它确实在跑。

根因是那行任务的判断逻辑里，**列表本身就是缺的**——界面渲染一行一个任务，而列表里没有 travel，分支里也没有，类型定义里同样没有。这类「加了功能忘了加列表」的失败模式是**静默的**：任务照跑，用户看不见，也不会报错。

除了补齐三处，还加了个**防回归测试**：卡片的任务列表必须和调度器的任务列表逐项相等、顺序一致。这个不变量之前没人守。

### 其它

- 行内文案「未排程 / 尚未执行」改成「当天不跑 / 还没跑过」，原来的说法不好懂。
- 补上中英两份缺失的「猫猫旅行」标签（之前那行显示的是原始 key）。
- README 重写（中英双语）：按「多账号池」和「积分自动化」两块组织，把 13 个任务名列出来、实测数据写进去，并把几个踩坑结论翻译成大白话。
- 截图更新：卡片全貌换成含自动化面板的新版，另加一张自动化面板特写。
- 测试从 134 增至 139。

### 已知限制（未变）

- `Expert_Philanthropy`（公益专家）需要真实捐款，不做。
- `black_cat`（夜猫子）只在 23:00–08:00 计分且无积分奖励，不做。
- `Model_chat_GLM5.2` 与 `wb_wechat_oa_subscribe_task` 留待下个版本。
- `Expert_team_use_3` 偶发卡在 2/3（怀疑单账号当日额度，跨天恢复，未验证；新账号不受影响）。

## 1.2.0 (2026-09-23)

把成长中心剩下的**八类客户端任务**也接进自动化。这些任务在任务中心里写的是「升级桌面客户端后点击某个入口」，听起来只有人坐在真实客户端前才能完成；实际上计分器看的是**行为事件流**，只要事件形状对、指纹对，任务就会涨进度。这一轮把每条链都在真实账号上跑通并回读确认了计分。

### 新增的任务链

| 任务 | 积分 | 判据 |
| --- | --- | --- |
| 探索优秀灵感 | +100 | `web_element_click` + `playbook_cta_click` + `playbook_prompt_send` 事件组（「发提示词」才是判据，不是卡片曝光） |
| 使用 5 个模板 | +100 | 五组 `agent_task_created_with_template` + `template_used`，判据是**五个不同模板**，所以一次要发五组 |
| 尝鲜热门技能 | +100 | 真实对话（**服务端** requestId）+ `skill_info`（润泽小馆·日报撰写），响应要标成 `finishReason: tool_calls` |
| 体验「和平精英」主题 | +100 | `appearance/set` 存主题 + `appearance_skin_apply` 事件，两者缺一不可 |
| 体验资料库 | +100 | 走 **web 指纹**上报 `library_doc_intro_click` |
| 召唤 5 次专家 | +100 | 专家市场真实 id + 召唤链 + 带 `X-Expert-Id` 的真实对话 |
| 召唤 3 次专家团 | +100 | 同上，`expert_type=team` |
| 体验轻量云专家 | +100 | 同上，但用事件要 `mode: LOCAL`、`type` 留空、`cost=0` |

### 这一轮踩到并修掉的两个坑

**专家链之间必须留间隔。** 连着发两条专家使用，计分器会判成**同一次会话**，只涨一个进度。实测：间隔 300 毫秒时两条链只计一条，拉到 6 秒后每条都计。专家任务因此改为链间固定 6 秒（`EXPERT_SUMMON_GAP_MS`，测试里置 0）。

**三类指纹不能混用。** 计分器按任务认不同的指纹家族：`Library_read` 只认 web 指纹，用桌面指纹发同样的 `web_element_click` 会被接受然后丢弃。事件链现在自带「走哪个通道」，由调度器分流到 `reportDesktopEvents` 或 `reportWebEvent`。

### 其它改进

- 事件链从调度器里搬到了独立的 `task-events.ts`：调度器决定**什么时候**发，这个模块决定**发什么**，每条链都是纯数据，好读也好测。
- `WorkBuddyScheduler` 及其常量现在从包入口导出，方便直接写脚本验证，不用绕过卡片走 HTTP。
- 新增 64 个测试（`task-events` 21 个 + 调度器链路 22 个 + 专家间隔等），全量 134 个通过。

### 已知限制

- **`Expert_team_use_3` 有个号停在 2/3**：该账号当天已用掉两次专家团，第三次不再计分，换未用过的专家团也不涨。怀疑是该任务对单账号有当日额度，跨天恢复，暂未确认。新账号不受影响（实测 0/3 → 3/3）。
- **`Expert_Philanthropy` 不做**：需要真实捐款，没有可绕过的路径。
- **`black_cat` 不做**：只在 23:00–08:00 计分，且纯对话无收益。
- **`Model_chat_GLM5.2` 与 `wb_wechat_oa_subscribe_task` 未接入**：实现路径已明确（前者要真实 glm-5.2 对话 + 对齐模型字段上报），留下个版本。

## 1.1.0 (2026-09-23)

新增**积分自动化**：插件可以在后台替你完成成长中心的日常动作，不用每天手动点一遍。

### 它是怎么工作的

开启后，调度器每分钟醒一次，到点就跑当天的任务，每个任务每天只跑一次（按本地日期记「今天已跑」，过零点自动重置）。四个任务各有独立的执行时段，默认这样安排：

| 任务 | 默认时段 | 做什么 |
| --- | --- | --- |
| 每日签到 | 09:00 | 领取当天签到奖励 |
| 活跃上报 | 10:00 | 上报一次对话活跃 |
| 任务奖励 | 11:00 | 报名开放任务 + 领取已达标的奖励 |
| 连登奖励 | 12:00 | 连登档位兑换 + 抽奖（本轮先占位，下轮接入） |

**为什么上报排在任务之前**：上报会点亮成长中心的任务进度，后跑的任务那一趟才能读到刚涨上去的计数。顺序反了就会出现「进度明明到了却没领到」。这不是随手排的，是实测出来的。

### 一、任务中心自动领取

每个账号走一遍：拉任务列表 → 把还没报名的任务批量报名 → 把已达标的奖励逐个领掉。卡片上汇总显示本次领取了几个任务、加了多少积分。

两个动作都是**幂等**的，重复跑不会重复入账：报名对已报名的任务返回成功，领取对已领过的返回 `already_claimed` 并记为成功。所以某个账号中途失败、下一轮重跑是安全的。

### 二、活跃上报

按客户端 `chat_request_send` 事件的完整形状上报（37 个字段），而不是只发最小几个字段——上游对「字段不全」的表现是**返回 200 然后静默丢弃**，所以字段必须发全，且必须带 `userId`。

上报成功后会回读连登天数做验证。这里有两个实测踩到的坑，都已规避：

- 连登接口的路径**不带 `/v2` 前缀**（和任务的 `/v2/activity/growth/*` 不一样）。用错前缀不会 404，而是返回一个没有 `streak` 字段的响应；
- 天数藏在 `data.streak.days` 里，读平铺的 `data.days` 会永远得到 0，从而把每一次成功的上报都误报成「静默丢弃」。

另外，连登计数是**异步写入**的：上报后立刻回读可能还是旧值（实测某账号上报瞬间读到 0、一分钟后读到 1）。所以回读为 0 时只记一条提示日志，**不重试**——上报本身按天幂等，反复重发只会浪费每天一次的名额。

### 三、只碰该碰的账号

- **国际版账号全部跳过**：global 域没有成长任务体系，调用只会产生噪声。
- **你在卡片上关掉的账号跳过**。
- **正在冷却的账号跳过**。
- **一个账号失败不影响其他账号**：出错的那个跳过，继续跑下一个，并在汇总里记下失败数量。

账号之间默认间隔 800ms 串行执行，避免一排账号同时打上游。

### 四、卡片上的自动化面板

账号卡片新增「积分自动化」区块：一个开关控制总开关，开启后才展开显示各任务的执行时段和上次执行结果（日期 · 成功数/失败数）。

开关默认**关闭**——后台自动发请求这件事应该是你主动开启的。关闭状态下不会发起任何后台请求。

### 配置

配置项 `automation`，对应卡片上的开关：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `false` | 总开关 |
| `checkinHours` | `[9]` | 签到时段 |
| `reportHours` | `[10]` | 上报时段 |
| `taskHours` | `[11]` | 任务时段 |
| `streakHours` | `[12]` | 连登时段 |
| `exhaustCooldownMs` | 30 分钟 | 账号额度用尽后休息多久 |

### 实测结果

在真实账号上验证了完整链路：4 个国内账号各领到 1 个任务，合计 **+600 积分 +23 能量**；紧接着再跑一次，四个账号全部领取 0、入账 0，确认幂等。上报后任务进度确实从 3/5 涨到 5/5，验证了「上报点亮任务」这一步是真的。

## 1.0.1 (2026-09-23)

修复两个用号逻辑上的缺陷，并把账号卡片重新排了一遍。

### 一、「当前使用」显示的账号不对

卡片上显示的账号，是你**最近一次实际在用**的那个吗？之前不是 —— 它显示的是「**准备尝试**」的账号。

举个例子：某个账号积分用光了，插件去试它、失败、自动换到另一个号继续服务。但你确实在用（换号成功了），卡片却还显示那个已经废掉的号。

现在改成**只有请求真正成功**才记录，所以显示的永远是你实际在用的那个。

### 二、账号积分用尽时，会直接把错误抛给你

上游有两种"不让用"：

| 情况 | 含义 | 之前的表现 |
| --- | --- | --- |
| **频率限制** | 这个号暂时被限流，等会儿能恢复 | 正确：冷却这个号，**自动换号** |
| **额度用尽** | 这个号这个周期的积分花完了 | ❌ **直接报错给你**，不换号 |

现在额度用尽也会**自动换到有积分的账号**，并把那个号整体停用 30 分钟（不是只停用某个模型）。请求不会再因此失败。

### 三、账号卡片排版重做

- 每个账号的**开关**做成了胶囊按钮（和「账号使用方式」同一套样式），一眼能看出是开还是关
- 账号卡**分层更清楚**：标题行（名字｜状态｜开关）→ 分隔线 → 信息与积分两栏
- 去掉了多余的边框和重复信息（不再显示 `www.workbuddy.cn` 这类域名 —— 上面的区域标签已经说明了）
- 新增顶部「**当前使用**」提示条，一眼看到正在用哪个号

## 1.0.0 (2026-09-21)

这一版把「账号」和「用号方式」都交给你控制。

### 一、可以停用不想用的账号了

账号列表里每个账号右侧新增一个开关，关掉它这个账号就**不再参与请求**。

- 关掉的账号仍然显示在列表里（变灰），随时可以再打开
- 设置会被保存，**重启 DSH 后依然有效**
- 只影响路由，不会删除或改动你的登录凭据

### 二、新增「均衡」用号模式

原来的两种方式都保留，另加一种：

| 模式 | 行为 |
| --- | --- |
| **优先**（默认，行为不变） | 一直用同一个账号，直到它被限流才换下一个 |
| **均衡**（新增） | 每个可用账号都参与抽取，**闲置越久权重越高** |
| **轮换** | 严格轮流，把额度摊平 |

**为什么需要「均衡」**：默认的「优先」会死磕第一个账号，把它打到限流才换 —— 如果你有 5 个号，其余 4 个基本闲着。切到「均衡」后请求会自然分散到各个账号，**更不容易撞限流**，可用时间更长。

在卡片顶部「账号使用方式」里切换，即时生效。

### 其他

- 显式选定的账号（如卡片上「下一个」标记的那个）在三种模式下**都会被优先使用**
- 处于冷却中的账号在「均衡」模式下**一定不会被选中**，冷却结束自动回到抽取池

## 0.4.5 (2026-09-21)

本版**功能与 0.4.4 完全相同**，只是换了一条发布通道。

### 为什么会有这个版本

0.4.4 的改动没能通过 npm 发出去：账号的两步验证绑的是**安全密钥（passkey）**，而 npm 命令行发布只接受**认证器 6 位数字码**，两者不通用。

现在改为由 **GitHub Actions 自动发布**：给仓库打一个 `v*` 标签，GitHub 就用 OIDC 直接把当前版本发到 npm —— **不需要任何 token，也不再需要验证码**。

所以请以 0.4.5 为准，它包含了 0.4.4 的全部修复（图文模型贴图、国内版/国际版模型勾选各自独立）。

### 顺带修好的构建问题

有 3 个依赖此前只在开发机上"碰巧"存在（靠历史安装残留），别人克隆仓库后跑测试会直接失败。现已正式写进 `package.json`，干净环境也能正常构建与测试。

## 0.4.4 (2026-09-21)

这一版修两个毛病：给「支持图片」的模型贴图会报错，以及国内版和国际版的模型勾选会互相覆盖。

### 一、贴图报错

选「图文」模型贴图时，会报 `pi-ai image input requires the durable attachment service`。

上一版把模型真正的图片能力修对了，贴图于是改走「原生图片通道」。但这条通道要求插件把宿主的**图片存取服务**接上，而插件一直没接 —— 以前所有模型都被当成「不支持图片」，这条路根本走不到，所以问题一直藏着。

现在把这一步补上了：插件接上宿主的附件服务与文件服务，图片能被正常读取并随请求发出去。这只是「把该接的线接上」，图片本身仍是原样发给模型。

### 二、国内版和国际版的模型勾选不再互相覆盖

之前两个版本共用同一份模型勾选，所以：在国内版勾好几个模型保存，再切到国际版勾另一套保存，**前面那份就被覆盖了**，两边最终都变成后保存的那一套。

原因是两边的选择存在同一处，写入时也是往同一个地方写。现在改成**各自独立保存**：国内版一套、国际版一套，互不影响。切 tab 时未保存的改动也不会串到另一边。

升级后原来的那份勾选会被两边同时沿用，不用担心配置丢失 —— 之后各改各的即可。

## 0.4.2 (2026-09-19)

这次主要修了三个毛病。

### 一、国际版账号终于能被识别了

之前国际版账号一直检测不到。原因是筛选登录文件时只认「点号」拼出来的文件名，而国际版客户端登录后生成的文件是 `workbuddy-desktop-ai.info`（中间是连字符），于是被整个跳过了。

现在改成只看文件后缀，不管文件名长什么样都能收进来。实测国内版 4 个、国际版 1 个账号都能正常识别。

### 二、国内版和国际版不再共用同一份模型列表

之前两个版本共用同一份模型清单，而且这份清单只从国内版账号拉取 —— 换句话说，国际版看到的其实一直是国内版的模型。

现在两个版本各查各的：

- 国内版：16 个模型
- 国际版：21 个模型（之前只有凑数的 10 个，而且内容还是国内版的）

国际版独有的 Auto / Fast / Balanced 这些模型现在也能正常显示。

顺带修了国际版读取模型的方式：它的接口地址和客户端标识跟国内版都不一样，之前照搬国内版的写法，国际版那边会直接报错，所以才一直退回那份凑数的清单。

### 三、模型选择器里同一个供应商不再被拆成两组

之前模型选择器里「WorkBuddy XD Pool（国内版）」「（国际版）」会各出现两次，免费模型和付费模型被分到不同的组，中间还夹着别的插件，看着像重复注册了。

根因是插件把每个模型都上报成「不支持图片」。宿主上如果装了图片增强类插件，它会给这些模型再补一条**名字一模一样**的条目，于是同一个名字就出现了两遍。

现在按上游真实的能力上报，分组就合并回来了。

另外卡片里的「图片输入」勾选也改了语义：勾选只表示**额外**支持图片，不会再反过来把没勾选的模型降级成「不支持」。

## 0.4.0 (2026-09-16)

本次更新来自两条用户反馈与一次上游兼容性对齐：账号现在可以**按顺序逐个用尽**（不再平均分摊），积分包**逐条显示具体到期时刻**，并修掉了一处会让所有接口返回 401 的凭据选择缺陷。

### 新增

- **账号使用方式可切换（优先 / 轮换）**：卡片状态行下方新增开关，默认**优先模式**。

  - **优先模式**：始终由同一个账号服务，直到它被限流才顺延到下一个；冷却结束后它**立刻回到队首**接管 —— 该账号的积分在冷却期间并未被消耗，所以无需从头排队。
  - **轮换模式**：保留原来的平均分摊行为，供希望把额度摊平到各账号的用户选择。
  - 切换**即时生效**并写入插件设置，**对所有账号、所有切换状态通用**，不需要重启宿主。
  - 优先级顺序是确定性的：桌面 App 当前登录的账号 → 上游签发时间较新者 → 存储过期时间较晚者。此前顺序取决于文件名字典序，实际会出现 `0, 2, 1` 这类非预期排列。

- **积分包逐条显示到期时刻**：原先只给出「3 天内到期」的合计数，看不到具体时间；现在每个积分包单独标注它的到期时刻（精确到分钟，例如「到期 09/19 15:36」），3 天内到期的以琥珀色高亮。月度周期套餐显示下次刷新时刻（「刷新 10/01 00:00」）。

  - 之所以精确到分钟而不是只给日期：上游发放一次性礼包的到期时刻是**任意的钟点**，并非「过 0 点即失效」，只显示日期会让人误判。

### 布局

- **积分包列表改为两行网格**：包名与数量在首行左右分栏，到期时刻在次行跨栏并与包名左对齐。此前到期时刻被挤到第二行且从容器左边缘起排，列表看起来参差不齐。

### 修复

- **同一账号存在多个凭据文件时会选中已失效的那一个，导致积分 / 签到 / 模型全部返回 401**。此前按**存储的 `expiresAt` 最大**来挑选凭据，但 `expiresAt` 描述的是「签发时有效期有多长」，**不代表上游仍然接受** —— 上游吊销 token 时不会同步改写该字段，于是一个早已失效的备份可以声称比真实可用的文件**更晚过期**，从而被长期选中。

  - 现改用 **`auth.lastRefreshTime`（上游自己的签发时间）** 作为新鲜度判据，并在解析凭据时读入该字段。排序优先级：① 桌面 App 当前登录的 live 文件 → ② 签发时间较新者 → ③ 存储过期时间（仅作为文档缺少签发时间时的回退，保证比较是全序的）。

- **国际版登录域名识别不全**：参考桌面客户端自身的国际域名清单（`workbuddy.ai`、`workbuddy.cc`），并补充 CodeBuddy CLI 使用的 `codebuddy.ai`。此前只识别 `workbuddy.ai`，落在其他拼写上的国际账号会被误判为国内版，token 被发往国内网关而在 openresty 层被拒绝。

- **国际网关写死单一域名**：国际版账号按品牌域名区分且**互不通用**（在 `codebuddy.ai` 签发的 token 会被 `workbuddy.ai` 网关拒绝，反之亦然），因此网关地址改为**跟随凭据自身的域**，未识别的域名回落至桌面端网关。chat / billing / referer / 模型目录四处一并生效。

- **上游以 HTML 页面拒绝凭据时给出可执行提示**：识别 openresty / APISIX 的鉴权拒绝（401/403 且响应体是 HTML），改为提示「凭据已被上游网关拒绝，通常说明用的是旧登录留下的失效凭据；请重新登录 WorkBuddy 桌面端后在卡片中选择该账号」，不再原样抛出 HTML 片段。非鉴权类的非 JSON 响应保持原有的通用提示。

- **部分模型不显示思考档位**：上游部分模型的推理元数据使用**单数形式**（`effort` 而非 `supportedEfforts`），此前该形态会被直接丢弃。现将其规范化为插件已理解的复数形状，并携带声明的档位到 `defaultEffort`。

### 测试

- 新增 `tests/pool-priority.test.ts`（10 例）：优先模式下连续请求命中同一账号、仅在该账号冷却后顺延、冷却结束后回归队首、按模型冷却不影响其他模型；轮换模式的轮转与运行时切换；凭据新鲜度的四类排序（live 优先、签发时间优先、缺失签发时间时回退过期时间、秒/毫秒单位归一化）。
- 修正 `tests/failover.test.ts` 中依赖轮转顺序的限流桩：改为按**已出现的不同凭据数**计次，不再假设「token 序号即账号位置」，因此与账号排序解耦。
- 全套 **36 个测试通过**。


## 0.3.0 (2026-09-16)

本次更新把卡片界面按参考插件的形态重做了一遍，并补齐了国内版 / 国际版的完整分离。

### 新增

- **国内版 / 国际版 拆成两个独立供应商**：`workbuddy-xdpool`（国内版）与 `workbuddy-xdpool-global`（国际版）分别注册为独立 provider，模型选择器里各占一个分组。两条链路各有独立的回环端点（各自端口与密钥），互不影响；账号按登录域名严格归属各自区域，国内版请求绝不会走国际版账号，反之亦然。

- **卡片顶部新增「国内版 / 国际版」切换栏**：两个 tab 固定显示，各自带一个健康状态指示点。未登录的那一侧显示明确的空状态与**该区域的登录步骤**（含国际版客户端名称、可用的登录方式、网络环境要求），而不是一片空白。

- **模型管理**：模型列表支持逐项操作 —— **勾选启用 / 停用**、**图片输入**单独开关、**上下文窗口**在「默认上限」与「模型原生上限」之间切换（仅对原生窗口超过默认值的模型显示）。改动为草稿式，需点「保存」生效，另有「放弃修改」。保存后**无需重启宿主**即可在选择器里生效。

- 卡片截图新增「国内版 / 国际版切换」一张（中英 README 均已引用）。

### 变更

- **账号区与积分区重做排版**：账号信息、积分包明细、合计大数字与签到按钮改为分区网格布局，数字更醒目，签到按钮位于合计下方，不再多个区块横向挤在一起。
- 模型行现在同时展示输出上限与推理档位（上游提供时）。

### 修复

- **切换 tab 后仍显示另一区域账号**：`refresh` 回调此前在依赖数组为空的情况下闭包引用了当前区域，导致切换后请求的始终是首次的区域。现改为把区域作为参数传入（回调身份稳定），并**按区域分别保存各自最近一次状态** —— 切换 tab 时不再闪空白，隐藏 tab 的状态指示点也持续有效。
- **国际版域名识别不全**：桌面客户端把 `workbuddy.ai` 与 `workbuddy.cc` 同列为国际版域名，此前只识别前者，登录落在 `.cc` 的账号会被误判为国内版并请求错误网关。现已一并识别。
- **模型勾选控件不可用（显示为灰色）**：客户端注册时未注入设置作用域，导致卡片判定为只读。现注入 `settingsScope` 并通过它写入模型选择 —— 该选择保存在插件设置中，**对所有账号、所有切换状态通用**，设定一次即可。
- 保存的模型选择改由宿主的**模型发现接口**下发，使保存结果即时反映到模型选择器，而无需重启。

- **两个 provider 一直显示「加载失败」**：注册适配器时构造的 provider profile 漏了 modelErrors 字段。宿主解析每个模型时都会读这个 Map，于是每次解析都抛 `Cannot read properties of undefined`，模型目录把它渲染成「{provider} 加载失败」。现已补上该字段（与参考插件一致），两个区域的模型解析全部恢复正常。
- **provider 注册后设置页读不到配置作用域**：插件未在顶层 inject 中声明 settings 服务，宿主不会为该插件挂载设置视图，其 provider 行渲染时读取命名空间视图会得到 undefined。现已声明，并改为同步直接调用 ctx.settings.installSection。

### 说明

- 额度/限流自动切换能力保持不变，并按 (账号, 模型) 粒度冷却：一个模型被限流不影响该账号其它模型；账号令牌失效会自动刷新重试；全部账号耗尽后才向调用方返回 429。

## 0.2.0 (2026-09-16)

本次更新在既有的多账号自动容错池基础上，补齐了每日签到、国内/国际版双区域适配，并把做签到的多账号体验做成了「一个账号一个按钮」的形态。

### 新增

- **每日签到**：设置卡片在每个账号的积分区下方新增签到区块，显示当前连签天数、每日可领积分与里程碑额外奖励，并提供一键领取按钮。

  - 多账号**逐个领取**：池里每个账号各有一个签到按钮，可一次领完所有账号的当日奖励，**不需要先把池的优先账号切过去**。
  - **不会重复领取**：领取前会先重新查询该账号的签到状态；今日已领取的账号直接返回「今日已签到」，不会再打一次领取接口。按钮在已领取 / 未开通签到活动时自动置灰。
  - **失败不拖垮卡片**：某个账号的签到查询失败时，只在该账号下显示一行错误提示，其余账号与整个池状态照常渲染。
  - 新增 CLI 子命令 `checkin`：不带参数查询所有账号今日签到状态，`checkin all` 领取全部账号奖励，`checkin <账号标签>` 只领指定账号；支持 `--json` 输出机器可读结果。

- **国内版 / 国际版自动适配**：按每个账号凭据里的登录域名自动选择上游域名——国际版登录（`workbuddy.ai`）走 `www.workbuddy.ai`，国内版（默认）走 `copilot.tencent.com` 与 `www.codebuddy.cn`。同一池内可以混用两种区域的账号，各自请求各自区域的接口，账号切换与自动容错轮换对两种区域一并生效。

- **签到按钮的连签奖励提示**：到达连签里程碑时，签到区块额外显示里程碑天数与额外奖励积分。

### 安全

- 签到是本插件唯一的写操作，按四重守卫保护：仅接受 `POST`、仅接受回环（same-origin）来源、请求必须显式携带目标 `accountId`（缺失返回 400、未知账号返回 404），且在领取前二次确认当日状态。请求体读取带 64 KB 上限，避免超大/挂起请求占用宿主内存。
- 签到状态进入卡片文档前同样经过脱敏处理，令牌类文本不会外泄到浏览器。

### 修复

- 修正测试中两处已过期的断言：一是 provider 名（`workbuddy-pool` → `workbuddy-xdpool`）；二是限流断言仍按「账号级冷却」校验，与现有的**按 (账号, 模型) 粒度冷却**语义不符——现按 `modelCooldowns` 校验，并断言账号级冷却未被误置。这两处修正让多账号自动容错的回归测试重新可用（测试总数 17 → 26）。

### 安装体验

- **已发布到 npm**：`dsh-workbuddy-xdpool` 现可从 npm 安装，安装只需约 10 秒、仅拉取插件自身一个包（依赖已全部标记为 optional，见下条）。推荐用 `dsh plugin --profile desktop add dsh-workbuddy-xdpool`。

- **安装速度优化（约 140 秒 → 数秒）**：把 6 个由 DSH 宿主进程提供的运行时包（`@deepseek-ai/dsh-llm`、`dsh-llm-pi-ai`、`dsh-settings`、`cordis`、`schemastery`、`@earendil-works/pi-ai`）在 `peerDependenciesMeta` 中标记为 **optional**。插件自身从不拉取它们；此前未标记 optional，包管理器会自动解析并安装它们的整棵依赖树（含 AWS / Google / Anthropic / Mistral SDK 等），实测安装 112 个包、耗时约 140 秒 —— 现在只需约 1 个包、数秒完成。

- **构建产物随仓库提交**：`lib/`（`index.js` + `index.d.ts` + `bin.js` + `client.js`）不再被忽略，直接从 GitHub 安装时**不需要任何安装期脚本**，因此不会再出现 pnpm 的「构建脚本被拦截，请放行后重试」提示，装完即用。
- 相应地，`prepare` 脚本改为 `prepublishOnly`（发布到 npm 前仍会自动构建），安装路径上不再有脚本触发点。
- 新增 `lib/index.d.ts` 类型声明（此前 `package.json` 的 `types` 指向该文件但构建未产出）。

### 说明

- 保留了原有的额度/限流自动切换能力，并在本次改动后重新做了回归验证：单账号限流时同请求内轮换到下一个健康账号、按 (账号, 模型) 粒度冷却（一个模型限流不影响该账号其它模型）、令牌失效自动刷新重试、全部账号耗尽后才向调用方返回 429。
