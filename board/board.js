import { normalizeIntent, isCaptureResult } from "../contract/types.js";
import { rankSnapshot } from "./ranker.js";

const STORAGE_INTENT = "quiet.intent";
const STORAGE_SNAPSHOT = "quiet.snapshot";

const statusEl = document.getElementById("status");
const tallyEl = document.getElementById("tally");
const cardsEl = document.getElementById("cards");
const lookingEl = document.getElementById("looking-for");
const captureBtn = document.getElementById("capture");

/** @type {import("../contract/types.js").FeedSnapshot | null} */
let snapshot = null;

init();

async function init() {
  const storedIntent = await chrome.storage.local.get(STORAGE_INTENT);
  const storedSnapshot = await chrome.storage.session.get(STORAGE_SNAPSHOT);
  const intent = normalizeIntent(storedIntent[STORAGE_INTENT]);
  lookingEl.value = intent.lookingFor;
  const moodInput = document.querySelector(`input[name="mood"][value="${intent.mood}"]`);
  if (moodInput instanceof HTMLInputElement) moodInput.checked = true;
  if (storedSnapshot[STORAGE_SNAPSHOT]) snapshot = storedSnapshot[STORAGE_SNAPSHOT];

  lookingEl.addEventListener("input", onIntentChange);
  document.querySelectorAll('input[name="mood"]').forEach((input) => {
    input.addEventListener("change", onIntentChange);
  });
  captureBtn.addEventListener("click", () => capture());

  render();
  capture();
}

function currentIntent() {
  const selected = document.querySelector('input[name="mood"]:checked');
  return normalizeIntent({
    mood: selected instanceof HTMLInputElement ? selected.value : "lurk",
    lookingFor: lookingEl.value,
  });
}

async function onIntentChange() {
  const intent = currentIntent();
  await chrome.storage.local.set({ [STORAGE_INTENT]: intent });
  render();
}

async function capture() {
  captureBtn.disabled = true;
  setStatus("Reading the LinkedIn tab…");
  try {
    const result = await chrome.runtime.sendMessage({ type: "QUIET_REQUEST_CAPTURE" });
    if (!isCaptureResult(result) || !result.ok) {
      const message =
        result && result.error && result.error.message
          ? result.error.message
          : "Capture failed. Open LinkedIn Home and try again.";
      snapshot = null;
      await chrome.storage.session.remove(STORAGE_SNAPSHOT);
      setStatus(message, "fail");
      render(message);
      return;
    }
    snapshot = result.snapshot;
    await chrome.storage.session.set({ [STORAGE_SNAPSHOT]: snapshot });
    const n = snapshot.posts.length;
    setStatus(`Captured ${n} post${n === 1 ? "" : "s"} from the feed on screen.`, "ok");
    render();
  } catch (err) {
    setStatus(String(err && err.message ? err.message : err), "fail");
  } finally {
    captureBtn.disabled = false;
  }
}

/**
 * @param {string} [failMessage]
 */
function render(failMessage) {
  const intent = currentIntent();
  if (failMessage) {
    tallyEl.textContent = "";
    cardsEl.innerHTML = `<p class="fail-box">${escapeHtml(failMessage)}</p>`;
    return;
  }
  if (!snapshot) {
    tallyEl.textContent = "";
    cardsEl.innerHTML =
      `<p class="empty">Open <strong>linkedin.com/feed</strong> in this Chrome profile, then capture.</p>`;
    return;
  }

  const ranked = rankSnapshot(snapshot, intent);
  tallyEl.textContent =
    ranked.total === 0
      ? "No posts in the snapshot."
      : `${ranked.shown.length} shown · ${ranked.hiddenCount} hidden`;

  if (ranked.shown.length === 0) {
    cardsEl.innerHTML = `<p class="empty">${escapeHtml(emptyCopy(intent, ranked.total))}</p>`;
    return;
  }

  cardsEl.innerHTML = ranked.shown.map(cardHtml).join("");
  cardsEl.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const url = button.getAttribute("data-open");
      if (url) chrome.runtime.sendMessage({ type: "QUIET_OPEN_PERMALINK", url });
    });
  });
}

/**
 * @param {{ post: import("../contract/types.js").FeedPost, reasons: string[] }} item
 */
function cardHtml(item) {
  const { post, reasons } = item;
  const snippet = post.text.length > 420 ? `${post.text.slice(0, 420).trim()}…` : post.text;
  const act = post.permalink
    ? `<button class="primary" type="button" data-open="${escapeAttr(post.permalink)}">Open on LinkedIn</button>`
    : `<p class="card-why">No permalink on this card. Act by scrolling the feed yourself.</p>`;
  return `<article class="card">
    <div class="card-meta">
      <span class="card-author">${escapeHtml(post.author)}</span>
      <span>${escapeHtml(post.time || "")}</span>
    </div>
    <p class="card-text">${escapeHtml(snippet)}</p>
    <p class="card-why">${escapeHtml(reasons.join(" · "))}</p>
    ${act}
  </article>`;
}

/**
 * @param {import("../contract/types.js").Intent} intent
 * @param {number} total
 */
function emptyCopy(intent, total) {
  if (!intent.lookingFor) {
    return `Captured ${total} posts. None fit ${intent.mood} without a looking-for. Add today's intent, or pick another mood.`;
  }
  return `Captured ${total} posts. None matched ${intent.mood} + “${intent.lookingFor}”. Precision over recall — junk stays hidden.`;
}

/** @param {string} text @param {"ok" | "fail" | ""} [kind] */
function setStatus(text, kind = "") {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`.trim();
}

/** @param {string} value */
function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** @param {string} value */
function escapeAttr(value) {
  return escapeHtml(value);
}
