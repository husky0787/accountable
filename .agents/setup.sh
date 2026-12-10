#!/usr/bin/env bash
set -euo pipefail

# Strip non-interactive early-return guard from ~/.bashrc so PATH updates apply in non-interactive shells
touch "$HOME/.bashrc"
sed -i '/case \$- in/,/esac/d' "$HOME/.bashrc" 2>/dev/null || true

# 1. Ensure Node.js 26 (docs/TECH_STACK.md requires Node 24+, current LTS is 26)
NVM_DIR="${NVM_DIR:-/opt/nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # nvm.sh is not nounset-safe
  set +u
  # shellcheck disable=SC1091
  source "$NVM_DIR/nvm.sh"
  if ! nvm ls 26 >/dev/null 2>&1; then
    nvm install 26
  fi
  nvm use 26 >/dev/null
  nvm alias default 26 >/dev/null
  NODE26_BIN_DIR="$(dirname "$(nvm which 26)")"
  NODE26_DIR="$(dirname "$NODE26_BIN_DIR")"
  if [ -w "$NVM_DIR" ]; then
    ln -sfn "$NODE26_DIR" "$NVM_DIR/current"
  fi
  set -u
  export PATH="$NODE26_BIN_DIR:$PATH"
  NODE_PATH_LINE="export PATH=\"$NODE26_BIN_DIR:\$PATH\""
  grep -qxF "$NODE_PATH_LINE" "$HOME/.bashrc" || echo "$NODE_PATH_LINE" >> "$HOME/.bashrc"
fi

# 2. Ensure ~/.local/bin is in PATH and install gitleaks if missing
mkdir -p "$HOME/.local/bin"
export PATH="$HOME/.local/bin:$PATH"
LOCAL_BIN_LINE='export PATH="$HOME/.local/bin:$PATH"'
grep -qxF "$LOCAL_BIN_LINE" "$HOME/.bashrc" || echo "$LOCAL_BIN_LINE" >> "$HOME/.bashrc"

if ! command -v gitleaks >/dev/null 2>&1; then
  ARCH="$(uname -m)"
  case "$ARCH" in
    x86_64) GITLEAKS_ARCH="x64" ;;
    aarch64|arm64) GITLEAKS_ARCH="arm64" ;;
    *) echo "Unsupported architecture for gitleaks: $ARCH" >&2; exit 1 ;;
  esac
  TAG="$(curl -fsSL -o /dev/null -w '%{url_effective}' https://github.com/gitleaks/gitleaks/releases/latest | awk -F/ '{print $NF}')"
  VER="${TAG#v}"
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  curl -fsSL "https://github.com/gitleaks/gitleaks/releases/download/${TAG}/gitleaks_${VER}_linux_${GITLEAKS_ARCH}.tar.gz" \
    | tar -xz -C "$TMP_DIR" gitleaks
  install -m 0755 "$TMP_DIR/gitleaks" "$HOME/.local/bin/gitleaks"
  rm -rf "$TMP_DIR"
  trap - EXIT
fi

# 3. Ensure uv is installed (for Python 3.12 backend)
if ! command -v uv >/dev/null 2>&1; then
  curl -LsSf https://astral.sh/uv/install.sh | sh
fi

# 4. Install repository dependencies when manifests exist
if [ -f "package-lock.json" ]; then
  npm ci --no-audit --no-fund
elif [ -f "package.json" ]; then
  npm install --no-audit --no-fund
fi

if [ -f "pyproject.toml" ]; then
  uv sync
fi
