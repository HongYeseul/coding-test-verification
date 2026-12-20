#!/bin/bash
# manifest.json의 버전으로 배포용 zip을 만들고 GitHub 공개 릴리스로 올립니다.
#
#   bash extension/release.sh            # zip만 만들고 멈춤
#   bash extension/release.sh --publish  # 태그와 릴리스까지 생성
#   bash extension/release.sh --store    # Chrome 웹 스토어 업로드용 zip 생성
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# 어느 폴더에서 실행해도 같게 동작하도록 저장소 안에서 움직입니다.
REPO_DIR="$(cd "$SOURCE_DIR/.." && pwd)"
cd "$REPO_DIR"
VERSION="$(python3 -c "import json;print(json.load(open('$SOURCE_DIR/manifest.json'))['version'])")"
TAG="extension-v$VERSION"
MODE="${1:-}"
if [ "$MODE" = "--publish" ] && [ -n "$(git status --porcelain -- extension)" ]; then
  echo "· 확장 변경을 커밋한 뒤 릴리스해주세요."
  exit 1
fi
WORK="$(mktemp -d)"
ZIP="$REPO_DIR/dojang-extension-v$VERSION.zip"
if [ "$MODE" = "--store" ]; then
  ZIP="$REPO_DIR/dojang-extension-v$VERSION-chrome-web-store.zip"
fi
trap 'rm -rf "$WORK"' EXIT

python3 - "$SOURCE_DIR" "$WORK/dojang-extension" "$MODE" <<'PY'
import json
import shutil
import sys
from pathlib import Path

source = Path(sys.argv[1]).resolve()
package = Path(sys.argv[2])
store = sys.argv[3] == "--store"
manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8"))
if "key" not in manifest and not store:
    raise SystemExit("manifest.json에 key가 없습니다. 확장 아이디가 달라져 로그인이 막힙니다.")
for host in manifest["host_permissions"]:
    if "localhost" in host or "127.0.0.1" in host:
        raise SystemExit(f"로컬 주소가 남아 있습니다: {host}")
if store:
    # 스토어가 발급한 ID의 로그인 복귀 주소는 Supabase에 별도로 등록합니다.
    manifest.pop("key", None)

# manifest 리소스와 팝업·백그라운드가 불러오는 파일만 패키지에 넣습니다.
files = {
    manifest["background"]["service_worker"],
    manifest["action"]["default_popup"],
    *manifest["icons"].values(),
    "auth.js", "baekjoon-pending.js", "config.js", "errors.js", "github.js",
    "inject.js", "popup.css", "popup.js", "proofs.js", "seal.js",
    "setup.html", "setup.css", "solution-files.js", "statement.js", "storage.js", "updates.js",
}
for entry in manifest["content_scripts"]:
    files.update(entry.get("js", []))
    files.update(entry.get("css", []))
for name in sorted(files):
    path = source / name
    if path.is_symlink() or source not in path.resolve().parents:
        raise SystemExit(f"패키지 경로를 확인해주세요: {name}")
    target = package / name
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, target)
(package / "manifest.json").write_text(
    json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)
PY
grep -q "localhost" "$WORK/dojang-extension/config.js" &&
  { echo "config.js가 아직 로컬을 가리킵니다." >&2; exit 1; } || true

rm -f "$ZIP"
if [ "$MODE" = "--store" ]; then
  (cd "$WORK/dojang-extension" && zip -qr "$ZIP" .)
  echo "· Chrome 웹 스토어 업로드용 ZIP을 만들었습니다: $ZIP"
  exit 0
fi

(cd "$WORK" && zip -qr "$ZIP" dojang-extension)
echo "· 만들었습니다: $ZIP ($(unzip -l "$ZIP" | tail -1 | awk '{print $2}')개 파일)"

if [ "$MODE" != "--publish" ]; then
  echo "· 올리려면 --publish 를 붙여 다시 실행하세요."
  exit 0
fi

if gh release view "$TAG" >/dev/null 2>&1; then
  echo "· $TAG 릴리스가 이미 있습니다. manifest.json의 버전을 올려주세요." >&2
  exit 1
fi

git tag -a "$TAG" -m "확장 프로그램 $VERSION"
git push origin "$TAG"
gh release create "$TAG" "$ZIP" --title "도장 확장 프로그램 $VERSION" --notes-file "$SOURCE_DIR/RELEASE_NOTES.md"
echo "· 올렸습니다: $TAG"
