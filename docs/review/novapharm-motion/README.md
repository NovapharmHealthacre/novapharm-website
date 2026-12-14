# NovaPharm · Type, space and motion

[Website and mobile apps](https://github.com/NovapharmHealthacre/novapharm-website/pull/1676) · [Innovation Technology](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/pull/9) · [Web checks](https://github.com/NovapharmHealthacre/novapharm-website/pull/1676/checks)

**Main website and apps merged in [#1676](https://github.com/NovapharmHealthacre/novapharm-website/pull/1676).** [Build and release checks](#build-and-release-checks) · [Live Innovation Technology site](https://nit.novapharmhealthcare.com/)

**[Watch mobile](navigation-390.webm) · [Watch desktop](navigation-1440.webm)**

These short recordings show the working preview in Chromium. Follow the headline and horizon as they arrive, then the menu, chapter change and research disclosure. The browser switches to reduced motion before entering Technology. If GitHub offers a download, open the WebM file in a browser.

![Desktop home in WebKit, with the global navigation and horizon](home-1440.png)

### From desktop to mobile

Home | Intelligence | Innovation Technology
:--:|:--:|:--:
![Mobile home](home-390.png) | ![Mobile Intelligence](technology-390.png) | ![Mobile NIT](innovation-390.jpg)

The main headline uses the following type scale at standard text size. Sizes are set relative to the reader's font preference. Titles use the platform UI face with optical sizing where available. Browser screenshots come from Linux runners. Font rendering varies by operating system. The light outline in the navigation shows keyboard focus.

| Public story | Desktop | Tablet | Mobile |
|---|---:|---:|---:|
| Headline size / line height | 56 / 60 | 48 / 52 | 32 / 36 |
| Supporting line | 28 / 32 | 24 / 28 | 19 / 23 |
| Section spacing | 96 | 72 | 56 |
| Paired panel heading | 40 / 44 | 32 / 36 | 32 / 36 |

The references were [Apple’s homepage](https://www.apple.com/), [iPhone](https://www.apple.com/iphone/) and the [motion guidelines](https://developer.apple.com/design/human-interface-guidelines/motion). The implementation retains NovaPharm’s artwork, crimson actions and 52px main navigation.

### NovaPharm Intelligence

![Technology desktop with world map and actions](technology-1440.png)

### Innovation Technology

[Open the live site](https://nit.novapharmhealthcare.com/) · [Published build](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/actions/runs/49136865298) · [Post-merge browser checks](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/actions/runs/49136675189)

![Innovation Technology desktop with its original helix](innovation-1440.jpg)

### Product photography

![Mobile product photo viewer with a close button and a link to the source image](pack-view.png)

Open the product photograph with a tap or the Enter key. Escape or the close button returns focus to the photo. The viewer uses the original image and respects Reduce Motion. The catalogue link still works when scripting is off. Browsers can choose the appropriate Nutraxin image using the measured widths of the approved AVIF and WebP files.

### Review the interactions

- On mobile, open the menu and use Escape to return focus. Use a mouse or keyboard to open a desktop category.
- In Research, swipe between the three chapters or use the arrows. With the chapter area focused, Home and End move to the first and last. Expand a topic to read the supporting evidence.
- In the Intelligence evidence and research plan tables, focus the comparison and use the left and right arrows when the columns extend past the edge of the screen.
- On Innovation Technology, scroll past the helix and change capabilities with the arrow keys. Change direction to see the corresponding panel entry.
- Enable Reduce Motion to read and navigate without the movement. The home and Intelligence page transition also depends on browser support for cross-document view transitions.

### Evidence and remaining review

The website recordings and screenshots come from the [merged build for `74509dd`](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49200785116). The Innovation Technology previews come from its [separate browser run](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/actions/runs/49105364155). This gallery lives on a separate review branch. The main NovaPharm website and native apps have not been deployed from this merge. Innovation Technology is live.

- [Chromium](chromium-reflow.json) and [WebKit](webkit-reflow.json) each passed 196 responsive checks on 28 representative public paths. Widths ranged from 320 to 1920 pixels. Tests used an empty synthetic offer list.
- [NIT layout results](innovation-layout.json) cover 12 routes across five widths in both engines. Menu focus and directional tabs passed in each browser.
- [Corporate web app](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135993975/job/151149811109) passed 248 route and viewport checks across 62 routes. The native [iPhone Simulator](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135994118/job/151150449120) passed 11 Swift tests and five UI tests. The [Android build and unit tests](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49200785206) passed. Android device behaviour still needs verification.
- [The sitemap and commerce audit](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49200785144) recorded 477 checks on 159 staged routes with zero blocking geometry findings. The [earlier live audit](routes.csv) reached 453 public HTML addresses on 12 December through the sitemap and page links. A successful response alone cannot establish that every interaction works.

| Browser observations | Previous review | Current review |
|:--|--:|--:|
| [Small touch targets](touch-targets.csv) | 516 | 430 |
| Links within text | 428 | 430 |
| Other small controls and links | 88 | 0 |
| [Image resolution advisories](image-resolution.csv) | 301 | 82 |

Every remaining small target was classified as an inline link. The audit found two more of these occurrences than in the previous review. Review the surrounding space and the use of each link. Image advisories cover 48 image paths on 33 pages. Check those photos at the indicated viewport and pixel density before replacing any artwork.

Observations can repeat across viewports and pages. These files contain only public content. The private mobile previews, signed-in records and live transactions are excluded.

### Build and release checks

[Merge `74509dd`](https://github.com/NovapharmHealthacre/novapharm-website/commit/74509ddcc9206961c3e0fe86c0aab7284d0fb55e) has the same Git file tree as the reviewed branch. On 14 December 2026, [the publisher](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49200785100) confirmed the production hold and skipped build and deployment. The [homepage](https://novapharmhealthcare.com/) and [Technology](https://novapharmhealthcare.com/technology/) still served [the earlier release](https://github.com/NovapharmHealthacre/novapharm-website/commit/5dea8831b23d3e575c632f170cad6bace258f3df) at verification.

- All five workflows required for the [owner review](https://github.com/NovapharmHealthacre/novapharm-website/blob/74509ddcc9206961c3e0fe86c0aab7284d0fb55e/scripts/lib/original-v10-v13-sole-owner-contract.mjs) passed. Of the 27 workflows triggered by the merge, 26 passed. The live Intelligence check failed as detailed below.
- The [post-merge browser archive](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49200785116/artifacts/16713320052) contains `production-receipt.json`. Its SHA-256 digest field was recomputed and verified. All 34 supporting asset hashes match the pre-merge review. The two HTML hashes changed. Both routes passed the staged browser tests.
- The [release procedure](https://github.com/NovapharmHealthacre/novapharm-website/blob/74509ddcc9206961c3e0fe86c0aab7284d0fb55e/docs/original-v10-v13-guarded-publication.md) requires release authorization tied to the merged build. The [media dossier](https://github.com/NovapharmHealthacre/novapharm-website/blob/74509ddcc9206961c3e0fe86c0aab7284d0fb55e/docs/original-v10-v13-sole-owner-rights.json) passed structural and hash checks for all 26 entries. This technical check cannot establish usage rights or replace personal review.
- The [Oncology check](https://github.com/NovapharmHealthacre/novapharm-website/blob/74509ddcc9206961c3e0fe86c0aab7284d0fb55e/scripts/verify-original-design-oncology-unchanged.mjs) requires the page and its linked assets to remain unchanged. A comparison of the 19 live assets to the merged source found the two differences below. This comparison does not replace the publisher’s full staged check. A coordinated release covering shared assets is needed before publication.
- The [live Intelligence check](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49200785114) still expects `novapharm-intelligence-approved.svg`. The live legacy hero references `novapharm-intelligence-logo.svg`, whose bytes match the approved primary logo in the repository. [Draft #1564](https://github.com/NovapharmHealthacre/novapharm-website/pull/1564) addresses this filename and adds a byte comparison. Check the remaining live assertions against the released revision once it is published.

| Asset | Live SHA-256 prefix | Merged SHA-256 prefix |
|---|---|---|
| [/assets/css/novapharm.bundle.css](https://github.com/NovapharmHealthacre/novapharm-website/blob/74509ddcc9206961c3e0fe86c0aab7284d0fb55e/assets/css/novapharm.bundle.css) | `57a10fc93493c9ac` | `d11468eb02bfb9ea` |
| [/assets/js/novapharm.js](https://github.com/NovapharmHealthacre/novapharm-website/blob/74509ddcc9206961c3e0fe86c0aab7284d0fb55e/assets/js/novapharm.js) | `e3cfb3ff23c46f49` | `17c3210f476d1440` |

| Review identifier | Value |
|---|---|
| Merged commit | `74509ddcc9206961c3e0fe86c0aab7284d0fb55e` |
| Two-page receipt digest | `50b3164f4ef24d92a737dd228159a5ac4f32b94acfb958edc0420cd53f2bf234` |
| Media dossier SHA-256 | `d7c7c51a9664777874a8c25f36f9dd65adb83f361aee6fddc1ed6d433cabee82` |

These identifiers belong to this build only. Any further code change requires a new build, a fresh comparison and renewed review.
