/**
 * Quiet contract.
 *
 * Adapters capture a FeedSnapshot from a page the user already has open.
 * The board ranks that snapshot against today's Intent.
 * A new site is a new adapter that produces this same snapshot shape.
 */

/** @typedef {"lurk" | "learn" | "engage"} Mood */

/**
 * @typedef {object} Intent
 * @property {Mood} mood
 * @property {string} lookingFor
 */

/**
 * @typedef {object} FeedPost
 * @property {string} id
 * @property {string} author
 * @property {string} text
 * @property {string | null} permalink
 * @property {string | null} time
 */

/**
 * @typedef {object} FeedSnapshot
 * @property {string} source adapter id, e.g. "linkedin"
 * @property {string} capturedAt ISO timestamp
 * @property {string} pageUrl
 * @property {FeedPost[]} posts
 */

/**
 * @typedef {object} CaptureError
 * @property {string} code
 * @property {string} message
 */

/**
 * @typedef {object} CaptureResult
 * @property {boolean} ok
 * @property {FeedSnapshot} [snapshot]
 * @property {CaptureError} [error]
 */

export const MOODS = /** @type {const} */ (["lurk", "learn", "engage"]);

export const ADAPTER_IDS = /** @type {const} */ ({
  linkedin: "linkedin",
});

/** @param {unknown} value */
export function isMood(value) {
  return MOODS.includes(/** @type {Mood} */ (value));
}

/** @param {unknown} raw */
export function normalizeIntent(raw) {
  const input = raw && typeof raw === "object" ? /** @type {Record<string, unknown>} */ (raw) : {};
  return {
    mood: isMood(input.mood) ? /** @type {Mood} */ (input.mood) : "lurk",
    lookingFor: typeof input.lookingFor === "string" ? input.lookingFor.trim() : "",
  };
}

/** @param {unknown} post */
export function isFeedPost(post) {
  if (!post || typeof post !== "object") return false;
  const p = /** @type {Record<string, unknown>} */ (post);
  return (
    typeof p.id === "string" &&
    p.id.length > 0 &&
    typeof p.author === "string" &&
    typeof p.text === "string" &&
    (p.permalink === null || typeof p.permalink === "string") &&
    (p.time === null || typeof p.time === "string")
  );
}

/** @param {unknown} snapshot */
export function isFeedSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return false;
  const s = /** @type {Record<string, unknown>} */ (snapshot);
  return (
    typeof s.source === "string" &&
    typeof s.capturedAt === "string" &&
    typeof s.pageUrl === "string" &&
    Array.isArray(s.posts) &&
    s.posts.every(isFeedPost)
  );
}

/**
 * @param {unknown} result
 * @returns {result is CaptureResult}
 */
export function isCaptureResult(result) {
  if (!result || typeof result !== "object") return false;
  const r = /** @type {Record<string, unknown>} */ (result);
  if (r.ok === true) return isFeedSnapshot(r.snapshot);
  if (r.ok === false) {
    const err = r.error;
    if (!err || typeof err !== "object") return false;
    const e = /** @type {Record<string, unknown>} */ (err);
    return typeof e.code === "string" && typeof e.message === "string";
  }
  return false;
}
