"""Cuts the outlines the live hero stipples out of the font the site serves.

    python3 scripts/hero-glyphs.py        (needs a current fontTools and brotli: pip install fonttools brotli)

Reads src/assets/fonts/imbue-light-opsz30-latin.woff2 (Imbue Light 300 at optical size 30, the one cut the
site sets its headings in) and writes the glyphs of "Ximing Luo" to src/scripts/hero/glyphs.ts: advances,
the kerning between the letters of the name, and each contour as TrueType quadratic points. Run it again
only if the font or the name changes; the output is committed, so the build does not need Python.
"""

from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "src/assets/fonts/imbue-light-opsz30-latin.woff2"
OUT = ROOT / "src/scripts/hero/glyphs.ts"
NAME = "Ximing Luo"
# Coordinates are kept on a grid of this many font units (1/1000 em), which halves the digits.
GRID = 2


def kerning(font, cmap):
    """Pair adjustments between consecutive letters of the name, from the GPOS default master."""
    pairs = {}
    wanted = {(a, b) for a, b in zip(NAME, NAME[1:]) if " " not in (a, b)}
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for table in lookup.SubTable:
            if table.LookupType == 9:
                table = table.ExtSubTable
            if table.LookupType != 2:
                continue
            covered = table.Coverage.glyphs
            for a, b in wanted:
                first, second = cmap[ord(a)], cmap[ord(b)]
                if first not in covered:
                    continue
                if table.Format == 1:
                    records = table.PairSet[covered.index(first)].PairValueRecord
                    value = next((r.Value1 for r in records if r.SecondGlyph == second), None)
                else:
                    row = table.ClassDef1.classDefs.get(first, 0)
                    column = table.ClassDef2.classDefs.get(second, 0)
                    value = table.Class1Record[row].Class2Record[column].Value1
                advance = getattr(value, "XAdvance", 0) if value else 0
                if advance:
                    pairs[a + b] = advance
    return pairs


def main():
    font = TTFont(FONT)
    cmap = font.getBestCmap()
    kerns = kerning(font, cmap)
    glyf, hmtx = font["glyf"], font["hmtx"]

    lines = []
    for letter in sorted(set(NAME)):
        name = cmap[ord(letter)]
        glyph = glyf[name]
        numbers = [hmtx[name][0]]
        if glyph.numberOfContours > 0:
            coordinates, ends, flags = glyph.getCoordinates(glyf)
            start = 0
            previous = (0, 0)
            for end in ends:
                numbers.append(end - start + 1)
                for (x, y), on in zip(coordinates[start : end + 1], flags[start : end + 1]):
                    x, y = round(x / GRID), round(y / GRID)
                    numbers += [((x - previous[0]) << 1) | (on & 1), y - previous[1]]
                    previous = (x, y)
                start = end + 1
        lines.append(f'  {letter!r}: [{",".join(map(str, numbers))}],'.replace("'", '"'))

    os2 = font["OS/2"]
    OUT.write_text(
        "/* Written by scripts/hero-glyphs.py from src/assets/fonts/imbue-light-opsz30-latin.woff2: Imbue Light\n"
        "   300 at optical size 30, the cut the site sets its name in. Do not edit by hand. */\n\n"
        f"export const UNITS_PER_EM = {font['head'].unitsPerEm}\n"
        f"export const CAP_HEIGHT = {os2.sCapHeight}\n"
        f"/** Font units per step of the outline coordinates below. */\n"
        f"export const GRID = {GRID}\n\n"
        "/** Per letter: the advance in font units, then each contour as its point count followed by that many\n"
        "    (dx << 1 | onCurve, dy) pairs, each a step from the previous point on the GRID. */\n"
        "// prettier-ignore\n"
        "export const GLYPHS: Readonly<Record<string, readonly number[]>> = {\n"
        + "\n".join(lines)
        + "\n}\n\n"
        "/** Kerning between neighbouring letters of the name, in font units. */\n"
        "export const KERNING: Readonly<Record<string, number>> = "
        + "{ "
        + ", ".join(f"{pair}: {value}" for pair, value in sorted(kerns.items()))
        + " }\n"
    )
    points = sum(len(glyf[cmap[ord(c)]].getCoordinates(glyf)[0]) for c in set(NAME) if c != " ")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(lines)} glyphs, {points} points, kerning {kerns}")


main()
