#!/usr/bin/env bash
# Installs a local pre-commit hook that blocks .env files from being committed.
# Run once per clone:  bash scripts/install-git-hooks.sh
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || true)"
if [ -z "${REPO_ROOT}" ]; then
  echo "❌ Not inside a git repository." >&2
  exit 1
fi

HOOK_PATH="${REPO_ROOT}/.git/hooks/pre-commit"
mkdir -p "${REPO_ROOT}/.git/hooks"

cat > "${HOOK_PATH}" << 'HOOK'
#!/usr/bin/env bash
# Pre-commit hook: block any .env / *.env files from being committed.
set -euo pipefail

PATTERN='(^|/)\.env($|\..+$)|(^|/)[^/]+\.env$'

staged="$(git diff --cached --name-only --diff-filter=ACM || true)"
[ -z "${staged}" ] && exit 0

offenders="$(printf '%s\n' "${staged}" | grep -E "${PATTERN}" || true)"

if [ -n "${offenders}" ]; then
  echo ""
  echo "🚫 Commit bloqueado: ficheiros de ambiente/segredos detetados:"
  echo "${offenders}" | sed 's/^/   • /'
  echo ""
  echo "Como resolver:"
  echo "   1) Remova-os do stage:    git restore --staged <ficheiro>"
  echo "   2) Se já estavam tracked: git rm --cached <ficheiro>"
  echo "   3) Garanta que estão listados no .gitignore."
  echo ""
  exit 1
fi

exit 0
HOOK

chmod +x "${HOOK_PATH}"
echo "✅ Pre-commit hook instalado em ${HOOK_PATH}"