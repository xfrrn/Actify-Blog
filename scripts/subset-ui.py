"""Regenerate the optional Chinese UI subset. Production builds use the committed WOFF2."""
import sys
from collections import Counter
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


def glyphs():
    # A stable set from public UI strings. Never inspect posts, databases or .env.
    core = set("。，、：；！？”“「」『』【】（）《》〈〉…—·　￥～✦↗↑↓→←–")
    for path in (
        "components/lake/frame.tsx", "components/lake/cards.tsx", "components/lake/stories.tsx",
        "components/lake/reader-account.tsx", "components/admin/shell.tsx",
        "lib/i18n.ts", "lib/home-options.ts", "lib/site-config.ts",
        "lib/categories.ts", "app/(site)/page.tsx", "data/site.tsx", "app/admin/page.tsx",
    ):
        core.update((SRC / path).read_text(encoding="utf-8"))
    counts = Counter()
    for path in sorted(SRC.rglob("*.tsx")):
        if "world" not in path.parts:
            counts.update(path.read_text(encoding="utf-8"))
    core.update(c for c, n in counts.items() if n >= 8)
    # Include recurring vocabulary from lake scenes, activities and navigation.
    site = Counter()
    for ext in ("*.ts", "*.tsx"):
        for path in SRC.rglob(ext):
            site.update(path.read_text(encoding="utf-8"))
    core.update(c for c, n in site.items() if n >= 15)
    return sorted(ord(c) for c in core if "一" <= c <= "龥" or c in "。，、：；！？”“「」『』【】（）《》〈〉…—·　￥～✦↗↑↓→←–")


def build(source):
    font = TTFont(source, recalcTimestamp=False)
    assert font["name"].getDebugName(1) == "Noto Sans SC" and "fvar" in font
    options = subset.Options()
    options.hinting = False
    options.name_IDs = [0, 1, 2, 4, 5, 6, 13, 14, 16, 17]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=glyphs())
    subsetter.subset(font)
    font.flavor = "woff2"
    dest = SRC / "app" / "fonts" / "lake-sc.woff2"
    dest.parent.mkdir(exist_ok=True)
    font.save(dest)
    print(len(font.getBestCmap()), "characters,", dest.stat().st_size, "bytes")


if __name__ == "__main__":
    build(sys.argv[1])
