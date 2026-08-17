import assert from "node:assert/strict";
import test from "node:test";
import { MAX_SHOWN, parseLookingFor, rankSnapshot, scorePost } from "./ranker.js";

function post(partial) {
  return {
    id: partial.id || partial.text.slice(0, 24),
    author: partial.author || "Someone",
    text: partial.text,
    permalink: partial.permalink || "https://www.linkedin.com/feed/update/urn:li:activity:1/",
    time: partial.time || "1h",
  };
}

const climateLearn = post({
  id: "climate-learn",
  author: "Maya Chen",
  text: "What I learned shipping a climate data pipeline: here's how we cut cost without hiding uncertainty. A practical framework.",
});

const climateAsk = post({
  id: "climate-ask",
  author: "Ravi Patel",
  text: "Looking for a staff engineer who has shipped climate risk models. Who should I talk to?",
});

const hiringSpam = post({
  id: "hiring",
  author: "Growth Co",
  text: "We're hiring 40 SDRs! Thrilled to announce our Series B. Comment YES if you want the link.",
});

const bait = post({
  id: "bait",
  author: "Thought Leader",
  text: "Agree? Like if you think AI will change everything.",
});

const longLurk = post({
  id: "essay",
  author: "Elena",
  text: "I wrote down why most 'AI transformation' programs stall. The case for doing less: ten years of notes on incentives, procurement, and the quiet work of actually changing a team. Analysis, not a recap.",
});

const unrelated = post({
  id: "unrelated",
  author: "Food Account",
  text: "Best tacos in Austin this weekend. Bring the kids.",
});

test("parseLookingFor keeps quoted phrases and drops stopwords", () => {
  const parsed = parseLookingFor('staff engineer "climate risk" for the team');
  assert.deepEqual(parsed.phrases, ["climate risk"]);
  assert.ok(parsed.tokens.includes("staff"));
  assert.ok(parsed.tokens.includes("engineer"));
  assert.ok(!parsed.tokens.includes("for"));
});

test("looking-for requires both tokens when there are two", () => {
  const snapshot = { source: "linkedin", capturedAt: "", pageUrl: "", posts: [climateLearn, unrelated] };
  const ranked = rankSnapshot(snapshot, { mood: "lurk", lookingFor: "staff engineer" });
  assert.equal(ranked.shown.length, 0);

  const staff = post({
    text: "I learned a lot this year as a staff engineer on climate work. Here's why the role is still misunderstood.",
  });
  const hit = rankSnapshot(
    { source: "linkedin", capturedAt: "", pageUrl: "", posts: [staff] },
    { mood: "lurk", lookingFor: "staff engineer" },
  );
  assert.equal(hit.shown.length, 1);
});

test("hides hiring and engagement junk even if the feed is full of it", () => {
  const snapshot = {
    source: "linkedin",
    capturedAt: "",
    pageUrl: "",
    posts: [hiringSpam, bait, climateLearn],
  };
  const ranked = rankSnapshot(snapshot, { mood: "learn", lookingFor: "climate" });
  assert.deepEqual(
    ranked.shown.map((s) => s.post.id),
    ["climate-learn"],
  );
  assert.equal(ranked.hiddenCount, 2);
});

test("learn mood keeps how-to posts and hides asks", () => {
  const snapshot = {
    source: "linkedin",
    capturedAt: "",
    pageUrl: "",
    posts: [climateLearn, climateAsk],
  };
  const learn = rankSnapshot(snapshot, { mood: "learn", lookingFor: "climate" });
  assert.deepEqual(
    learn.shown.map((s) => s.post.id),
    ["climate-learn"],
  );
  const engage = rankSnapshot(snapshot, { mood: "engage", lookingFor: "climate" });
  assert.deepEqual(
    engage.shown.map((s) => s.post.id),
    ["climate-ask"],
  );
});

test("lurk keeps substance and hides bait", () => {
  const snapshot = {
    source: "linkedin",
    capturedAt: "",
    pageUrl: "",
    posts: [longLurk, bait, unrelated],
  };
  const ranked = rankSnapshot(snapshot, { mood: "lurk", lookingFor: "" });
  assert.deepEqual(
    ranked.shown.map((s) => s.post.id),
    ["essay"],
  );
});

test("hiring junk can surface only when looking-for is about hiring", () => {
  const ranked = rankSnapshot(
    { source: "linkedin", capturedAt: "", pageUrl: "", posts: [hiringSpam] },
    { mood: "engage", lookingFor: "hiring sdr" },
  );
  assert.equal(ranked.shown.length, 0, "still hidden: it is bait, not a real ask");
});

test("caps the board at a handful of cards", () => {
  const posts = Array.from({ length: 8 }, (_, i) =>
    post({
      id: `p${i}`,
      text: `What I learned about climate systems number ${i}: here's how the framework holds up in production.`,
    }),
  );
  const ranked = rankSnapshot(
    { source: "linkedin", capturedAt: "", pageUrl: "", posts },
    { mood: "learn", lookingFor: "climate" },
  );
  assert.equal(ranked.shown.length, MAX_SHOWN);
  assert.equal(ranked.hiddenCount, 3);
});

test("quoted phrase is required", () => {
  const almost = post({ text: "I learned about climate today. Here's how we talk about risk in passing." });
  const exact = post({
    text: "A primer on climate risk for operators. Here's how we explain it to the board.",
  });
  const ranked = rankSnapshot(
    { source: "linkedin", capturedAt: "", pageUrl: "", posts: [almost, exact] },
    { mood: "learn", lookingFor: '"climate risk"' },
  );
  assert.deepEqual(
    ranked.shown.map((s) => s.post.id),
    [exact.id],
  );
});

test("empty posts never score", () => {
  assert.equal(scorePost(post({ text: "   " }), "lurk", { phrases: [], tokens: [] }, ""), null);
});
