# 桌面日历天气 V14.29 · 城市天气

[下载 Windows x64 安装包](https://github.com/a-31415926/desktop-calendar/releases/download/v14.29/DesktopCalendar-V14.29-Setup-x64.exe) · [换机与安装说明](./INSTALL-V14.29.md) · [版本记录与校验值](https://github.com/a-31415926/desktop-calendar/releases/tag/v14.29)

本分支基于松鼠日历，保留节假日、任务栏和天气功能。右上角「…」可单独调整窗口大小、文字、天气动画与深浅外观。各电脑分别保存设置，天气密钥不会随代码或安装包分发。

## 界面预览

以下两幅图来自 V14.29 的浏览器测试，使用模拟天气。窗口设为 85%，文字设为 105%，系统显示缩放为 125%。

| 浅色 · 晴天与逐小时气温 | 深色 · 雷阵雨与昼夜降水概率 |
| --- | --- |
| ![晴天和城市远景](./README.assets/city-light-v14-29.png) | ![雷阵雨和城市远景](./README.assets/city-dark-v14-29.png) |

[继续开发与验证方法](./CONTINUE_HERE.md)

---

# 松鼠日历

跨平台的桌面日历，支持显示农历、节假日、调休、节气等信息

<img src="./README.assets/windows-light.png" width="400" alt="windows-light"> <img src="./README.assets/macos-light.png" width="400" alt="macos-light">

## 主要功能

- 支持 macOS、Windows 等操作系统
- 自定义 Windows 任务栏时钟，可显示**星期**等信息
- 替换 Windows 任务栏的系统日历
- 在 Windows 桌面上显示日历

## 技术栈

- Tauri 2
- React 19
- Ant Design 6
- lunar-typescript

## 开发与构建

```bash
pnpm install
pnpm tauri dev
```

## 🤔常见问题

### macOS版本无法打开问题

安装完成后，复制以下命令到终端，然后按回⻋键

```
sudo xattr -r -d com.apple.quarantine /Applications/liCalendar.app
```
