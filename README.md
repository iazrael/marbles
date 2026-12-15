# 野生球台 · 雨后温室

**当前正式版：1.0.0。** 页面右上角显示发行版本；构建仍按提交号生成独立的资源路径。

一关竖屏弹珠游戏。按住并松开发射，触碰左右侧抬起挡板；键盘也可使用方向键和空格。点亮三盏花灯，待铜瓣打开后，再用挡板向上直击金色机心，触发「温室盛放」并拿到 3,000 分。一局三颗球，两次在球台上种下机关的机会；它们直接改变下一球的路线或救球机会。

## 本地运行

需要 Node.js（22 或以上）。无需安装依赖。

```sh
node scripts/build.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

打开 http://localhost:8080。(手机试玩请用可访问的 HTTPS 版本；手机的 localhost 不是电脑。)

**第一次玩**：按住右半屏接稳球，松开后看右板上的两段铜纹。早拍打花灯，晚拍冲左坡充电。学会后本局提示会收起。打偏或漏球不会关掉已打开的机心，下一拍仍能再试。

- 默认是「机心 · 教学」。网址末尾加 `?aim=0` 关教学，或用 `?classic=1` 玩三灯即盛放的经典版。两种规则的最高分分开保存。
- 加 `?observe=1`（已有参数用 `&observe=1`）可在暂停或结算时导出本局命中记录，默认不记录，不上传。

## 验证与资料

```sh
node --test tests/*.mjs
```

可选的真实入口回归：先按上节启动本地站点，在装有 Chrome 的电脑上另开终端运行（用临时目录放 Playwright，不写入项目依赖）：

```sh
qa=$(mktemp -d)
npm install --prefix "$qa" playwright-core
NODE_PATH="$qa/node_modules" node scripts/browser-smoke.cjs
```

可用 `CHROME_BIN` 指定浏览器路径，`PORT` 指定本机端口。脚本以四种窗口尺寸检查暂停、教学、机关、直击、结算及成绩隔离，截图保存至 `qa-output/`。帧时钟由脚本控制，不能据此判断真机帧率或触感。

- [当前版本：教学、三机关与机心验收](docs/GREENHOUSE-POLISH.md)
- [初版需求与验收](docs/DESIGN.md)
- [模块契约和共享几何](src/contract.js)
- [确认的目标图](reference/approved.png)

温室底图与各可动机关独立绘制，触摸操作、物理、得分和动画都是真实对局逻辑。没有账号、付费、广告或联网请求；设置与最好成绩仅保存在当前浏览器。

## GitHub Pages

[开始试玩](https://iazrael.github.io/marbles/) · [查看发布结果](https://github.com/iazrael/marbles/actions/workflows/pages.yml)

每次推送到 `main` 或从该分支手动运行工作流时，先跑测试，再将静态游戏打包到 `dist/` 并部署。只有网页入口、样式、运行时模块与游戏素材会进入网站，设计稿、文档和测试不随站点发布。
