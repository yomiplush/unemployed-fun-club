#!/usr/bin/env python3
"""Rebuild the small Noto Sans CJK JP Bold subset used for PNG images.

The subset contains every character currently present in the six site
dictionaries plus printable ASCII. Keeping it in the repository makes banner and
OG rendering independent of system fonts, which matters on build services.

Requires: python3 -m pip install fonttools
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCALES = ("ja", "en", "ko", "zh-Hans", "es", "pt-BR")
DEFAULT_SOURCE = Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc")
DEFAULT_OUTPUT = ROOT / "assets" / "fonts" / "NotoSansCJKjp-Bold-subset.otf"


def strings(value: object) -> list[str]:
    found: list[str] = []
    stack = [value]
    while stack:
        item = stack.pop()
        if isinstance(item, str):
            found.append(item)
        elif isinstance(item, dict):
            stack.extend(item.values())
        elif isinstance(item, list):
            stack.extend(item)
    return found


def characters() -> set[str]:
    chars = {chr(code) for code in range(0x20, 0x7F)}
    for locale in LOCALES:
        path = ROOT / "src" / "i18n" / f"{locale}.json"
        dictionary = json.loads(path.read_text(encoding="utf-8"))
        for text in strings(dictionary):
            chars.update(ch for ch in text if ch.isprintable())
    return chars


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--font-number", type=int, default=0, help="Face index in the TTC")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    try:
        import fontTools  # noqa: F401
    except ImportError:
        print("fontTools is required: python3 -m pip install fonttools", file=sys.stderr)
        return 1

    if not args.source.exists():
        print(
            f"Source font not found: {args.source}\n"
            "Install fonts-noto-cjk, or pass --source /path/to/NotoSansCJK-Bold.ttc",
            file=sys.stderr,
        )
        return 1

    chars = characters()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp_dir:
        text_file = Path(temp_dir) / "characters.txt"
        text_file.write_text("".join(sorted(chars)), encoding="utf-8")
        command = [
            sys.executable,
            "-m",
            "fontTools.subset",
            str(args.source),
            f"--font-number={args.font_number}",
            f"--text-file={text_file}",
            f"--output-file={args.output}",
            "--layout-features=*",
            "--no-hinting",
        ]
        completed = subprocess.run(command, check=False)
        if completed.returncode != 0:
            return completed.returncode

    size = args.output.stat().st_size
    print(f"wrote {args.output.relative_to(ROOT)} ({len(chars)} characters, {size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
