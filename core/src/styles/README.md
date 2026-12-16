# 样式与主题层

MAARC 的界面遵循**逻辑与表现分离**：

- Vue 组件只负责数据、交互和语义 class（`.md-btn`、`.md-field`、`.md-card` 等），不包含皮肤样式。
- 视觉样式集中在可替换的主题层：
  - `theme.scss`：主题入口。
  - `themes/material.scss`：默认的 Material Design 3 主题（设计令牌 + 组件皮肤 + 原生控件皮肤）。
- 宿主只需全局引入 `@maarc/core/styles/global.scss`（它引入 `theme.scss` 并提供结构重置）。

## 替换主题

方式一：在 `theme.scss` 中替换 `@use` 的主题文件：

```scss
@use './themes/your-theme.scss';
```

方式二：在应用入口或任意样式文件中覆盖 `--md-sys-*` 令牌，例如：

```css
:root {
    --md-sys-color-primary: #0057b8;
    --md-sys-shape-corner-medium: 16px;
}
```

## 令牌与语义 class 约定

主题层需要为以下语义 class 提供样式（默认实现在 `themes/material.scss`）：

- 按钮/图标按钮：`.md-btn` + `.md-btn--{filled,tonal,outlined,text,elevated,danger,success}`、`.md-icon-btn`
- 输入控件：`.md-field`、`.md-field__box`、`.md-field__label`、`.md-field__input`、`.md-field__select`
- 卡片/标签/页签/弹窗：`.md-card`、`.md-chip`、`.md-tabs` / `.md-tab`、`.md-dialog`、`.md-scrim`
- 列表/提示：`.md-list`、`.md-list-item`、`.md-snackbar`、`.md-notice`
- 选择控件：`.md-switch`、`.md-toggle`
- 抽屉：`.md-drawer`、`.md-drawer-cover`、`.md-drawer__body`
- 原生 `input` / `textarea` / `select` / checkbox / radio / range / color / file 也由主题层统一绘制。

通用控件组件位于 `core/src/components/ui/`，组件本身不使用 scoped 视觉样式。
