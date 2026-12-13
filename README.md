# 野生球台 · 雨后温室

一关竖屏弹珠游戏。按住并松开发射，触碰左右侧抬起挡板；键盘也可使用方向键和空格。点亮三盏花灯，触发「温室盛放」。一局三颗球，两次在球台上种下机关的机会；它们直接改变下一球的路线或救球机会。

## 本地运行

需要 Node.js（22 或以上）。无需安装依赖。

```sh
node scripts/build.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

打开 http://localhost:8080。(手机试玩请用可访问的 HTTPS 版本；手机的 localhost 不是电脑。)

## 验证与资料

```sh
node --test tests/*.mjs
```

- [首关需求、玩法与验收](docs/DESIGN.md)
- [模块契约和共享几何](src/contract.js)
- [确认的目标图](reference/approved.png)

温室底图与各可动机关独立绘制，触摸操作、物理、得分和动画都是真实对局逻辑。没有账号、付费、广告或联网请求；设置与最好成绩仅保存在当前浏览器。

## GitHub Pages

[开始试玩](https://iazrael.github.io/marbles/) · [查看发布结果](https://github.com/iazrael/marbles/actions/workflows/pages.yml)

每次推送到 `main` 或从该分支手动运行工作流时，先跑测试，再将静态游戏打包到 `dist/` 并部署。只有网页入口、样式、运行时模块与游戏素材会进入网站，设计稿、文档和测试不随站点发布。
