"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { ArrowUpRight, Close, Menu } from "@/components/icons";
import { navigation } from "@/data/site";
import { useNavigationMenu } from "../../../packages/design-system/src/use-navigation-menu";
import { type InterfaceLocale, interfaceLabel } from "../../../src/core/interface-locale";

export function SiteHeader({ locale }: Readonly<{ locale: InterfaceLocale }>) {
  const pathname = usePathname();
  const currentPage = pathname.replace(/\/$/, "");
  const { open, setOpen, menuButton } = useNavigationMenu(pathname, 1181);
  const [scrolled, setScrolled] = useState(false);
  const darkHeroAtTop = pathname === "/" || /^\/insights\/[^/]+\/?$/.test(pathname);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", open);
    return () => document.documentElement.classList.remove("menu-open");
  }, [open]);

  return (
    <header className={`site-header${darkHeroAtTop ? " has-dark-hero" : ""}${scrolled ? " is-scrolled" : ""}`}>
      <div className="site-header__inner shell">
        <Brand />
        <nav className="site-header__nav" aria-label={interfaceLabel(locale, "Primary navigation")}>
          {navigation.map((item) => {
            const active = currentPage === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link aria-current={currentPage === item.href ? "page" : undefined} className={active ? "is-active" : ""} href={item.href as Route} key={item.href}>
                {interfaceLabel(locale, item.label)}
              </Link>
            );
          })}
        </nav>
        <Link className="header-cta" href="/contact">
          {interfaceLabel(locale, "Start a conversation")}
          <ArrowUpRight />
        </Link>
        <button
          ref={menuButton}
          className="menu-toggle"
          type="button"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={interfaceLabel(locale, open ? "Close navigation" : "Open navigation")}
          onClick={() => {
            setOpen((value) => !value);
          }}
        >
          {open ? <Close /> : <Menu />}
        </button>
      </div>

      {open ? (
        <div
          id="mobile-menu"
          className="mobile-menu"
        >
          <div className="mobile-menu__inner shell">
            <nav aria-label="Mobile navigation">
              {navigation.map((item, index) => (
                <Link aria-current={currentPage === item.href ? "page" : undefined} href={item.href as Route} key={item.href} onClick={() => setOpen(false)}>
                  <span>0{index + 1}</span>
                  {interfaceLabel(locale, item.label)}
                </Link>
              ))}
            </nav>
            <Link className="mobile-menu__cta" href="/contact" onClick={() => setOpen(false)}>
              <span>{interfaceLabel(locale, "Bring us the decision")}</span>
              <ArrowUpRight />
            </Link>
            <div className="mobile-menu__meta">
              <span>Vadodara · India</span>
              <a href="mailto:bd@novapharmhealthcare.com">bd@novapharmhealthcare.com</a>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
