export const pages = {
  workspace: "兴趣工作台",
  events: "热点事件",
  discover: "探索",
  favorites: "收藏",
  leaderboard: "榜单",
  content: "证据资料",
  alerts: "提醒与处置",
  reports: "周期报告",
  agent: "对话助手",
  topics: "监测主题",
  sources: "来源中心",
  jobs: "采集任务",
  data: "数据管理",
  team: "团队成员",
  settings: "实例设置",
  health: "服务状态",
} as const;
export type Section = keyof typeof pages;
export function isSection(value: string): value is Section {
  return Object.hasOwn(pages, value);
}
