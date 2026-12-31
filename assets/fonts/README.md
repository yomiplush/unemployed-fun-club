# Bundled banner font

`NotoSansCJKjp-Bold-subset.otf` is a subset of **Noto Sans CJK JP Bold**
(Version 2.004), built from the `fonts-noto-cjk` package
(`20230817+repack1-3`).

- Copyright: © 2014-2021 Adobe (http://www.adobe.com/).
- License: SIL Open Font License 1.1. The full text is in
  [`LICENSE-NotoSansCJK.txt`](./LICENSE-NotoSansCJK.txt).
- Used only at build time. `src/lib/font-measure.ts` loads it with `fontkit`
  and converts text into SVG glyph outlines for the banner and Open Graph PNG
  images. The subset itself is not uploaded to the published site.
- Characters: every character in the six dictionaries under `src/i18n/`, plus
  printable ASCII. This is intentionally broader than the current image text
  so the font is ready for copy changes and for the font-coverage tests.

Cloudflare Pages' build image does not provide the same font metrics as a
typical Linux desktop. A previous build measured text with a fallback font and
then rendered the generated SVG with a different CJK font, which clipped some
Japanese banner text. Shipping one subset and drawing glyph outlines from it
keeps measurement and rendering identical on every build host.

## Regenerate

After changing a dictionary, or when adding characters to generated images:

```sh
python3 -m pip install fonttools
python3 scripts/update-banner-font.py
```

The script reads all six dictionaries and rewrites the `.otf` file. Source and
output paths can be overridden with `--source` and `--output`. The tests in
`tests/unit/banner.test.ts` fail when a string used by the generated images
contains a character that is missing from the subset.
