# Quiet

Felipe’s personal LinkedIn board. Not a LinkedIn clone. Not Hitch. Not Icebreaker.

**North star:** set today’s mood and what you are looking for. In under a minute the board shows only the few Home-feed posts you might actually act on. Everything else stays hidden.

Acting means opening the original post on LinkedIn. Quiet is copilot, not autopilot: it never posts, likes, comments, or writes anything to LinkedIn’s servers.

## Load unpacked

Use the same Chrome profile that is already logged into LinkedIn.

1. Chrome → `chrome://extensions`
2. Turn on **Developer mode**
3. **Load unpacked**
4. Pick **this repository folder** (the one that contains `manifest.json`)
5. Pin Quiet. Clicking the icon opens the side panel.

If you loaded Quiet after the LinkedIn tab was already open, reload `linkedin.com/feed` once so the content script can attach.

## Demo (about 60 seconds)

1. Open [linkedin.com/feed](https://www.linkedin.com/feed/) and let the Home feed render. Scroll if you want more posts in the snapshot — Quiet only reads what is already on the page.
2. Open Quiet (toolbar icon → side panel).
3. Set **mood** (`lurk` / `learn` / `engage`) and type today’s **looking for**.
4. The board ranks the captured snapshot and hides the rest.
5. Act on one card: **Open on LinkedIn**. That is the whole loop.

If you are not on Home, Quiet fails visibly instead of guessing. It does not log in, does not call an unofficial LinkedIn API, and does not fetch LinkedIn in the background.

## The jig

A next logged-in site should not rewrite the product. It should add an adapter.

| Piece | Path | Job |
| --- | --- | --- |
| Contract | `contract/` | `FeedSnapshot` + `{ mood, lookingFor }` |
| Board | `board/` | Mood, looking-for, local ranker, ranked cards |
| Extension shell | `extension/` + root `manifest.json` | MV3, side panel, message pass |
| LinkedIn adapter | `extension/adapters/linkedin/` | Read the visible Home feed DOM into a snapshot |

New site later = new adapter that returns the same snapshot shape. Same board. Same contract. Do not add a second adapter until this loop is boring.

The ranker is local keyword/intent match. It prefers precision (hide junk) over recall. There are no secrets, no LinkedIn tokens, and no network calls to LinkedIn except the click through to a permalink that was already on screen.

## Out of scope

Jobs board, notifications, composer, network graph, auth, warm-intro hunting, launch/hire watch, Truckstop, WhatsApp.

## Tests

```bash
npm test
```
