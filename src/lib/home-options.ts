import { messages, type Locale } from "./i18n";

export const homeSections = {
  writing: "湖畔来信",
  projects: "精选作品",
  now: "近况",
  about: "关于我",
  contact: "联系卡（手机）",
  feedback: "留言板",
};
export const railSections = {
  profile: "个人名片",
  stats: "小屋统计",
  news: "最近动态",
  tags: "热门标签",
  contact: "联系卡",
};
export const switches = {
  hero: "首页大图",
  badge: "顶部小标题",
  hotHome: "小屋入口",
  hotWork: "电脑入口",
  hotPost: "邮箱入口",
  fishing: "钓鱼彩蛋",
  voyage: "星落湖故事入口",
  sound: "湖浪声按钮",
  clock: "时钟",
  passport: "湖畔护照",
  autoNow: "没有文章时近况排第一",
  profileLinks: "名片快捷链接",
  searchField: "留言选填搜索词",
  publicLetters: "审核后留言列表",
  shore: "页脚草地",
  fireflies: "页脚萤火虫",
  footer: "网站页脚",
  footerBrand: "页脚站名",
};
export const homeKeys = { ...homeSections, ...railSections, ...switches };
export type HomeKey = keyof typeof homeKeys;
export const homeLabels = {
  badge: "顶部小标题",
  heroTitle: "首页大标题",
  explore: "导航探索按钮",
  map: "探索地图",
  homeSpot: "小屋提示",
  workSpot: "电脑提示",
  postSpot: "邮箱提示",
  fish: "钓鱼提示",
  caught: "钓到鱼的提示",
  writing: "文章区标题",
  allPosts: "全部文章入口",
  now: "近况标题",
  featured: "精选作品标题",
  viewProjects: "作品列表入口",
  about: "关于我标题",
  role: "头像旁身份",
  notes: "名片短记入口",
  contact: "联系卡标题",
  mailbox: "信箱副标题",
  stats: "统计标题",
  postCount: "文章计数",
  projectCount: "作品计数",
  words: "累计字数",
  updates: "近况计数",
  days: "天数标签",
  news: "最近动态标题",
  tags: "热门标签标题",
  feedbackTitle: "留言板标题",
  feedbackDescription: "留言引导语",
  feedbackPain: "正文标签",
  feedbackPlaceholder: "正文占位文字",
  feedbackHint: "字数提示",
  feedbackSearch: "搜索词标签",
  feedbackSearchPlaceholder: "搜索词占位文字",
  feedbackPrivacy: "隐私与审核提示",
  feedbackSubmit: "提交按钮",
  feedbackSending: "发送中",
  feedbackSuccess: "提交成功",
  feedbackPublished: "公开留言标题",
  feedbackInvalid: "格式提示",
  feedbackLimited: "频率限制提示",
  feedbackError: "失败提示",
  footerBrand: "页脚品牌文字",
  footerNote: "页脚补充文字",
};
export type CopyKey = keyof typeof homeLabels;
export type HomeText = Record<CopyKey, string>;
export function homeText(
  lang: Locale,
  name: string,
  overrides: Partial<HomeText> = {},
): HomeText {
  const t = messages[lang],
    zh = lang === "zh";
  const defaults: HomeText = {
    badge: "FIELD NOTES",
    heroTitle: name,
    explore: zh ? "探索" : "Explore",
    map: zh ? "探索地图" : "Explore",
    homeSpot: zh ? "图书馆 · 读文章" : "Library · Blog",
    workSpot: zh ? "电脑 · 看作品" : "Studio · Projects",
    postSpot: zh ? "邮箱 · 写留言" : "Mailbox · Feedback",
    fish: zh ? "试试钓鱼" : "Try fishing",
    caught: zh
      ? "钓到一条金鱼！旁边的猫醒了。"
      : "A goldfish! The cat is awake.",
    writing: zh ? "湖畔来信" : "Letters from the lake",
    allPosts: t.allPosts,
    now: t.now,
    featured: t.featured,
    viewProjects: t.viewProjects,
    about: t.about,
    role: zh ? "湖畔开发者" : "Lakeside developer",
    notes: zh ? "随手短记" : "Notes",
    contact: t.contact,
    mailbox: zh ? "湖畔信箱" : "Lakeside mailbox",
    stats: zh ? "小屋统计" : "Cabin stats",
    postCount: zh ? "文章" : "Posts",
    projectCount: zh ? "作品" : "Projects",
    words: zh ? "累计字数" : "Words",
    updates: zh ? "近况" : "Updates",
    days: zh ? "重启天数" : "Days back",
    news: zh ? "最近动态" : "Recent updates",
    tags: zh ? "热门标签" : "Popular tags",
    feedbackTitle: t.feedbackTitle,
    feedbackDescription: t.feedbackDescription,
    feedbackPain: t.feedbackPain,
    feedbackPlaceholder: t.feedbackPlaceholder,
    feedbackHint: t.feedbackHint,
    feedbackSearch: t.feedbackSearch,
    feedbackSearchPlaceholder: t.feedbackSearchPlaceholder,
    feedbackPrivacy: t.feedbackPrivacy,
    feedbackSubmit: t.feedbackSubmit,
    feedbackSending: t.feedbackSending,
    feedbackSuccess: t.feedbackSuccess,
    feedbackPublished: t.feedbackPublished,
    feedbackInvalid: t.feedbackInvalid,
    feedbackLimited: t.feedbackLimited,
    feedbackError: t.feedbackError,
    footerBrand: name,
    footerNote: "",
  };
  for (const key of Object.keys(defaults) as CopyKey[])
    defaults[key] = overrides[key]?.trim() || defaults[key];
  return defaults;
}

export type SiteLink = {
  zh: string;
  en: string;
  href: string;
  icon: number;
  visible: boolean;
  newTab: boolean;
};
function link(zh: string, en: string, href: string, icon = 0): SiteLink {
  return { zh, en, href, icon, visible: true, newTab: false };
}
export const defaultMenu = [
  link("首页", "Home", "/"),
  link("文章", "Blog", "/blog", 7),
  link("作品", "Projects", "/projects", 1),
  link("短记", "Notes", "/notes", 2),
  link("关于我", "About me", "/#about", 4),
  link("资源补给", "Resources", "resources", 5),
  link("留言", "Feedback", "/#feedback", 3),
  link("随身书架", "Bookmarks", "saved", 7),
];
export const defaultFooter = [
  link("订阅", "Subscribe", "/reader"),
  link("RSS", "RSS", "/rss.xml"),
  link("探索地图 ↑", "Explore ↑", "map"),
];
export const spotDefaults = {
  hotHome: "/blog",
  hotWork: "/projects",
  hotPost: "/#feedback",
};
export function siteHref(href: string, lang: Locale, hidden: HomeKey[]) {
  if (
    (hidden.includes("feedback") && href.startsWith("/#feedback")) ||
    (hidden.includes("about") && href.startsWith("/#about")) ||
    (hidden.includes("contact") && href.startsWith("/#contact"))
  )
    return "";
  return lang === "zh" &&
    (href === "/blog" || href.startsWith("/blog/category/"))
    ? "/zh" + href
    : href;
}
export function maxCopyLength(key: CopyKey) {
  if (key === "heroTitle") return 36;
  if (key === "footerNote") return 300;
  if (
    key.startsWith("feedback") &&
    ![
      "feedbackTitle",
      "feedbackSubmit",
      "feedbackSending",
      "feedbackPublished",
    ].includes(key)
  )
    return 500;
  return 60;
}
