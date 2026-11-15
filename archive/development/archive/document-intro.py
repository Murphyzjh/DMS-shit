from pathlib import Path
p=Path('outputs/campus-market/README.md');s=p.read_text(encoding='utf-8').replace('拾间','会拾');s+='''

## 会拾品牌与入场动画

新版 Logo 是书页与向上箭头，已用于导航。矢量原件位于 assets/huishi-logo.svg。
入场解释：“会”取自浸会，也代表同学之间相遇；“拾”表示拾起闲置，让好物继续被使用。
入场动画按顺序描线、显示名称和命名含义；默认 8 秒后进入。右上可跳过，左下可停留阅读，右下可立即进入。Esc 可关闭。当前浏览器会话首次访问显示，页脚“重播品牌动画”可再次播放。
减少动态效果设置开启时直接显示静态内容，不自动进入。页面切到后台时暂停自动进入。关闭动画恢复键盘焦点。
新增 brand-intro.css、brand-intro.js，应按 index.html 顺序加载在已有样式和脚本之后。网站名称已统一更名为会拾，原本地购物车缓存键保留以免清空演示数据。
''';p.write_text(s,encoding='utf-8')
