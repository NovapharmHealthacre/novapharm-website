const navToggle = document.querySelector("[data-nav-toggle]");
const siteNav = document.querySelector("[data-site-nav]");
// Static pages keep the correct screen-reader labels when users toggle the
// mobile menu after choosing the Arabic/Hebrew RTL layout preview.
const navigationLocale = document.documentElement.lang;
const localizedMenuLabels = {
  ar: { open: "فتح القائمة", close: "إغلاق القائمة", menu: "القائمة", closed: "إغلاق", nav: "التنقل الرئيسي" },
  he: { open: "פתיחת תפריט", close: "סגירת תפריט", menu: "תפריט", closed: "סגירה", nav: "ניווט ראשי" },
};
const menuLabels = localizedMenuLabels[navigationLocale] || {
  open: "Open navigation", close: "Close navigation", menu: "Menu", closed: "Close", nav: "Primary navigation",
};

if (navToggle && siteNav) {
  // Some retained commerce pages ship prebuilt navigation markup.
  const skip = document.querySelector('.skip-link[href="#main"]');
  if (skip) skip.tabIndex = 0;
  const main = document.querySelector("main#main");
  if (main && !main.hasAttribute("tabindex")) main.tabIndex = -1;
  // A parent section is not the current page. Announce only exact destinations
  // to VoiceOver and other screen readers (including legacy generated headers).
  const normaliseNavigationPath = (path) => {
    const canonical = path.endsWith("/index.html") ? path.slice(0, -"index.html".length) : path;
    return canonical.endsWith("/") ? canonical : canonical + "/";
  };
  const currentPath = normaliseNavigationPath(window.location.pathname);
  siteNav.querySelectorAll("a[href^='/']").forEach((link) => {
    const linkPath = normaliseNavigationPath(new URL(link.getAttribute("href"), window.location.href).pathname);
    if (linkPath === currentPath) link.setAttribute("aria-current", "page");
    else if (link.getAttribute("aria-current") === "page") link.removeAttribute("aria-current");
  });

  const setNavigation = (isOpen) => {
    siteNav.classList.toggle("open", isOpen);
    navToggle.setAttribute("aria-expanded", String(isOpen));
    navToggle.setAttribute("aria-label", isOpen ? menuLabels.close : menuLabels.open);
    const label = navToggle.querySelector(".sr-only");
    if (label) label.textContent = isOpen ? menuLabels.close : menuLabels.open;
    const visibleLabel = navToggle.querySelector("[data-menu-label]");
    if (visibleLabel) visibleLabel.textContent = isOpen ? menuLabels.closed : menuLabels.menu;
  };

  navToggle.setAttribute("aria-label", menuLabels.open);
  siteNav.setAttribute("aria-label", menuLabels.nav);
  navToggle.addEventListener("click", () => setNavigation(!siteNav.classList.contains("open")));
  document.addEventListener("focusin", (event) => {
    if (siteNav.classList.contains("open") && !siteNav.contains(event.target) && !navToggle.contains(event.target)) {
      setNavigation(false);
    }
  });
  siteNav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setNavigation(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && siteNav.classList.contains("open")) {
      setNavigation(false);
      navToggle.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (!siteNav.contains(event.target) && !navToggle.contains(event.target)) setNavigation(false);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 1180) setNavigation(false);
  });
}


