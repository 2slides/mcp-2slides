import dotenv from 'dotenv';
import { z } from 'zod';
import fetch from 'node-fetch';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// Constants
const API_BASE_URL = 'https://2slides.com';
// quiet: true is required, not cosmetic. On a stdio MCP server stdout carries the
// JSON-RPC stream, and dotenv >=17 prints a banner there on every start, which
// corrupts the first message a client reads.
dotenv.config({ quiet: true });
const API_KEY = process.env.API_KEY ?? '';

if (!API_KEY) {
  // eslint-disable-next-line no-console
  console.error('Missing API_KEY in environment. Create .env and set API_KEY=...');
}

// Initialize MCP server
const mcp = new McpServer({ name: '2slides-mcp', version: '0.3.0' });

// Shared valid values
const ASPECT_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'] as const;
const RESOLUTIONS = ['1K', '2K', '4K'] as const;
// All 30 supported voices
const VOICES = [
  'Puck', 'Aoede', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Leda', 'Orus',
  'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba',
  'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar',
  'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi',
  'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat',
] as const;

// Tool: slides_generate -> POST /api/v1/slides/generate
const GenerateArgs = {
  userInput: z.string().min(1),
  themeId: z.string().min(1),
  // responseLanguage is optional; default is "Auto"
  responseLanguage: z.string().optional(),
  // mode: 'sync' (default) | 'async'
  mode: z.enum(['sync', 'async']).optional(),
};

