import { inject, track } from '@vercel/analytics';
import { SITE } from "./site.js";
import { trackAmazonClicks } from "./clicks.js";

// Vercel Web Analytics. This only reports anything once Web Analytics is
// enabled on the bills-workshop-finds project in the Vercel dashboard;
// until then the beacon script 404s and every pageview and event is lost.
inject();
trackAmazonClicks(document, track);

function hydrateLinks() {
  document.querySelectorAll("[data-etsy-link]").forEach(link => link.href = SITE.etsyShop);
  document.querySelectorAll("[data-tools-link]").forEach(link => link.href = SITE.digitalTools);
}

function setupNavigation() {
  const button = document.querySelector("[data-menu-button]");
  const menu = document.querySelector("[data-menu]");
  if (!button || !menu) return;
  const setOpen = open => {
    menu.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => setOpen(!menu.classList.contains("open")));
  // "Guides" and "Categories" jump within the homepage, so a tapped link must
  // close the menu or it stays open over the section it scrolled to.
  menu.addEventListener("click", event => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.classList.contains("open")) {
      setOpen(false);
      button.focus();
    }
  });
  document.addEventListener("click", event => {
    if (menu.classList.contains("open") && !menu.contains(event.target) && !button.contains(event.target)) {
      setOpen(false);
    }
  });
}

function setYear() {
  document.querySelectorAll("[data-year]").forEach(el => el.textContent = new Date().getFullYear());
}

// Marks the table-of-contents link for the section being read. The current
// section is the last one whose heading has scrolled above the sticky
// header. In the one-column layout the contents are a sticky strip under
// the header (styles.css), so the line sits below the strip, and the strip
// scrolls sideways to keep the marked link in view.
function setupTocHighlight() {
  const toc = document.querySelector(".toc");
  const links = [...document.querySelectorAll('.toc a[href^="#"]')]
    .map(link => ({ link, target: document.getElementById(decodeURIComponent(link.hash.slice(1))) }))
    .filter(entry => entry.target);
  if (!toc || links.length === 0) return;

  const strip = window.matchMedia("(max-width: 860px)");
  let current = null;
  let queued = false;
  const update = () => {
    queued = false;
    const line = strip.matches ? toc.getBoundingClientRect().bottom + 24 : 140;
    let next = null;
    for (const entry of links) {
      if (entry.target.getBoundingClientRect().top <= line) next = entry;
    }
    if (next === current) return;
    current?.link.removeAttribute("aria-current");
    next?.link.setAttribute("aria-current", "location");
    current = next;
    if (next && strip.matches) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      toc.scrollTo({ left: next.link.offsetLeft - 16, behavior: still ? "auto" : "smooth" });
    }
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue, { passive: true });
  update();
}

hydrateLinks();
setupNavigation();
setYear();
setupTocHighlight();