/* Desktop category navigation: ordinary anchor links remain the no-JS fallback. */
const megaHeader = document.querySelector("[data-site-header]");
if (megaHeader) {
  // Upgrade existing static public shells without altering link behaviour.
  const retailTrigger=megaHeader.querySelector('[data-mega-trigger="products"]');
  const retailPanel=megaHeader.querySelector('[data-mega-panel="products"]');
  if (retailTrigger && retailTrigger.textContent.trim()==="Products") retailTrigger.textContent="NovaBeauty";
  if (retailPanel && !retailPanel.textContent.includes("Explore NovaBeauty")) {
    const template=document.createElement("template");
    template.innerHTML="<nav class=\"container npd-mega-inner\" aria-label=\"NovaBeauty and Healthcare category navigation\"><div class=\"npd-mega-column\"><p>Explore NovaBeauty</p><a href=\"/products/\" class=\"npd-mega-feature\">NovaBeauty and Healthcare</a><a href=\"/products/#nps-all-products\">Shop all products</a><a href=\"/products/nutraxin/collagen/\">Beauty</a><a href=\"/products/health-and-wellbeing/\">Health &amp; wellbeing</a><a href=\"/corporate-gifts/\">Gifts &amp; collections</a></div><div class=\"npd-mega-column\"><p>Discover our brands</p><a href=\"/products/nutraxin/\" class=\"npd-mega-feature\">Nutraxin</a><a href=\"/products/health-and-wellbeing/?brand=vitabiotics\">Vitabiotics</a><a href=\"/products/health-and-wellbeing/?brand=centrum\">Centrum</a><a href=\"/products/#nb-brands\">View all brands</a></div><div class=\"npd-mega-column\"><p>Professional &amp; customer care</p><a href=\"/products/esco/\" class=\"npd-mega-feature\">ESCO Anand</a><a href=\"/products/strategic-portfolio/\">Strategic portfolio</a><a href=\"/products/nutraxin/account/\">My account</a><a href=\"/products/track/\">Track your order</a><a href=\"/contact/\">Customer care</a><a href=\"/account-application/\">Business account</a></div></nav>";
    retailPanel.replaceChildren(template.content.cloneNode(true));
  }
  const triggers = [...megaHeader.querySelectorAll("[data-mega-trigger]")];
  const panels = [...megaHeader.querySelectorAll("[data-mega-panel]")];
  const desktop = window.matchMedia("(min-width: 1181px)");
  let activeTrigger = null;
  const closeMega = () => {
    megaHeader.dataset.megaOpen = "";
    triggers.forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
    panels.forEach((panel) => {
      panel.classList.remove("is-open");
      panel.setAttribute("aria-hidden", "true");
    });
    activeTrigger = null;
  };
  const openMega = (trigger) => {
    if (!desktop.matches) return closeMega();
    const section = trigger.dataset.megaTrigger;
    const selectedPanel = panels.find((panel) => panel.dataset.megaPanel === section);
    if (!selectedPanel) return closeMega();
    closeMega();
    activeTrigger = trigger;
    megaHeader.dataset.megaOpen = section;
    trigger.setAttribute("aria-expanded", "true");
    selectedPanel.classList.add("is-open");
    selectedPanel.setAttribute("aria-hidden", "false");
  };
  triggers.forEach((trigger) => {
    trigger.addEventListener("pointerenter", () => openMega(trigger));
    trigger.addEventListener("focus", () => openMega(trigger));
    // Category labels are real overview links: hover/focus previews choices,
    // while click, Enter, modified clicks and touch retain native navigation.
    // ArrowDown is the explicit keyboard path into the mega-menu.
    trigger.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" || !desktop.matches) return;
      event.preventDefault();
      openMega(trigger);
      const panel = panels.find((candidate) => candidate.dataset.megaPanel === trigger.dataset.megaTrigger);
      panel?.querySelector("a")?.focus();
    });
  });
  // Tabbing to an unrelated header control must not leave an overlay expanded.
  // Moving into the active panel (or another category trigger) remains allowed.
  megaHeader.addEventListener("focusin", (event) => {
    const target = event.target;
    if (!activeTrigger || activeTrigger.contains(target)) return;
    const inOpenPanel = panels.some((panel) => panel.classList.contains("is-open") && panel.contains(target));
    if (!inOpenPanel && !target.closest("[data-mega-trigger]")) closeMega();
  });
  // Mouse hover must not collapse a menu while its trigger or a menu link
  // retains keyboard focus. Otherwise the focused link becomes display:none
  // and disappears from the accessibility and keyboard navigation tree.
  const focusWithinActiveMega = () => {
    if (!activeTrigger) return false;
    const focused = document.activeElement;
    return activeTrigger === focused || panels.some((panel) =>
      panel.classList.contains("is-open") && panel.contains(focused));
  };
  megaHeader.addEventListener("pointerleave", () => {
    if (!focusWithinActiveMega()) closeMega();
  });
  megaHeader.addEventListener("click", (event) => {
    if (event.target.closest(".npd-mega a")) closeMega();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!megaHeader.contains(event.target)) closeMega();
  });
  document.addEventListener("focusin", (event) => {
    if (!megaHeader.contains(event.target)) closeMega();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !megaHeader.dataset.megaOpen) return;
    const previouslyActive = activeTrigger;
    closeMega();
    if (event.target.closest(".npd-mega")) {
      previouslyActive?.focus({ preventScroll: true });
      closeMega();
    }
    event.preventDefault();
  });
  window.addEventListener("resize", closeMega);
}

