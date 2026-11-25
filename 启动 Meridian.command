#!/bin/bash
#
# Meridian · 经纬与长夜 — Mac 双击一键启动
#
# 用法：在 Finder 里双击本文件即可。
#   1. 自动切换到项目目录（移动文件夹后依然可用）
#   2. 自动补全 Homebrew / nvm / fnm / volta / asdf / pnpm 的 PATH
#   3. 缺依赖时自动安装，顺手备份 .data/
#   4. 端口已占用则直接开浏览器；否则等 Next.js 就绪后再开
#
# 关闭终端窗口或按 Ctrl + C 即可停止服务。

set -u

# ── 1. 定位项目目录 ─────────────────────────────────────────────
cd "$(dirname "$0")" || {
  printf '无法进入项目目录，已退出。\n'
  exit 1
}
PROJECT_DIR="$(pwd)"
cd "$PROJECT_DIR" || exit 1

printf '\n'
printf '  Meridian · 经纬与长夜\n'
printf '  ────────────────────────────────\n'
printf '  项目目录：%s\n' "$PROJECT_DIR"
printf '\n'

# ── 2. 补全 PATH（Finder 双击不会加载 shell 配置）────────────────
add_path() {
  local dir="$1"
  [ -d "$dir" ] || return 0
  case ":$PATH:" in
    *":$dir:"*) return 0 ;;
  esac
  PATH="$dir:$PATH"
}

