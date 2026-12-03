# 击碎星核

手机竖屏优先的 Canvas 弹弓破坏小游戏。按住底部蓝球向下拖动，松手向上发射；左右偏拉调整方向。

实现 50 个可自由选择的关卡，10 个主题各 5 关：太空、VHS、动物园、水墨、Excel、霓虹、荒诞施工、摸鱼办公室、纸上剧场、抽象终章。每局有限弹药，实体支撑、配重、叠层挡板、错层窗口与多星核构成不同结构。第一关保留「配重危机」。直接击中星核同样有效，没有技能或隐藏条件。1 发三星、2 发二星、更多发一星；每关最佳星级独立保存在本地。过关可进入下一关，第 50 关显示结局。

纯静态站点，无依赖、无外部素材。物理采用 120 Hz 固定步长、轴对齐实体碰撞、受损和支撑传播；碎块也参与碰撞。目标是可靠、有反馈的结构坍塌，不是高精度旋转刚体模拟。弹药耗尽后会等待球和碎块落定再结算。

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
│   ├── arcade.js       # Canvas 绘制、pointer 输入、页面状态
│   ├── levels.js       # 50 关配置、主题与物理验证解
│   ├── physics.js      # 浏览器 / Node 共用的确定性模拟
│   ├── solvability.test.js # 全关稳定性、真实发射解与困难关回归
│   ├── physics.test.js # Node 内置测试
│   ├── arcade.css      # 游戏样式
│   ├── style.css       # 基础变量与字体
│   └── favicon.svg
└── README.md
```

## 验证

```bash
node --check assets/physics.js
node --check assets/arcade.js
node --test
git diff --check
```

触屏使用 pointer capture，取消触摸、丢失捕获、切后台不会发射或扣弹药；第二根手指不能接管拖动。手机实际手感、浏览器缩放和安全区仍需真机确认。

## 部署

Cloudflare Pages：项目名 `star-core-lab`，构建输出目录 `dist`（构建命令把 index.html 和 assets 复制进去）。