const siteHeader = document.querySelector("[data-site-header]");
if (siteHeader) {
  const updateHeader = () => siteHeader.setAttribute("data-scrolled", String(window.scrollY > 12));
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });
}

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const reducedData = window.matchMedia("(prefers-reduced-data: reduce)");
const saveData = navigator.connection?.saveData === true || reducedData.matches;
if (saveData) document.documentElement.dataset.saveData = "true";

// Use the existing observer only for editorial headings. Avoid dashboards,
// input fields, nested reveal surfaces and content initially in the viewport.
const storyHeadings = document.querySelectorAll(
  "main > section:not(:first-of-type) h2, main > .section h2, .researchchapter10 .chapterimage10"
);
for (const heading of storyHeadings) {
  if (!heading.closest("[data-reveal], article:not(.researchchapter10), form, dialog, details, [role=tabpanel], .terminal, [data-visual-reveal]") &&
      heading.getBoundingClientRect().top >= window.innerHeight) {
    heading.setAttribute("data-reveal", "story");
  }
}
const revealNodes = [...document.querySelectorAll("[data-reveal]")];
let revealObserver;
// An optional animation must never hide page content if observer setup fails.
const revealAll = () => {
  delete document.documentElement.dataset.motion;
  revealObserver?.disconnect();
  revealNodes.forEach((node) => node.classList.add("is-visible"));
};
if (revealNodes.length && !motionPreference.matches && !saveData && typeof IntersectionObserver !== "undefined" && typeof window.IntersectionObserver === "function") {
  try {
    revealObserver = new window.IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -5%", threshold: 0 });
    revealNodes.forEach((node) => revealObserver.observe(node));
    document.documentElement.dataset.motion = "ready";
  } catch {
    revealAll();
  }
} else {
  revealAll();
}
// Mid-session Reduce Motion changes remain immediately usable, even on
// older browsers exposing the deprecated MediaQueryList.addListener method.
const updateMotionPreference = () => {
  if (motionPreference.matches) revealAll();
};
if (typeof motionPreference.addEventListener === "function") {
  motionPreference.addEventListener?.("change", updateMotionPreference);
} else {
  motionPreference.addListener?.(updateMotionPreference);
}

reducedData.addEventListener?.("change", (event) => {
  if (event.matches) {
    document.documentElement.dataset.saveData = "true";
    revealAll();
  }
});


// Keep navigation native. Only the two public stories opt into document
// transitions, and a JS-free or unsupported browser still follows the link.
if (document.querySelector("body[data-original-shared-chrome]")) {
  const allowMotion = () => !motionPreference.matches && !reducedData.matches && !saveData;
  const skipIfNeeded = (event) => {
    if (!allowMotion()) event.viewTransition?.skipTransition();
  };
  window.addEventListener("pageswap", skipIfNeeded);
  window.addEventListener("pagereveal", skipIfNeeded);

  // Arrow keys scroll the focused comparison, leaving its cells and any
  // nested controls to their native keyboard behaviours.
  for (const region of document.querySelectorAll(".tablewrap12[data-research-table-scroll]")) {
    region.addEventListener("keydown", event => {
      if (event.target !== region || event.defaultPrevented || event.altKey || event.ctrlKey ||
          event.metaKey || event.shiftKey || region.scrollWidth <= region.clientWidth) return;
      const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      region.scrollBy({ left: direction * 48, behavior: "instant" });
    });
  }

  const rail = document.querySelector("#research .researchchapters10");
  if (rail && typeof rail.scrollBy === "function" && window.CSS?.supports("scroll-snap-type: inline mandatory")) {
    const chapters = [...rail.querySelectorAll(".researchchapter10")];
    const controls = document.createElement("div");
    controls.className = "chapter-controls";
    const counter = document.createElement("output");
    counter.setAttribute("aria-live", "polite");
    counter.setAttribute("aria-atomic", "true");
    controls.append(counter);
    const control = label => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-controls", "research-chapters");
      controls.append(button);
      return button;
    };
    const previous = control("Previous research chapter");
    const next = control("Next research chapter");
    // Compare visual centres so native scrolling, RTL and window resizing
    // use the same coordinates. Never move focus when the user swipes.
    const centre = node => {
      const rect = node.getBoundingClientRect();
      return (rect.left + rect.right) / 2;
    };
    const nearest = () => {
      const mid = centre(rail);
      const distances = chapters.map(node => Math.abs(centre(node) - mid));
      return distances.indexOf(Math.min(...distances));
    };
    let current = -1;
    const announce = () => {
      const index = nearest();
      if (index === current) return;
      current = index;
      counter.textContent = "Chapter " + (index + 1) + " of " + chapters.length;
      previous.setAttribute("aria-disabled", String(index === 0));
      next.setAttribute("aria-disabled", String(index === chapters.length - 1));
    };
    const move = (index, instant = false) => {
      if (!chapters[index]) return;
      rail.scrollBy({
        left: centre(chapters[index]) - centre(rail),
        behavior: !instant && allowMotion() ? "smooth" : "instant",
      });
    };
    previous.addEventListener("click", () => move(nearest() - 1));
    next.addEventListener("click", () => move(nearest() + 1));
    rail.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target !== rail) return;
      const sign = getComputedStyle(rail).direction === "rtl" ? -1 : 1;
      const destination = { ArrowRight: current + sign, ArrowLeft: current - sign, Home: 0, End: chapters.length - 1 };
      if (!Object.hasOwn(destination, event.key)) return;
      event.preventDefault();
      move(destination[event.key]);
    });
    rail.addEventListener("focusin", event => {
      const index = chapters.indexOf(event.target.closest(".researchchapter10"));
      if (index >= 0 && index !== current) move(index, true);
    });
    let pending = false;
    const refresh = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; announce(); });
    };
    if (chapters.length > 1) {
      rail.id = "research-chapters";
      rail.setAttribute("role", "region");
      rail.setAttribute("aria-label", "Research chapters");
      rail.tabIndex = 0;
      rail.dataset.rail = "";
      rail.after(controls);
      rail.addEventListener("scroll", refresh, { passive: true });
      window.addEventListener("resize", refresh, { passive: true });
      announce();
    }
  }
}

