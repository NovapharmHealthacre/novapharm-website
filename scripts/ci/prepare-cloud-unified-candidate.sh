#!/usr/bin/env bash
# Run only in an isolated CI checkout, never in a developer workspace.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && -n "${GITHUB_WORKSPACE:-}" ]]
[[ "$(pwd -P)" == "$(cd "$GITHUB_WORKSPACE" && pwd -P)" ]]
[[ -z "$(git status --porcelain)" ]]
git config user.name 'NovaPharm cloud qualification'
git config user.email 'cloud-qualification@users.noreply.github.com'
git config core.autocrlf false
# Pin exact independently reviewable heads. Never merge #1467, #495 or #1632.
# The private NOVA consolidation includes the financial foundation; do not
# independently replay its ancestors.
prepare() {
  local pr="$1" expected="$2"
  git fetch --no-tags origin "refs/pull/$pr/head"
  [[ "$(git rev-parse FETCH_HEAD)" == "$expected" ]] || {
    echo "PR #$pr head drift: refresh pinned candidate after review"; exit 1;
  }
  if git merge-base --is-ancestor "$expected" HEAD; then
    echo "PR #$pr already contained"
    return
  fi
  if ! git -c merge.conflictStyle=diff3 merge --no-edit --no-ff "$expected"; then
    git diff --name-only --diff-filter=U
    git merge --abort
    echo "PR #$pr conflicts; human-reviewed reconciliation required"
    exit 1
  fi
}
prepare 1639 3514fb0b32263773d1abea9aa1dfaaa771c7037e
prepare 1641 a6cd9ffea7ced8397d9943857f5ace587b4cfc02
prepare 1274 af96fa43661b3ee56307c47d129b453f007e8390
git diff --check HEAD
tree="$(git rev-parse HEAD^{tree})"
printf 'Integrated source tree: %s\n' "$tree"
printf 'Integrated source tree: `%s`\n' "$tree" >> "$GITHUB_STEP_SUMMARY"
