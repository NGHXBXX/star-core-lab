# 星核实验场 · Star Core Lab

Hilbert 的 5 关先导版原创 Canvas 弹弓物理小游戏：球弹力小，星核可能是假的；打塌结构、识破假星核、用「念头」让子弹飞一会儿。

纯静态站点，无依赖、无外部素材。五关五种风格：宇宙、VHS、动物园、武侠、Excel。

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

Cloudflare Pages：项目名 `star-core-lab`，构建输出目录 `dist`（构建命令把 index.html 和 assets 复制进去）。
