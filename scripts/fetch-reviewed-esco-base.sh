#!/usr/bin/env bash
set -euo pipefail
test "$GITHUB_REPOSITORY" = NovapharmHealthacre/novapharm-website
test "$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/48571000131" --jq '.conclusion')" = success
test "$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/48571000131" --jq '.head_sha')" = 5dea8831b23d3e575c632f170cad6bace258f3df
digest=1e37e09eaf1668ff4abfe190c57060b350da866ad16db32731f1c1e3eba5dd31
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/16417527641" --jq '.digest' | grep -Fxq "sha256:$digest"
candidate="$1"
test -d "$candidate"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/16417527641/zip" > "$candidate/base.zip"
printf '%s  %s\n' "$digest" "$candidate/base.zip" | sha256sum --check --status
python3 - "$candidate/base.zip" "$candidate/artifact.tar" <<'PY'
import sys, zipfile, shutil, tarfile
from pathlib import PurePosixPath
with zipfile.ZipFile(sys.argv[1]) as archive:
    assert archive.namelist() == ["artifact.tar"], "Unexpected Pages artifact structure"
    with archive.open("artifact.tar") as source, open(sys.argv[2], "xb") as target:
        shutil.copyfileobj(source, target)
with tarfile.open(sys.argv[2]) as archive:
    for member in archive:
        path = PurePosixPath(member.name)
        assert not path.is_absolute() and ".." not in path.parts
        assert member.isdir() or member.isfile(), "Unsafe archive entry"
PY
mkdir "$candidate/site"
tar -xf "$candidate/artifact.tar" --no-same-owner --no-same-permissions -C "$candidate/site"
