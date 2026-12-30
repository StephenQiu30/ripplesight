# Ripplesight 产品设计规范

适用于产品 Web。知识库保留 Fumadocs 阅读布局。业务状态见[工作台设计](content/05-本地热点监测/design/06-前后端交互与状态同步.md)。

## 首页与工作台

参考 [Linear 首页](https://linear.app/) 的短导航、左对齐标题、主操作和真实产品操作区。首页先回答能关注什么，接着允许在本机试匹配并带入主题草稿。工作台直接访问，无登录步骤。没有来源或授权时明确说明限制，禁止示例趋势和虚构统计。

首页使用深色画布，内容宽度上限 1152px。桌面文字与操作靠左，信号波纹在右侧展开。390px 下保留产品名和工作台入口，试匹配改为单列，正文前景始终清晰。工作台跟随系统明暗偏好，采用分组侧栏、紧凑列表和清晰的焦点。

## 颜色和排版

按 [Vercel Geist 色彩角色](https://vercel.com/geist/colors) 组织 shadcn 语义变量。浅色画布 #fff、正文 #171717、次要文字 #666、分隔 #eaeaea。深色画布 #0a0a0a、正文 #ededed、次要文字 #a1a1a1、分隔 #2e2e2e。主按钮使用黑白反差。蓝色 #0068d6 和 #52a8ff 用于焦点、选中提示与信号光。异常状态辅以明确文字。

[Geist Sans 与 Geist Mono](https://vercel.com/font) 随应用打包。正文使用 Sans，时间、数字和技术标识使用 Mono。中文按平台回退到苹方、微软雅黑或系统无衬线。首页标题 40–76px，应用正文 14px，辅助信息 12–14px。

## 组件与动态效果

先查已有组件、shadcn 官方与社区注册表，再核对文档和示例。首选 Radix Nova 的 Button、Field、Input、Textarea、Card、Badge、Tabs、Sidebar 和 Dialog。原生结构限于语义布局、文本和必要的绘制表面。全局 CSS 集中维护主题和共用规则，不新增页面样式表。

动效统一从 [React Bits](https://reactbits.dev/) 选用。LineWaves 只在首屏绘制，FadeContent 短暂聚焦内容，SpotlightCard 只响应精细指针。筛选先更新真实结果，动画不阻塞输入。减少动态效果时保留静态画面，无 WebGL 时保留内容和所有操作。桌面及 390px 检查键盘、触摸、明暗对比度、溢出和动态偏好切换。
