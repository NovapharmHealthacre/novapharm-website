# NovaPharm design review

[Website and apps · #1676](https://github.com/NovapharmHealthacre/novapharm-website/pull/1676)  ·  [Innovation Technology · #9](https://github.com/NovapharmHealthacre/novapharm-innovation-technology/pull/9)  ·  [Public route audit](routes.csv)

**Watch the navigation**  ·  [Mobile recording](navigation-390.webm)  ·  [Desktop recording](navigation-1440.webm)

The [GitHub browser run](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49102136838) recorded these two short WebM clips on 13 December 2026 against the assembled release preview for commit `1278b5e`. Both show the homepage and navigation in Chromium. The clips switch to reduced motion before loading Technology. GitHub may offer a raw download for WebM playback.

The static screenshots below are from the 12 December review before the final stylesheet ordering and link fixes. This separate branch keeps the captures out of the production bundle.

![Desktop preview of the NovaPharm Healthcare homepage with a sunrise over Earth](1440-home.jpg)

### Mobile navigation and privacy

The first visit keeps the privacy choices in the page flow. After a choice, the main actions sit above the horizon. The menu opens over the page and Escape returns keyboard focus to the menu button.

First visit | Home | Open menu
:--:|:--:|:--:
![Privacy choices](390-first.jpg) | ![Mobile home](390-home.jpg) | ![Expanded navigation](390-menu.jpg)

### Healthcare and distribution

![Paired panels for healthcare and distribution, each with a single destination](1440-healthcare.jpg)

### Intelligence

![The Technology page with its dark world map and secondary navigation](1440-technology.jpg)

Healthcare | Technology | Customer account
:--:|:--:|:--:
![Healthcare panel](390-healthcare.jpg) | ![Mobile Technology](390-technology.jpg) | ![Empty customer sign-in screen](entry-390.jpg)

### Innovation Technology

![NIT homepage with the red and silver helix](nit-1440.jpg)

[Open the NIT mobile view](nit-390.jpg)

### Motion and accessibility

The opening image settles once. The menu reveals links in sequence. Story sections enter as they scroll into view. Turning on Reduce Motion switches to static content and instant scrolling. The reference points were [Apple’s homepage](https://www.apple.com/), [iPhone](https://www.apple.com/iphone/) and [motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion). All visuals and interactions use the NovaPharm sites’ own designs and assets.

### What was checked

- The [route audit](routes.csv) records the 453 public HTML addresses found in the sitemap and through links on the main domain on 12 December. Each returned HTTP 200. HTTP success does not establish every interaction works.
- The [layout results](layout.csv) cover 28 representative paths, seven viewport widths and two engines. No geometry issue was recorded. One WebKit product page attempted a retail offers request blocked by the offline test. The 13 December GitHub rerun used an empty synthetic offer list. All 392 checks passed. See [Chromium results](chromium-reflow.json) and [WebKit results](webkit-reflow.json).
- The NIT checks covered its 12 sitemap pages at five widths in both engines. The mobile Chromium accessibility scan found no violations under the selected rules.
- No private records, signed-in screens or live transactions are included. See the pull requests for app builds, coverage limits and the current checks.

### Additional checks for release review

The [GitHub sitemap and browser checks](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49102136584/job/151042493640) passed 477 checks across 159 staged routes. This set covers the sitemap and commerce pages in the test build. The 453-address audit above covers the live public site and follows other links as well.

The automated audit also recorded the following items for visual review. The counts include repeated components across routes. They are advisories and do not establish unique defects.

- [Small touch targets](touch-targets.csv) include 428 inline link occurrences and 262 other controls. Review the product breadcrumbs and Discover links first. Check spacing and wrapping around inline links before altering line height. The audit found no obscured keyboard focus.
- [Image resolution](image-resolution.csv) includes 301 observations across 154 image URLs. Check the source image against the displayed size on high-density screens before replacing any approved photography.

The [iPhone simulator](https://github.com/NovapharmHealthacre/novapharm-website/actions/runs/49102136743/job/151042832177) passed 11 Swift tests and five UI tests. Android build and unit checks passed. Android runtime and physical device behaviour remain unverified.
