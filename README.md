# 星核实验场 · Star Core Lab

Hilbert 的 50 关原创 Canvas 弹弓物理小游戏：球弹力小，星核放在木塔顶上，打塌木塔让星核掉下来。

纯静态站点，无依赖、无外部素材。

## 本地预览

```bash
python3 -m http.server 8080
```

然后打开 <http://localhost:8080/>。

## 结构

```
star-core-lab/
├── index.html          # 游戏页（入口）
├── assets/
│   ├── arcade.js       # 游戏引擎
│   ├── arcade.css      # 游戏样式
│   ├── style.css       # 基础变量与字体
│   └── favicon.svg
└── README.md
```

## 部署

Cloudflare Pages：项目名 `star-core-lab`，构建输出目录 `.`（无构建步骤）。
