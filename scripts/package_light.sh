#!/bin/sh
set -eu

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

TS="$(date +%Y%m%d_%H%M%S)"
OUT_DIR="release"
PKG_NAME="worldsleep_release_${TS}.tar.gz"

mkdir -p "$OUT_DIR"

# 轻量打包：仅打包交付所需文件，不执行自动测试
# 如需扩展排除项，请在 --exclude 里追加。
tar -czf "$OUT_DIR/$PKG_NAME" \
  --exclude='./release' \
  --exclude='./.git' \
  --exclude='./**/.git' \
  --exclude='./*.docx' \
  --exclude='./Prompt.md' \
  --exclude='./user_rule.md' \
  --exclude='./backend/node_modules' \
  --exclude='./frontend/node_modules' \
  --exclude='./**/node_modules' \
  --exclude='./**/.venv' \
  --exclude='./**/venv' \
  --exclude='./**/target' \
  --exclude='./**/__pycache__' \
  --exclude='./**/.pytest_cache' \
  --exclude='./**/dist' \
  --exclude='./**/build' \
  --exclude='./**/coverage' \
  --exclude='./**/.DS_Store' \
  --exclude='./**/*.pyc' \
  --exclude='./**/*.pyo' \
  --exclude='./**/*test*' \
  --exclude='./**/*spec*' \
  --exclude='./**/__tests__' \
  --exclude='./**/tests' \
  --exclude='./**/test' \
  --exclude='./**/e2e' \
  --exclude='./**/cypress' \
  --exclude='./**/playwright' \
  --exclude='./**/vitest*' \
  --exclude='./**/jest*' \
  --exclude='./**/pytest*' \
  .

SIZE="$(du -h "$OUT_DIR/$PKG_NAME" | awk '{print $1}')"
echo "打包完成: $OUT_DIR/$PKG_NAME"
echo "包体积: $SIZE"
