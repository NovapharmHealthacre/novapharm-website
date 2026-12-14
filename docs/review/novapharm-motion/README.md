# NovaPharm · Type, space and motion

[Website and mobile apps](https://github.com/NovapharmHealthacre/novapharm-website/pull/1676) · [Innovation Technology](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/pull/9) · [Web checks](https://github.com/NovapharmHealthacre/novapharm-website/pull/1676/checks)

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

The website recordings and screenshots come from the [browser run for `cfb7dc5`](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135994016/job/151149799254). The Innovation Technology previews come from its [separate browser run](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/actions/runs/49105364155). This gallery lives on a separate review branch. The NovaPharm website and native apps are still review builds. Innovation Technology is live.

- [Chromium](chromium-reflow.json) and [WebKit](webkit-reflow.json) each passed 196 responsive checks on 28 representative public paths. Widths ranged from 320 to 1920 pixels. Tests used an empty synthetic offer list.
- [NIT layout results](innovation-layout.json) cover 12 routes across five widths in both engines. Menu focus and directional tabs passed in each browser.
- [Corporate web app](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135993975/job/151149811109) passed 248 route and viewport checks across 62 routes. The native [iPhone Simulator](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135994118/job/151150449120) passed 11 Swift tests and five UI tests. The [Android build and unit tests](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135993941/job/151149858592) passed. Android device behaviour still needs verification.
- [The sitemap and commerce audit](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49135994133/job/151149792868) recorded 477 checks on 159 staged routes with zero blocking geometry findings. The [earlier live audit](routes.csv) reached 453 public HTML addresses on 12 December through the sitemap and page links. A successful response alone cannot establish that every interaction works.

| Browser observations | Previous review | Current review |
|:--|--:|--:|
| [Small touch targets](touch-targets.csv) | 516 | 430 |
| Links within text | 428 | 430 |
| Other small controls and links | 88 | 0 |
| [Image resolution advisories](image-resolution.csv) | 301 | 82 |

Every remaining small target was classified as an inline link. The audit found two more of these occurrences than in the previous review. Review the surrounding space and the use of each link. Image advisories cover 48 image paths on 33 pages. Check those photos at the indicated viewport and pixel density before replacing any artwork.

Observations can repeat across viewports and pages. These files contain only public content. The private mobile previews, signed-in records and live transactions are excluded.
