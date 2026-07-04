// Sends the generated report to a Discord channel using the Discord Bot HTTP API.
// Requires a bot token with the "Send Messages" and "Attach Files" permissions
// in the target channel. See README for setup.

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "10mb", // PDFs come in as base64, need headroom over the raw file size
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const {
    botToken,
    channelId,
    applicantName,
    applicantEmail,
    companyName,
    companyWebsite,
    pdfBase64,
    fileName,
  } = req.body || {};

  if (!botToken || !channelId) {
    return res.status(400).json({ error: "Missing Discord bot token or channel ID." });
  }
  if (!pdfBase64) {
    return res.status(400).json({ error: "Missing PDF data to send." });
  }

  try {
    const content = [
      `**New Company Research Submission**`,
      `Applicant: ${applicantName || "Not provided"} (${applicantEmail || "no email"})`,
      `Company: ${companyName || "Unknown"}`,
      `Website: ${companyWebsite || "Unknown"}`,
    ].join("\n");

    const buffer = Buffer.from(pdfBase64, "base64");
    const form = new FormData();
    form.append("payload_json", JSON.stringify({ content }));
    form.append(
      "files[0]",
      new Blob([buffer], { type: "application/pdf" }),
      fileName || "company-research-report.pdf"
    );

    const discordRes = await fetch(
      `https://discord.com/api/v10/channels/${channelId}/messages`,
      {
        method: "POST",
        headers: { Authorization: `Bot ${botToken}` },
        body: form,
      }
    );

    if (!discordRes.ok) {
      const text = await discordRes.text().catch(() => "");
      throw new Error(`Discord API error (${discordRes.status}): ${text.slice(0, 300)}`);
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Discord send error:", err);
    return res.status(500).json({ error: err.message || "Failed to send to Discord." });
  }
}
