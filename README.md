# Unique drop tracker

Import the #unique-drops text from Discord, rank players, price items, and spot big drops.
Built with React and Tailwind (loaded from a CDN, so there is nothing to build) and a small Node server with no dependencies.

## Run it

You need Node 18 or newer.

```
node server.js
```

Open http://localhost:3000. Everyone who opens the site sees the same drops, prices and settings.

| Setting | How |
| --- | --- |
| Port | `PORT=8080 node server.js` |
| Lock changes | `ADMIN_TOKEN=yourSecret node server.js`, then enter the same token in the **Setup** tab. Reading stays open. |

Without `ADMIN_TOKEN`, anyone who can reach the site can change the data. Set one before putting it on the internet.

## Put it in Discord

Post your site's address in a channel (for example next to #unique-drops). People open it in their browser.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page. Loads React and Tailwind from a CDN. |
| `app.js` | The React interface. |
| `store.js` | Saves data: to this server when it is running, otherwise to the browser. |
| `core.js` | Reads the Discord text, merges drops, works out values and alerts. Also used by the server. |
| `server.js` | Serves the page and a small API. |
| `data/drops.json` | All drops. Starts as a sample. The first real import replaces it. |
| `data/prices.json` | Item prices in Alz. |
| `data/config.json` | Currency name and the big drop alert amount. |

The JSON files are plain text. You can back them up, edit them while the server is stopped, or use **Setup > Save backup** to export everything as one file and **Restore from file** to load it again.

## API

All JSON.

| Call | What it does |
| --- | --- |
| `GET /api/state` | `{rev, sample, drops, prices, config}` |
| `POST /api/drops` | `{mode: "add" \| "replace" \| "clear", drops: [...]}` |
| `PUT /api/prices` | `{prices: {"Item name": 5000000}}` |
| `PUT /api/config` | `{config: {currency: "Alz", alertThreshold: 20000000}}` |

Changes send the header `x-admin-token` when `ADMIN_TOKEN` is set.

A drop looks like `{player, tag, item, map, date: "2026-12-18", minutes: 744, time: "12:24 PM", key}`.
