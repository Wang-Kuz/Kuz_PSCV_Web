// Public page and block contract shared by Home, PSCV and the tools site.
const block = (id, title = '', text = '', options = {}) => ({id, title, text, image:'', hidden:false, ...options});
const tool = (slug, name, blocks) => ({id:'ws-tools-'+slug, name, parent:'ws-studio', legacy:'/workstation/tools/'+slug+'.html', blocks});

export const workflowTools = [
    ["sheet-join", "双表对账", "按关键列核对两份表格，找出缺失、改动和重复记录。"],
    ["images-pdf", "多图转 PDF", "排列图片，选择纸张和边距，合成为一份 PDF。"],
    ["sheet-clean", "表格清洗去重", "清理空格和空行，按选定的列去重后导出。"],
    ["batch-rename", "批量文件重命名", "预览命名规则，将重命名后的文件一次打包下载。"],
    ["contact-sheet", "图片样张拼图", "按列排列多张图片，可标注文件名，导出一张 PNG 样张。"],
    ["sheet-stack", "多表合并", "按列名合并多份表格，保留每行来源并导出。"],
    ["text-diff", "文稿版本对比", "对照两版文字，定位增删行并下载差异文件。"],
    ["subtitles", "字幕转换与校时", "转换 SRT 和 WebVTT，提前或延后整条字幕时间轴。"],
    ["calendar-event", "跨时区会议日程", "查看各地的会议时间，下载可导入日历的 ICS 文件。"],
];

export const expandedTools = [
    ...workflowTools,
    ["lines","名单去重","逐行去空白、去重，保留首次出现的顺序。"],
    ["count","字数与篇幅统计","统计字符、汉字、英文单词、非空行和 UTF-8 字节数。"],
    ["compare","名单核对","核对两份名单，找出新增、移除和共有条目。"],
    ["dates","日期间隔","计算起止日期之间的自然日，以及含首尾的周一至周五天数。"],
    ["markdown","表格转 Markdown","从 Excel 复制单元格，生成可贴入文档的 Markdown 表格。"],
    ["records","JSON 转 CSV","将对象数组转成适合 Excel 打开的 CSV，合并各行字段。"],
    ["ndjson","JSON Lines 转换","在 JSON 数组和逐行 JSON 之间双向转换。"],
    ["url-parts","网址参数解析","拆分网址、路径、重复查询参数和页面锚点。"],
    ["epoch","时间戳转换","在 Unix 秒、毫秒和含时区的 ISO 时间之间转换。"],
    ["uuid","批量 UUID","按数量生成 UUID v4，每行一个。"],
    ["sha256","文件 SHA-256 校验","计算本机文件摘要，可粘贴发布方的 SHA-256 核对完整性。"],
    ["radix","进制转换","在二、八、十、十六进制间转换整数，支持超过 64 位的数。"],
    ["ai-directory","AI 软件与免费工具","找编程智能体、本地模型工具，以及写作、问答和资料研究的免费入口。"],
];