# 把某个目录下最新版本的子目录拼上后缀后加进 PATH（兼容 bash 3.2）
add_newest_path() {
  local base="$1"
  local suffix="${2:-}"
  [ -d "$base" ] || return 1
  local entry name best="" bestdir="" key
  for entry in "$base"/*; do
    [ -d "$entry" ] || continue
    key="$(basename "$entry" | sed 's/^v//')"
    if [ -z "$best" ]; then
      best="$key"
      bestdir="$entry"
      continue
    fi
    if [ "$(printf '%s\n%s\n' "$key" "$best" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" = "$key" ]; then
      best="$key"
      bestdir="$entry"
    fi
  done
  [ -n "$bestdir" ] || return 1
  add_path "${bestdir}${suffix}"
}

# Homebrew（Apple Silicon / Intel）
add_path "/opt/homebrew/bin"
add_path "/opt/homebrew/sbin"
add_path "/usr/local/bin"
add_path "/usr/local/sbin"

# 版本管理器
add_newest_path "$HOME/.nvm/versions/node" "/bin"
add_newest_path "$HOME/Library/Application Support/fnm/node-versions" "/installation/bin"
add_newest_path "$HOME/.local/share/fnm/node-versions" "/installation/bin"
add_path "$HOME/.volta/bin"
add_path "$HOME/.asdf/shims"

# pnpm 自己的安装位置（实测 macOS 常见于 ~/.local/bin 与 ~/Library/pnpm）
add_path "$HOME/Library/pnpm"
add_path "$HOME/.local/share/pnpm"
add_path "$HOME/.local/bin"

# 兜底：把用户的登录 shell 配置里声明的 PATH 也带上
if [ -f "$HOME/.zshrc" ] || [ -f "$HOME/.zprofile" ]; then
  LOGIN_PATH="$(
    /bin/zsh -lc 'printf "%s" "$PATH"' 2>/dev/null
  )"
  if [ -n "${LOGIN_PATH:-}" ]; then
    PATH="$PATH:$LOGIN_PATH"
  fi
fi

export PATH

# ── 3. 检查 Node 与包管理器 ─────────────────────────────────────
if ! command -v node >/dev/null 2>&1; then
  printf '  ✗ 没有找到 Node.js。\n'
  printf '    请先安装（推荐 https://nodejs.org 或 brew install node），再双击本文件。\n'
  printf '\n'
  read -r -p "  按回车键关闭窗口…" _
  exit 1
fi

PKG_MANAGER=""
if command -v pnpm >/dev/null 2>&1; then
  PKG_MANAGER="pnpm"
elif command -v npm >/dev/null 2>&1; then
  PKG_MANAGER="npm"
  printf '  · 未找到 pnpm，本次改用 npm 运行。\n'
else
  printf '  ✗ 没有找到 pnpm 或 npm。\n'
  printf '    请先安装 pnpm（npm i -g pnpm）后重试。\n'
  printf '\n'
  read -r -p "  按回车键关闭窗口…" _
  exit 1
fi

NODE_VERSION="$(node -v 2>/dev/null)"
PKG_VERSION="$("$PKG_MANAGER" -v 2>/dev/null | tr -d '\r' | head -1)"
if [ -n "$PKG_VERSION" ]; then
  printf '  · Node %s · %s %s\n' "$NODE_VERSION" "$PKG_MANAGER" "$PKG_VERSION"
else
  printf '  · Node %s · %s\n' "$NODE_VERSION" "$PKG_MANAGER"
fi

# ── 4. 读取端口（以 package.json 为准）───────────────────────────
PORT="3000"
PARSED_PORT="$(
  node -e '
    try {
      const pkg = require("./package.json");
      const scripts = pkg.scripts || {};
      for (const key of ["start", "dev"]) {
        const m = String(scripts[key] || "").match(/(?:-p|--port)[\s=]+(\d{2,5})/);
        if (m) { process.stdout.write(m[1]); break; }
      }
    } catch (error) {}
  ' 2>/dev/null
)"
case "${PARSED_PORT:-}" in
  ''|*[!0-9]*) ;;
  *) PORT="$PARSED_PORT" ;;
esac
URL="http://localhost:$PORT"

# ── 5. 依赖与轻量备份 ───────────────────────────────────────────
if [ ! -d node_modules ]; then
  printf '\n  首次运行，正在安装依赖（可能需要几分钟）…\n'
  if [ "$PKG_MANAGER" = "pnpm" ]; then
    pnpm install || {
      printf '  ✗ 依赖安装失败，请检查网络后重试。\n'
      read -r -p "  按回车键关闭窗口…" _
      exit 1
    }
  else
    npm install || {
      printf '  ✗ 依赖安装失败，请检查网络后重试。\n'
      read -r -p "  按回车键关闭窗口…" _
      exit 1
    }
  fi
fi

if [ -d .data ]; then
  rm -rf .data.bak 2>/dev/null
  if cp -R .data .data.bak 2>/dev/null; then
    printf '  · 已备份本地数据 .data → .data.bak\n'
  else
    printf '  · 本地数据备份失败，已跳过（不影响启动）\n'
  fi
fi

# ── 6. 端口检测 ─────────────────────────────────────────────────
port_in_use() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1
  else
    curl -s -o /dev/null --max-time 1 "$URL" >/dev/null 2>&1
  fi
}

if port_in_use; then
  printf '\n  ✓ Meridian 服务已在运行（端口 %s）\n' "$PORT"
  printf '    正在打开 %s\n' "$URL"
  printf '\n'
  open "$URL" >/dev/null 2>&1 || printf '    请手动在浏览器打开：%s\n' "$URL"
  printf '  如果要重启服务：先关闭已有服务的终端窗口，再双击本文件。\n'
  printf '\n'
  sleep 2
  exit 0
fi

# ── 7. 等待就绪后自动开浏览器（最多 20 秒）──────────────────────
POLL_PID=""
open_when_ready() {
  local waited=0
  while [ "$waited" -lt 20 ]; do
    if curl -s -o /dev/null --max-time 1 "$URL" 2>/dev/null; then
      open "$URL" >/dev/null 2>&1
      printf '\n  ✓ 服务已就绪，已在浏览器打开 %s\n\n' "$URL"
      return 0
    fi
    waited=$((waited + 1))
    sleep 1
  done
  printf '\n  · 服务仍在启动中，请稍后手动打开 %s\n\n' "$URL"
}

cleanup() {
  if [ -n "$POLL_PID" ] && kill -0 "$POLL_PID" 2>/dev/null; then
    kill "$POLL_PID" 2>/dev/null
  fi
}
trap cleanup EXIT INT TERM

open_when_ready &
POLL_PID=$!

# ── 8. 前台启动（日志留在窗口里）────────────────────────────────
printf '\n  正在启动 Meridian…\n'
printf '  访问地址：%s\n' "$URL"
printf '  停止方式：关闭本窗口，或按 Ctrl + C\n'
printf '  ────────────────────────────────\n\n'

if [ "$PKG_MANAGER" = "pnpm" ]; then
  pnpm dev
else
  npm run dev
fi

STATUS=$?
cleanup
trap - EXIT INT TERM

printf '\n  Meridian 已停止（退出码 %s）。\n\n' "$STATUS"
exit "$STATUS"
