# NovaPharm · Products and public navigation

[Review #1677](https://github.com/NovapharmHealthacre/novapharm-website/pull/1677) · [Source `24d3ff5`](https://github.com/NovapharmHealthacre/novapharm-website/commit/24d3ff5c7a4edd75ebab1091d2bef6343c0f8a13) · [Browser build](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49251294269) · [Public website tests](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49251294346)

## Products

![Desktop shopping page, showing the collection and the selected original pack photograph](store-1440.png)

| Mobile in Chromium | Mobile in WebKit |
|:--:|:--:|
| ![Mobile Products in Chromium](store-390.png) | ![Mobile Products in WebKit](store-webkit-390.png) |

Use **Browse** to open the mobile shopping menu. Use **Explore the collection** to browse without calling up the keyboard. **Find a product** focuses search. The photo controls support taps, arrow keys and horizontal swipes. Product names link to the original detail pages. The gallery uses the existing supplier photos without automatic rotation. Reduced motion turns off entry and photo transitions.

## Home and Technology

[Mobile recording](store-release-390.webm) · [Desktop recording](store-release-1440.webm)

![Homepage at desktop width](store-home.png)

The homepage presents Healthcare, Distribution and Intelligence. Its scientist photograph retains the photographer credit and the research introduction now links directly to the research chapters. The independent domain remains unchanged.

![Technology at desktop width](store-technology.png)

## Release evidence

The preview is separate from live hosting. The staged homepage and Technology checks include 196 reflow checks per browser. The rendered Oncology HTML matched the previous release after normalising only the build marker. The stylesheet and script matched their published SHA-256 hashes. Contact retains its original navigation assets.

| Review record | Identifier |
|---|---|
| Git commit | `24d3ff5c7a4edd75ebab1091d2bef6343c0f8a13` |
| Canonical release receipt digest | `e2e4b5f1383df9526c54e5b4fc12ee7e857cb71ab10ca38dc21566e7d8fae1f8` |
| Media dossier SHA-256 | `d7c7c51a9664777874a8c25f36f9dd65adb83f361aee6fddc1ed6d433cabee82` |

[Media dossier](https://github.com/NovapharmHealthacre/novapharm-website/blob/24d3ff5c7a4edd75ebab1091d2bef6343c0f8a13/docs/original-v10-v13-sole-owner-rights.json) · [Publication procedure](https://github.com/NovapharmHealthacre/novapharm-website/blob/24d3ff5c7a4edd75ebab1091d2bef6343c0f8a13/docs/original-v10-v13-guarded-publication.md)

[Download the exact acceptance archive](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49251294269/artifacts/16734836091) for the rendered evidence and production receipt.

## Other checks

[The full public browser test before merge](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49248551206) reported zero layout failures across 477 checks on 159 routes. The Products page passed at 320, 390 and 1440 pixels. Its 390px automated accessibility scan reported zero violations.

The image audit flagged the displayed size of the 800px Floradix pack and two ESCO catalogue thumbnails at 390px and 1440px. The pack uses the original square image with its white margins and proportional fit. The two catalogue thumbnails are 367px and 306px wide. These flags identify potential softness on high-density screens. The Oncology page retains one small link, “Read our current scope”, under its existing release protection.

The technical checks cover layout, interaction and file identity. Personal rights review and the publisher’s live checks remain separate.
