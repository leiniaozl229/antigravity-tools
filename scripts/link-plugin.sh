#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/my-context-monitor"

mkdir -p "$(dirname "${TARGET_DIR}")"

if [ -L "${TARGET_DIR}" ] || [ -e "${TARGET_DIR}" ]; then
  rm -rf "${TARGET_DIR}"
fi

ln -s "${REPO_DIR}" "${TARGET_DIR}"
echo "Linked ${TARGET_DIR} -> ${REPO_DIR}"
echo "Enable 'My Context Monitor' in Antigravity Customizations -> Installed."
