# 会拾 校园二手交易前端原型

通过 PHP 服务打开 `index.php` 进入买家集市（带注册、登录和账号购物车），右上角“买家 / 卖家”切换可进入卖家中心；也可打开 `admin.php` 进入管理员后台；没有 PHP 时可直接双击 `offline.html` 预览集市。所有图片已随包保存，所有支付均为模拟，不产生真实交易。管理员后台复用集市的基础样式与 Logo，布局和交互在 `admin.css` / `admin.js`。

## 买卖家切换与卖家中心

- 买家集市和卖家中心的右上角都有胶囊式“买家 / 卖家”切换控件，当前身份高亮；游客点卖家会先登录，登录后自动回到卖家中心。
- `seller.php`：卖家中心接入数据库，支持发布、编辑、下架、图片上传、我的商品、卖家订单和确认发货；发布后立即出现在买家集市。
- `seller.css` 来自原卖家模块，`seller-motion.css` / `seller-motion.js` 提供入场、错峰、悬停和表单聚焦动效；`prefers-reduced-motion` 下自动关闭。
- `api/image.php` 输出商品图片 BLOB；商品列表和详情优先返回图片地址，不再把图片塞进 JSON。

## 本版体验路径

1. 首页橙色精选区可切换三件商品，点击大图或“探索这件商品”进入双栏详情。
2. 详情左侧大图在桌面滚动时保持可见，点击可放大；Esc 关闭放大预览。
3. 点击“加入购物车”或“查看购物袋”，打开右侧购物袋；可以移除商品、结算全部或进入完整购物车选择部分商品。
4. 购物车支持单选、全选、金额汇总；每件商品有垃圾桶图标与“删除”按钮。完整购物车和侧边购物袋均支持删除后 6 秒内撤销。
5. 两个购买入口共用确认订单页，填写联系信息后进入模拟支付；可以演示失败、重试或取消。
6. 成功页显示动态绘制的对勾、短暂纸屑和展开收据；只清除本次购买的购物车商品。

桌面购物袋占屏幕右侧，手机为全屏；遮罩、关闭按钮或 Esc 均可关闭。默认演示商品已在购物车中，如要体验加入时的飞入效果，先移除一件，再重新加入。

## 管理员后台

`admin.php` 使用数据库账号并校验管理员权限，复用 `styles.css`、`experience.css`、`admin.css`、`auth.css` 和 Logo；`admin.html` 在站内跳转到 `admin.php`，本地文件打开时提供 PHP 服务入口链接。后台通过 `api/admin.php` 查询并更新数据库，搜索、筛选、详情和管理操作的响应带有 PHP 测得的 SQL 耗时。商品详情的举报由 `api/report.php` 写入数据库。

## 视觉与动画

主色 #EB5E0B；正文 #191919；白色商品区；辅助背景 #F7F6F0。保留橙底白字横条，重点使用大幅商品摄影、橙色首屏和明确的主要按钮。

动画包括商品图悬停、首屏商品切换、点击图片展开到详情、商品飞入购物车、侧栏滑入、移除收起、金额过渡、支付加载、对勾绘制、收据展开和短暂纸屑。卖家中心另有页面入场、卡片错峰、悬停抬升、图片缩放、按钮回弹和表单聚焦反馈。页面支持 prefers-reduced-motion；不支持 View Transition 的浏览器会使用普通页面切换。

## 文件与组员复用

