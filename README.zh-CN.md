# Roam Suite: Tasks

**整个图谱的任务清单、可拖拽排程的周日程，以及活动热力图——为 [Roam Research](https://roamresearch.com) 移植自三个受欢迎的 Logseq 插件。**

![Tasks：周日程](docs/media/hero.webp)

**▶ 在 YouTube 观看 2 分 40 秒演示视频**（本扩展从 1:12 开始）：[https://youtu.be/ux15_PK0hUc?t=72](https://youtu.be/ux15_PK0hUc?t=72)

[![Roam Suite 演示视频](docs/media/video-thumbnail.webp)](https://youtu.be/ux15_PK0hUc?t=72)

[English](README.md)

## 亮点

- **所有待办集中一处。** 汇总所有页面的原生 `{{[[TODO]]}}` / `{{[[DONE]]}}`，可按状态、页面、标签、优先级（`[#A]`、`[#B]`、`[#C]`）和文字筛选。任务留在原块里，不复制不移动。
- **日程与拖拽排程。** 日视图或周视图，周一或周日开始。把任务拖到某一天，或选日期后点“排程”。
- **活动热力图。** 按天统计新增块、最近编辑块或完成的任务，范围 30 / 90 / 365 天，点格子查看当天内容。
- **纯 Roam 数据。** 排程写入 `scheduled:: [[December 3rd, 2026]]`；完成写入 DONE 和 `completed::` 时间。卸载后一切仍是普通 Roam 内容。
- **中英文界面。**

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Suite: Tasks**，点击 **Install**。
3. 按 `Cmd/Ctrl + P`，输入 **Roam Suite** 查看命令。

## 使用

### 任务清单

![任务清单](docs/media/list.gif)

1. 运行 **[Roam Suite] Task list**（任务列表）。
2. 用状态（未完成 / 已完成 / 全部）、页面、标签、优先级菜单、“未排程”开关或搜索框缩小范围。
3. 勾选复选框完成任务，取消勾选重新打开。点标题打开源块，点 **侧边栏** 在右侧打开。
4. 顶部可新增任务：填写内容、目标页面和可选日期，点 **添加任务**。

### 日程

![日程与拖拽排程](docs/media/agenda.gif)

1. 运行 **[Roam Suite] Agenda calendar**（日程日历），或切到 **日程** 标签。
2. 选择 **日视图 / 周视图**，用 **上一段 / 今天 / 下一段** 切换，或用日期框跳转。
3. 把任务从“未排程任务”（或另一天）拖到目标日期——按住任务标题拖动。
4. 也可以在任务旁设日期后点 **排程**；清空日期再点排程即取消排程。

任务日期依次取 `scheduled::`、`deadline::`、任务所在的日记页。

### 活动热力图

![活动热力图](docs/media/heatmap.gif)

运行 **[Roam Suite] Activity heatmap**（活动热力图），选择“新增块 / 最近编辑 / 完成任务”、范围和截止日期。颜色越深活动越多，点格子列出当天的块并可跳转。

“最近编辑”统计每个块最后一次编辑，不是编辑次数；“完成任务”只统计带 `completed::` 时间的 DONE 任务，旧的 DONE 块会显示为未知。

## 写入了什么

只在你点击时写入：新增任务、勾选/取消勾选、排程。每次只改那一个块，保留原文字和子块。

## 致谢

代码为原创，行为参考以下 Logseq 插件：

- [logseq-plugin-todo](https://github.com/ahonn/logseq-plugin-todo)，作者 ahonn
- [logseq-plugin-agenda](https://github.com/haydenull/logseq-plugin-agenda)，作者 Hayden Chen
- [logseq-plugin-heatmap](https://github.com/pengx17/logseq-plugin-heatmap)，作者 Peng Xiao

**Roam Suite** 系列：[Navigation](https://github.com/dragonforce2010/roam-suite-navigation) · [Knowledge](https://github.com/dragonforce2010/roam-suite-knowledge) · [Tasks](https://github.com/dragonforce2010/roam-suite-tasks) · [Metrics](https://github.com/dragonforce2010/roam-suite-metrics) · [Graph Health](https://github.com/dragonforce2010/roam-suite-graph-health) · [Audio](https://github.com/dragonforce2010/roam-suite-audio)

## 从源码构建

Roam Depot 会运行仓库根目录的 `build.sh`，从 `source/` 构建 `extension.js`（未压缩）。本地复现：

```bash
./build.sh
shasum -a 256 extension.js   # 与 build.json 中的 sha256 一致
```
