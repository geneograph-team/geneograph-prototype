# Geneograph board MSDF fonts

The board’s MSDF atlases are derived from [Inter 4.1](https://github.com/rsms/inter/releases/tag/v4.1) and distributed under the included SIL Open Font License. The derived atlas families use the Geneograph Board name.

Generate from the Medium, SemiBold, Bold, and ExtraBold static TTF files with msdf-bmfont-xml 2.8.0, its MSDF default, a 34 px font size, distance range 8 (`--distance-range 8`), smart sizing, and JSON output. The character input contains U+0020–U+007E, U+00A0–U+017F, U+0400–U+045F, and the added characters shown below.

    Ґґ—–·…×’‘“”№ €₽

Convert the BMFont JSON to PixiJS BitmapFontData, using the new glyph rectangles and offsets, the existing font family names and character coverage, and distanceField.range set to 8. Keep one texture page per weight. Use --distance-range 4 to reproduce the baseline. The build emits a lazy classic script that embeds the PNGs as data URLs. This avoids requests outside the local build and supports opening the application from a local file.

The date atlas uses ASCII letters and digits, Russian Cyrillic, and date punctuation. Generate its source with FontTools 4.61.1 using InterVariable.ttf at wght=450 and opsz=14. The other weights use the shared naming character set above.

Text in scripts outside these atlases, such as Greek, renders through the canvas text fallback in the system font. This is an accepted prototype limitation (#726); add the script to the character input and regenerate all weights to match the board font.
