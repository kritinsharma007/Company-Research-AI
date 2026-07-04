const cheerio = require("cheerio");

const KEYWORDS = [
  "about",
  "product",
  "service",
  "solution",
  "contact",
  "pricing",
  "plans",
];

const IGNORE_PATTERNS = [
  "login",
  "signin",
  "sign-in",
  "signup",
  "sign-up",
  "register",
  "account",
  "cart",
  "checkout",
  "privacy",
  "terms",
  "cookie",
  ".pdf",
  ".jpg",
  ".png",
  ".svg",
  ".zip",
  "javascript:",
  "mailto:",
  "tel:",
];

function normalizeUrl(href, base) {
  try {
    const u = new URL(href, base);
    u.hash = "";
    // strip trailing slash for de-duping purposes
    let s = u.toString();
    if (s.endsWith("/")) s = s.slice(0, -1);
    return s;
  } catch (e) {
    return null;
  }
}

async function fetchPage(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; CompanyResearchBot/1.0; +https://relu-ai-dev-hiring.vercel.app)",
      },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return null;
    return await res.text();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractText($) {
  $("script, style, noscript, svg, iframe").remove();
  const text = $("body").text().replace(/\s+/g, " ").trim();
  return text.slice(0, 6000); // cap per-page content sent to the LLM
}

function discoverLinks($, baseUrl) {
  const found = new Set();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    const lower = href.toLowerCase();
    if (IGNORE_PATTERNS.some((p) => lower.includes(p))) return;

    const abs = normalizeUrl(href, baseUrl);
    if (!abs) return;

    let host;
    try {
      host = new URL(abs).hostname.replace("www.", "");
    } catch (e) {
      return;
    }
    const baseHost = new URL(baseUrl).hostname.replace("www.", "");
    if (host !== baseHost) return; // stay on the same site

    const isKeywordMatch = KEYWORDS.some((k) => lower.includes(k));
    if (isKeywordMatch) found.add(abs);
  });
  return Array.from(found);
}

// Crawl a website: fetch the homepage, discover a handful of important
// internal pages (about/products/services/contact/pricing...), dedupe,
// and extract meaningful text content for downstream AI analysis.
async function crawlSite(startUrl, maxPages = 6) {
  const normalizedStart = startUrl.startsWith("http") ? startUrl : `https://${startUrl}`;
  const visited = new Set();
  const pages = [];

  const homeHtml = await fetchPage(normalizedStart);
  if (!homeHtml) {
    return { pages: [], error: "Could not reach the website" };
  }

  const $home = cheerio.load(homeHtml);
  const homeUrlNormalized = normalizeUrl(normalizedStart, normalizedStart);
  visited.add(homeUrlNormalized);
  pages.push({ url: normalizedStart, title: $home("title").first().text().trim(), text: extractText($home) });

  const candidateLinks = discoverLinks($home, normalizedStart).slice(0, maxPages * 2);

  for (const link of candidateLinks) {
    if (pages.length >= maxPages) break;
    if (visited.has(link)) continue;
    visited.add(link);

    const html = await fetchPage(link);
    if (!html) continue;
    const $ = cheerio.load(html);
    const text = extractText($);
    if (text.length < 40) continue; // skip near-empty / duplicate shells

    // simple duplicate-content guard: skip if identical to a page we already have
    const isDuplicate = pages.some((p) => p.text.slice(0, 300) === text.slice(0, 300));
    if (isDuplicate) continue;

    pages.push({ url: link, title: $("title").first().text().trim(), text });
  }

  return { pages, error: null };
}

module.exports = { crawlSite };
