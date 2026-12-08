## 2slides MCP Server

![2slides](https://2slides.com/images/og_2slides.webp)

Expose [2slides.com](https://2slides.com) tools to MCP clients: generate PowerPoint decks
and custom-designed slides, add AI voice narration, get the finished files back as
download links, and look up how real published decks structure each slide (Slide References)
so generated decks don't look like generic AI slides.

### Sign in or use an API key
The hosted endpoint supports two ways to authenticate. Both reach the same tools on the
same account and spend the same credits.

- **Sign in (OAuth).** MCP clients that support OAuth, such as Claude, ChatGPT and Cursor,
  need no key: add the endpoint, sign in to 2slides in the browser and approve. Connected
  apps are listed, and can be disconnected, under
  [2slides.com/api?tab=keys](https://2slides.com/api?tab=keys).
- **API key.** For scripts, for clients without OAuth, and for the stdio package in this
  repository. Create a key at [2slides.com/api](https://2slides.com/api?tab=keys).

### Connect

2slides runs a hosted **Streamable HTTP** MCP endpoint, and also ships this **stdio**
package. Both expose the same 10 tools against the same account and the same credits.

|                | Streamable HTTP                     | stdio (this package)                  |
| -------------- | ----------------------------------- | ------------------------------------- |
| Setup          | one command, nothing to install     | needs Node.js 18+, npx fetches the package |
| Authentication | sign in (OAuth) or API key          | API key                               |
| Updates        | server-side, always current         | re-downloaded on your machine         |
| Runs in        | any remote-capable MCP client       | any client that can spawn a local process |

#### Option 1 — Streamable HTTP (recommended)

Anthropic's MCP docs call HTTP "the recommended option for connecting to remote MCP
servers", and 2slides is a hosted service with no local files or processes to reach, so
start here.

##### Sign in (no API key)

The endpoint is `https://2slides.com/api/mcp`. A client that supports OAuth discovers the
rest by itself, opens 2slides in your browser, and connects once you approve.

**Claude Code**

```bash
claude mcp add --transport http 2slides https://2slides.com/api/mcp
```

Then run `/mcp` inside Claude Code, pick `2slides` and sign in.

**Project config** (`.mcp.json`, shared with your team; each person signs in as themselves)

```json
{
  "mcpServers": {
    "2slides": {
      "type": "http",
      "url": "https://2slides.com/api/mcp"
    }
  }
}
```

**Claude Desktop / claude.ai**: add it as a custom connector at
[claude.ai/customize/connectors](https://claude.ai/customize/connectors) with the URL
`https://2slides.com/api/mcp`, then sign in when asked.

For client authors: the server answers an unauthenticated request with `401` and a
`WWW-Authenticate` header that points to
`https://2slides.com/.well-known/oauth-protected-resource/api/mcp`. It supports the
authorization code flow with PKCE (S256), Dynamic Client Registration and Client ID
Metadata Documents. Access tokens last one hour and are refreshed with a rotating refresh
token.

##### With an API key

Put the key in the URL, or send it as an `Authorization: Bearer` header.

**Claude Code**

```bash
claude mcp add --transport http 2slides "https://2slides.com/api/mcp?apikey=YOUR_2SLIDES_API_KEY"
```

Verify with `claude mcp list` — the server should report `✔ Connected`.

**Project config** (`.mcp.json`)

```json
{
  "mcpServers": {
    "2slides": {
      "type": "http",
      "url": "https://2slides.com/api/mcp?apikey=YOUR_2SLIDES_API_KEY"
    }
  }
}
```

#### Option 2 — stdio (local process)

Use this when the client can only spawn local processes, when the machine has no direct
route to 2slides.com, or when you want to pin and patch the server yourself. The stdio
package authenticates with an API key.

**Claude Code**

```bash
claude mcp add 2slides -e API_KEY=YOUR_2SLIDES_API_KEY -- npx -y 2slides-mcp@latest
```

**Claude Desktop** — edit `~/Library/Application Support/Claude/claude_desktop_config.json`
(`%APPDATA%\Claude\claude_desktop_config.json` on Windows):

```json
{
  "mcpServers": {
    "2slides": {
      "command": "npx",
      "args": ["-y", "2slides-mcp@latest"],
      "env": {
        "API_KEY": "YOUR_2SLIDES_API_KEY"
      }
    }
  }
}
```

The `-y` flag lets npx install the package without prompting. Fully restart Claude Desktop
afterwards; in a chat, open the tools panel and you should see the tools below.

### Available Tools

---

#### `slides_generate` (POST /api/v1/slides/generate)
Generate a PowerPoint presentation using a pre-built theme (Fast PPT). Use `themes_search` first to find a `themeId`.

- **Args:**
  - `userInput` (string, required) — presentation content
  - `themeId` (string, required) — theme ID from `themes_search`
  - `responseLanguage` (string, optional, default: `Auto`) — output language; supported values: `Auto`, `English`, `Spanish`, `Arabic`, `Portuguese`, `Indonesian`, `Japanese`, `Russian`, `Hindi`, `French`, `German`, `Greek`, `Vietnamese`, `Turkish`, `Thai`, `Polish`, `Italian`, `Korean`, `Simplified Chinese`, `Traditional Chinese`
  - `mode` (optional, default: `sync`) — `sync` returns `downloadUrl` immediately; `async` returns a `jobId` to poll with `jobs_get`
- **Credits:** 10 per page
- **Example:**
  ```json
  {
    "themeId": "st-1756528793701-fcg5fblt2",
    "userInput": "Generate a 5-slide intro to machine learning",
    "responseLanguage": "English",
    "mode": "sync"
  }
  ```

---

#### `themes_search` (GET /api/v1/themes/search)
Search pre-built themes to use with `slides_generate`.

- **Args:**
  - `query` (string, required) — search keyword (e.g. `business`, `minimal`, `dark`)
  - `limit` (number, optional, default: `10`, range: `1–100`)
- **Returns:** array of themes with `id`, `name`, `description`, `previewUrl`, `tags`
- **Credits:** free
- **Example:**
  ```json
  { "query": "business", "limit": 5 }
  ```

---

#### `jobs_get` (GET /api/v1/jobs/{jobId})
Poll a job's status and retrieve the result when ready.

- **Args:**
  - `jobId` (string, required)
- **Returns:** `jobId`, `status` (`pending` / `processing` / `success` / `failed`), `message`, `downloadUrl` (when success), `slidePageCount`, `createdAt`, `updatedAt`, `duration` (ms), `jobUrl` (Nano Banana jobs only)
- **Credits:** free
- **Note:** Poll every 20 seconds until `status` is `success` or `failed`.
- **Example:**
  ```json
  { "jobId": "D8h9VYDGdTlZ6wWSEoctF" }
  ```

---

#### `slides_create_like_this` (POST /api/v1/slides/create-like-this)
Generate slides (Nano Banana) that match the style of a reference image.

- **Args:**
  - `userInput` (string, required) — presentation content
  - `referenceImageUrl` (string, required) — URL of the style reference image
  - `responseLanguage` (string, optional, default: `Auto`)
  - `aspectRatio` (string, optional, default: `16:9`) — valid values: `1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`
  - `resolution` (string, optional, default: `2K`) — `1K`, `2K`, `4K`
  - `page` (number, optional, default: `0`) — `0` = auto-detect, `1–100` = exact page count
  - `contentDetail` (string, optional, default: `standard`) — `concise` or `standard`
  - `mode` (string, optional, default: `async`) — `async` returns `jobId`; `sync` returns `downloadUrl` immediately
- **Credits:** 100 per page (1K/2K) or 200 per page (4K)
- **Example:**
  ```json
  {
    "userInput": "Create a presentation about AI trends",
    "referenceImageUrl": "https://example.com/style-reference.jpg",
    "aspectRatio": "16:9",
    "resolution": "2K",
    "page": 5,
    "contentDetail": "standard",
    "mode": "async"
  }
  ```

---

#### `slides_create_pdf_slides` (POST /api/v1/slides/create-pdf-slides)
Generate custom-designed slides (Nano Banana) from text content without a reference image.

- **Args:**
  - `userInput` (string, required) — presentation content
  - `designStyle` (string, optional) — free-text description of the visual style; leave empty for default styling
  - `responseLanguage` (string, optional, default: `Auto`)
  - `aspectRatio` (string, optional, default: `16:9`) — valid values: `1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`
  - `resolution` (string, optional, default: `2K`) — `1K`, `2K`, `4K`
  - `page` (number, optional, default: `0`) — `0` = auto-detect, `1–100` = exact page count
  - `contentDetail` (string, optional, default: `standard`) — `concise` or `standard`
  - `mode` (string, optional, default: `async`) — `async` returns `jobId`; `sync` returns `downloadUrl` immediately
- **Credits:** 100 per page (1K/2K) or 200 per page (4K)
- **Example:**
  ```json
  {
    "userInput": "Quarterly business review for Q3 2025",
    "designStyle": "modern, dark background, bold typography",
    "aspectRatio": "16:9",
    "resolution": "2K",
    "page": 8,
    "mode": "async"
  }
  ```

---

#### `slides_generate_narration` (POST /api/v1/slides/generate-narration)
Add AI voice narration to a completed Nano Banana job (`slides_create_like_this` or `slides_create_pdf_slides` only; Fast PPT not supported). Always async — poll result with `jobs_get`.

- **Args (single speaker, `mode: "single"` default):**
  - `jobId` (string, required) — UUID of a completed Nano Banana job
  - `mode` (string, optional, default: `single`) — `single` or `multi`
  - `speakerName` (string, optional) — narrator name
  - `voice` (string, optional) — one of 30 voices (see list below)
  - `contentMode` (string, optional, default: `standard`) — `concise` or `standard`
  - `includeIntro` (boolean, optional, default: `true`)

- **Args (two speakers, `mode: "multi"`):**
  - `jobId` (string, required)
  - `mode` (string, required) — `multi`
  - `speaker1Name` (string, required)
  - `speaker2Name` (string, required)
  - `speaker1Voice` (string, optional) — voice for speaker 1
  - `speaker2Voice` (string, optional) — voice for speaker 2
  - `contentMode` (string, optional, default: `standard`) — `concise` or `standard`

- **Supported voices (30):** `Puck`, `Aoede`, `Charon`, `Kore`, `Fenrir`, `Zephyr`, `Leda`, `Orus`, `Callirrhoe`, `Autonoe`, `Enceladus`, `Iapetus`, `Umbriel`, `Algieba`, `Despina`, `Erinome`, `Algenib`, `Rasalgethi`, `Laomedeia`, `Achernar`, `Alnilam`, `Schedar`, `Gacrux`, `Pulcherrima`, `Achird`, `Zubenelgenubi`, `Vindemiatrix`, `Sadachbia`, `Sadaltager`, `Sulafat`
- **Credits:** 210 per page (10 text + 200 audio)
- **Example:**
  ```json
  {
    "jobId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "mode": "multi",
    "speaker1Name": "Alice",
    "speaker2Name": "Bob",
    "speaker1Voice": "Aoede",
    "speaker2Voice": "Puck",
    "contentMode": "standard"
  }
  ```

---

#### `slides_download_slides_pages_voices` (POST /api/v1/slides/download-slides-pages-voices)
Export slide pages and audio narration as a ZIP file. The job must be completed and have narration generated.

- **Args:**
  - `jobId` (string, required) — UUID of a job with completed narration
- **Returns:** `downloadUrl` (expires in 1 hour), `fileName`, `expiresIn` (3600 seconds)
- **ZIP contents:**
  ```
  pages/
    page_01.png, page_02.png, …
  voices/
    page_01.wav, page_02.wav, …
  transcript.txt
  ```
- **Credits:** free
- **Example:**
  ```json
  { "jobId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890" }
  ```

---

#### Slide References (Pro subscription, 0 credits)

20,000+ real slides from 500+ published decks (earnings results, investor days, research and
consulting reports), each labelled with slide type, narrative role, layout pattern and chart
types, checked by two models and reviewed by eye. Use them for **structure and layout only**;
write your own content. Overview: [2slides.com/mcp/slide-references](https://2slides.com/mcp/slide-references)

These three tools need an active 2Slides **Pro subscription** and never charge credits. Without
one, they return an error (`SUBSCRIPTION_REQUIRED`) with the link
[2slides.com/pricing](https://2slides.com/pricing).

#### `slide_references_search` (GET /api/v1/slide-references/search)
Search reviewed reference slides. At most two slides per deck.

- **Args (all optional):**
  - `slideType` — e.g. `cover`, `agenda`, `kpi_cards`, `hero_stat`, `trend_chart`, `comparison_chart`, `waterfall_bridge`, `mix_breakdown`, `financial_table`, `guidance_outlook`, `timeline_roadmap`, `process_flow`, `case_study` (33 types; an unknown value returns the full list)
  - `narrativeRole` — `opening`, `overview`, `results`, `drivers`, `strategy`, `outlook`, `evidence`, `governance_risk`, `appendix`, `closing`
  - `deckType` — `earnings_results`, `investor_day_strategy`, `company_overview`, `sustainability_esg`, `research_report`, `consulting_thought_leadership`, `product_pitch`
  - `chartType` — `bar`, `stacked_bar`, `line`, `area`, `pie_donut`, `waterfall`, `scatter_bubble`, `map`, `gauge_progress`, `table`, `icon_infographic`
  - `layoutPattern` — `centered`, `full_bleed_image`, `title_single_visual`, `two_column`, `three_column`, `grid_4plus`, `top_bottom_split`, `sidebar_main`, `dense_table`, `freeform`
  - `query` — free text, e.g. `"revenue bridge"`
  - `limit` — 1-20, default 8
- **Example:**
  ```json
  { "slideType": "waterfall_bridge", "deckType": "earnings_results", "query": "revenue bridge" }
  ```

#### `deck_structure_get` (GET /api/v1/slide-references/decks/{slug})
Sections (name, role, page range) and every page's slide type, role, layout, chart types and caption for one reference deck. Use it to plan the order of a similar deck.

- **Args:** `deckSlug` (string, required) — `deck.slug` from a search result

#### `slide_reference_get` (GET /api/v1/slide-references/decks/{slug}/pages/{page})
One reference slide in detail: title, layout description, key visual elements, slide type definition, chart types, and the layout spec measured from the deck's PPTX (element boxes 0..1, font sizes in pt, colours, type scale, palette). Returns the slide image as an image content block.

- **Args:**
  - `deckSlug` (string, required)
  - `page` (number, required, 1-based)
  - `includeImage` (boolean, optional, default `true`) — set `false` to save context

---

### Typical Workflows

**Fast PPT (theme-based PowerPoint):**
1. `themes_search` → get a `themeId`
2. `slides_generate` (sync) → get `downloadUrl` directly

**Nano Banana (custom-designed slides):**
1. `slides_create_like_this` or `slides_create_pdf_slides` (async) → get `jobId`
2. `jobs_get` (poll every 20s) → get `downloadUrl` when `status: "success"`

**Nano Banana with narration:**
1. `slides_create_like_this` or `slides_create_pdf_slides` → get `jobId`
2. `jobs_get` → wait for slides to complete
3. `slides_generate_narration` → get narration `jobId`
4. `jobs_get` → wait for narration to complete
5. `slides_download_slides_pages_voices` → get ZIP download link

**A deck that doesn't look AI-made (Pro):**
1. `slide_references_search` → real slides for the hardest pages (KPI cards, bridges, guidance, tables)
2. `deck_structure_get` → section order of a comparable real deck
3. `slide_reference_get` → layout spec and image of the slide to emulate
4. Generate with `slides_create_pdf_slides` (describe the structure in `designStyle`) or `slides_create_like_this` (`referenceImageUrl` = the reference's `previewImageUrl`)

---

### Troubleshooting (Claude Desktop)
- If tools don't appear in Claude, verify the config path is absolute and restart the app.
- Check Claude MCP logs:
```bash
tail -n 50 -f ~/Library/Logs/Claude/mcp*.log
```
- For stdio MCP servers, avoid logging to stdout; this server only logs errors to stderr.

### References
- Build an MCP server (official docs): https://modelcontextprotocol.io/docs/develop/build-server
- 2slides API docs: https://2slides.com/api
- Slide References: https://2slides.com/mcp/slide-references
- 2slides: https://2slides.com
- 2slides Templates: https://2slides.com/templates
