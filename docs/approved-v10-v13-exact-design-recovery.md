# Exact V10/V13 design recovery

Owner-approved HTML preserved under src/content as non-public .html.txt review inputs. The originals contain inline prototype styles/scripts, embedded images, noindex and exploratory interactions; do not expose them wholesale or remove protected production controls.

## Evidence
- #1536 explicitly describes incremental implementation, not exact design parity.
- Successful guarded release 47367372527 at 60055203 verified the existing production contract, not the original V10/V13 references.
- V13 approved H1 is “Understand what comes next.”, distinct from the earlier canonical Intelligence design.

## Executable reference and heading comparison
- node scripts/verify-approved-v10-v13-parity.mjs — validate exact original source hashes and ordered headings.
- node scripts/verify-approved-v10-v13-parity.mjs _site — compare staged production headings against approved originals.
- node scripts/verify-approved-v10-v13-parity.mjs --live — cache-bypassed read-only public check.

Heading parity is necessary, not sufficient. Visual, media, responsive, keyboard, interaction, navigation, commerce, source-rights, CSP, SEO, privacy and protected Contact acceptance remain separate. No production publication or permission changes in this branch.

## Implementation remaining
Port approved images and official brand marks into reviewed local assets; externalize and scope CSS/JS; connect approved interactive components to existing public-safe data contracts; retain canonical navigation, source receipts, legacy workspaces, authenticated terminal isolation, live contact and commerce. Compare staged screenshots at desktop and mobile widths against original HTML; independently review actual source and visual diff, then publish via the existing guarded publisher. Preserve #1467 and #495 and do not claim production completion from a source merge.
