# DMS-shit · 会拾校园二手平台

COMP3013 团队项目。当前导入的是购买、购物车、结算和模拟支付的前端原型，尚未接入真实登录、数据库或支付。

## 打开项目

双击根目录 `打开网站.html`，或打开 `website/index.html`。图片已保存在本地，无需安装依赖。浏览器购物车使用本地存储，订单和联系人暂存内存。

## 文件结构

| 目录 | 内容 |
| --- | --- |
| `website/` | 当前可运行源码、图片和页面说明，日常开发入口 |
| `design/brand/` | 会拾 Logo、品牌预览 |
| `design/previews/current/` | 归档时的当前页面预览 |
| `design/previews/earlier-designs/` | 历史设计，仅供参考 |
| `docs/requirements/` | 原始课程要求、展示指南、示例压缩包 |
| `docs/handoff/` | 完整聊天与接力说明，保留历史上下文 |
| `docs/migration-manifest.json` | 本次迁移的源路径、目标路径和文件校验值 |
| `archive/development/` | 历史制作、检查脚本和中间截图 |
| `archive/packages/` | 旧版打包文件，开发以 website 为准 |
| `archive/original/` | 原文件夹说明和旧清单 |

## 团队开发约定

按功能模块协作，每位成员负责自己的前后端。当前模块为商品购买、购物车和支付。其他模块接入前对齐路由、用户身份、数据结构与共享样式。

样式加载顺序为 styles.css、experience.css、polish.css、brand-intro.css；脚本顺序为 app.js、experience.js、polish.js、brand-intro.js，存在依赖，不要随意调整。

主色保持 #EB5E0B，顶部橙底白字、圆润按钮、书页加箭头 Logo。最新入场为精简版，不要从历史截图恢复已删除的按钮。详细交互见 `website/README.md`。

修改后检查直接购买、购物车勾选购买、删除与撤销、支付失败重试、移动端显示。真实后端仍需实现服务端权限、价格与库存校验、订单事务及用户购物车隔离。

## 迁移说明

2026-11-15 从桌面“会拾校园二手平台”完整复制并重新分类，逐文件核对 SHA256。原文件夹保留为备份；此后请在本仓库 website 中继续开发。

交接文本及历史脚本内的桌面旧路径是历史记录；当前源码以本仓库 website 为准。archive 内部分脚本会改写页面或引用旧电脑绝对路径，不应直接批量运行。旧 manifest 只描述迁移前结构；新的迁移清单记录本次复制时的校验值，后续修改会改变这些值。
