import assert from "node:assert/strict";
import test from "node:test";
import {
  isMood,
  isFeedPost,
  isFeedSnapshot,
  isCaptureResult,
  normalizeIntent,
} from "./types.js";

test("normalizeIntent defaults to lurk and trims looking-for", () => {
  assert.deepEqual(normalizeIntent(null), { mood: "lurk", lookingFor: "" });
  assert.deepEqual(normalizeIntent({ mood: "learn", lookingFor: "  climate  " }), {
    mood: "learn",
    lookingFor: "climate",
  });
  assert.equal(normalizeIntent({ mood: "nope" }).mood, "lurk");
});

test("isMood accepts only the fixed set", () => {
  assert.equal(isMood("lurk"), true);
  assert.equal(isMood("learn"), true);
  assert.equal(isMood("engage"), true);
  assert.equal(isMood("hustle"), false);
});

test("isFeedPost and isFeedSnapshot validate the contract", () => {
  const post = {
    id: "urn:li:activity:1",
    author: "Ada",
    text: "A useful note.",
    permalink: "https://www.linkedin.com/feed/update/urn:li:activity:1/",
    time: "2h",
  };
  assert.equal(isFeedPost(post), true);
  assert.equal(isFeedPost({ ...post, permalink: null, time: null }), true);
  assert.equal(isFeedPost({ ...post, id: "" }), false);

  const snapshot = {
    source: "linkedin",
    capturedAt: "2026-08-17T00:00:00.000Z",
    pageUrl: "https://www.linkedin.com/feed/",
    posts: [post],
  };
  assert.equal(isFeedSnapshot(snapshot), true);
  assert.equal(isFeedSnapshot({ ...snapshot, posts: [{ author: "x" }] }), false);
});

test("isCaptureResult accepts ok snapshots and visible failures", () => {
  assert.equal(
    isCaptureResult({
      ok: false,
      error: { code: "not_on_feed", message: "Open Home." },
    }),
    true,
  );
  assert.equal(isCaptureResult({ ok: true, snapshot: { posts: [] } }), false);
});