const networkStory = document.querySelector("[data-network-story]");
if (networkStory) {
  const steps = [...networkStory.querySelectorAll("[data-network-step]")];
  const visual = networkStory.querySelector("[data-network-visual]");
  const caption = networkStory.querySelector("[data-network-caption]");
  const activateStep = (step) => {
    const index = Number(step.dataset.networkStep || 0);
    steps.forEach((candidate) => {
      if (candidate === step) candidate.setAttribute("aria-current", "step");
      else candidate.removeAttribute("aria-current");
    });
    if (visual) visual.dataset.activeStep = String(index);
    if (caption) caption.textContent = step.querySelector("h3")?.textContent || "Qualified sourcing route";
  };
  if ("IntersectionObserver" in window) {
    const stepObserver = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) activateStep(visible.target);
    }, { rootMargin: "-35% 0px -45%", threshold: [0.1, 0.35, 0.65] });
    steps.forEach((step) => stepObserver.observe(step));
  }
}

// Product photography uses the same local files and descriptions as the
// collection below. Navigation never changes eligibility, prices or the Bag.
for (const store of document.querySelectorAll("main[data-novabeauty-signature]")) {
  const nav = store.querySelector("#nb-shop-links");
  const browse = store.querySelector(".nb-browse");
  const compact = window.matchMedia("(max-width: 700px)");
  const filters = store.querySelector(".nb-filter-options");
  if (nav && browse) {
    const setBrowse = open => {
      browse.setAttribute("aria-expanded", String(open));
      nav.hidden = compact.matches && !open;
    };
    const sync = () => {
      browse.hidden = !compact.matches;
      setBrowse(false);
    };
    sync();
    compact.addEventListener?.("change", sync);
    browse.addEventListener("click", () => {
      setBrowse(nav.hidden);
      if (!nav.hidden) nav.querySelector("a")?.focus({preventScroll: true});
    });
    store.addEventListener("keydown", event => {
      if (event.key === "Escape" && compact.matches && !nav.hidden) {
        setBrowse(false);
        browse.focus();
      }
    });
    nav.addEventListener("click", event => {
      if (event.target.closest("a")) setBrowse(false);
    });
  }
  if (filters && compact.matches) filters.open = false;
  for (const link of store.querySelectorAll('a[href="#nps-discovery"]:not([data-nps-shop-all])')) {
    link.addEventListener("click", () => {
      const input = store.querySelector("#nps-query");
      if (input?.getClientRects().length) input.focus({preventScroll:true});
    });
  }
  const stage = store.querySelector(".nb-showcase");
  if (!stage) continue;
  const hero = stage.closest(".nps-hero");
  const photo = stage.querySelector(".nps-hero-art img");
  const caption = stage.querySelector(".nb-current");
  const sources = [...store.querySelectorAll("[data-nb-photos] img")];
  const names = ["Floradix IntestCare", "Wellman Original", "Centrum Advance"];
  const items = sources.map((source, i) => {
    const src = source.getAttribute("src");
    const id = src?.match(/^\/assets\/media\/products\/connective\/(\d{13})\/front-800\.webp$/)?.[1];
    return id && { src, alt: source.alt, name: names[i], href: "/products/health-and-wellbeing/" + id + "/" };
  });
  if (!photo || !caption || items.length !== names.length || items.some(item => !item)) continue;
  let selected = 0;
  let requested = 0;
  const show = async step => {
    const index = selected = (selected + step + items.length) % items.length;
    const ticket = ++requested;
    const item = items[index];
    const next = new Image();
    next.src = item.src;
    try { await next.decode(); } catch { return; }
    if (ticket !== requested) return;
    photo.src = item.src;
    photo.alt = item.alt;
    caption.href = item.href;
    caption.textContent = item.name;
    hero.dataset.nbTone = String(index);
    if (photo.animate && !document.documentElement.hasAttribute("data-save-data") &&
        matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      const direction = getComputedStyle(stage).direction === "rtl" ? -step : step;
      photo.getAnimations().forEach(animation => animation.cancel());
      photo.animate([{opacity: .35, translate: direction * 22 + "px 0"}, {opacity: 1, translate: "0 0"}],
        {duration: 430, easing: "cubic-bezier(.22,1,.36,1)"});
    }
  };
  for (const control of stage.querySelectorAll("[data-nb-step]")) {
    control.hidden = false;
    control.addEventListener("click", () => show(Number(control.dataset.nbStep)));
  }
  stage.addEventListener("keydown", event => {
    if (!["ArrowLeft","ArrowRight"].includes(event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    show((event.key === "ArrowRight" ? 1 : -1) * (getComputedStyle(stage).direction === "rtl" ? -1 : 1));
  });
  let start;
  photo.addEventListener("touchstart", e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive: true});
  photo.addEventListener("touchend", e => {
    if (!start || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.6)) show((dx < 0 ? 1 : -1) * (getComputedStyle(stage).direction === "rtl" ? -1 : 1));
  }, {passive: true});
  photo.addEventListener("touchcancel", () => { start = null; }, {passive: true});
}

