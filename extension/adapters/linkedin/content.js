import { captureLinkedInFeed } from "./capture.js";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "QUIET_CAPTURE") return undefined;
  try {
    sendResponse(captureLinkedInFeed(document, window.location));
  } catch (err) {
    sendResponse({
      ok: false,
      error: {
        code: "capture_failed",
        message: String(err && err.message ? err.message : err),
      },
    });
  }
  return true;
});
