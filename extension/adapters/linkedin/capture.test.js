import assert from "node:assert/strict";
import test from "node:test";
import {
  captureLinkedInFeed,
  cleanVisibleText,
  extractUrn,
  isLinkedInFeedPath,
  looksLikeAd,
  permalinkFromUrn,
} from "./capture.js";

test("isLinkedInFeedPath only accepts Home", () => {
  assert.equal(isLinkedInFeedPath("/feed"), true);
  assert.equal(isLinkedInFeedPath("/feed/"), true);
  assert.equal(isLinkedInFeedPath("/feed/following"), true);
  assert.equal(isLinkedInFeedPath("/in/someone"), false);
  assert.equal(isLinkedInFeedPath("/jobs/"), false);
  assert.equal(isLinkedInFeedPath("/"), false);
});

test("permalinkFromUrn builds a feed update URL from a rendered urn", () => {
  assert.equal(
    permalinkFromUrn("urn:li:activity:123456"),
    "https://www.linkedin.com/feed/update/urn:li:activity:123456/",
  );
  assert.equal(
    permalinkFromUrn("prefix urn:li:ugcPost:99 extra"),
    "https://www.linkedin.com/feed/update/urn:li:ugcPost:99/",
  );
  assert.equal(permalinkFromUrn("urn:li:aggregate:1"), null);
});

test("extractUrn reads activity ids out of data-id style values", () => {
  assert.equal(extractUrn("urn:li:activity:42"), "urn:li:activity:42");
  assert.equal(extractUrn("urn:li:share:7"), "urn:li:share:7");
  assert.equal(extractUrn("expandedABCFeedType_MAIN_FEED_RELEVANCE"), null);
});

test("cleanVisibleText strips LinkedIn 'see more' chrome", () => {
  assert.equal(cleanVisibleText("  Hello\nsee more  world  "), "Hello world");
});

test("looksLikeAd catches promoted labels", () => {
  assert.equal(looksLikeAd("Promoted"), true);
  assert.equal(looksLikeAd("Patrocinado"), true);
  assert.equal(looksLikeAd("2h •"), false);
});

test("capture fails visibly when the tab is not Home", () => {
  const result = captureLinkedInFeed(
    { querySelectorAll: () => [] },
    {
      pathname: "/in/felipe",
      href: "https://www.linkedin.com/in/felipe",
      hostname: "www.linkedin.com",
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "not_on_feed");
  assert.match(result.error.message, /not Home/);
});

test("capture fails visibly when Home has no rendered posts", () => {
  const result = captureLinkedInFeed(
    { querySelectorAll: () => [] },
    {
      pathname: "/feed/",
      href: "https://www.linkedin.com/feed/",
      hostname: "www.linkedin.com",
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "feed_not_on_screen");
});
