# React-Arcade

一个 React 小游戏合集。每个游戏独立开发，共用一个 pnpm 工作区和一个 [GitHub Pages 橱窗](https://siliconyc.github.io/React-Arcade/)。初始化不包含示例游戏。

## 新增游戏

1. 在 `games/<game-id>/` 新建子目录，放该游戏的源码、素材和 `package.json`。只声明本游戏使用的依赖（如 `react`、`react-dom`）。在仓库根目录运行 `pnpm install`，共用根目录的 `pnpm-lock.yaml`，不为每个游戏另建锁文件。当前初始化以 Node.js 24 与 pnpm 11 验证。
2. 只运行或构建需要的游戏，例如 `pnpm --filter ./games/<game-id> dev` 或 `pnpm --filter ./games/<game-id> build`；命令由各游戏的 `scripts` 定义。
3. 将可独立打开的静态产物放进 `docs/games/<game-id>/`，入口为 `index.html`。用相对资源路径（Vite 可设置 `base: './'`），从项目站点子路径直接访问也应正常工作。
4. 在 `docs/index.html` 的列表加入 `./games/<game-id>/` 链接，并移除空状态提示。GitHub Pages 从默认分支 `dev` 的 `/docs` 发布，无需引入共享运行时。

仓库代码使用 MIT 许可证；各游戏使用的第三方素材须保留来源和相应授权。
