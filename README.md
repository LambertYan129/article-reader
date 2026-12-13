# 正文阅读器

在 Chrome 里打开文章，点击扩展图标即可查看标题、作者和正文。阅读视图保留段落、小标题、引用和列表，方便阅读和复制。

**[下载 v1.1 安装包](https://github.com/LambertYan129/article-reader/releases/download/v1.1/article-reader-v1.1.zip)** · [发布说明](https://github.com/LambertYan129/article-reader/releases/tag/v1.1)

## 安装

1. 解压安装包，将 `article-reader` 文件夹放在长期保留的位置。
2. 在 Chrome 地址栏输入 `chrome://extensions`，打开「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的 `article-reader` 文件夹。
4. 在浏览器工具栏的扩展菜单里固定「正文阅读器」。

公开版本 **v1.1** 对应 Chrome 扩展版本 **1.6.0**。

## 使用

- **阅读文章**　打开文章后点击扩展图标。按 Esc 或再次点击图标即可返回原页。
- **复制全文**　点击阅读视图中的「复制全文」。如果浏览器限制自动复制，按 Ctrl+C 复制已选中的文字。
- **读取快照**　在扩展详情中开启「允许访问文件网址」，再用 Chrome 打开保存的 HTML 文件。完整网页请与配套资源文件夹放在一起。

扩展适配了 The Telegraph、The Athletic、Daily Mail 和 Tutto Udinese，支持这四个网站的 Chrome 完整网页和源代码 HTML 快照。其他网站的在线文章会按通用规则识别。页面布局变化可能影响提取结果。

## 权限与隐私

扩展使用 `activeTab` 和 `scripting` 在点击时读取当前标签页，使用 `file:///*` 处理本地网页快照。文章内容在浏览器内处理。图标出现感叹号时，将鼠标悬停在图标上即可查看具体原因。