- index.php：PHP 入口，注入账号菜单后输出 offline.html。
- offline.html：离线演示外壳，按当前顺序加载样式与脚本（见文末 2026-11-19 节）。
- styles.css：购物车、表单、结算与基础组件样式，包含迭代覆盖规则。
- experience.css：大幅商品展示、双栏详情、购物袋、收据及动画样式。
- app.js：商品数据与购物车、订单、模拟支付基础逻辑；PHP 入口下由 purchase-db.js 切到服务端购物车，无 PHP 时按账号保存在浏览器。
- shop-api.js：只读数据适配层，优先请求 `api/products.php` / `api/product.php`，接口不可用时回退演示数据。
- experience.js：商品详情、弹层、动画、收据和视图增强逻辑。依赖 app.js，不能单独加载。
- catalog.css / catalog.js：搜索框、类型/交付/价格/成色筛选、分页、状态角标及可见性规则。
- detail.js：详情页状态、举报入口与购买跳购物车。
- account.php / auth.php / auth.css / login.php / register.php / logout.php：注册、登录、会话与账号菜单。
- admin.php / admin.css / admin.js：管理员后台页面、样式与接口交互。
- purchase-db.js / purchase.css：服务端购物车、下单、支付和“我的订单”页；无 PHP 时自动回退演示。
- api/cart.php、api/checkout.php、api/payment.php、api/orders.php：购买模块写库接口，均返回 `ms` 计时。
- api/_purchase.php：购买接口共用的会话、CSRF、JSON 和购物车查询。
- timing.php：`microtime(true)` 计时 helper，页面/接口统一显示执行时间。
- seller.php / seller.css：卖家中心，发布/编辑/下架商品、上传图片、查看卖家订单并确认发货。
- seller-motion.css / seller-motion.js：卖家中心动效层，页面入场、卡片错峰、悬停、按钮和表单反馈。
- role-switch.css：买家/卖家顶部胶囊切换控件样式，两个页面共用。
- api/image.php：输出 `product_image` 中的 BLOB 图片，商品列表和详情用它取封面。
- api/config.php：数据库连接端口预留，填写库名后启用只读接口。
- assets/：本地商品示意照片。

页面地址片段：#browse、#product-1（另有 2、3）、#cart、#checkout、#pay、#success。结算、支付和成功页需要先走相应流程。图片放大与购物袋是原生 dialog，提供模态键盘焦点约束。

## 数据与后端接入

商品数量和交付方式来自数据库字段；当前演示数据包含单件实物、可快递实物和可重复出售的虚拟商品。购物袋“结算全部”会选择袋内全部商品；完整购物车可仅勾选部分。立即购买不改变未购买商品的购物车状态。

PHP 入口使用数据库账号；购物车、订单和支付在 PHP 服务下已写入数据库，直接打开 `offline.html` 时仍使用本地演示购物车。库存由订单 trigger 占用/释放，支付为模拟。商品图片是示意照片，不代表实际在售商品。

接入后端时，由服务端校验商品价格、库存、用户权限和订单状态；当前 `api/checkout.php` 已用事务和 `SELECT ... FOR UPDATE` 校验，多商品结算拆成单商品订单。支付避免重复执行由 trigger 和 `idempotency_key` 约束。

## 图片来源

Unsplash 示意照片：photo-1546435770-a3e426bf472b（耳机）、photo-1544947950-fa07a98d237f（书籍）、photo-1507473885765-e6ed057f782c（台灯）。已下载到 assets 供本地原型展示。
## 圆润样式更新

主要按钮统一胶囊形；表单和支付选项圆角 12px；商品图片圆角 16px；重点面板圆角 20px。共享变量位于 experience.css 末尾，方便全组统一调整。橙色主色与顶部橙底白字保持不变。手机端购物袋仍占满屏幕。

## A B D F 视觉完善

- A：三件商品换为透明抠图，在网页中用统一底色和柔和投影组成海报。原照片保留。新图片为 assets/headphones-cutout.png、books-cutout.png、lamp-cutout.png。
- B：导航、购物袋、箭头、交换、关闭、支付与勾选使用同一套圆角 SVG 线条图标。
- D：下滚后导航缩为磨砂胶囊浮条，顶部原橙色横条保持原色。弹层仍覆盖导航。
- F：按钮按压缩小、释放短暂回弹，悬停时箭头轻移。系统减少动态效果设置会禁用这些动画。

