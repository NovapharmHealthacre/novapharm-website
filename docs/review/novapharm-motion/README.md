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

![Innovation Technology desktop with its original helix](innovation-1440.jpg)

### Review the interactions

- On mobile, open the menu and use Escape to return focus. Use a mouse or keyboard to open a desktop category.
- In Research, swipe between the three chapters or use the arrows. With the chapter area focused, Home and End move to the first and last. Expand a topic to read the supporting evidence.
- On Innovation Technology, scroll past the helix and change capabilities with the arrow keys. Change direction to see the corresponding panel entry.
- Enable Reduce Motion to read and navigate without the movement. The home and Intelligence page transition also depends on browser support for cross-document view transitions.

### Evidence and remaining review

The screenshots and recordings on this page are from the [13 December public presentation run](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49105218823) and [NIT browser run](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/actions/runs/49105364155). The subsequent patch to the main implementation changes only two Android source files. The gallery is isolated from the shipping branches.

- [Chromium](chromium-reflow.json) and [WebKit](webkit-reflow.json) each passed 196 responsive checks on 28 representative public paths. Widths ranged from 320 to 1920 pixels. Tests used an empty synthetic offer list.
- [NIT layout results](innovation-layout.json) cover 12 routes across five widths in both engines. Menu focus and directional tabs passed in each browser.
- [The sitemap and commerce audit](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49105218822/job/151052165368) recorded 477 checks on 159 staged routes and zero blocking findings. The separate [live route audit](routes.csv) recorded the 453 public HTML addresses reached on 12 December through the sitemap and page links. HTTP success alone cannot establish that all interactions work.
- [Small targets](touch-targets.csv) fell from 690 to 516 observations. These include 428 inline links and 88 other occurrences, including 44 repeated Discover links. Review spacing around these items and the context of inline text. No obscured focus was found.
- [Image resolution](image-resolution.csv) has 301 advisories across 154 URLs. Check the actual displayed dimensions before replacing approved photography.

Advisories can repeat across viewports and pages. These files contain only public content. The private mobile previews, signed-in records and any live transactions are excluded.
