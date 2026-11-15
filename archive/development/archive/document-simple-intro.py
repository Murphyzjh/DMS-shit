from pathlib import Path
p=Path('outputs/campus-market/README.md');s=p.read_text(encoding='utf-8')
s=s.replace('底部“重置演示”恢复三件商品。','').replace('购物车支持单选、全选、金额汇总及移除后 6 秒内撤销。','购物车支持单选、全选、金额汇总；每件商品有垃圾桶图标与“删除”按钮。完整购物车和侧边购物袋均支持删除后 6 秒内撤销。')
a=s.index('## 会拾品牌与入场动画');s=s[:a]+'''## 会拾品牌与精简入场动画

新版 Logo 是书页与向上箭头，位于 assets/huishi-logo.svg。
入场仅显示 Logo、会拾名称、命名解释，以及命名解释下方的 HUI SHI / CAMPUS MARKET。
已移除学校说明、跳过按钮、停留阅读和倒计时提示、进入按钮、上下装饰栏。动画约 6.5 秒后自动进入，也可点击画面、按 Enter/空格或 Esc 提前进入。当前会话首次打开显示。
页脚仅保留版权，移除原型说明、重播动画和重置演示按钮。
减少动态效果设置下使用静态展示并按时进入。没有额外提示或可见控制按钮。

## 删除购物车商品

删除仅作用于当前浏览器中的购物车记录，不删除商品目录本身。删除后数量、选中集合和金额同步更新；刷新后保持结果。最后一次删除可在 6 秒内撤销，侧边购物袋的撤销提示直接放在袋内。删空后显示空状态并禁用结算。未来接入后端时需要绑定登录用户的购物车，并在服务端校验购物车所属用户。
''';p.write_text(s,encoding='utf-8')
p=Path('outputs/campus-market/brand-intro.js');s=p.read_text(encoding='utf-8').replace('/* First-session brand entrance. Always skippable and replayable. */','/* Minimal first-session entrance; auto-dismiss or click / keyboard to continue. */');p.write_text(s,encoding='utf-8')
