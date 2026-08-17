import { normalizeIntent } from "../contract/types.js";

export const MAX_SHOWN = 5;

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "com",
  "da",
  "das",
  "de",
  "do",
  "dos",
  "e",
  "em",
  "for",
  "from",
  "in",
  "into",
  "is",
  "it",
  "me",
  "my",
  "na",
  "no",
  "of",
  "on",
  "or",
  "os",
  "our",
  "para",
  "que",
  "the",
  "this",
  "to",
  "um",
  "uma",
  "via",
  "we",
  "with",
  "you",
  "your",
]);

const JUNK_PATTERNS = [
  /thrilled to announce/i,
  /excited to announce/i,
  /proud to announce/i,
  /have the pleasure of/i,
  /tenho o prazer/i,
  /parab[eé]ns/i,
  /\bcongrats?\b/i,
  /congratulations/i,
  /\bwe(?:'re| are) hiring\b/i,
  /\bi(?:'m| am) hiring\b/i,
  /estamos contratando/i,
  /estou contratando/i,
  /\b#hiring\b/i,
  /like if you/i,
  /comment (yes|below|if)/i,
  /\bagree\??\s*$/i,
  /follow (me|for more)/i,
  /subscribe to my/i,
];

const HIRING_INTENT = /\b(hiring|hire|job|jobs|role|roles|contratando|vaga|vagas)\b/i;
const CONGRATS_INTENT = /\b(congrat|parab[eé]ns)\b/i;

const LEARN_PATTERNS = [
  /\bhow to\b/i,
  /\bguia\b/i,
  /\bguide\b/i,
  /\btutorial\b/i,
  /\bframework\b/i,
  /\bplaybook\b/i,
  /\bmental model\b/i,
  /\bwhat i learned\b/i,
  /\blessons? learned\b/i,
  /\bmistakes i\b/i,
  /\bexplained\b/i,
  /\bprimer\b/i,
  /\bteardown\b/i,
  /\bbreakdown\b/i,
  /\bhere(?:'|’)s how\b/i,
  /\ba step[- ]by[- ]step\b/i,
];

const LURK_PATTERNS = [
  /\bi (?:wrote|learned|noticed|observed|think|believe)\b/i,
  /\banalysis\b/i,
  /\bessay\b/i,
  /\bthread\b/i,
  /\bhere(?:'|’)s why\b/i,
  /\bthinking about\b/i,
  /\bthe case for\b/i,
  /\bnotes on\b/i,
  ...LEARN_PATTERNS,
];

const ENGAGE_PATTERNS = [
  /\?/,
  /\blooking for\b/i,
  /\bwho(?:'s| is| has)\b/i,
  /\banyone\b/i,
  /\brecommend/i,
  /\badvice\b/i,
  /\bthoughts\??\b/i,
  /\bintro(?:duction)?\b/i,
  /\bwhat do you think\b/i,
  /\bwho should i talk to\b/i,
  /\bprocuro\b/i,
  /\bindica(?:ção|coes|ções)\b/i,
];

const ENGAGEMENT_BAIT = [
  /comment (yes|below|one word)/i,
  /like if you/i,
  /repost if/i,
  /agree\s*\?/i,
  /thoughts\s*\?\s*$/i,
];

/**
 * @param {string} lookingFor
 * @returns {{ phrases: string[], tokens: string[] }}
 */
export function parseLookingFor(lookingFor) {
  const text = lookingFor.trim();
  /** @type {string[]} */
  const phrases = [];
  const rest = text.replace(/"([^"]+)"|'([^']+)'/g, (_, d, s) => {
    const phrase = (d || s).trim().toLowerCase();
    if (phrase.length >= 3) phrases.push(phrase);
    return " ";
  });
  const tokens = rest
    .toLowerCase()
    .split(/[^a-z0-9à-ÿ+#]+/i)
    .map((t) => t.replace(/^#+/, ""))
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
  return { phrases, tokens: unique(tokens) };
}

/**
 * @param {import("../contract/types.js").FeedSnapshot | null | undefined} snapshot
 * @param {import("../contract/types.js").Intent | { mood?: string, lookingFor?: string }} intentInput
 */
export function rankSnapshot(snapshot, intentInput) {
  const intent = normalizeIntent(intentInput);
  const posts = snapshot && Array.isArray(snapshot.posts) ? snapshot.posts : [];
  const looking = parseLookingFor(intent.lookingFor);
  const scored = [];

  for (const post of posts) {
    const verdict = scorePost(post, intent.mood, looking, intent.lookingFor);
    if (verdict) scored.push(verdict);
  }

  scored.sort((a, b) => b.score - a.score || a.post.author.localeCompare(b.post.author));
  const shown = scored.slice(0, MAX_SHOWN);
  return {
    intent,
    shown,
    hiddenCount: Math.max(0, posts.length - shown.length),
    total: posts.length,
  };
}

/**
 * @param {import("../contract/types.js").FeedPost} post
 * @param {import("../contract/types.js").Mood} mood
 * @param {{ phrases: string[], tokens: string[] }} looking
 * @param {string} lookingForRaw
 */
export function scorePost(post, mood, looking, lookingForRaw) {
  const hay = `${post.author} ${post.text}`.toLowerCase();
  if (!post.text.trim()) return null;

  const junkHit = JUNK_PATTERNS.find((re) => re.test(hay));
  if (junkHit && !junkAllowed(junkHit, lookingForRaw)) return null;

  const reasons = [];
  let score = 0;

  const phraseHits = looking.phrases.filter((p) => hay.includes(p));
  const tokenHits = looking.tokens.filter((t) => hayIncludesToken(hay, t));

  if (looking.phrases.length && phraseHits.length !== looking.phrases.length) return null;
  if (looking.tokens.length) {
    const required = looking.tokens.length <= 2 ? looking.tokens.length : 2;
    if (tokenHits.length < required) return null;
  }

  if (phraseHits.length) {
    score += phraseHits.length * 5;
    reasons.push(`phrase: ${phraseHits.join(", ")}`);
  }
  if (tokenHits.length) {
    score += tokenHits.length * 2;
    reasons.push(`matched: ${tokenHits.join(", ")}`);
  }

  const moodFit = moodScore(mood, hay, post.text);
  if (moodFit.score < 0) return null;
  if ((mood === "learn" || mood === "engage") && moodFit.score === 0) return null;
  if (looking.tokens.length === 0 && looking.phrases.length === 0 && moodFit.score === 0) {
    return null;
  }
  if (moodFit.score > 0) {
    score += moodFit.score;
    reasons.push(...moodFit.reasons);
  } else {
    score += 1;
  }

  if (score <= 0) return null;
  return { post, score, reasons };
}

/**
 * @param {RegExp} pattern
 * @param {string} lookingForRaw
 */
function junkAllowed(pattern, lookingForRaw) {
  const source = pattern.source;
  if (/hiring|contratando|#hiring/.test(source)) return HIRING_INTENT.test(lookingForRaw);
  if (/congrat|parab/.test(source)) return CONGRATS_INTENT.test(lookingForRaw);
  return false;
}

/**
 * @param {import("../contract/types.js").Mood} mood
 * @param {string} hay
 * @param {string} text
 */
function moodScore(mood, hay, text) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (mood === "lurk") {
    if (ENGAGEMENT_BAIT.some((re) => re.test(hay))) return { score: -1, reasons: [] };
    const hits = LURK_PATTERNS.filter((re) => re.test(hay));
    if (hits.length === 0 && words < 40) return { score: 0, reasons: [] };
    const reasons = hits.length ? ["mood: lurk"] : words >= 40 ? ["mood: lurk (substance)"] : [];
    const lengthBonus = words >= 40 ? 1 : 0;
    return { score: (hits.length ? 2 : 0) + lengthBonus, reasons };
  }
  if (mood === "learn") {
    const hits = LEARN_PATTERNS.filter((re) => re.test(hay));
    if (hits.length === 0) return { score: 0, reasons: [] };
    return { score: 3, reasons: ["mood: learn"] };
  }
  const bait = ENGAGEMENT_BAIT.some((re) => re.test(hay));
  if (bait) return { score: -1, reasons: [] };
  const hits = ENGAGE_PATTERNS.filter((re) => re.test(hay));
  if (hits.length === 0) return { score: 0, reasons: [] };
  return { score: 3, reasons: ["mood: engage"] };
}

/** @param {string} hay @param {string} token */
function hayIncludesToken(hay, token) {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9à-ÿ])${escaped}([^a-z0-9à-ÿ]|$)`, "i").test(hay);
}

/** @param {string[]} items */
function unique(items) {
  return [...new Set(items)];
}