新增 polish.css 和 polish.js，放在已有 experience 文件之后加载。抠图由内置图像工具按原照片编辑，保留透明通道；不用于表示真实商品型号。提示词见 image-prompts.txt。


## 会拾品牌与精简入场动画

新版 Logo 是书页与向上箭头，位于 assets/huishi-logo.svg。
入场仅显示 Logo、会拾名称、命名解释，以及命名解释下方的 HUI SHI / CAMPUS MARKET。
已移除学校说明、跳过按钮、停留阅读和倒计时提示、进入按钮、上下装饰栏。动画约 6.5 秒后自动进入，也可点击画面、按 Enter/空格或 Esc 提前进入。当前会话首次打开显示。
页脚仅保留版权，移除原型说明、重播动画和重置演示按钮。
减少动态效果设置下使用静态展示并按时进入。没有额外提示或可见控制按钮。

## 删除购物车商品

删除仅作用于当前浏览器中的购物车记录，不删除商品目录本身。删除后数量、选中集合和金额同步更新；刷新后保持结果。最后一次删除可在 6 秒内撤销，侧边购物袋的撤销提示直接放在袋内。删空后显示空状态并禁用结算。未来接入后端时需要绑定登录用户的购物车，并在服务端校验购物车所属用户。

## 细节增强（2026-11-14）

- **导航**：桌面端主导航相对视口精确居中，不再受左侧 Logo 宽度影响。悬浮胶囊改由 `.nav-shell::before` 绘制，只动画背景的收缩、圆角和模糊，Logo、会拾、导航文字在滚动时位置完全不变；滚动阈值加入滞后并合并到 rAF，滚轮在临界点来回滚也不会闪动。
- **购物车微交互**：自定义圆角复选框（含半选状态）、选中卡片左侧橙色标记、步骤条完成节点弹入、金额与价格等宽数字；侧边购物袋删除也先收起再更新。
- **首屏揭幕**：首次进入集市时橙色区块从中线展开，标题压入，商品图随鼠标轻微视差；入场动画关闭后才播放，筛选分类不会重复触发。
- **主按钮**：桌面鼠标下提供轻微磁吸与指针处光晕，触摸设备与“减少动态效果”下自动关闭。
- 以上动画均尊重 `prefers-reduced-motion`；手机端不启用视差和磁吸。



## 2026-11-15 Logo 更新
现行 Logo 为“四向拾光”：借鉴 BNBU 校徽四向汇聚与圆点几何，四条开放弧线围绕中心好物菱形。导航、入场与 favicon 已更新；旧书页箭头描述为历史记录。源文件位于 ../design/brand。


### Logo 最新修订（用户校徽参考）
现行版本采用四向圆点、径向笔画与斜向 BNBU 字母排列，中心好物菱形，橙色圆头线条。替代此前四条弧线方案，见 design/brand/说明.txt。


### 当前 Logo：四方相遇极简版
根据用户反馈移除密集字母、径向笔画和中心菱形，仅保留四个圆点及两条相向弧线。此前 Logo 描述均为历史版本。

## 2026-11-19 搜索、筛选与商品状态（浏览 / 详情页）

新增文件：

- `catalog.css`：头部搜索框、价格/成色筛选、状态角标、举报弹窗样式。
- `catalog.js`：关键词搜索、价格/成色筛选与可见性规则；在 `experience.js` 之前加载。
- `detail.js`：详情页状态、举报入口与“购买跳购物车”；在 `brand-intro.js` 之后加载。
- `api/config.php`、`api/README.md`：数据库连接与只读商品接口说明（默认 `huishi`，端口 3306）。

加载顺序：`app.js → shop-api.js → catalog.js → experience.js → polish.js → brand-intro.js → detail.js`。
样式顺序：`styles.css → experience.css → polish.css → brand-intro.css → catalog.css`。

