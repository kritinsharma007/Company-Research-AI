# Company Research AI

An AI-powered company research assistant. Give it a company name or a website
URL and it searches, crawls, and analyzes the company using AI, then produces
a downloadable PDF report — with an optional Discord bot integration that
auto-delivers the report after each run.

Built as a single Next.js app (frontend + serverless API routes) so it
deploys as one unit.

## Tech stack

| Concern | Choice |
|---|---|
| Framework | Next.js 14 (Pages Router), React 18 |
| Search | [Serper.dev](https://serper.dev) (Google Search API) |
| AI | [OpenRouter](https://openrouter.ai) — any model the user picks |
| Crawling | Native `fetch` + `cheerio` (no headless browser, so it runs fine on serverless) |
| PDF | `jsPDF`, generated client-side from the structured AI result |
| Discord | Discord Bot HTTP API (`POST /channels/{id}/messages` with a file attachment) |
| Storage | None — no DB, no auth, all state lives in the browser session |

## How it meets the requirements

- **Company Research** — accepts a name or URL (`pages/api/research.js` detects
  which). For a name, `lib/serper.js#findOfficialWebsite` uses Serper's
  knowledge graph / organic results (filtering out Wikipedia, LinkedIn, etc.)
  to resolve the official site first.
- **Website Crawling** — `lib/crawler.js` fetches the homepage, discovers
  internal links matching about/products/services/solutions/contact/pricing,
  skips login/cart/legal/binary links, de-dupes by URL and by near-identical
  content, and caps pages/content size to keep prompts reasonable.
- **Search Integration** — Serper is used both to resolve the official site
  and to gather supplementary public info (contact details, competitor
  candidates) via `lib/serper.js#gatherPublicInfo`.
- **AI Integration** — `lib/openrouter.js` sends crawled text + search
  snippets to OpenRouter with a strict JSON-output system prompt, and the
  sidebar lets you pick/type any OpenRouter model string.
- **Competitor Analysis** — the AI is asked for 3-5 real competitors
  (name + website) grounded in the crawled/search context.
- **Chat-style interface** — single input for name or URL, animated progress
  steps while researching, results rendered as a report card.
- **PDF Generation** — `lib/pdfGenerator.js` builds a one-click-downloadable
  PDF client-side with jsPDF, matching the required fields.
- **Discord Integration (bonus)** — a Discord tab in the sidebar for Bot
  Token + Channel ID + applicant name/email. After a report is generated, if
  those are filled in, `pages/api/discord.js` auto-posts a message with the
  applicant/company summary and the PDF as an attachment.

## Local setup

```bash
npm install
npm run dev
```

Open http://localhost:3000, then in the sidebar:
1. Switch to the **API** tab and paste your OpenRouter key and Serper.dev key.
2. (Optional) Switch to the **Discord** tab and paste a bot token + channel ID
   to enable auto-delivery.
3. Enter a company name or URL and hit **Research**.

## Environment variables

None are required — by design, API keys are entered directly in the sidebar
and kept only in browser memory for the session (never written to a database,
per the assignment's "no permanent storage" requirement). See
`.env.local.example` if you'd rather wire in your own defaults for local
testing.

## Deploying (Vercel)

1. Push this folder to a new GitHub repo.
2. Go to https://vercel.com/new, import the repo, keep the defaults
   (Framework Preset: Next.js), and click **Deploy**.
3. No environment variables need to be set for the app to work — keys are
   entered in the UI at runtime.

Or via CLI, from this folder:

```bash
npm i -g vercel
vercel --prod
```

## Discord bot setup (for the bonus feature)

1. Create an application at https://discord.com/developers/applications,
   add a Bot, and copy its token.
2. Invite the bot to your server with the `bot` scope and
   `Send Messages` + `Attach Files` permissions.
3. Copy the target channel's ID (enable Developer Mode in Discord settings
   to see "Copy Channel ID" in the channel's context menu).
4. Paste both into the app's Discord tab.

## Known limitations / next steps

- Crawling is limited to 6 pages per site and skips JS-rendered content
  (no headless browser) to stay fast and serverless-friendly — sites that
  render all content client-side may yield thinner results.
- No caching layer yet; re-researching the same company re-runs the full
  pipeline. Adding a short-lived in-memory/edge cache would cut latency and
  Serper/OpenRouter usage for repeated lookups.
- Competitor websites are AI-suggested from crawled/search context rather
  than independently verified.