mcp.tool(
  'slides_generate',
  "Generate a PowerPoint presentation using pre-built themes (Fast PPT). Use themes_search first to get a themeId. mode='sync' (default) returns downloadUrl immediately; mode='async' returns a jobId to poll with jobs_get. responseLanguage defaults to 'Auto' (auto-detect); supported values: Auto, English, Spanish, Arabic, Portuguese, Indonesian, Japanese, Russian, Hindi, French, German, Greek, Vietnamese, Turkish, Thai, Polish, Italian, Korean, Simplified Chinese, Traditional Chinese. Credits: 10 per page.",
  GenerateArgs,
  async (args: any, _extra: any) => {
    const { themeId, userInput, responseLanguage, mode = 'sync' } = args as z.infer<z.ZodObject<typeof GenerateArgs>>;
    const url = `${API_BASE_URL}/api/v1/slides/generate`;
    const body: Record<string, any> = { themeId, userInput, mode };
    if (responseLanguage) body.responseLanguage = responseLanguage;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// Tool: jobs_get -> GET /api/v1/jobs/{job-id}
const JobArgs = { jobId: z.string().min(1) };

mcp.tool(
  'jobs_get',
  "Get job status and result by jobId. Poll every 20 seconds until status is 'success' or 'failed'. Response fields: jobId, status (pending/processing/success/failed), message, downloadUrl (when success), slidePageCount, createdAt, updatedAt, duration (ms), jobUrl (Nano Banana jobs only). Free — no credits charged.",
  JobArgs,
  async (args: any, _extra: any) => {
    const { jobId } = args as z.infer<z.ZodObject<typeof JobArgs>>;
    const url = `${API_BASE_URL}/api/v1/jobs/${encodeURIComponent(jobId)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// Tool: themes_search -> GET /api/v1/themes/search
const ThemesSearchArgs = {
  query: z.string().min(1),
  // limit: default 10, range 1-100
  limit: z.number().int().min(1).max(100).optional(),
};

mcp.tool(
  'themes_search',
  "Search pre-built themes for slides_generate (Fast PPT). Returns theme objects with id, name, description, previewUrl, and tags. Use the returned id as themeId in slides_generate. limit defaults to 10, max 100. Free — no credits charged.",
  ThemesSearchArgs,
  async (args: any, _extra: any) => {
    const { query, limit } = args as z.infer<z.ZodObject<typeof ThemesSearchArgs>>;
    const search = new URLSearchParams({ query });
    if (typeof limit === 'number') search.set('limit', String(limit));
    const url = `${API_BASE_URL}/api/v1/themes/search?${search.toString()}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// Tool: slides_create_like_this -> POST /api/v1/slides/create-like-this
const CreateLikeThisArgs = {
  userInput: z.string().min(1),
  referenceImageUrl: z.string().min(1),
  responseLanguage: z.string().optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).optional(),
  resolution: z.enum(RESOLUTIONS).optional(),
  // page: 0 = auto-detect, 1-100 = exact count; default 0
  page: z.number().int().min(0).max(100).optional(),
  // contentDetail: default 'standard'
  contentDetail: z.enum(['concise', 'standard']).optional(),
  // mode: default 'async'
  mode: z.enum(['sync', 'async']).optional(),
};

mcp.tool(
  'slides_create_like_this',
  "Generate slides (Nano Banana) that match the style of a reference image. mode defaults to 'async' — returns jobId to poll with jobs_get; 'sync' returns downloadUrl immediately. aspectRatio valid values: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9 (default), 21:9. resolution: '1K', '2K' (default), '4K'. page: 0=auto-detect (default), 1-100=exact count. contentDetail: 'concise' or 'standard' (default). responseLanguage defaults to 'Auto'. Credits: 100 per page (1K/2K) or 200 per page (4K).",
  CreateLikeThisArgs,
  async (args: any, _extra: any) => {
    const {
      userInput,
      referenceImageUrl,
      responseLanguage,
      aspectRatio,
      resolution,
      page,
      contentDetail,
      mode,
    } = args as z.infer<z.ZodObject<typeof CreateLikeThisArgs>>;
    const url = `${API_BASE_URL}/api/v1/slides/create-like-this`;
    const body: Record<string, any> = { userInput, referenceImageUrl };
    if (responseLanguage) body.responseLanguage = responseLanguage;
    if (aspectRatio) body.aspectRatio = aspectRatio;
    if (resolution) body.resolution = resolution;
    if (typeof page === 'number') body.page = page;
    if (contentDetail) body.contentDetail = contentDetail;
    if (mode) body.mode = mode;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// Tool: slides_create_pdf_slides -> POST /api/v1/slides/create-pdf-slides
const CreatePdfSlidesArgs = {
  userInput: z.string().min(1),
  designStyle: z.string().optional(),
  responseLanguage: z.string().optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).optional(),
  resolution: z.enum(RESOLUTIONS).optional(),
  // page: 0 = auto-detect, 1-100 = exact count; default 0
  page: z.number().int().min(0).max(100).optional(),
  // contentDetail: default 'standard'
  contentDetail: z.enum(['concise', 'standard']).optional(),
  // mode: default 'async'
  mode: z.enum(['sync', 'async']).optional(),
};

mcp.tool(
  'slides_create_pdf_slides',
  "Generate custom-designed slides (Nano Banana) from text content without a reference image. mode defaults to 'async' — returns jobId to poll with jobs_get; 'sync' returns downloadUrl immediately. designStyle is optional free-text describing the visual style (leave empty for default styling). aspectRatio valid values: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9 (default), 21:9. resolution: '1K', '2K' (default), '4K'. page: 0=auto-detect (default), 1-100=exact count. contentDetail: 'concise' or 'standard' (default). responseLanguage defaults to 'Auto'. Credits: 100 per page (1K/2K) or 200 per page (4K).",
  CreatePdfSlidesArgs,
  async (args: any, _extra: any) => {
    const {
      userInput,
      designStyle,
      responseLanguage,
      aspectRatio,
      resolution,
      page,
      contentDetail,
      mode,
    } = args as z.infer<z.ZodObject<typeof CreatePdfSlidesArgs>>;
    const url = `${API_BASE_URL}/api/v1/slides/create-pdf-slides`;
    const body: Record<string, any> = { userInput };
    if (designStyle) body.designStyle = designStyle;
    if (responseLanguage) body.responseLanguage = responseLanguage;
    if (aspectRatio) body.aspectRatio = aspectRatio;
    if (resolution) body.resolution = resolution;
    if (typeof page === 'number') body.page = page;
    if (contentDetail) body.contentDetail = contentDetail;
    if (mode) body.mode = mode;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// Tool: slides_generate_narration -> POST /api/v1/slides/generate-narration
const GenerateNarrationArgs = {
  jobId: z.string().min(1),
  // mode: 'single' (default) | 'multi'
  mode: z.enum(['single', 'multi']).optional(),
  // Single-speaker fields (mode='single')
  speakerName: z.string().optional(),
  voice: z.enum(VOICES).optional(),
  contentMode: z.enum(['concise', 'standard']).optional(),
  includeIntro: z.boolean().optional(),
  // Multi-speaker fields (mode='multi'); speaker1Name and speaker2Name are required when mode='multi'
  speaker1Name: z.string().optional(),
  speaker2Name: z.string().optional(),
  speaker1Voice: z.enum(VOICES).optional(),
  speaker2Voice: z.enum(VOICES).optional(),
};

mcp.tool(
  'slides_generate_narration',
  "Add AI voice narration to a completed Nano Banana job (slides_create_like_this or slides_create_pdf_slides only; Fast PPT not supported). Async only — poll result with jobs_get. mode='single' (default): one narrator (speakerName, voice, contentMode, includeIntro). mode='multi': two narrators (speaker1Name and speaker2Name are required; speaker1Voice, speaker2Voice, contentMode optional). contentMode: 'concise' or 'standard' (default). includeIntro: true (default) or false. All 30 supported voices: Puck, Aoede, Charon, Kore, Fenrir, Zephyr, Leda, Orus, Callirrhoe, Autonoe, Enceladus, Iapetus, Umbriel, Algieba, Despina, Erinome, Algenib, Rasalgethi, Laomedeia, Achernar, Alnilam, Schedar, Gacrux, Pulcherrima, Achird, Zubenelgenubi, Vindemiatrix, Sadachbia, Sadaltager, Sulafat. Credits: 210 per page (10 text + 200 audio).",
  GenerateNarrationArgs,
  async (args: any, _extra: any) => {
    const {
      jobId,
      mode = 'single',
      speakerName,
      voice,
      contentMode,
      includeIntro,
      speaker1Name,
      speaker2Name,
      speaker1Voice,
      speaker2Voice,
    } = args as z.infer<z.ZodObject<typeof GenerateNarrationArgs>>;
    const url = `${API_BASE_URL}/api/v1/slides/generate-narration`;
    const body: Record<string, any> = { jobId, mode };
    if (mode === 'multi') {
      if (speaker1Name) body.speaker1Name = speaker1Name;
      if (speaker2Name) body.speaker2Name = speaker2Name;
      if (speaker1Voice) body.speaker1Voice = speaker1Voice;
      if (speaker2Voice) body.speaker2Voice = speaker2Voice;
      if (contentMode) body.contentMode = contentMode;
    } else {
      if (speakerName) body.speakerName = speakerName;
      if (voice) body.voice = voice;
      if (contentMode) body.contentMode = contentMode;
      if (typeof includeIntro === 'boolean') body.includeIntro = includeIntro;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// Tool: slides_download_slides_pages_voices -> POST /api/v1/slides/download-slides-pages-voices
const DownloadPagesVoicesArgs = {
  jobId: z.string().min(1),
};

mcp.tool(
  'slides_download_slides_pages_voices',
  "Export slide pages and audio narration as a ZIP file. The job must be completed and have narration generated (slides_generate_narration). ZIP contains: pages/ (page_01.png, page_02.png, …), voices/ (page_01.wav, page_02.wav, …), transcript.txt. Returns downloadUrl (expires in 1 hour), fileName, and expiresIn (3600 seconds). Free — no credits charged.",
  DownloadPagesVoicesArgs,
  async (args: any, _extra: any) => {
    const { jobId } = args as z.infer<z.ZodObject<typeof DownloadPagesVoicesArgs>>;
    const url = `${API_BASE_URL}/api/v1/slides/download-slides-pages-voices`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ jobId }),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: true,
      };
    }
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Slide References ───────────────────────────────────────────────────────────
// Real, reviewed slides from published decks as structure references. Same three
// tools as the hosted server (https://2slides.com/api/mcp), backed by the REST API
// /api/v1/slide-references/*. Requires an active 2Slides Pro subscription; no credits
// are charged. Filter values are listed in the descriptions but accepted as free
// strings, so an older install keeps working when the taxonomy grows (the API
// answers an unknown value with the full list).
const SLIDE_TYPES = 'cover, agenda, section_divider, disclaimer, executive_summary, company_snapshot, kpi_cards, hero_stat, trend_chart, comparison_chart, waterfall_bridge, mix_breakdown, chart_dashboard, financial_table, reconciliation_table, data_table, guidance_outlook, strategy_pillars, framework_diagram, process_flow, timeline_roadmap, progress_update, market_landscape, portfolio_overview, geographic_map, org_structure, product_showcase, case_study, team_people, quote_statement, image_with_text, text_heavy, closing';
const NARRATIVE_ROLES = 'opening, overview, results, drivers, strategy, outlook, evidence, governance_risk, appendix, closing';
const DECK_TYPES = 'earnings_results, investor_day_strategy, company_overview, sustainability_esg, research_report, consulting_thought_leadership, product_pitch';
const CHART_TYPES = 'bar, stacked_bar, line, area, pie_donut, waterfall, scatter_bubble, map, gauge_progress, table, icon_infographic';
const LAYOUT_PATTERNS = 'centered, full_bleed_image, title_single_visual, two_column, three_column, grid_4plus, top_bottom_split, sidebar_main, dense_table, freeform';
const SUBSCRIPTION_NOTE = 'Requires an active 2Slides Pro subscription (no credits charged); without one the call returns a SUBSCRIPTION_REQUIRED error with the link https://2slides.com/pricing — tell the user to subscribe, then call again with the same API key.';

async function slideReferencesGet(path: string, params: Record<string, string | number | undefined> = {}) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') search.set(k, String(v));
  const qs = search.toString();
  const res = await fetch(`${API_BASE_URL}/api/v1/slide-references${path}${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${API_KEY}` },
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = { success: false, error: `HTTP ${res.status}` };
  }
  return { ok: res.ok && body?.success !== false, body };
}

function slideReferencesError(body: any) {
  // 403 SUBSCRIPTION_REQUIRED carries a ready-to-relay message and upgradeUrl.
  const text = body?.code === 'SUBSCRIPTION_REQUIRED'
    ? `${body.error}\nUpgrade: ${body.upgradeUrl || 'https://2slides.com/pricing'}`
    : JSON.stringify(body, null, 2);
  return { content: [{ type: 'text' as const, text }], isError: true };
}

const SlideReferencesSearchArgs = {
  slideType: z.string().optional().describe(`Kind of slide: ${SLIDE_TYPES}.`),
  narrativeRole: z.string().optional().describe(`Job the slide does in the story: ${NARRATIVE_ROLES}.`),
  deckType: z.string().optional().describe(`Kind of deck the slide comes from: ${DECK_TYPES}.`),
  chartType: z.string().optional().describe(`A chart or visual form the slide must contain: ${CHART_TYPES}.`),
  layoutPattern: z.string().optional().describe(`Overall composition: ${LAYOUT_PATTERNS}.`),
  query: z.string().optional().describe('Free text ranked against captions, titles, layout descriptions and deck names, e.g. "revenue bridge", "three big numbers", "timeline". Combine with slideType for best results.'),
  limit: z.number().int().min(1).max(20).optional().describe('Maximum results (1-20), at most two slides per deck. Default 8.'),
};

mcp.tool(
  'slide_references_search',
  `Find real slides from published decks (earnings, investor days, research reports, consulting, ESG) to use as structure references before designing a slide or deck, so the result does not look like generic AI slides. Every result has been machine double-checked and visually reviewed. Filter by slideType, narrativeRole, deckType, chartType, layoutPattern and/or free text. Returns per slide: deck, page, title, slideType, narrativeRole, layoutPattern, chartTypes, a one-line caption of the reusable pattern, layoutDescription, layoutSummary (type scale in pt, palette, column starts, element counts) and previewImageUrl. ${SUBSCRIPTION_NOTE} Follow up with slide_reference_get for the full layout spec or deck_structure_get for how a whole deck is ordered. Use references for structure only: write your own content.`,
  SlideReferencesSearchArgs,
  async (args: any, _extra: any) => {
    const a = args as z.infer<z.ZodObject<typeof SlideReferencesSearchArgs>>;
    const { ok, body } = await slideReferencesGet('/search', {
      slideType: a.slideType,
      narrativeRole: a.narrativeRole,
      deckType: a.deckType,
      chartType: a.chartType,
      layoutPattern: a.layoutPattern,
      query: a.query,
      limit: a.limit,
    });
    if (!ok) return slideReferencesError(body);
    return { content: [{ type: 'text', text: JSON.stringify(body.data?.results ?? [], null, 2) }] };
  }
);

const DeckStructureArgs = {
  deckSlug: z.string().min(1).describe('Deck slug from slide_references_search (deck.slug).'),
};

mcp.tool(
  'deck_structure_get',
  `Get the narrative structure of one reviewed reference deck: deck type, its sections (name, role, page range) and every page's slideType, narrativeRole, layoutPattern, chartTypes and caption. Use it to plan the order and mix of slides for a similar deck. ${SUBSCRIPTION_NOTE} deckSlug comes from slide_references_search results.`,
  DeckStructureArgs,
  async (args: any, _extra: any) => {
    const { deckSlug } = args as z.infer<z.ZodObject<typeof DeckStructureArgs>>;
    const { ok, body } = await slideReferencesGet(`/decks/${encodeURIComponent(deckSlug)}`);
    if (!ok) return slideReferencesError(body);
    return { content: [{ type: 'text', text: JSON.stringify(body.data, null, 2) }] };
  }
);

const SlideReferenceArgs = {
  deckSlug: z.string().min(1).describe('Deck slug from slide_references_search (deck.slug).'),
  page: z.number().int().min(1).describe('Page number within the deck (1-based).'),
  includeImage: z.boolean().optional().describe('Also return the slide image as an image content block (default true). Set false to save context.'),
};

mcp.tool(
  'slide_reference_get',
  `Get everything known about one reference slide so you can design an original slide with the same structure: title, a description of its content and layout, key visual elements, slide type with its definition, narrative role, chart types, and layoutSpec — normalised (0..1) element boxes with kind, font size in pt and colours, plus type scale and palette, extracted from the deck's PPTX (null when the deck has none; charts are pictures there, so rely on layoutDescription and the image for chart form). Also returns the slide image itself (image content block) unless includeImage is false. ${SUBSCRIPTION_NOTE}`,
  SlideReferenceArgs,
  async (args: any, _extra: any) => {
    const { deckSlug, page, includeImage = true } = args as z.infer<z.ZodObject<typeof SlideReferenceArgs>>;
    const { ok, body } = await slideReferencesGet(
      `/decks/${encodeURIComponent(deckSlug)}/pages/${page}`,
      includeImage ? { includeImage: 'true' } : {}
    );
    if (!ok) return slideReferencesError(body);
    const { image, ...ref } = body.data ?? {};
    const content: any[] = [{ type: 'text', text: JSON.stringify(ref, null, 2) }];
    if (includeImage && image?.data) content.push({ type: 'image', data: image.data, mimeType: image.mimeType || 'image/webp' });
    return { content };
  }
);

// Start server over stdio
const transport = new StdioServerTransport();
mcp.connect(transport).catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('MCP server error', err);
  process.exit(1);
});