可见性：`sold` / `removed` 隐藏；`pending` 举报保留显示并加“被举报 · 待审核”角标；管理员驳回后恢复正常，通过或删除后隐藏。
详情页“立即购买”加入购物车并跳转 `#cart`；“加入购物车”沿用原有购物袋逻辑。
搜索为提交式（回车或点击放大镜）；桌面端搜索框在“我的购物车”右侧，手机端在集市标题下方。

该版本使用 3 条演示数据；2026-11-20 已扩为 5 条并接入只读接口回退，见下节。

## 2026-11-20 数据接入与浏览/详情完善

- 新增 `shop-api.js`：HTTP 下请求 `api/products.php`、`api/product.php`；`file://` 或接口失败时回退演示数据。
- 浏览页：物品类型、交付方式、价格、成色、分类、排序、分页、URL 状态、加载骨架、空态和失败重试；分类与数量来自接口 `facets`。
- 详情页：接口取数、多图缩略图与放大、卖家、按面交/快递/线上交付切换的交付区块、库存与状态、举报入口。
- 演示数据扩为 5 条（含 2 条虚拟物品、线上交付）。
- 当前脚本顺序：`app.js → shop-api.js → catalog.js → experience.js → polish.js → brand-intro.js → detail.js → purchase-db.js`。
- 接口启用方式见 `api/README.md`；两个接口都只执行 SELECT，不写数据库。

## 2026-11-21 购买 / 购物车 / 支付接入

- 登录用户在 PHP 下使用服务端购物车：`purchase-db.js` 调 `api/cart.php`，`#cart` 显示数据库中的商品；加购、删除、撤销都会同步。
- 结算表单提交到 `api/checkout.php`，一件商品一笔订单；支付调 `api/payment.php`，支付成功才从购物车移除商品。
- 新增 `#orders` 我的订单页：状态、取消、删除记录；取消恢复商品在售，删除写 `deleted_at` 软删除。
- 每个操作显示“查询耗时 xx ms”（`timing.php`）：下单阈值 1s，购物车/支付/订单 2s。
- 直接打开 `offline.html` 或 `file://` 时没有 `window.HUISHI_BOOT.api`，`purchase-db.js` 不激活，仍是原来的 localStorage 演示购物车。
- 数据库脚本已补充购买模块字段并修复导入问题；旧库需重建。接口与验收见 [购买模块后端](../docs/购买模块后端.md)。

## 2026-11-21 卖家中心整合

- 新增 `seller.php`：登录后账号菜单可进入；支持发布、编辑、下架商品，上传最多 4 张图片（每张 ≤4MB，存 `product_image` BLOB）。
- 发布后立即出现在买家集市的商品接口；图片通过 `api/image.php?id=` 输出，买家列表和详情共用。
- 卖家订单按 `product.user_id` 查询；已付款的面交订单可“确认发货”变为 `awaiting_meetup`，买家确认收货后商品置 `sold`。
- 有有效订单时编辑/删除会被数据库 trigger 拒绝；删除为逻辑删除，历史订单保留。
- 原 `huishi-seller.zip` 已删除，卖家模块由 `seller.php` 接替。

## 2026-11-20 账号模块合并


- 新增 `index.php`、`account.php`、`auth.php`、`auth.css`、`login.php`、`register.php`、`logout.php`：基于 `user` / `normal_user` / `administrator` 表实现注册、登录、会话和管理员权限。
- `index.php` 在输出 `offline.html` 前注入账号菜单，并设置 `body[data-account]`；`app.js` 据此按账号隔离本地购物车，访客点击加购/购买会跳转登录。
- `admin.html` 改为跳转 `admin.php`；后台入口需要管理员账号。
- 数据库脚本新增 `normal_user.student_number` 与 `product.item_condition`；只读商品接口会同时识别 `condition` / `item_condition`。
- 账号安装与验收见 `../docs/账号模块.md`。
