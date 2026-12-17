---
title: "Ubuntu 终端美化与配置"
description: "用于文章列表和详情页的摘要。"
date: 2026-12-19
author: Chanko
authorUrl: /about
category: "运维"
views: 0
workflowStatus: draft
published: false
locked: false
pinned: false
tags:
  - Linux
  - Ubuntu
  - "美化"
---



## 前言

准备学些运维的知识，想从Linux开始学，思来想去，就选择了有UI界面的Ubuntu作为开始，至少折腾出什么问题，有可视化界面操作起来则是更为顺手

都说“欲要善其事，必先利其器”:spoiler-text[~~其实就是想瞎折腾，毕竟美化的尽头是默认~~]，所以就先从美化终端开始吧，顺便记录一下，方便回看（~~其实是水博客~~

## 终端配置

### 安装zsh

首先安装 [zsh](https://zsh.org) 并通过chsh命令将其设置为默认的Shell环境。

```shell
# 安装 zsh
sudo apt install zsh

# 确认 zsh 安装成功
which zsh

# 设置为默认
chsh -s /usr/bin/zsh
```

## 终端美化

### 安装 oh My Zsh

[oh My Zsh](https://ohmyz.sh) 是一个开源的“开箱即用”的zsh配置管理框架，可以方便的为zsh安装主题和插件等。

```shell
sh -c "$(curl -fsSL https://raw.github.com/ohmyzsh/ohmyzsh/master/tools/install.sh)"
```

### 配置 Zsh 主题

安装字体，其中包含一些主题中需要的图标

推荐安装 Nerd Fonts

```shell
# 下载 JetBrainsMono Nerd Font
wget https://github.com/ryanoasis/nerd-fonts/releases/latest/download/JetBrainsMono.zip
unzip JetBrainsMono.zip -d ~/.local/share/fonts/
fc-cache -fv
```

安装后在终端中设置该字体

推荐使用 **Powerlevel10k** 主题

```shell
git clone --depth=1 https://github.com/romkatv/powerlevel10k.git ${ZSH_CUSTOM:-$HOME/.oh-my-zsh/custom}/themes/powerlevel10k
```

安装完成后，在`~/.zshrc`中设置该主题

```text
ZSH_THEME="powerlevel10k/powerlevel10k"
```

首次配置完，打开新的终端即可生效，随后会显示设置向导，按需进行配置即可

下图为我配置完成后的效果

![配置效果](/media/terminal-effect-mxr8evtv-34abdf2d57.png)

### 插件增强

oh My Zsh常用插件为[zsh-autosuggestions(自动补全)](https://github.com/zsh-users/zsh-autosuggestions)和zsh-syntax-[highlighting(语法高亮)](https://github.com/zsh-users/zsh-syntax-highlighting)

安装如下

```shell
git clone https://github.com/zsh-users/zsh-autosuggestions ${ZSH_CUSTOM:-~:/.oh-my-zsh/custom}/plugins/zsh-autosuggestions
git clone https://github.com/zsh-users/zsh-syntax-highlighting.git ${ZSH_CUSTOM:-~:/.oh-my-zsh/custom}/plugins/zsh-syntax-highlighting
```

安装后在`~/.zshrc`中设置该主题

```text
plugins=(git zsh-autosuggestions zsh-syntax-highlighting)
```

重启终端即可生效
