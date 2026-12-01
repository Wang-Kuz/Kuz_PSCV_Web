// Replace only the historical bilingual defaults in an existing saved case.
const previous = {
  "name": {
    "zh": "个人工作站 · 网页与工具原型",
    "en": "Personal Workstation · Web & Tool Prototypes"
  },
  "tagline": {
    "zh": "把个人展示与浏览器工具放在一起。",
    "en": "Bring a personal profile and browser tools together."
  },
  "summary": {
    "zh": "原生 HTML/CSS/JavaScript 个人展示站，包含介绍、成长时间轴、荣誉和 Studio 工具入口，并附冒泡排序、文本加解密、表格预览、绘图及格式转换练习。",
    "en": "A native HTML/CSS/JavaScript personal showcase with an introduction, timeline, honors and Studio entries, plus exercises in bubble-sort visualization, text encryption, spreadsheet preview, charts and format conversion."
  },
  "problem": {
    "zh": "用可交互的小工具串联个人展示、可视化和浏览器端数据处理练习。",
    "en": "Connect personal presentation, visualization and browser-side data handling through interactive small tools."
  },
  "solution": {
    "zh": "静态页面与 JSON 组织展示内容；排序页以随机数组和异步延时展示相邻比较与交换，Flask 骨架提供静态页面及状态接口。",
    "en": "Static pages and JSON organize showcase content; the sorting page uses random arrays and async delays to animate adjacent comparisons/swaps, while a Flask scaffold serves pages and status."
  },
  "outcome": {
    "zh": "形成展示站与五类工具原型；Studio 部分按钮未接线，上传接口只是模拟成功，不作为 CMS、文件服务或算法研究成果。",
    "en": "A showcase and five tool prototypes. Some Studio buttons are unconnected and the upload endpoint only simulates success; this is not a CMS, file service or algorithm-research result."
  },
  "status": {
    "zh": "前端展示与工具原型",
    "en": "Frontend showcase & tool prototypes"
  },
  "evidence": {
    "zh": "2026-10-30 通过已连接 GitHub 只读核对 README 与关键源码。读取 README、冒泡排序页面完整脚本及 Flask api.py，确认实际排序循环和模拟上传返回。未运行浏览器、CDN、工具或 Flask；页面履历与技能数值未作为已核验个人成就。",
    "en": "Read-only review of README and key source through connected GitHub on 30 Oct 2026. Read README, the full bubble-sort page script and Flask api.py; confirmed the sorting loop and mock upload response. No browser/CDN/tool/Flask execution; displayed biography and skill figures were not treated as verified achievements."
  }
};

export function updateWorkstationStory(projects,defaults) {
  const saved=projects.find(p=>p.id==='personal-workstation');
  if(!saved||!defaults)return;
  for(const [field,pair] of Object.entries(previous)){
    for(const lang of ['zh','en']){
      if(saved[field]?.[lang]===pair[lang])saved[field][lang]=defaults[field][lang];
    }
  }
}
