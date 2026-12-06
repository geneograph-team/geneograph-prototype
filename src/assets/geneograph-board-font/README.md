# Geneograph board MSDF fonts

The board’s MSDF atlases are derived from [Inter 4.1](https://github.com/rsms/inter/releases/tag/v4.1) and distributed under the included SIL Open Font License. The derived atlas families use the Geneograph Board name.

Generate from the Medium, SemiBold, Bold, and ExtraBold static TTF files with msdf-bmfont-xml 2.8.0, its MSDF default, a 34 px font size, smart sizing, and JSON output. The character input contains U+0020–U+007E, U+00A0–U+017F, U+0400–U+045F, and the added characters shown below.

    Ґґ—–·…×’‘“”№ €₽

The checked-in manifests use PixiJS BitmapFontData fields and one texture page per weight. The build emits a lazy classic script that embeds the PNGs as data URLs. This avoids requests outside the local build and supports opening the application from a local file.

The date atlas uses ASCII letters and digits, Russian Cyrillic, and date punctuation. Generate its source with FontTools 4.61.1 using InterVariable.ttf at wght=450 and opsz=14. The other weights use the shared naming character set above.