// Improve a normal link to the approved, full-size image. Modified clicks,
// downloads and older browsers keep the original navigation path.
for (const photoLink of document.querySelectorAll(
  "main[data-novabeauty-product-detail] :is(.npr-detail-hero .npr-image-link, .npd-product-visual .nbp-zoom)"
)) {
  if (typeof window.HTMLDialogElement?.prototype.showModal !== "function") continue;
  const href = photoLink.getAttribute("href");
  if (!href) continue;
  const source = new URL(href, document.baseURI);
  if (source.origin !== window.location.origin || !source.pathname.startsWith("/assets/media/products/")) continue;
  photoLink.setAttribute("aria-haspopup", "dialog");
  const openPhotograph = event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey || photoLink.hasAttribute("download")) return;
    // Keep the native image link available if enhancement is unsupported or fails.
    if (document.querySelector(".np-pack-dialog[open]")) {
      event.preventDefault();
      return;
    }
    const dialog = document.createElement("dialog");
    dialog.className = "np-pack-dialog";
    const toolbar = document.createElement("div");
    toolbar.className = "np-pack-toolbar";
    const title = document.createElement("span");
    title.className = "np-pack-title";
    title.id = "np-pack-title";
    title.textContent = photoLink.closest("main").querySelector("h1")?.textContent?.trim() || "Product photograph";
    dialog.setAttribute("aria-labelledby", title.id);
    const original = document.createElement("a");
    original.className = "np-pack-original";
    original.setAttribute("href", href);
    original.textContent = "Original image";
    const close = document.createElement("button");
    close.className = "np-pack-close";
    close.type = "button";
    close.autofocus = true;
    close.textContent = "×";
    close.setAttribute("aria-label", "Close product photograph");
    const image = document.createElement("img");
    image.alt = photoLink.querySelector("img")?.alt || title.textContent;
    image.src = source.href;
    toolbar.append(title, original, close);
    dialog.append(toolbar, image);
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      photoLink.focus({ preventScroll: true });
    }, { once: true });
    document.body.append(dialog);
    try {
      dialog.showModal();
      event.preventDefault();
      close.focus({ preventScroll: true });
    } catch {
      dialog.remove();
    }
  };
  photoLink.addEventListener("click", event => {
    // Assistive-technology activation may dispatch a click with no pointer.
    if (event.button !== 0 && event.detail !== 0) return;
    openPhotograph(event);
  });
  photoLink.addEventListener("keydown", event => {
    // Handle unmodified Enter directly but cancel native navigation only
    // after showModal succeeds, even if the browser uses no primary-button click.
    if (event.key === "Enter" && !event.isComposing && !event.repeat) openPhotograph(event);
  });
}

