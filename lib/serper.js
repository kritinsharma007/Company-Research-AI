// Thin wrapper around Serper.dev's Google Search API.
// Docs: https://serper.dev

async function serperSearch(query, apiKey, num = 8) {
  if (!apiKey) throw new Error("Missing Serper.dev API key");

  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ q: query, num }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Serper search failed (${res.status}): ${text.slice(0, 200)}`);
  }

  return res.json();
}

// Try to find the official website for a company name using Serper's
// organic results + knowledge graph.
async function findOfficialWebsite(companyName, apiKey) {
  const data = await serperSearch(`${companyName} official website`, apiKey, 6);

  if (data.knowledgeGraph && data.knowledgeGraph.website) {
    return data.knowledgeGraph.website;
  }

  const blocked = [
    "wikipedia.org",
    "linkedin.com",
    "facebook.com",
    "twitter.com",
    "x.com",
    "instagram.com",
    "crunchbase.com",
    "youtube.com",
    "glassdoor.com",
    "indeed.com",
    "bloomberg.com",
  ];

  const organic = data.organic || [];
  for (const item of organic) {
    try {
      const host = new URL(item.link).hostname.replace("www.", "");
      if (!blocked.some((b) => host.includes(b))) {
        return item.link;
      }
    } catch (e) {
      // ignore bad urls
    }
  }

  return null;
}

// Pull together supplementary public info: contact details + a first pass
// at competitors, using plain web search rather than crawling.
async function gatherPublicInfo(companyName, apiKey) {
  const [contactRes, competitorRes] = await Promise.all([
    serperSearch(`${companyName} contact phone number address headquarters`, apiKey, 6),
    serperSearch(`${companyName} competitors alternatives`, apiKey, 8),
  ]);

  const snippets = [];
  for (const item of contactRes.organic || []) {
    if (item.snippet) snippets.push(`[Contact search] ${item.title}: ${item.snippet}`);
  }
  for (const item of competitorRes.organic || []) {
    if (item.snippet) snippets.push(`[Competitor search] ${item.title}: ${item.snippet}`);
  }

  return {
    knowledgeGraph: contactRes.knowledgeGraph || null,
    snippets,
  };
}

module.exports = { serperSearch, findOfficialWebsite, gatherPublicInfo };
