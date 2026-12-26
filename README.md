# MorimensDB · 忘却前夜图鉴

[打开图鉴](https://dda-007.github.io/MorimensDB/) · [唤醒体](https://dda-007.github.io/MorimensDB/#character) · [命轮](https://dda-007.github.io/MorimensDB/#wheel) · [关卡地图](https://dda-007.github.io/MorimensDB/#map) · [资料库](https://dda-007.github.io/MorimensDB/#book) · [造物](https://dda-007.github.io/MorimensDB/#relic) · [相位对弈](https://dda-007.github.io/MorimensDB/#pvp_kit) · [AI 查询手册](AI-MCP.md)

面向玩家与本地 AI 的中文资料库。可以按名字、拼音、效果或卡牌检索，比较角色和命轮，统计养成消耗，导出当前档案或地图节点。浏览无需账号。收藏和视图偏好保存在当前浏览器。

| 收录 | 使用方式 |
| --- | --- |
| 63 名唤醒体 | 点击卡面放大并翻页。查看维度影像、不同等级的卡牌与技能、天赋、材料、配装与角色档案。神王·图鲁支持切换诞临形态。 |
| 153 枚命轮 | 查看强化至 E3 + 12 的属性和效果，按推荐配装反查角色。 |
| 338 件造物与 65 个钥令 | 每件造物在列表里只出现一次，共收录 638 个版本。可组合筛选品质、类型、来源、界域和稀有度。星辰篇 16 套造物支持查看 3 件、6 件效果。钥令可按界域与角色头像查找。 |
| 60 个对弈卡组 | 通过角色头像和五类定位查找 300 个中文条目。独立记录对弈生命、费用、效果和张数。 |
| 5,429 个可见关卡 | 按模式、难度、波次、版本快速切换。共整理 5,439 个关卡、77,759 个节点位置，另有 10 个测试关只供数据查询。 |
| 76 期融灾 | 1,795 关分别关联初始造物。点击查看实际变体，复制路线或导出时一并携带。 |

## 使用

浏览 [GitHub Pages](https://dda-007.github.io/MorimensDB/)，也可以[下载完整项目](https://github.com/DDA-007/MorimensDB/archive/refs/heads/main.zip)，解压后直接打开 `index.html`。角色、命轮、地图、战斗小人和游戏演出全部随仓库提供，支持断网使用。

- `/` 聚焦搜索，`Enter` 打开第一个结果，方向键切换档案，`Esc` 返回。
- [资料库首页](https://dda-007.github.io/MorimensDB/#book)的分类图可直接打开对应列表，图下的关键词可直达常用筛选。
- 在[造物](https://dda-007.github.io/MorimensDB/#relic)里点选条件。同一行多选时命中任一项即可，不同行的条件需要同时满足。例如[原初和主宰的黄金造物](https://dda-007.github.io/MorimensDB/#relic?source=星辰篇&tier=金&group=原初&group=主宰)共 12 个。点已选条件可移除，复制地址栏链接可分享当前筛选、排序和页码。
- [星辰篇](https://dda-007.github.io/MorimensDB/#relic?source=星辰篇)共 112 件造物。图标视图支持悬停预览，卡片和列表可以在同一条目内对照白银与黄金效果。单独选「黄金」只显示黄金效果。搜索「失声唱机+」并按回车可直达强化版。点击「套装一览」可从套装效果反查造物。
- 造物详情可以按篇章和品质切换版本。展开「对照其他版本」可查看差异，调整守密人等级时，对照效果也会随之更新。
- 打开[卡拉布的技能](https://dda-007.github.io/MorimensDB/#character/awakener-0060)，点击牌面后可用方向键翻页，再点一次切换原图。已核对专属图的 16 条衍生卡使用独立牌面，其余衍生条目沿用所属角色的卡图。
- 打开[第一禁区·癫狂](https://dda-007.github.io/MorimensDB/#map/153490)，点击初始造物「失声唱机+」查看凋亡套装加成。进入[造物详情](https://dda-007.github.io/MorimensDB/#relic/relic-0220/relic-variant-0360)可以继续查看同套成员。
- 试试[第 76 期第三禁区的起始位置](https://dda-007.github.io/MorimensDB/#map/153394?layout=1&x=3&y=6)。同一格的多个候选都会列出，地址栏保留布局、位置或分支。
- 在资料库搜「迷宫陷阱」，可直接打开阿格里帕的对弈卡组。效果中的 X 沿用数据中的可变值或尚未量化的参数。
- 截至 2026-12-26 整理的国际服资料。地图快照截止 2026-12-21，国际服对弈数据来自 2026-12-01 的公开记录，部分中文名称为整理译名。

## 战斗动作与游戏演出

- 打开[神王·图鲁](https://dda-007.github.io/MorimensDB/#character/awakener-0063)，战斗小人会自动播放。点击小人放大，左右键切换动作，空格暂停，`Esc` 返回。小窗保持同一外观的比例，大图按当前动作的完整范围取景。
- 打开[卡拉布](https://dda-007.github.io/MorimensDB/#character/awakener-0060)，立绘下会直接播放活动立绘。用左右按钮切换活动入场和战斗特效，点击画面放大。角色列表中的「演出集」可连续浏览全部 20 个片段。
- 收录 63 名角色、67 套外观和形态、867 个动作。15 名角色有演出，拉蒙娜的两个形态共用一段视频，共 19 个独立 MP4。浏览器需支持 WebGL、gzip 解压和 H.264 播放。

角色页只读取当前角色的 `viewer/pages/` 动作文件和当前演出。图片存放于 `assets/images/`，小图标按类别分组存放于 `content/icons/`，对应表见 `content/icon-index.js`。所有资源均通过站内相对路径加载。打开来源链接会访问相应资料站。

## 本地 AI 与开发

Python 3.10 或更高版本即可重建 SQLite、JSON 与 JSONL，不需要数据库服务器。网页和脚本共同使用 `content/` 的数据。每个分片都是一次注册调用，第二个参数为标准 JSON，`content_reader.py` 只解析数据，不执行脚本。

```sh
python -B -X utf8 build.py
python query.py "神王图鲁" --type character
python query.py --id character:awakener-0063 --section dimensional_image
python query.py --id character:awakener-0060 --section animation
python query.py --type stage --category 融灾 --period 76 --difficulty 癫狂
python query.py --id relic:relic-0220 --section sets
python query.py --id stage:153394 --section initial_relics
python query.py --id stage:153394 --layout 1 --x 3 --y 6
```

详见 [CLI、SQL 和只读 MCP 接口](AI-MCP.md)。网站采用静态文件和相对路径，可直接部署在项目子目录。修改数据、脚本或样式后，运行 `python -B -X utf8 build.py --refresh-assets` 同步本地 AI 数据和 `index.html` 引用的文件版本。修改独立播放页的脚本或样式后，运行 `python viewer/build_frame.py` 重建播放页。

## 来源与许可

- 本项目原创代码按 [MIT + NO CLAUDE 1.0](LICENSE) 公开，标识为 `LicenseRef-MITNC-1.0`。条款包含特定对象排除条件，适用范围见[许可原文](https://github.com/the-shop/mitnc/blob/main/LICENSE)。
- 造物获取途径参照[中文维基造物列表](https://morimens.huijiwiki.com/wiki/造物·列表)，另按融灾关卡记录补充[初始造物](https://dda-007.github.io/MorimensDB/#relic?obtain=融灾禁区)。目前 630 个版本标有来源，余下 8 个暂未确认。
- Contains SKeyDB community data/content for Morimens, created by dansa and SKeyDB contributors. [SKeyDB](https://github.com/dansa/SKeyDB) · [社区资料许可](viewer/notices/DATA-LICENSE.md) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。本项目转换了数据结构，校订中文，计算等级效果，并补充了搜索与关联。社区数据及其改编继续遵守原许可。
- [忘却前夜中文维基](https://morimens.huijiwiki.com/wiki/官方网站)提供中文名、术语和怪物参考。套装分类和组合效果参照[造物表](https://morimens.huijiwiki.com/wiki/造物)及各星辰造物条目。角色卡图取自 [Kaiden.gg](https://www.kaiden.gg/morimens/characters/caraboo/)。中文对照参考 [Morimens Localizations](https://github.com/BIAVGit/Morimens-Localizations)，地图参考[青灯不弈](https://qingdengbuyi.top/morimens-tools.html#zones)，对弈资料参考 [Kaiden.gg](https://www.kaiden.gg/morimens/traphase/)。每条档案另保留出处。
- 本项目为独立的非商业社区图鉴。游戏文字、美术和演出归原权利人所有。动作数据按角色整理自 SKeyDB 的公开查看器，移除了编辑器路径和外站页面。演出来自游戏客户端，未重新编码。播放器的动作取景参考 [SKeyDB 渲染代码](https://github.com/dansa/SKeyDB/tree/299ed705c2945bb8a625a5dfb70ffa6077da7142/src/features/database/sprite/runtime)，保留其 [MIT 许可](viewer/notices/LICENSES/MIT.txt)。第三方许可见[素材说明](viewer/notices/ASSET-NOTICE.md)、[SKeyDB 许可](viewer/notices/LICENSE.md)和 [Spine 运行时说明](viewer/notices/spine-runtimes-4.1.23.txt)。代码许可不改变这些材料的权利归属及适用条款。
