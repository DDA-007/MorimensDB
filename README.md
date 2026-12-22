# MorimensDB · 忘却前夜图鉴

[打开图鉴](https://dda-007.github.io/MorimensDB/) · [唤醒体](https://dda-007.github.io/MorimensDB/#character) · [命轮](https://dda-007.github.io/MorimensDB/#wheel) · [关卡地图](https://dda-007.github.io/MorimensDB/#map) · [相位对弈](https://dda-007.github.io/MorimensDB/#pvp_kit) · [AI 查询手册](AI-MCP.md)

面向玩家与本地 AI 的中文资料库。可以按名字、拼音、效果或卡牌检索，比较角色和命轮，统计养成消耗，导出当前档案或地图节点。浏览无需账号。收藏和视图偏好保存在当前浏览器。

| 收录 | 使用方式 |
| --- | --- |
| 63 名唤醒体 | 查看维度影像、不同等级的卡牌与技能、天赋、材料、配装与角色档案。神王·图鲁支持切换诞临形态。 |
| 153 枚命轮 | 查看强化至 E3 + 12 的属性和效果，按推荐配装反查角色。 |
| 338 件造物与 65 个钥令 | 按篇章、品质、稀有度、界域、类型或归属筛选。变体详情会优先显示符合条件的版本。 |
| 60 个对弈卡组 | 通过角色头像和五类定位查找 300 个中文条目。独立记录对弈生命、费用、效果和张数。 |
| 5,429 个可见关卡 | 按模式、难度、波次、版本快速切换。共整理 5,439 个关卡、77,759 个节点位置，另有 10 个测试关只供数据查询。 |
| 76 期融灾 | 1,795 关分别关联初始造物。点击查看实际变体，复制路线或导出时一并携带。 |

## 使用

从 [GitHub Pages](https://dda-007.github.io/MorimensDB/) 浏览，也可以下载仓库并直接打开 `index.html`。文字、数值、地图、收藏和导出均支持离线。在线图片引用 [SKeyDB 公开仓库](https://github.com/dansa/SKeyDB) 的同版资源。可选的本地媒体包含图像、战斗动作与演出。

- `/` 聚焦搜索，`Enter` 打开第一个结果，方向键切换档案，`Esc` 返回。
- 试试[第 76 期第三禁区的起始位置](https://dda-007.github.io/MorimensDB/#map/153394?layout=1&x=3&y=6)。同一格的多个候选都会列出，地址栏保留布局、位置或分支。
- 在资料库搜「迷宫陷阱」，可直接打开阿格里帕的对弈卡组。效果中的 X 沿用数据中的可变值或尚未量化的参数。
- 截至 2026-12-22 整理的国际服资料。地图快照截止 2026-12-21，国际服对弈数据来自 2026-12-01 的公开记录，部分中文名称为整理译名。

## 战斗动作与游戏演出

仓库提供播放器、67 套外观与形态的 867 条动作索引、演出关联和本地媒体工具。客户端视频、第三方动作存档与运行时不随仓库分发。持有匹配版本的本地媒体包时，在页面底部选择「本地媒体」，或在角色页选择「战斗动作」，载入 `MorimensDB-Media.zip`。文件由浏览器在本地验证和保存。清除站点数据或使用「移除本地媒体」可移除这份副本。

载入后打开角色即可自动播放。点击小人进入大图，按每个动作的完整范围观看。左右键切换，空格暂停，`Esc` 回到固定比例的小窗。演出集可切换 15 个角色的 20 段 MP4。

已有相应使用权的本地资料可放在 `assets/images/`、`viewer/pages/`、`assets/videos/`。`local_media.py` 只读取角色关联的可直接播放的文件，`media_pack.py` 将现有内容打成标准 ZIP。网页只接收与 `content/media.js` 的版本摘要、大小和文件偏移一致的资源包。仅有游戏安装目录不能生成动作存档。

## 本地 AI 与开发

Python 3.10 或更高版本即可重建 SQLite、JSON 与 JSONL，不需要数据库服务器。网页和脚本共同使用 `content/` 的数据。每个分片都是一次注册调用，第二个参数为标准 JSON，`content_reader.py` 只解析数据，不执行脚本。

```sh
python -B -X utf8 build.py
python query.py "神王图鲁" --type character
python query.py --id character:awakener-0063 --section dimensional_image
python query.py --id stage:153394 --section initial_relics
python query.py --id stage:153394 --layout 1 --x 3 --y 6
```

详见 [CLI、SQL 和只读 MCP 接口](AI-MCP.md)。网站采用静态文件和相对路径，可直接部署在项目子目录。`viewer/frame.js` 与样式修改后可用 `python viewer/build_frame.py` 重建隔离阅读器。

## 来源与许可

- 本项目原创代码按 [MIT + NO CLAUDE 1.0](LICENSE) 公开，标识为 `LicenseRef-MITNC-1.0`。条款包含特定对象排除条件，适用范围见[许可原文](https://github.com/the-shop/mitnc/blob/main/LICENSE)。
- Contains SKeyDB community data/content for Morimens, created by dansa and SKeyDB contributors. [SKeyDB](https://github.com/dansa/SKeyDB) · [社区资料许可](viewer/notices/DATA-LICENSE.md) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。本项目转换了数据结构，校订中文，计算等级效果，并补充了搜索与关联。社区数据及其改编继续遵守原许可。
- [忘却前夜中文维基](https://morimens.huijiwiki.com/wiki/官方网站)提供中文名、术语和怪物参考。中文对照参考 [Morimens Localizations](https://github.com/BIAVGit/Morimens-Localizations)，地图参考[青灯不弈](https://qingdengbuyi.top/morimens-tools.html#zones)，对弈资料参考 [Kaiden.gg](https://www.kaiden.gg/morimens/traphase/)。每条档案另保留出处。
- 本项目为独立的非商业社区图鉴。游戏文字、美术和演出归原权利人所有。第三方授权见[素材说明](viewer/notices/ASSET-NOTICE.md)、[SKeyDB 许可](viewer/notices/LICENSE.md)和 [Spine 运行时说明](viewer/notices/spine-runtimes-4.1.23.txt)。代码许可不改变这些材料的权利归属及适用条款。
