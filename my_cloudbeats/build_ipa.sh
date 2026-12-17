#!/bin/bash
set -e

# IPAビルド用スクリプト (SideStore / AltStore 投入用)
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
BUILD_DIR="${PROJECT_DIR}/build"
SCHEME="MyCloudBeats"
APP_NAME="MyCloudBeats"

echo "==> 1. XcodeGen でプロジェクトを最新化..."
xcodegen generate

echo "==> 2. ビルド用出力ディレクトリを初期化..."
rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}"

echo "==> 3. 実機向け（iphoneos）リリースビルド中..."
xcodebuild build \
  -project "${PROJECT_DIR}/${APP_NAME}.xcodeproj" \
  -scheme "${SCHEME}" \
  -sdk iphoneos \
  -configuration Release \
  -derivedDataPath "${BUILD_DIR}/DerivedData" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO

APP_PATH=$(find "${BUILD_DIR}/DerivedData/Build/Products/Release-iphoneos" -name "*.app" | head -n 1)

if [ -z "${APP_PATH}" ]; then
  echo "Error: .app bundle が見つかりませんでした。"
  exit 1
fi

echo "==> 4. IPA パッケージを作成中 (SideStore / AltStore 用)..."
PAYLOAD_DIR="${BUILD_DIR}/Payload"
mkdir -p "${PAYLOAD_DIR}"
cp -R "${APP_PATH}" "${PAYLOAD_DIR}/"

cd "${BUILD_DIR}"
zip -qr "${APP_NAME}.ipa" Payload
rm -rf "${PAYLOAD_DIR}"

echo "==> ビルド完了: ${BUILD_DIR}/${APP_NAME}.ipa"

ICLOUD_DOWNLOADS="${HOME}/Library/Mobile Documents/com~apple~CloudDocs/Downloads"
if [ -d "${ICLOUD_DOWNLOADS}" ]; then
  rm -f "${ICLOUD_DOWNLOADS}/${APP_NAME}.ipa"
  cp "${BUILD_DIR}/${APP_NAME}.ipa" "${ICLOUD_DOWNLOADS}/${APP_NAME}.ipa"
  touch "${ICLOUD_DOWNLOADS}/${APP_NAME}.ipa"
  echo "==> iCloud Drive へ自動コピー完了: ${ICLOUD_DOWNLOADS}/${APP_NAME}.ipa"
fi

echo "この .ipa ファイルを SideStore や AltStore に共有・転送してインストールできます。"