document.querySelectorAll("[data-year]").forEach((node) => {
  node.textContent = String(new Date().getFullYear());
});

const articleCards = [...document.querySelectorAll("[data-article-card]")];
const filterStatus = document.querySelector("[data-filter-status]");
document.querySelectorAll("[data-article-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    const category = button.dataset.articleFilter;
    let visible = 0;
    document.querySelectorAll("[data-article-filter]").forEach((candidate) => {
      candidate.setAttribute("aria-pressed", String(candidate === button));
    });
    articleCards.forEach((card) => {
      const matches = category === "All" || card.dataset.category === category;
      card.hidden = !matches;
      if (matches) visible += 1;
    });
    if (filterStatus) {
      filterStatus.textContent = category === "All"
        ? `Showing all ${visible} articles.`
        : `Showing ${visible} ${category} article${visible === 1 ? "" : "s"}.`;
    }
  });
});

function clearErrors(form) {
  form.querySelectorAll("[aria-invalid=true]").forEach((field) => field.removeAttribute("aria-invalid"));
  const summary = form.querySelector("[data-error-summary]");
  if (summary) {
    summary.hidden = true;
    summary.querySelector("ul")?.replaceChildren();
  }
}

function validateForm(form) {
  clearErrors(form);
  const invalidFields = [...form.elements].filter((field) => field.willValidate && !field.checkValidity());
  if (!invalidFields.length) return true;
  const summary = form.querySelector("[data-error-summary]");
  invalidFields.forEach((field) => {
    field.setAttribute("aria-invalid", "true");
    const label = field.id ? form.querySelector(`label[for="${CSS.escape(field.id)}"]`) : null;
    if (summary && field.id) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = `#${field.id}`;
      link.textContent = `${label?.childNodes[0]?.textContent?.trim() || field.name}: ${field.validationMessage}`;
      item.append(link);
      summary.querySelector("ul")?.append(item);
    }
  });
  if (summary) {
    summary.hidden = false;
    summary.focus();
  } else {
    invalidFields[0].focus();
  }
  return false;
}

const PUBLIC_CONTACT_EMAIL = "vishal@novapharmhealthcare.com";

function serviceIsUnavailable(error) {
  return error?.status === 0 || error?.status === 404 || error?.status === 503 || error?.code === "csrf_unavailable" || error?.code === "network_unavailable";
}

function addEmailFallback(status, payload) {
  if (!status) return;
  const subject = `NovaPharm website enquiry: ${payload.enquiryType || "General enquiry"}`;
  const bodyLines = [
    `Name: ${payload.name || ""}`,
    `Company: ${payload.company || ""}`,
    `Role: ${payload.role || ""}`,
    `Business email: ${payload.email || ""}`,
    `Telephone: ${payload.telephone || ""}`,
    `Country: ${payload.country || ""}`,
    `Enquiry type: ${payload.enquiryType || ""}`,
    "",
    "Message:",
    payload.message || ""
  ];
  const link = document.createElement("a");
  link.className = "btn btn-primary";
  link.href = `mailto:${PUBLIC_CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join("\n"))}`;
  link.textContent = "Open email draft";

  const strong = document.createElement("strong");
  strong.textContent = "Your enquiry is ready to send.";
  const text = document.createElement("span");
  text.textContent = " The secure web service is being activated. Use the email draft below to send the same information directly to NovaPharm.";
  status.replaceChildren(strong, text, document.createElement("br"), link);
  status.className = "alert form-status static-service-notice";
  link.focus();
}

