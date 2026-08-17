import { ADAPTER_IDS } from "../../../contract/types.js";

export const LINKEDIN_ADAPTER_ID = ADAPTER_IDS.linkedin;

const POST_SELECTORS = [
  "div.feed-shared-update-v2[data-urn]",
  '[data-view-name="feed-full-update"]',
  'div[data-id^="urn:li:activity"]',
  'div[data-urn^="urn:li:activity"]',
  'div[data-urn^="urn:li:ugcPost"]',
  'div[componentkey*="FeedType_MAIN_FEED"]',
];

const AUTHOR_SELECTORS = [
  '.update-components-actor__title span[aria-hidden="true"]',
  ".update-components-actor__name",
  ".update-components-actor__title",
  'a[href*="/in/"] span[aria-hidden="true"]',
  'a[href*="/company/"] span[aria-hidden="true"]',
  '[data-view-name="feed-actor-image"] ~ div p',
  '[data-view-name="feed-actor-image"] + a p',
];

const TEXT_SELECTORS = [
  '[data-testid="expandable-text-box"]',
  '[data-view-name="feed-commentary"]',
  ".update-components-text",
  ".feed-shared-update-v2__description",
  ".feed-shared-inline-show-more-text",
  ".feed-shared-text",
];

const TIME_SELECTORS = [
  "time[datetime]",
  "time",
  ".update-components-actor__sub-description",
  '[data-view-name="feed-actor-image"] ~ div p:nth-of-type(3)',
];

const PERMALINK_HREF = /\/(feed\/update|posts|pulse)\//i;
const ACTIVITY_URN = /urn:li:(activity|ugcPost|share):[0-9]+/;
const SKIP_URN = /urn:li:(aggregate|memberFollow|companyFollow)/i;

/**
 * @param {string} pathname
 */
export function isLinkedInFeedPath(pathname) {
  const path = String(pathname || "").split("?")[0].replace(/\/+$/, "") || "/";
  return path === "/feed" || path.startsWith("/feed/");
}

/**
 * @param {string | null | undefined} urn
 * @returns {string | null}
 */
export function permalinkFromUrn(urn) {
  if (!urn) return null;
  const match = String(urn).match(ACTIVITY_URN);
  if (!match) return null;
  return `https://www.linkedin.com/feed/update/${match[0]}/`;
}

/**
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export function extractUrn(value) {
  if (!value) return null;
  const match = String(value).match(ACTIVITY_URN);
  return match ? match[0] : null;
}

/**
 * @param {string} text
 */
