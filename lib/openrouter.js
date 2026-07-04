// Wrapper around OpenRouter's chat completions endpoint.
// Docs: https://openrouter.ai/docs

const SYSTEM_PROMPT = `You are a company research analyst working for a consultancy.
You will be given raw text scraped from a company's website plus snippets from
public web search results. Using ONLY that material (do not invent facts),
produce a single JSON object with this exact shape and nothing else - no markdown
fences, no commentary:

{
  "companyName": string,
  "website": string,
  "phone": string,          // "Not publicly listed" if unknown
  "address": string,        // "Not publicly listed" if unknown
  "products": string[],     // key products / services, 3-8 items
  "painPoints": string[],   // 3-5 plausible business pain points inferred from their
                             // market position, product mix and competitive pressure
  "summary": string,        // 2-3 sentence company overview
  "competitors": [
    { "name": string, "website": string }
  ]                          // 3-5 real competitors in the same industry/country
}

Return strictly valid JSON. Do not wrap it in backticks.`;

async function generateInsights({ companyName, crawledPages, publicSnippets, apiKey, model }) {
  if (!apiKey) throw new Error("Missing OpenRouter API key");

  const crawledText = crawledPages
    .map((p) => `--- Page: ${p.url} (${p.title}) ---\n${p.text}`)
    .join("\n\n")
    .slice(0, 18000); // keep prompt a reasonable size across models

  const publicText = publicSnippets.join("\n").slice(0, 4000);

  const userPrompt = `Company name (as provided by the user): ${companyName}

CRAWLED WEBSITE CONTENT:
${crawledText || "(no content could be crawled)"}

PUBLIC SEARCH SNIPPETS:
${publicText || "(none found)"}

Now produce the JSON object described in your instructions.`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://relu-ai-dev-hiring.vercel.app",
      "X-Title": "Company Research AI",
    },
    body: JSON.stringify({
      model: model || "openai/gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.4,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenRouter request failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content || "";

  return parseModelJson(raw);
}

function parseModelJson(raw) {
  // Models occasionally wrap JSON in ```json fences despite instructions - strip them.
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("AI response did not contain valid JSON");
  }
  const jsonSlice = cleaned.slice(start, end + 1);
  return JSON.parse(jsonSlice);
}

module.exports = { generateInsights };
