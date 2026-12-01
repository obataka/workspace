#!/usr/bin/env python3
"""
Extract artist and album names from magazine review screenshots using Claude API vision.
Reads images from ../input/ and writes results to ../output/playlist.csv
"""

import base64
import csv
import os
import sys
from pathlib import Path

import anthropic

SCRIPT_DIR = Path(__file__).parent
INPUT_DIR = SCRIPT_DIR.parent / "input"
OUTPUT_DIR = SCRIPT_DIR.parent / "output"
OUTPUT_CSV = OUTPUT_DIR / "playlist.csv"

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}

EXTRACT_PROMPT = """この画像は音楽雑誌のレビューページです。
ページに掲載されているアーティスト名とアルバム名のペアをすべて抽出してください。

以下の形式で1行に1組ずつ出力してください（ヘッダー行は不要）：
アーティスト名,アルバム名

注意事項：
- アーティスト名とアルバム名以外の情報（評点、レビュー文など）は含めないでください
- 複数のアルバムが掲載されている場合はすべて抽出してください
- 日本語・英語どちらの表記でも、誌面に記載されている表記をそのまま使ってください
- アーティスト名またはアルバム名が不明な場合はそのペアをスキップしてください
- 余分な説明文や空行は含めないでください"""


def encode_image(image_path: Path) -> tuple[str, str]:
    suffix = image_path.suffix.lower()
    media_type_map = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".webp": "image/webp",
    }
    media_type = media_type_map.get(suffix, "image/jpeg")
    with open(image_path, "rb") as f:
        data = base64.standard_b64encode(f.read()).decode("utf-8")
    return data, media_type


def extract_from_image(client: anthropic.Anthropic, image_path: Path) -> list[tuple[str, str]]:
    print(f"  処理中: {image_path.name}")
    data, media_type = encode_image(image_path)

    message = client.messages.create(
        model="claude-haiku-4-5",
        max_tokens=1024,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": media_type,
                            "data": data,
                        },
                    },
                    {
                        "type": "text",
                        "text": EXTRACT_PROMPT,
                    },
                ],
            }
        ],
    )

    text = message.content[0].text.strip()
    pairs = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        parts = line.split(",", 1)
        if len(parts) == 2:
            artist = parts[0].strip()
            album = parts[1].strip()
            if artist and album:
                pairs.append((artist, album))
        else:
            print(f"    スキップ（形式不正）: {line}", file=sys.stderr)
    return pairs


def main():
    if not INPUT_DIR.exists():
        print(f"エラー: inputフォルダが見つかりません: {INPUT_DIR}", file=sys.stderr)
        sys.exit(1)

    images = sorted(
        p for p in INPUT_DIR.iterdir() if p.suffix.lower() in IMAGE_EXTENSIONS
    )
    if not images:
        print(f"エラー: {INPUT_DIR} に画像ファイルが見つかりません", file=sys.stderr)
        sys.exit(1)

    print(f"画像ファイル {len(images)} 件を処理します...")

    client = anthropic.Anthropic()

    all_pairs: list[tuple[str, str]] = []
    for image_path in images:
        pairs = extract_from_image(client, image_path)
        print(f"    → {len(pairs)} 件抽出")
        all_pairs.extend(pairs)

    OUTPUT_DIR.mkdir(exist_ok=True)
    with open(OUTPUT_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["artist", "album"])
        writer.writerows(all_pairs)

    print(f"\n完了: {len(all_pairs)} 件を {OUTPUT_CSV} に保存しました")


if __name__ == "__main__":
    main()
