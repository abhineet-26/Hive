#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

SKIP_CPP=0
SKIP_WEB=0

for arg in "$@"; do
  case "$arg" in
    --skip-cpp)
      SKIP_CPP=1
      ;;
    --skip-web)
      SKIP_WEB=1
      ;;
    -h|--help)
      echo "Usage: $0 [--skip-cpp] [--skip-web]"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: $0 [--skip-cpp] [--skip-web]" >&2
      exit 2
      ;;
  esac
done

echo "==> [1/3] Verifying GLB asset pipeline"
python3 -B blender/scripts/generate_glb_assets.py --verify --json

if [ "$SKIP_CPP" -eq 0 ]; then
  echo "==> [2/3] Configuring, building, and testing C++ (Release)"
  BUILD_DIR="build_cmake"
  CMAKE_ARGS=(-S . -B "$BUILD_DIR" -G Ninja -DCMAKE_BUILD_TYPE=Release)
  if [ -d "$REPO_ROOT/build/_deps/googletest-src" ]; then
    CMAKE_ARGS+=(-DFETCHCONTENT_SOURCE_DIR_GOOGLETEST="$REPO_ROOT/build/_deps/googletest-src")
  fi
  cmake "${CMAKE_ARGS[@]}"
  cmake --build "$BUILD_DIR" --parallel
  ctest --test-dir "$BUILD_DIR" --output-on-failure
else
  echo "==> [2/3] Skipping C++ build and tests (--skip-cpp)"
fi

if [ "$SKIP_WEB" -eq 0 ]; then
  echo "==> [3/3] Running web lint, Node tests, build, and model asset parity check"
  npm run lint
  npm test
  npm run build
  diff -rq public/assets/models dist/assets/models
  echo "Model assets in dist/assets/models match public/assets/models"
else
  echo "==> [3/3] Skipping web checks (--skip-web)"
fi

echo "==> verify_all.sh completed successfully"
