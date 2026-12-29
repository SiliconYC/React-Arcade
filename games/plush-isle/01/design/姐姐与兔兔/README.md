# 姐姐与兔兔

> 本机资料包含讨论记录、原尺寸试绘和离线构建。新检出的仓库可直接使用[公开版](https://siliconyc.github.io/React-Arcade/games/plush-isle/)，本地预览和生成命令见[接入说明](../../../../../百川/橱窗/README.md)。

[看角色画册](画册.html) · [从开场玩起](../../dist/index.html?chapter=1) · [欢迎页原画](../欢迎页004/姐姐.png) · [绘制提示词](绘制提示词.json)

画册直接读取游戏的 [WebP 图集](../../../../../docs/games/plush-isle/01/art/)。各章按剧情顺序展示，包含结局和番外。勾选“只看姐姐”可以集中查看她出场的 42 格画面。“飞行搭档”另收录 20 个半身像和 10 个横屏远景。画册不读写游戏存档。

## 角色怎么认

姐姐驾驶热气球。她戴藏蓝渔夫帽，帽带有金鱼别针。圆眼镜是细铜框，透明镜片里能看到睁眼、眯眼和睡着时的表情。深色头发在耳后挽成低髻，脸边留短发丝。米白毛衣和红围巾在雪夜、海面和夕阳里都保持原色。画背影时保留帽檐、发髻和围巾的轮廓。

兔兔戴青色领结，有一只耳朵常搭下来。黄领结是糯米，粉领结是桃桃。三只小兔在草地上团聚时，三种领结要同时可辨。白色兔耳抱枕绣着绿叶。到了织星工坊，姐姐和卷卷给它缝上一个收信的红口袋。

## 对局图集

| 乘客 | 飞行与欢笑 | 短横屏 |
| --- | --- | --- |
| 兔兔、糯米、桃桃 | [飞行](../../../../../docs/games/plush-isle/01/art/pilots.webp) · [欢笑](../../../../../docs/games/plush-isle/01/art/cheering.webp) | [后三格小兔](../../../../../docs/games/plush-isle/01/art/minis.webp) |
| 黄、青、粉三组小啾 | [飞行](../../../../../docs/games/plush-isle/01/art/fliers.webp) · [欢笑](../../../../../docs/games/plush-isle/01/art/landed.webp) | [前三格小啾](../../../../../docs/games/plush-isle/01/art/minis.webp) |
| 灯灯、泡芙、小霜、卷卷 | [飞行](../../../../../docs/games/plush-isle/01/art/cruise.webp) · [欢笑](../../../../../docs/games/plush-isle/01/art/reunion.webp) | [四个小吊篮](../../../../../docs/games/plush-isle/01/art/regatta.webp) |

乘客顺序由 [`crew.json`](../../src/data/crew.json) 指定。核对 [`scene.ts`](../../src/view/scene.ts) 的取图区域时，要看棋盘装上后的效果。糯米和青色小啾旁边的姐姐把手肘弯起来，手指停在篮沿，下面给棋盘的布边留出空间。

## 连环画里的姐姐

图集内的格号从 `0` 开始，自左到右、自上而下。相册、选关、通关照片共用 [`Book.tsx`](../../src/Book.tsx) 中的 `Illustration`。第一、二章的角色分镜每行两格，后四章每行三格。

| 篇章 | 图集与格号 | 合计 |
| --- | --- | ---: |
| 兔耳抱枕 | [opening](../../../../../docs/games/plush-isle/01/art/opening.webp) `1, 3` · [sewing](../../../../../docs/games/plush-isle/01/art/sewing.webp) `0, 1, 3` · [ending](../../../../../docs/games/plush-isle/01/art/ending.webp) `0` | 6 |
| 送小啾回巢 | [flock](../../../../../docs/games/plush-isle/01/art/flock.webp) `2` | 1 |
| 月灯邮局 | [maila](../../../../../docs/games/plush-isle/01/art/maila.webp) `3, 6, 8` · [mailb](../../../../../docs/games/plush-isle/01/art/mailb.webp) `3, 4, 5, 6` | 7 |
| 贝壳港 | [tidea](../../../../../docs/games/plush-isle/01/art/tidea.webp) `0, 3` · [tideb](../../../../../docs/games/plush-isle/01/art/tideb.webp) `4, 5, 7` | 5 |
| 风铃雪山 | [snowa](../../../../../docs/games/plush-isle/01/art/snowa.webp) `0, 1, 2, 3, 4, 6, 7, 8` · [snowb](../../../../../docs/games/plush-isle/01/art/snowb.webp) `0, 1, 3, 5, 7` | 13 |
| 织星工坊 | [staratlas](../../../../../docs/games/plush-isle/01/art/staratlas.webp) `0, 1, 2, 3, 5, 6, 8` · [stardusk](../../../../../docs/games/plush-isle/01/art/stardusk.webp) `1, 6, 7` | 10 |

使用内置 ImageGen 按原分镜和欢迎页定稿绘制。保留原有的叙事顺序和格号。用 FFmpeg 将绘制结果按格切出，和其余分镜按原位置组回 WebP。画册的 `heroine` 清单记录出场格号，`chapters` 记录阅读顺序。若增减剧情，同步核对 [章节数据](../../src/data/campaign.json)、[分镜数据](../../src/data/stories.json) 与这两处清单。
