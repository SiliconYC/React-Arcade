# 给任意游戏留一份视频参考

[返回工作区](../README.md) · [采集配置](youtube.conf) · [绒绒岛的看片笔记](../games/plush-isle/01/design/research/2026-12-25.md)

从一个具体问题开始。例如，三消后是别的棋子补位，还是碎石落进空格？先找一段能看清手势的近景，再找一段从进关到结算的连续录像。试玩广告、宣传短片和常规实机要分开判断。

沿用 MySceneMotion 的单条采集和离线复核方法。每个游戏有自己的本地目录与去重记录，不需要另一个仓库、场景注册、开发服务器或游戏依赖。

| 放在哪里 | 存什么 | 是否随仓库保留 |
| --- | --- | --- |
| `games/<游戏目录>/01/design/research/` | 原始链接、作者、片内位置、看到的动作、判断和疑点 | 是 |
| `games/<游戏目录>/01/design/concepts/` | 自己制作的设计稿与出图说明 | 仅说明 |
| `games/<游戏目录>/本地/视频参考/YouTube/<视频ID>/` | `参考.mp4`、`来源.jsonl`、校验摘要和过程截帧 | 否 |
| `games/<游戏目录>/本地/视频参考/YouTube/已归档.txt` | 下载器用来跳过重复 ID 的本地清单 | 否 |

> [!important]
> 只采集允许本地保存的素材。原片、下载响应和截帧不放进 `static/`、`src/`、`docs/` 或设计图目录。游戏运行和构建不读取本地参考。采用外部资产前另行核对授权。

## 找到值得看的片段

下文使用 PowerShell，从仓库根目录开始。示例使用本机已有的 `vt` 解释器，不改变环境。如果已有其他可用的 `yt-dlp`，可把 `& $py -B -m yt_dlp` 换成 `yt-dlp`。采集会调用现有的 Node，离线复核只用 Git、FFmpeg 和 PowerShell。

```powershell
$py = Join-Path $HOME '.conda/envs/vt/python.exe'
$env:PYTHONIOENCODING = 'utf-8'
& $py -B -m yt_dlp --ignore-config --no-cache-dir --flat-playlist --print '%(id)s | %(duration_string)s | %(channel)s | %(title)s' -- 'ytsearch6:Royal Kingdom gameplay level 1 to 10 Dream Games walkthrough booster'
```

这一条只列候选。研究新手教学可搜「游戏名 + first levels walkthrough」，研究中后期难点可搜「游戏名 + 关号 + no boosters」，核对宣传演示可搜「游戏名 + playable ads」。拿到确切地址也可以跳过搜索。

## 保存一条视频

替换示例里的 `plush-isle` 和视频地址。地址可以是普通播放页或 Shorts。这里的 `$id` 用于核对路径和复核文件，与地址里的 11 位 ID 一致，区分大小写。先留在仓库根目录检查路径。

```powershell
$game = 'plush-isle'
$id = 'JTVyhPoMPaM'
$url = 'https://www.youtube.com/shorts/JTVyhPoMPaM'
$config = (Resolve-Path 'references/youtube.conf').Path
$dest = "games/$game/本地/视频参考/YouTube"
$dir = "$dest/$id"
git -c core.quotepath=false check-ignore -v -- "$dir/参考.mp4" "$dir/来源.jsonl" "$dest/已归档.txt"
git ls-files -- "$dest/"
```

三条路径都应命中仓库的 `/games/*/本地/视频参考/` 规则，第二条 Git 命令应无输出。检查游戏目录确实存在，路径不经过目录链接或联接点。已有视频和来源时直接进入离线复核。只有其中一个时先核对残留文件，避免混用不同格式的记录。

```powershell
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Push-Location -LiteralPath $dest -ErrorAction Stop
& $py -B -m yt_dlp --ignore-config --config-locations "$config" -- "$url"
Pop-Location
```

配置的输出路径相对于当前目录。运行下载命令前确认已经进入所选游戏的 `本地/视频参考/YouTube/`，执行完回到根目录。每个视频按真实 ID 建一个子目录。去重清单只用于跳过已经记录的 ID，不能代替文件检查。已有文件也不可依靠重复下载来验证。

- 只取独立的无声 MP4 视频流，优先 H.264，长边不超过 1280 像素。竖屏可以保留 720×1280，横屏可以保留 1280×720。
- 采集关闭外部配置、缓存、播放列表和覆盖。来源记录只写 ID、标题、页面、频道、时长、格式、尺寸、帧率和发布日期，不写账号、签名地址和完整响应。
- 提示部分格式缺失时，按实际文件复核。若选中的流无法读取，可先用 `& $py -B -m yt_dlp --ignore-config --no-cache-dir --no-playlist --js-runtimes node -F -- "$url"` 查看可用格式。在同一采集命令的 `--` 前追加 `-f 'bestvideo[protocol^=m3u8][vcodec^=avc1][height<=1280][width<=1280]'` 可选用公开列表里的无声 HLS 流。若仍无法取得画面，在笔记里标成未观看，改找其他可访问来源。

## 离线复核与截帧

回到仓库根目录，沿用上面的 `$dir`。复核不需要再次联网。

```powershell
Get-Content -Encoding utf8 -LiteralPath "$dir/来源.jsonl"
ffprobe -v error -show_entries 'stream=codec_type,codec_name,width,height,avg_frame_rate:format=duration,size' -of compact "$dir/参考.mp4"
ffmpeg -nostdin -v error -xerror -i "$dir/参考.mp4" -map 0:v:0 -f null -
Get-FileHash -Algorithm SHA256 -LiteralPath "$dir/参考.mp4"
```

核对一行来源里的 ID、网址和目录名。容器应只有一条视频流，宽高与来源一致，时长允许平台取整。若差到两秒以上，先查下载是否完整。完整解码命令应无报错且退出码为零。首次核实后可把摘要值记在同目录的 `参考.mp4.sha256` 内，日后比对。仅有一次散列值无法证明文件从未变化。

下面用第一手交换做例子。第一条取单帧，第二条从第 6 秒起每隔 0.1 秒取一帧，按从左到右、从上到下排成两行。输出留在同一个忽略目录，`-n` 防止覆盖已有截帧。

```powershell
ffmpeg -nostdin -v error -n -ss 00:00:06.400 -i "$dir/参考.mp4" -frames:v 1 "$dir/交换后.png"
ffmpeg -nostdin -v error -n -ss 6 -t 1 -i "$dir/参考.mp4" -vf 'fps=10,scale=216:-2,tile=5x2:padding=2' -frames:v 1 "$dir/手势十帧.jpg"
```

## 给下一位读者留下证据

在游戏的 `design/research/` 中按问题或日期留笔记。从该游戏的说明页链接过去。下面四项可以直接做表头。

| 来源与片内位置 | 实际看到的变化 | 还不能确定什么 | 放到自己游戏里怎么判断 |
| --- | --- | --- | --- |
| [vexylon Gamer，00:30–00:32](https://www.youtube.com/watch?v=JTVyhPoMPaM&t=30s) | 底部形成一格宽的通路，碎石落到下方 | 视频未显示精确流量和过关阈值 | 在同一布局比较挖大上方空腔和拓宽最窄处 |

记录是连续观看、分段抽帧还是只看了说明。若取帧不足以判断因果，再检查手势之前、棋子交换完成、物料开始移动和结果出现的时刻。搜索结果和封面不当作已看片段。
