const { findOfficialWebsite, gatherPublicInfo } = require("../../lib/serper");
const { crawlSite } = require("../../lib/crawler");
const { generateInsights } = require("../../lib/openrouter");

function looksLikeUrl(input) {
  return /^https?:\/\//i.test(input) || /^[a-z0-9-]+\.[a-z]{2,}(\/|$)/i.test(input.trim());
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { input, openrouterKey, serperKey, model } = req.body || {};

  if (!input || !input.trim()) {
    return res.status(400).json({ error: "Please provide a company name or website URL." });
  }
  if (!serperKey) {
    return res.status(400).json({ error: "Missing Serper.dev API key. Add it in the API tab." });
  }
  if (!openrouterKey) {
    return res.status(400).json({ error: "Missing OpenRouter API key. Add it in the API tab." });
  }

  const trimmed = input.trim();

  try {
    let website;
    let companyNameGuess = trimmed;

    if (looksLikeUrl(trimmed)) {
      website = trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
      companyNameGuess = new URL(website).hostname.replace("www.", "").split(".")[0];
    } else {
      website = await findOfficialWebsite(trimmed, serperKey);
      if (!website) {
        return res.status(404).json({
          error: `Couldn't find an official website for "${trimmed}". Try entering the URL directly.`,
        });
      }
    }

    const [crawlResult, publicInfo] = await Promise.all([
      crawlSite(website, 6),
      gatherPublicInfo(companyNameGuess, serperKey).catch(() => ({ knowledgeGraph: null, snippets: [] })),
    ]);

    if (crawlResult.error && crawlResult.pages.length === 0 && publicInfo.snippets.length === 0) {
      return res.status(502).json({
        error: `Could not reach ${website} and no public info was found. Please check the URL.`,
      });
    }

    const insights = await generateInsights({
      companyName: companyNameGuess,
      crawledPages: crawlResult.pages,
      publicSnippets: publicInfo.snippets,
      apiKey: openrouterKey,
      model,
    });

    // Fill gaps from Serper's knowledge graph if the AI came back empty-handed.
    if ((!insights.phone || insights.phone === "Not publicly listed") && publicInfo.knowledgeGraph?.phone) {
      insights.phone = publicInfo.knowledgeGraph.phone;
    }
    if ((!insights.address || insights.address === "Not publicly listed") && publicInfo.knowledgeGraph?.address) {
      insights.address = publicInfo.knowledgeGraph.address;
    }
    if (!insights.website) insights.website = website;

    return res.status(200).json({
      result: insights,
      meta: {
        pagesCrawled: crawlResult.pages.map((p) => p.url),
      },
    });
  } catch (err) {
    console.error("Research error:", err);
    return res.status(500).json({ error: err.message || "Something went wrong during research." });
  }
}
