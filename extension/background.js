const LINKEDIN_URLS = ["https://www.linkedin.com/*", "https://linkedin.com/*"];

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "QUIET_REQUEST_CAPTURE") {
    captureFromLinkedInTab().then(sendResponse).catch((err) => {
      sendResponse({
        ok: false,
        error: {
          code: "capture_failed",
          message: String(err && err.message ? err.message : err),
        },
      });
    });
    return true;
  }

  if (message?.type === "QUIET_OPEN_PERMALINK") {
    openPermalink(message.url).then(sendResponse).catch(() => {
      sendResponse({ ok: false });
    });
    return true;
  }

  return undefined;
});

async function captureFromLinkedInTab() {
  const tab = await findLinkedInTab();
  if (!tab?.id) {
    return {
      ok: false,
      error: {
        code: "no_linkedin_tab",
        message:
          "Open LinkedIn Home in this Chrome profile (the same one that loaded Quiet), then capture.",
      },
    };
  }

  try {
    return await chrome.tabs.sendMessage(tab.id, { type: "QUIET_CAPTURE" });
  } catch {
    return {
      ok: false,
      error: {
        code: "adapter_unavailable",
        message:
          "Quiet is installed, but this LinkedIn tab was opened before the extension. Reload the LinkedIn tab, stay on /feed, then capture.",
      },
    };
  }
}

async function findLinkedInTab() {
  const focused = await chrome.tabs.query({
    url: LINKEDIN_URLS,
    lastFocusedWindow: true,
  });
  const tabs = focused.length ? focused : await chrome.tabs.query({ url: LINKEDIN_URLS });
  if (tabs.length === 0) return null;

  const feed = tabs.find((tab) => isFeedUrl(tab.url));
  if (feed) return feed;

  const active = tabs.find((tab) => tab.active);
  return active || tabs[0];
}

/** @param {string | undefined} url */
function isFeedUrl(url) {
  if (!url) return false;
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "") || "/";
    return path === "/feed" || path.startsWith("/feed/");
  } catch {
    return false;
  }
}

/** @param {string} url */
async function openPermalink(url) {
  if (typeof url !== "string" || !/^https:\/\/([a-z0-9-]+\.)?linkedin\.com\//i.test(url)) {
    return { ok: false };
  }
  await chrome.tabs.create({ url });
  return { ok: true };
}