export function cleanVisibleText(text) {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/\bsee more\b/gi, " ")
    .replace(/\bsee less\b/gi, " ")
    .replace(/\b…more\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param {string} text
 */
export function looksLikeAd(text) {
  return /\bpromoted\b|\bpatrocinado\b|\bsponsored\b/i.test(text);
}

/**
 * Capture posts currently rendered on LinkedIn Home.
 * Reads the visible DOM only. Does not fetch, click, or write to LinkedIn.
 *
 * @param {Document} [doc]
 * @param {Location | URL | { pathname: string, href: string }} [loc]
 * @returns {import("../../../contract/types.js").CaptureResult}
 */
export function captureLinkedInFeed(doc = document, loc = location) {
  if (!isLinkedInFeedPath(loc.pathname)) {
    const onLinkedIn = /linkedin\.com$/i.test(
      "hostname" in loc && typeof loc.hostname === "string" ? loc.hostname : safeHostname(loc.href),
    );
    return {
      ok: false,
      error: {
        code: onLinkedIn ? "not_on_feed" : "not_on_feed",
        message: onLinkedIn
          ? "This LinkedIn tab is not Home. Open https://www.linkedin.com/feed/ — Quiet only reads the feed already on screen."
          : "Open LinkedIn Home (linkedin.com/feed). Quiet only reads the feed already on this tab.",
      },
    };
  }

  const nodes = collectPostNodes(doc);
  if (nodes.length === 0) {
    return {
      ok: false,
      error: {
        code: "feed_not_on_screen",
        message:
          "You're on Home, but Quiet can't see a feed yet. Scroll the feed once, wait for posts to render, then capture again.",
      },
    };
  }

  /** @type {import("../../../contract/types.js").FeedPost[]} */
  const posts = [];
  const seen = new Set();

  for (const node of nodes) {
    const post = parsePost(node);
    if (!post) continue;
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    posts.push(post);
  }

  if (posts.length === 0) {
    return {
      ok: false,
      error: {
        code: "feed_not_on_screen",
        message:
          "The feed column is here, but Quiet couldn't parse any posts. LinkedIn's DOM shifts; this adapter covers the common Home feed, not every card type.",
      },
    };
  }

  return {
    ok: true,
    snapshot: {
      source: LINKEDIN_ADAPTER_ID,
      capturedAt: new Date().toISOString(),
      pageUrl: loc.href,
      posts,
    },
  };
}

/** @param {Document} doc */
function collectPostNodes(doc) {
  const found = [];
  for (const selector of POST_SELECTORS) {
    found.push(...doc.querySelectorAll(selector));
  }
  const unique = [...new Set(found)];
  return unique.filter((el) => {
    if (!(el instanceof Element)) return false;
    if (unique.some((other) => other !== el && other.contains(el))) return false;
    const urn = urnFromElement(el);
    if (urn && SKIP_URN.test(urn)) return false;
    return true;
  });
}

/** @param {Element} node */
function parsePost(node) {
  const actorBits = actorText(node);
  if (looksLikeAd(`${actorBits} ${node.getAttribute("class") || ""}`)) return null;

  const text = postText(node);
  const author = authorName(node);
  const urn = urnFromElement(node);
  const permalink = postPermalink(node, urn);
  const time = postTime(node, actorBits);
  const id = urn || permalink || fallbackId(author, text);
  if (!text && !author) return null;
  if (!text) return null;

  return {
    id,
    author: author || "Unknown",
    text,
    permalink,
    time,
  };
}

/** @param {Element} node */
function urnFromElement(node) {
  const attrs = [
    node.getAttribute("data-urn"),
    node.getAttribute("data-id"),
    node.getAttribute("componentkey"),
    node.querySelector("[data-urn]")?.getAttribute("data-urn"),
    node.querySelector("[data-id]")?.getAttribute("data-id"),
  ];
  for (const value of attrs) {
    const urn = extractUrn(value);
    if (urn) return urn;
  }
  return null;
}

/** @param {Element} node @param {string | null} urn */
function postPermalink(node, urn) {
  const links = node.querySelectorAll("a[href]");
  for (const link of links) {
    const href = absoluteHref(link.getAttribute("href"));
    if (href && PERMALINK_HREF.test(href) && !/\/in\//.test(href)) return href.split("?")[0];
  }
  return permalinkFromUrn(urn);
}

/** @param {Element} node */
function authorName(node) {
  for (const selector of AUTHOR_SELECTORS) {
    const el = node.querySelector(selector);
    const text = firstLine(cleanVisibleText(el?.textContent || ""));
    if (usableAuthor(text)) return text;
  }
  const profile = node.querySelector('a[href*="/in/"], a[href*="/company/"]');
  const fromLink = firstLine(cleanVisibleText(profile?.textContent || ""));
  if (usableAuthor(fromLink)) return fromLink;
  return "";
}

/** @param {Element} node */
function postText(node) {
  for (const selector of TEXT_SELECTORS) {
    const el = node.querySelector(selector);
    const text = cleanVisibleText(stripChrome(el));
    if (text.length >= 20) return text;
  }
  const clone = node.cloneNode(true);
  if (clone instanceof Element) {
    clone
      .querySelectorAll(
        "button, nav, .social-details-social-counts, [data-view-name='feed-control-menu']",
      )
      .forEach((el) => el.remove());
    const text = cleanVisibleText(clone.textContent || "");
    const withoutAuthor = text.replace(authorName(node), "").trim();
    if (withoutAuthor.length >= 20) return withoutAuthor.slice(0, 2000);
  }
  return "";
}

/** @param {Element} node @param {string} actorBits */
function postTime(node, actorBits) {
  for (const selector of TIME_SELECTORS) {
    const el = node.querySelector(selector);
    if (!el) continue;
    if (el instanceof HTMLTimeElement && el.dateTime) return el.dateTime;
    const text = firstLine(cleanVisibleText(el.textContent || ""));
    if (text && !looksLikeAd(text) && isTimeish(text)) return text;
  }
  const maybe = firstLine(actorBits);
  return isTimeish(maybe) ? maybe : null;
}

/** @param {Element} node */
function actorText(node) {
  const sub = node.querySelector(".update-components-actor__sub-description");
  const sponsored = node.querySelector('[data-view-name="feed-actor-sponsored"]');
  return `${sub?.textContent || ""} ${sponsored?.textContent || ""}`;
}

/** @param {Element | null | undefined} el */
function stripChrome(el) {
  if (!el) return "";
  const clone = el.cloneNode(true);
  if (!(clone instanceof Element)) return el.textContent || "";
  clone
    .querySelectorAll(
      "button, .feed-shared-inline-show-more-text__see-more-less-toggle, .see-more",
    )
    .forEach((node) => node.remove());
  return clone.textContent || "";
}

/** @param {string} text */
function usableAuthor(text) {
  if (!text || text.length < 2 || text.length > 80) return false;
  if (looksLikeAd(text)) return false;
  if (/^(linkedin|follow|view|like|comment)$/i.test(text)) return false;
  return true;
}

/** @param {string} text */
function isTimeish(text) {
  return (
    /^\d+\s*(s|m|h|d|w|mo|yr|sec|min|hour|day|week|month|year)s?\b/i.test(text) ||
    /ago$/i.test(text) ||
    /^\d{4}-\d{2}-\d{2}/.test(text) ||
    /^(just now|now|hoje|agora)$/i.test(text)
  );
}

/** @param {string} text */
function firstLine(text) {
  return text.split("\n")[0].trim();
}

/** @param {string} author @param {string} text */
function fallbackId(author, text) {
  return `linkedin:${hash(author + "\n" + text.slice(0, 160))}`;
}

/** @param {string | null} href */
function absoluteHref(href) {
  if (!href) return null;
  try {
    return new URL(href, "https://www.linkedin.com/").href;
  } catch {
    return null;
  }
}

/** @param {string} href */
function safeHostname(href) {
  try {
    return new URL(href).hostname;
  } catch {
    return "";
  }
}

/** @param {string} value */
function hash(value) {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) {
    h = (h * 31 + value.charCodeAt(i)) >>> 0;
  }
  return h.toString(16);
}
