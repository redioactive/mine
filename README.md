# hash256-cli

这是一个本地命令行启动器，用来调用 Vast.ai 的 GPU 跑 HASH256 挖矿脚本。默认情况下，命令是在你的电脑上执行，但真正的 GPU 挖矿任务会跑在 Vast.ai 云实例上。

如果你明确需要，也可以切换到本地 CPU 或本地 OpenCL GPU 模式。

合约地址：

`0xAC7b5d06fa1e77D08aea40d46cB7C5923A87A0cc`

## 默认行为

- `npm run mine`
  从本地命令行调用 Vast.ai，创建或更新云实例，然后在云 GPU 上运行脚本。
- `npm run start`
  和 `npm run mine` 一样。
- `npm run mine:cpu`
  在本地 CPU 上跑。
- `npm run mine:gpu`
  在本地 GPU 上跑。

## 环境要求

- Node.js 20+
- npm
- 一个专门用于挖矿的钱包私钥
- 一点 ETH，用于主网 gas
- Vast.ai 账号
- Vast.ai API Key
- 一个能被 Vast.ai 实例拉取的 Git 仓库

## 安装

```bash
npm install
```

如果官方 miner 文件下载失败，可以再执行一次：

```bash
npm run refresh-miner
```

## 配置 `.env`

先准备配置文件：

```bash
copy .env.example .env
```

至少填写这些：

```env
HASH256_PRIVATE_KEY=0x你的64位私钥
HASH256_RPC_URL=https://ethereum.publicnode.com

VAST_API_KEY=你的_vast_api_key
HASH256_VAST_REPO_URL=https://github.com/你的用户名/hash256.git
```

然后二选一：

1. 用 `offer id` 新建实例

```env
HASH256_VAST_OFFER_ID=123456
```

2. 用 `instance id` 复用已有实例

```env
HASH256_VAST_INSTANCE_ID=36572211
```

说明：

- `HASH256_PRIVATE_KEY` 必须是 `0x` 开头的 64 位十六进制私钥，不是钱包地址。
- `HASH256_VAST_REPO_URL` 必须是你的 Git 仓库地址，Vast.ai 会从这里拉代码。
- `HASH256_VAST_OFFER_ID` 用于新建实例，来自 `https://cloud.vast.ai/create/`
- `HASH256_VAST_INSTANCE_ID` 用于复用现有实例，来自 Vast 的 `Instances` 页面

## 本地命令行调用 Vast.ai GPU

最常用命令：

```bash
npm run mine
```

等价于：

```bash
node src/cli.js --vast
```

这条命令会在本地完成这些事：

1. 读取 `.env`
2. 检查链上状态
3. 调用 Vast.ai API
4. 创建新实例，或者更新已有实例
5. 给云实例下发 `onstart`
6. 让云实例在 Vast.ai GPU 上运行挖矿脚本

## 用 offer id 新建云实例

在 `.env` 里填写：

```env
HASH256_VAST_OFFER_ID=123456
HASH256_VAST_REPO_URL=https://github.com/你的用户名/hash256.git
```

然后执行：

```bash
npm run mine:vast
```

## 用 instance id 复用已有云实例

在 `.env` 里填写：

```env
HASH256_VAST_INSTANCE_ID=36572211
HASH256_VAST_REPO_URL=https://github.com/你的用户名/hash256.git
```

然后执行：

```bash
npm run mine:vast
```

程序会在本地命令行里：

- 查询这个实例状态
- 更新实例的 `env` 和 `onstart`
- 重启实例
- 让 Vast 在实例启动后自动执行脚本

## 查看将要提交给 Vast 的内容

```bash
node src/cli.js --vast-dry-run
```

如果只想打印启动脚本：

```bash
npm run vast:onstart
```

## 本地模式

本地 CPU：

```bash
npm run mine:cpu
```

或者：

```bash
npm run mine:local
```

本地 GPU：

```bash
npm run mine:gpu
```

Windows 下本地 GPU 模式通常需要先编译：

```powershell
.\build-gpu.ps1
```

## 常用命令

```bash
npm run start
npm run mine
npm run mine:vast
npm run mine:cpu
npm run mine:gpu
npm run status
npm run benchmark
npm run check
```

## 常见问题

`HASH256_PRIVATE_KEY looks like a wallet address`

说明你填的是地址，不是私钥。私钥必须是 `0x` + 64 位十六进制。

`HASH256_VAST_REPO_URL or --vast-repo is required`

说明没有配置 Git 仓库地址。Vast.ai 实例需要 clone 这个仓库。

`no_such_ask` 或 `offer is not available`

说明 `HASH256_VAST_OFFER_ID` 已过期，或者你填成了 `Instance ID`。重新去 `https://cloud.vast.ai/create/` 选一台当前可用的机器。

`Invalid user key`

说明 `VAST_API_KEY` 不对，或者填成了占位值、SSH key。

`genesis is not complete; mining is not open yet`

说明链上还没开放挖矿。

## 检查

```bash
npm run check
```

如果 PowerShell 拦截 `npm.ps1`：

```powershell
npm.cmd run check
```