const contactForm = document.querySelector("[data-contact-form]");
if (contactForm) {
  const status = contactForm.querySelector("[data-form-status]");
  const submit = contactForm.querySelector("[data-submit-button]");
  const requestedEnquiry = new URLSearchParams(window.location.search).get("enquiry");
  const enquirySelect = contactForm.elements.enquiryType;
  if (requestedEnquiry && enquirySelect) {
    const option = [...enquirySelect.options].find((candidate) => candidate.value.toLowerCase() === requestedEnquiry.toLowerCase());
    if (option) enquirySelect.value = option.value;
  }
  const quoteMessage = new URLSearchParams(window.location.search).get("quote");
  const messageField = contactForm.elements.message;
  if (quoteMessage?.startsWith("ESCO Anand UK quotation request") && quoteMessage.length <= 850 &&
      messageField instanceof HTMLTextAreaElement && !messageField.value) {
    messageField.value = quoteMessage;
  }

  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateForm(contactForm) || submit?.disabled) return;
    if (submit) submit.disabled = true;
    if (status) {
      status.textContent = "Submitting enquiry...";
      status.className = "alert form-status";
    }

    const payload = Object.fromEntries(new FormData(contactForm).entries());
    try {
      const csrfToken = await window.NovaPharmApi.csrf();
      const result = await window.NovaPharmApi.request("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken
        },
        body: JSON.stringify(payload)
      });
      contactForm.reset();
      clearErrors(contactForm);
      if (status) {
        const reference = result.lead?.leadNumber ? ` ${result.lead.leadNumber}` : "";
        status.textContent = `Thank you. Your enquiry${reference} has been securely recorded. The NovaPharm team will review it and respond through the contact details provided.`;
        status.className = "alert form-status alert-success";
      }
    } catch (error) {
      if (serviceIsUnavailable(error)) {
        addEmailFallback(status, payload);
      } else if (status) {
        status.textContent = window.NovaPharmApi.friendlyError(error, "contact");
        status.className = "alert form-status alert-danger";
      }
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}

// Nutraxin consumer storefront loads only on its public collection and detail routes.
// The static bag cannot authorise payments: the server verifies all commercial data.
if (window.location.pathname.startsWith("/products/nutraxin/") &&
    !window.location.pathname.startsWith("/products/nutraxin/order-request/")) {
  void import("/assets/js/nutraxin-retail-store.js").catch(() => {
    // Static catalogue remains available if shopping enhancement cannot load.
  });
}


/* Keep the approved public wordmark visible in full-page WebKit captures
   and on quick navigation to the footer. It is a small, shared brand asset. */
for (const image of document.querySelectorAll(".npd-footer .npd-footer-identity .brand-logo img")) {
  image.loading = "eager";
}

/* Apple-style mobile web footer disclosure. The source links remain visible
   without JS; only enhance the ordinary public corporate footer groups. */
for (const directory of document.querySelectorAll(
  "footer.site-footer .npd-footer-top, footer.site-footer .footer-grid"
)) {
  if (directory.dataset.npAppleFooter === "enhanced") continue;
  const columns = [...directory.children].filter((child) =>
    child.tagName === "DIV" &&
    !child.classList.contains("npd-footer-identity") &&
    !child.classList.contains("footer-intro")
  );
  if (!columns.length) continue;
  const compact = window.matchMedia("(max-width: 833px)");
  const disclosures = [];
  for (const column of columns) {
    const heading = column.querySelector(":scope > h2, :scope > h3");
    if (!heading) continue;
    const details = document.createElement("details");
    details.className = "np-apple-footer-disclosure";
    const summary = document.createElement("summary");
    summary.append(heading);
    const links = document.createElement("div");
    links.className = "np-apple-footer-disclosure-links";
    while (column.firstChild) links.append(column.firstChild);
    details.append(summary, links);
    column.append(details);
    disclosures.push({ details, summary });
  }
  if (disclosures.length) {
    const syncDisclosureMode = () => {
      for (const { details, summary } of disclosures) {
        // On desktop the directory is always visible, not interactive.
        // On mobile use native details/summary so VoiceOver and keyboard work.
        details.open = !compact.matches;
        summary.tabIndex = compact.matches ? 0 : -1;
      }
    };
    syncDisclosureMode();
    compact.addEventListener("change", syncDisclosureMode);
    directory.dataset.npAppleFooter = "enhanced";
  }
}
