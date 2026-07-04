import { useState, useRef } from "react";
import { generateReportPdf, pdfToBase64 } from "../lib/pdfGenerator";

const SAMPLE_CHIPS = ["stripe.com", "Tesla", "Microsoft", "OpenAI"];

const MODEL_OPTIONS = [
  "openrouter/free", // OpenRouter's own router - auto-picks an available free model, no credits needed
  "openai/gpt-4o-mini",
  "anthropic/claude-3.5-sonnet",
  "google/gemini-flash-1.5",
  "deepseek/deepseek-chat-v3-0324:free",
];

const LOADING_STEPS = [
  "Searching Serper.dev for the official site...",
  "Crawling key pages (about, products, contact)...",
  "Gathering public info & competitor signals...",
  "Asking the AI model for insights...",
];

export default function Home() {
  const [tab, setTab] = useState("api");

  // API config
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [serperKey, setSerperKey] = useState("");
  const [model, setModel] = useState(MODEL_OPTIONS[0]);

  // Discord config
  const [botToken, setBotToken] = useState("");
  const [channelId, setChannelId] = useState("");
  const [applicantName, setApplicantName] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [discordSaved, setDiscordSaved] = useState(false);

  // Research state
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [sentToDiscord, setSentToDiscord] = useState(false);
  const [sendingToDiscord, setSendingToDiscord] = useState(false);

  const stepTimer = useRef(null);
  const pdfDocRef = useRef(null);

  function saveDiscordConfig() {
    setDiscordSaved(true);
    setTimeout(() => setDiscordSaved(false), 2000);
  }

  async function runResearch(overrideInput) {
    const query = (overrideInput ?? input).trim();
    if (!query) return;

    setStatus("loading");
    setError("");
    setResult(null);
    setSentToDiscord(false);
    setLoadingStepIdx(0);

    stepTimer.current = setInterval(() => {
      setLoadingStepIdx((i) => Math.min(i + 1, LOADING_STEPS.length - 1));
    }, 2200);

    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: query, openrouterKey, serperKey, model }),
      });
      const data = await res.json();

      clearInterval(stepTimer.current);

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        setStatus("error");
        return;
      }

      setResult(data.result);
      const doc = generateReportPdf(data.result);
      pdfDocRef.current = doc;
      setStatus("done");

      // Bonus: auto-send to Discord if configured
      if (botToken && channelId) {
        sendToDiscord(data.result, doc);
      }
    } catch (err) {
      clearInterval(stepTimer.current);
      setError(err.message || "Network error - please try again.");
      setStatus("error");
    }
  }

  async function sendToDiscord(researchResult, doc) {
    setSendingToDiscord(true);
    try {
      const base64 = pdfToBase64(doc);
      const res = await fetch("/api/discord", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken,
          channelId,
          applicantName,
          applicantEmail,
          companyName: researchResult.companyName,
          companyWebsite: researchResult.website,
          pdfBase64: base64,
          fileName: `${(researchResult.companyName || "company").replace(/\s+/g, "-").toLowerCase()}-research-report.pdf`,
        }),
      });
      if (res.ok) setSentToDiscord(true);
    } catch (e) {
      // non-fatal - the report is still downloadable manually
    } finally {
      setSendingToDiscord(false);
    }
  }

  function downloadPdf() {
    if (!pdfDocRef.current) return;
    const name = `${(result?.companyName || "company").replace(/\s+/g, "-").toLowerCase()}-research-report.pdf`;
    pdfDocRef.current.save(name);
  }

  function handleComposerKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      runResearch();
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">R</div>
          <div>
            <div className="brand-name">Relu Consultancy</div>
            <div className="brand-sub">COMPANY INTELLIGENCE</div>
          </div>
        </div>

        <button
          className="btn-new"
          onClick={() => {
            setInput("");
            setResult(null);
            setStatus("idle");
            setError("");
          }}
        >
          + New Research
        </button>

        <div className="tabs">
          <button className={`tab ${tab === "api" ? "active" : ""}`} onClick={() => setTab("api")}>
            API
          </button>
          <button className={`tab ${tab === "discord" ? "active" : ""}`} onClick={() => setTab("discord")}>
            DISCORD
          </button>
        </div>

        {tab === "api" && (
          <>
            <div className="field">
              <label className="field-label">OPENROUTER API KEY</label>
              <input
                type="password"
                placeholder="sk-or-v1-..."
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">SERPER.DEV API KEY</label>
              <input
                type="password"
                placeholder="Your Serper key..."
                value={serperKey}
                onChange={(e) => setSerperKey(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">AI MODEL</label>
              <input list="model-options" value={model} onChange={(e) => setModel(e.target.value)} />
              <datalist id="model-options">
                {MODEL_OPTIONS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </>
        )}

        {tab === "discord" && (
          <>
            <div className="callout indigo">
              <div className="callout-title">Discord Bot Integration</div>
              After research completes, the report auto-sends to your configured channel.
            </div>
            <div className="field">
              <label className="field-label">BOT TOKEN</label>
              <input
                type="password"
                placeholder="Bot token..."
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">CHANNEL ID</label>
              <input
                placeholder="000000000000000000"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
              />
            </div>
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
              <label className="field-label">APPLICANT DETAILS</label>
              <div className="field">
                <input
                  placeholder="Your full name"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                />
              </div>
              <div className="field">
                <input
                  placeholder="email@example.com"
                  value={applicantEmail}
                  onChange={(e) => setApplicantEmail(e.target.value)}
                />
              </div>
            </div>
            <button className="btn-indigo" onClick={saveDiscordConfig}>
              {discordSaved ? "Saved ✓" : "Save Discord Config"}
            </button>
          </>
        )}

        <div className="how-it-works">
          <div className="how-it-works-title">HOW IT WORKS</div>
          {[
            "Enter a company name or URL",
            "Serper.dev searches and crawls it",
            "OpenRouter AI generates insights",
            "Download a professional PDF report",
          ].map((s, i) => (
            <div className="step" key={i}>
              <div className="step-num">{i + 1}</div>
              <div>{s}</div>
            </div>
          ))}
        </div>

        <div className="footer-note">OPENROUTER · SERPER · JSPDF</div>
      </aside>

      <main className="main">
        <div className="topbar">
          <h1>Company Research</h1>
          <span className="live-badge">
            <span className="live-dot" /> LIVE
          </span>
        </div>

        <div className="main-content">
          {status === "idle" && (
            <div className="hero">
              <div className="hero-eyebrow">AI-POWERED INTELLIGENCE</div>
              <h2>
                Know any company
                <br />
                in minutes.
              </h2>
              <p>
                Enter a company name or website URL to get AI-powered insights, competitor analysis, pain
                points, and a professional PDF report.
              </p>
              <div className="chip-row">
                {SAMPLE_CHIPS.map((c) => (
                  <button key={c} className="chip" onClick={() => runResearch(c)}>
                    {c}
                  </button>
                ))}
              </div>
              <div className="hint-divider">Configure API keys in the sidebar to get started</div>
            </div>
          )}

          {status === "loading" && (
            <div className="progress-list">
              {LOADING_STEPS.map((s, i) => (
                <div
                  key={s}
                  className={`progress-item ${i === loadingStepIdx ? "active" : ""} ${
                    i < loadingStepIdx ? "done" : ""
                  }`}
                >
                  {i === loadingStepIdx ? <span className="spinner" /> : <span>{i < loadingStepIdx ? "✓" : "○"}</span>}
                  {s}
                </div>
              ))}
            </div>
          )}

          {status === "error" && (
            <div className="error-banner">
              <strong>Research failed:</strong> {error}
            </div>
          )}

          {status === "done" && result && (
            <div className="report-card">
              <div className="report-header">
                <div>
                  <h2>{result.companyName}</h2>
                  {result.website && (
                    <a href={result.website} target="_blank" rel="noreferrer">
                      {result.website}
                    </a>
                  )}
                </div>
                <span className="badge-complete">RESEARCH COMPLETE</span>
              </div>

              {result.summary && <p className="report-summary">{result.summary}</p>}

              <div className="report-grid">
                <div className="info-box">
                  <div className="field-label">PHONE</div>
                  <div className="value">{result.phone || "Not publicly listed"}</div>
                </div>
                <div className="info-box">
                  <div className="field-label">ADDRESS</div>
                  <div className="value">{result.address || "Not publicly listed"}</div>
                </div>
              </div>

              <div className="section-label">PRODUCTS & SERVICES</div>
              <div className="tag-row">
                {(result.products || []).map((p, i) => (
                  <span className="tag" key={i}>
                    {p}
                  </span>
                ))}
              </div>

              <div className="section-label">AI-GENERATED PAIN POINTS</div>
              <ul className="pain-list">
                {(result.painPoints || []).map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>

              <div className="section-label">COMPETITORS</div>
              <div className="competitor-grid">
                {(result.competitors || []).map((c, i) => (
                  <div className="competitor-card" key={i}>
                    <div className="name">{c.name}</div>
                    <div className="site">{c.website}</div>
                  </div>
                ))}
              </div>

              <div className="report-actions">
                <button className="btn-download" onClick={downloadPdf}>
                  ⬇ Download PDF Report
                </button>
                {botToken && channelId && (
                  <button className="btn-discord-sent" disabled>
                    {sendingToDiscord ? "Sending to Discord..." : sentToDiscord ? "✓ Sent to Discord" : "Not sent yet"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="composer">
          <div className="composer-row">
            <input
              placeholder="Enter a company name (e.g. Aurora Labs) or website URL (e.g. https://aurora.dev)..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleComposerKeyDown}
            />
            <button className="btn-research" onClick={() => runResearch()} disabled={status === "loading"}>
              {status === "loading" ? "Researching..." : "Research →"}
            </button>
          </div>
          <div className="composer-hint">ENTER TO RESEARCH · SHIFT+ENTER FOR NEW LINE</div>
        </div>
      </main>
    </div>
  );
}