export const WORKSTATION_PAGES = [
    {id:'ws-index', name:'工具工作站', parent:'', legacy:'/workstation/index.html', blocks:[
        block("section-product-hero", "", "", {"label":"工作站首页"}),
        block("product-title", "文件与数据工具箱"),
        block("product-intro", "", "整理文档、转换媒体或校验数据。选择工具，直接在浏览器里处理。"),
        block("button-toolbox", "", "", {"label":"浏览工具目录","href":"/workstation/studio.html"}),
        block("section-product-demo", "", "", {"label":"JSON 转 CSV 工作台"}),
        block("product-demo-title", "JSON 转 CSV"),
        block("section-product-shortcuts", "", "", {"label":"常用工具"}),
        block("product-shortcuts-title", "常用工具"),
        block("button-quick-pdf", "", "", {"label":"工具入口","href":"/workstation/tools/pdf.html"}),
        block("button-quick-image", "", "", {"label":"工具入口","href":"/workstation/tools/image.html"}),
        block("button-quick-ai-directory", "", "", {"label":"工具入口","href":"/workstation/tools/ai-directory.html"}),
        block("button-quick-excel-tool", "", "", {"label":"工具入口","href":"/workstation/tools/excel-tool.html"}),
        block("button-projects", "", "", {"label":"工程作品","href":"/?page=projects"})
    ]},
    {id:'ws-studio', name:'工具目录', parent:'ws-index', legacy:'/workstation/studio.html', blocks:[
        block("catalog-title", "工具目录"),
        block("catalog-intro", "", "按任务、文件格式或工具名称查找。"),
        block("section-tools", "", "", {"label":"可用工具"}),
        block("text-3", "Algorithm Master"),
        block("text-4", "", "交互式冒泡排序，支持重置与重新演示。"),
        block("text-5", "Secure Vault"),
        block("text-6", "", "浏览器内 AES 文本加密与解密。"),
        block("text-7", "Excel Wizard"),
        block("text-8", "", "本地表格预览、拖放导入与工作表切换。"),
        block("text-9", "Data Visualizer"),
        block("text-10", "", "从标签和数值生成柱状图、折线图与饼图。"),
        block("text-11", "Format & Convert"),
        block("text-12", "", "JSON 排版、Unicode Base64 编解码与 MD5 摘要。"),
        block("button-launch-0", "", "", {"label":"排序工具按钮","href":"/workstation/tools/algorithm-learn.html"}),
        block("button-launch-1", "", "", {"label":"文本加密按钮","href":"/workstation/tools/encrypt-tool.html"}),
        block("button-launch-2", "", "", {"label":"表格工具按钮","href":"/workstation/tools/excel-tool.html"}),
        block("button-launch-3", "", "", {"label":"数据绘图按钮","href":"/workstation/tools/plot-tool.html"}),
        block("button-launch-4", "", "", {"label":"格式转换按钮","href":"/workstation/tools/format-tool.html"}),
        block("lab-document-name", "Word 文档转换", "", {"label":"Word 文档转换名称"}),
        block("lab-document-intro", "把 DOCX 整理成网页，或打印保存为 PDF。", "", {"label":"Word 文档转换说明"}),
        block("button-lab-document", "", "", {"href":"/workstation/tools/document.html","label":"Word 文档转换入口"}),
        block("lab-media-name", "提取与转换音频", "", {"label":"提取与转换音频名称"}),
        block("lab-media-intro", "从视频取出声音，在 MP3、WAV、FLAC、AAC 和 Ogg 之间转换。", "", {"label":"提取与转换音频说明"}),
        block("button-lab-media", "", "", {"href":"/workstation/tools/media.html","label":"提取与转换音频入口"}),
        block("lab-image-name", "图片压缩与转换", "", {"label":"图片压缩与转换名称"}),
        block("lab-image-intro", "按最长边缩小图片，调整质量，导出 JPEG、PNG 或 WebP。", "", {"label":"图片压缩与转换说明"}),
        block("button-lab-image", "", "", {"href":"/workstation/tools/image.html","label":"图片压缩与转换入口"}),
        block("lab-network-name", "网络环境检查", "", {"label":"网络环境检查名称"}),
        block("lab-network-intro", "查看出口 IP、归属地、连接估算、站点响应和浏览器环境。", "", {"label":"网络环境检查说明"}),
        block("button-lab-network", "", "", {"href":"/workstation/tools/network.html","label":"网络环境检查入口"}),
        block("lab-downloads-name", "开发环境下载", "", {"label":"开发环境下载名称"}),
        block("lab-downloads-intro", "按平台下载 Python、Java、Node.js 与 Go，浏览更多语言、编辑器和数据库。", "", {"label":"开发环境下载说明"}),
        block("button-lab-downloads", "", "", {"href":"/workstation/tools/downloads.html","label":"开发环境下载入口"}),
        block("lab-pdf-name", "PDF 页面整理"),
        block("lab-pdf-intro", "合并多份 PDF，调整文件顺序，或提取指定页码。"),
        block("button-lab-pdf", "", "", {"href":"/workstation/tools/pdf.html","label":"PDF 页面整理入口"})
    ]},
    tool("algorithm-learn", "排序可视化", [
        block("text-0", "Bubble Sort Visualization")
    ]),
    tool("encrypt-tool", "文本加密", [
        block("text-0", "AES Encrypt/Decrypt")
    ]),
    tool("excel-tool", "表格预览", [
        block("text-0", "Excel Viewer & Analyzer"),
        block("text-1", "", "Upload .xlsx or .csv files to view and analyze\n            locally."),
        block("text-2", "", "Drag & Drop file here or Click to Upload")
    ]),
    tool("plot-tool", "数据图表", [
        block("text-0", "Data Plotter"),
        block("text-1", "", "Enter CSV data (Label, Value) to generate a chart.")
    ]),
    tool("format-tool", "格式转换", [
        block("text-0", "Format & Convert")
    ]),
    tool("document", "Word 文档转换", [
        block("name", "Word 文档转换"),
        block("intro", "把 DOCX 整理成网页，或打印保存为 PDF。")
    ]),
    tool("media", "提取与转换音频", [
        block("name", "提取与转换音频"),
        block("intro", "从视频取出声音，在 MP3、WAV、FLAC、AAC 和 Ogg 之间转换。")
    ]),
    tool("image", "图片压缩与转换", [
        block("name", "图片压缩与转换"),
        block("intro", "按最长边缩小图片，调整质量，导出 JPEG、PNG 或 WebP。")
    ]),
    tool("network", "网络环境检查", [
        block("name", "网络环境检查"),
        block("intro", "查看出口 IP、归属地、连接估算、站点响应和浏览器环境。")
    ]),
    tool("downloads", "开发环境下载", [
        block("name", "开发环境下载"),
        block("intro", "按平台下载 Python、Java、Node.js 与 Go，浏览更多语言、编辑器和数据库。")
    ]),
    tool("pdf", "PDF 页面整理", [
        block("name", "PDF 页面整理"),
        block("intro", "合并多份 PDF，调整文件顺序，或提取指定页码。")
    ]),
];

const catalog = WORKSTATION_PAGES.find(page => page.id === 'ws-studio');
for (const [slug, title, intro] of expandedTools) {
    const page = tool(slug, title, [block('name', title), block('intro', intro)]);
    WORKSTATION_PAGES.push(page);
    catalog.blocks.push(block('lab-'+slug+'-name', title), block('lab-'+slug+'-intro', intro),
        block('button-lab-'+slug, '', '', {href:page.legacy}));
}
