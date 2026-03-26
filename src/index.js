const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const HTML_HEADERS = { "Content-Type": "text/html; charset=utf-8" };
const SUMMARY_CACHE_KEY = "feedback:summary:v1";
const USER_FEEDBACK_KEY = "feedback:user:v1";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/feedback" && request.method === "GET") {
      return Response.json(await getAllFeedback(env), { headers: JSON_HEADERS });
    }

    if (url.pathname === "/api/feedback" && request.method === "POST") {
      try {
        const item = await addFeedbackFromRequest(request, env);
        return Response.json({ ok: true, item }, { headers: JSON_HEADERS, status: 201 });
      } catch (error) {
        return Response.json({ ok: false, error: error instanceof Error ? error.message : "invalid payload" }, { headers: JSON_HEADERS, status: 400 });
      }
    }

    if (url.pathname === "/api/summary" && request.method === "GET") {
      const force = url.searchParams.get("force") === "1";
      const summary = await getSummaryWithCaching(await getAllFeedback(env), env, force);
      return Response.json(summary, { headers: JSON_HEADERS });
    }

    if (url.pathname === "/api/meta") {
      return Response.json(
        { hasD1: Boolean(env?.DB), hasAI: Boolean(env?.AI), hasCache: Boolean(env?.CACHE), now: new Date().toISOString() },
        { headers: JSON_HEADERS }
      );
    }

    if (url.pathname !== "/") return new Response("Not found", { status: 404 });
    return new Response(renderDashboardHtml(), { headers: HTML_HEADERS });
  },
};

async function getAllFeedback(env) {
  const user = await getUserFeedback(env);
  return [...buildSeedFeedback(), ...user].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

function buildSeedFeedback() {
  const rows = [
    { id: "tw_001", source: "Twitter", author: "@deploy_dan", text: "Deploy latency is much better this week.", urgency: "low", sentiment: "positive", themes: ["Performance"] },
    { id: "tw_002", source: "Twitter", author: "@latency_lia", text: "API responses spike above 2 seconds during peak traffic.", urgency: "high", sentiment: "negative", themes: ["API", "Performance"] },
    { id: "tw_003", source: "Twitter", author: "@docs_diego", text: "Docs are easier to follow than last month.", urgency: "low", sentiment: "positive", themes: ["Documentation"] },
    { id: "tw_004", source: "Twitter", author: "@auth_ava", text: "Need stronger auth defaults for sample apps.", urgency: "medium", sentiment: "neutral", themes: ["Security"] },
    { id: "dc_001", source: "Discord", author: "marcus#4412", text: "We cannot complete billing update in the dashboard.", urgency: "critical", sentiment: "negative", themes: ["Billing"] },
    { id: "dc_002", source: "Discord", author: "lena#9011", text: "Onboarding checklist helped us deploy fast.", urgency: "low", sentiment: "positive", themes: ["Onboarding"] },
    { id: "dc_003", source: "Discord", author: "kofi#2208", text: "Feature request: easier API token rotation workflow.", urgency: "medium", sentiment: "neutral", themes: ["Features", "Security"] },
    { id: "dc_004", source: "Discord", author: "anya#7734", text: "Intermittent 5xx in prod after deployment.", urgency: "high", sentiment: "negative", themes: ["Reliability"] },
    { id: "gh_001", source: "GitHub Issues", author: "octo-morgan", text: "Bug: webhook retries stop after second failure.", urgency: "high", sentiment: "negative", themes: ["Reliability", "Features"] },
    { id: "gh_002", source: "GitHub Issues", author: "pixelbyte-dev", text: "Feature request: pagination helpers for API endpoints.", urgency: "medium", sentiment: "neutral", themes: ["API", "Features"] },
    { id: "gh_003", source: "GitHub Issues", author: "readme-rachel", text: "Improve setup guide for new teams.", urgency: "low", sentiment: "positive", themes: ["Documentation", "Onboarding"] },
    { id: "gh_004", source: "GitHub Issues", author: "sec-hunter-han", text: "Security concern: logs expose too much request context.", urgency: "critical", sentiment: "negative", themes: ["Security"] },
    { id: "st_001", source: "Support Tickets", author: "Acme Retail — Ops", text: "Critical checkout outage tied to worker timeout.", urgency: "critical", sentiment: "negative", themes: ["Reliability", "Performance"] },
    { id: "st_002", source: "Support Tickets", author: "Northwind Traders IT", text: "Need clarity on invoice line items.", urgency: "medium", sentiment: "neutral", themes: ["Billing", "Documentation"] },
    { id: "st_003", source: "Support Tickets", author: "Globex Platform Team", text: "Great support response speed this week.", urgency: "low", sentiment: "positive", themes: ["Onboarding"] },
    { id: "st_004", source: "Support Tickets", author: "Contoso Cloud Support", text: "API authentication errors are increasing.", urgency: "high", sentiment: "negative", themes: ["API", "Security"] },
    { id: "em_001", source: "Email", author: "maria.chen@contoso.example", text: "We launched quickly thanks to the starter templates.", urgency: "low", sentiment: "positive", themes: ["Onboarding"] },
    { id: "em_002", source: "Email", author: "jordan.pratt@northwind.io", text: "Billing screen freezes when adding a new card.", urgency: "high", sentiment: "negative", themes: ["Billing", "Reliability"] },
    { id: "em_003", source: "Email", author: "sam.ortiz@fabrikam.dev", text: "Would like examples for secure token storage.", urgency: "medium", sentiment: "neutral", themes: ["Security", "Documentation"] },
    { id: "em_004", source: "Email", author: "priya.n@initech.co", text: "Performance improved but API docs still confusing.", urgency: "medium", sentiment: "neutral", themes: ["Performance", "Documentation", "API"] },
    { id: "cf_001", source: "Community Forums", author: "nodeRunner_42", text: "Feature request: one-click feedback export.", urgency: "medium", sentiment: "neutral", themes: ["Features"] },
    { id: "cf_002", source: "Community Forums", author: "edgeCraft_Emma", text: "Reliable uptime this quarter, really happy.", urgency: "low", sentiment: "positive", themes: ["Reliability"] },
    { id: "cf_003", source: "Community Forums", author: "apiWanderer", text: "API limits are unclear in error messages.", urgency: "medium", sentiment: "negative", themes: ["API", "Documentation"] },
    { id: "cf_004", source: "Community Forums", author: "fullstack_finn", text: "Need better fraud-prevention examples.", urgency: "high", sentiment: "neutral", themes: ["Security", "Features"] },
    { id: "tw_005", source: "Twitter", author: "@ops_olivia", text: "Great reliability this month after the routing fix.", urgency: "low", sentiment: "positive", themes: ["Reliability"] },
    { id: "tw_006", source: "Twitter", author: "@apidocs_amy", text: "Docs now cover API auth edge cases much better.", urgency: "low", sentiment: "positive", themes: ["Documentation", "API"] },
    { id: "tw_007", source: "Twitter", author: "@shipshape_sam", text: "Feature request: built-in changelog alerts for teams.", urgency: "low", sentiment: "neutral", themes: ["Features"] },
    { id: "tw_008", source: "Twitter", author: "@checkout_chris", text: "Critical: checkout fails when worker hits timeout.", urgency: "critical", sentiment: "negative", themes: ["Performance", "Reliability"] },
    { id: "dc_005", source: "Discord", author: "river#5520", text: "Onboarding templates saved us a day of setup time.", urgency: "low", sentiment: "positive", themes: ["Onboarding"] },
    { id: "dc_006", source: "Discord", author: "nina#1188", text: "Billing reconciliation exports now include all expected fields.", urgency: "low", sentiment: "positive", themes: ["Billing", "API"] },
    { id: "dc_007", source: "Discord", author: "theo#3390", text: "Security docs are okay but need more practical examples.", urgency: "medium", sentiment: "neutral", themes: ["Security", "Documentation"] },
    { id: "dc_008", source: "Discord", author: "blake#6621", text: "API gateway retries helped reduce incident impact.", urgency: "low", sentiment: "positive", themes: ["API", "Reliability"] },
    { id: "gh_005", source: "GitHub Issues", author: "image-opt-ivy", text: "Performance fix confirmed for image endpoint under load.", urgency: "low", sentiment: "positive", themes: ["Performance", "API"] },
    { id: "gh_006", source: "GitHub Issues", author: "enterprise-omar", text: "Please add onboarding checklist for enterprise teams.", urgency: "medium", sentiment: "neutral", themes: ["Onboarding", "Features"] },
    { id: "gh_007", source: "GitHub Issues", author: "session-sleuth", text: "Security bug: stale sessions survive token revocation.", urgency: "critical", sentiment: "negative", themes: ["Security", "Reliability"] },
    { id: "gh_008", source: "GitHub Issues", author: "webhook-wizard", text: "Documentation update request for billing webhooks.", urgency: "low", sentiment: "neutral", themes: ["Documentation", "Billing"] },
    { id: "st_005", source: "Support Tickets", author: "Fabrikam Billing Desk", text: "API rate-limit tuning improved throughput for our workload.", urgency: "low", sentiment: "positive", themes: ["API", "Performance"] },
    { id: "st_006", source: "Support Tickets", author: "Initech NOC", text: "Onboarding support was excellent and very responsive.", urgency: "low", sentiment: "positive", themes: ["Onboarding"] },
    { id: "st_007", source: "Support Tickets", author: "Umbrella Corp — DevOps", text: "Need feature to auto-tag incidents by severity.", urgency: "medium", sentiment: "neutral", themes: ["Features", "Reliability"] },
    { id: "st_008", source: "Support Tickets", author: "Stark Industries Support", text: "Critical billing lockout blocked account renewals.", urgency: "critical", sentiment: "negative", themes: ["Billing"] },
    { id: "em_005", source: "Email", author: "taylor.reeves@stark.tech", text: "Performance charts in dashboard are very useful.", urgency: "low", sentiment: "positive", themes: ["Performance", "Features"] },
    { id: "em_006", source: "Email", author: "casey.wells@acme.example", text: "Security defaults should be stricter for new projects.", urgency: "medium", sentiment: "neutral", themes: ["Security", "Onboarding"] },
    { id: "em_007", source: "Email", author: "noah.irving@globex.net", text: "API responses intermittently drop headers in production.", urgency: "high", sentiment: "negative", themes: ["API", "Reliability"] },
    { id: "em_008", source: "Email", author: "riley.park@umbrella.health", text: "Billing dashboard feels much faster after the latest update.", urgency: "low", sentiment: "positive", themes: ["Billing", "Performance"] },
    { id: "cf_005", source: "Community Forums", author: "devrel_fan88", text: "Feature idea: one-click incident replay mode.", urgency: "medium", sentiment: "neutral", themes: ["Features"] },
    { id: "cf_006", source: "Community Forums", author: "paginate_priya", text: "Documentation finally explains API pagination clearly.", urgency: "low", sentiment: "positive", themes: ["Documentation", "API"] },
    { id: "cf_007", source: "Community Forums", author: "platform_parker", text: "Reliability improved after moving to new region.", urgency: "low", sentiment: "positive", themes: ["Reliability"] },
    { id: "cf_008", source: "Community Forums", author: "infra_ivy", text: "Security warning messages need more actionable guidance.", urgency: "medium", sentiment: "neutral", themes: ["Security", "Documentation"] },
  ];

  return rows.map((row, i) =>
    withScore({
      ...row,
      created_at: new Date(Date.now() - i * 3600_000).toISOString(),
    })
  );
}

async function addFeedbackFromRequest(request, env) {
  const body = await request.json();
  const source = normalizeSource(body.source);
  const text = String(body.text || "").trim();
  const urgency = toEnum(body.urgency, ["low", "medium", "high", "critical"], "medium");
  if (!source || !text) throw new Error("source and text are required");

  const aiClass = await detectSentimentAndThemeWithAi({ source, text, urgency }, env);
  const item = withScore({
    id: "usr_" + crypto.randomUUID().slice(0, 10),
    source,
    text: text.slice(0, 800),
    urgency,
    sentiment: aiClass.sentiment,
    themes: [aiClass.theme],
    author: "dashboard-user",
    created_at: new Date().toISOString(),
  });

  if (env?.CACHE) {
    const existing = safeJsonParse(await env.CACHE.get(USER_FEEDBACK_KEY), []);
    const merged = [item, ...(Array.isArray(existing) ? existing : [])].slice(0, 300);
    await env.CACHE.put(USER_FEEDBACK_KEY, JSON.stringify(merged));
    await env.CACHE.delete(SUMMARY_CACHE_KEY);
  }
  return item;
}

async function detectSentimentAndThemeWithAi(input, env) {
  const fallback = heuristicClassify(input.text, input.urgency);
  if (!env?.AI || typeof env.AI.run !== "function") return fallback;

  const prompt = [
    "Classify customer feedback.",
    "Return JSON only: {\"sentiment\":\"positive|neutral|negative\",\"theme\":\"Performance|Documentation|Billing|Onboarding|Features|Reliability|Security|API\"}",
    `Source: ${input.source}`,
    `Urgency: ${input.urgency}`,
    `Text: ${input.text}`,
  ].join("\n");

  try {
    const out = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", { prompt, max_tokens: 120 });
    const parsed = safeJsonParse(extractJsonObject(extractAiText(out)), null);
    const sentiment = toEnum(parsed?.sentiment, ["positive", "neutral", "negative"], fallback.sentiment);
    const theme = toEnum(parsed?.theme, ["Performance", "Documentation", "Billing", "Onboarding", "Features", "Reliability", "Security", "API"], fallback.theme);
    return { sentiment, theme };
  } catch {
    return fallback;
  }
}

function heuristicClassify(text, urgency) {
  const t = String(text || "").toLowerCase();
  let sentiment = "neutral";
  if (/(love|great|smooth|fast|happy|excellent)/.test(t)) sentiment = "positive";
  if (/(broken|fail|error|outage|frustrat|slow|critical|cannot)/.test(t)) sentiment = "negative";
  if (urgency === "critical") sentiment = "negative";

  const theme =
    /(bill|invoice|payment)/.test(t) ? "Billing" :
    /(onboard|setup|getting started)/.test(t) ? "Onboarding" :
    /(secure|auth|token|vuln|fraud)/.test(t) ? "Security" :
    /(api|endpoint|schema|json)/.test(t) ? "API" :
    /(reliab|uptime|outage|5xx|incident)/.test(t) ? "Reliability" :
    /(perf|latency|slow|timeout|speed)/.test(t) ? "Performance" :
    /(doc|guide|example)/.test(t) ? "Documentation" :
    "Features";
  return { sentiment, theme };
}

async function getSummaryWithCaching(feedback, env, force) {
  if (!force && env?.CACHE) {
    const cached = safeJsonParse(await env.CACHE.get(SUMMARY_CACHE_KEY), null);
    if (cached) return { ...cached, cached: true };
  }

  const generated = await generateSummary(feedback, env);
  const summary = { ...generated, generatedAt: new Date().toISOString(), cached: false };
  if (env?.CACHE) {
    await env.CACHE.put(SUMMARY_CACHE_KEY, JSON.stringify(summary), { expirationTtl: 3600 });
  }
  return summary;
}

async function generateSummary(feedback, env) {
  const aggregate = buildAggregate(feedback);
  const fallback = fallbackSummary(aggregate);
  if (!env?.AI || typeof env.AI.run !== "function") return fallback;

  const prompt = [
    "Create a concise customer feedback summary.",
    "Return JSON only with keys: topThemes, sentimentTrend, urgentIssues.",
    "topThemes: array of exactly 3 short theme strings.",
    "sentimentTrend: one sentence.",
    "urgentIssues: array of max 3 concise strings.",
    `Aggregate: ${JSON.stringify(aggregate)}`,
  ].join("\n");

  try {
    const out = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", { prompt, max_tokens: 260 });
    const parsed = safeJsonParse(extractJsonObject(extractAiText(out)), null);
    if (!parsed) return fallback;
    return {
      topThemes: normalizeArray(parsed.topThemes, fallback.topThemes, 3),
      sentimentTrend: String(parsed.sentimentTrend || fallback.sentimentTrend),
      urgentIssues: normalizeArray(parsed.urgentIssues, fallback.urgentIssues, 3),
      source: "Workers AI",
    };
  } catch {
    return fallback;
  }
}

function buildAggregate(feedback) {
  const sentiments = { positive: 0, neutral: 0, negative: 0 };
  const themeMap = new Map();
  const urgentIssues = [];
  for (const row of feedback) {
    sentiments[row.sentiment] = (sentiments[row.sentiment] || 0) + 1;
    for (const t of row.themes || []) themeMap.set(t, (themeMap.get(t) || 0) + 1);
    if (row.urgency === "high" || row.urgency === "critical") urgentIssues.push(row);
  }
  return {
    total: feedback.length,
    sentiments,
    topThemes: [...themeMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
    urgentIssues: urgentIssues.slice(0, 6).map((row) => ({ source: row.source, text: row.text })),
  };
}

function fallbackSummary(aggregate) {
  const topThemes = aggregate.topThemes.map(([name]) => name);
  const sentimentTrend = `Positive ${aggregate.sentiments.positive}, Neutral ${aggregate.sentiments.neutral}, Negative ${aggregate.sentiments.negative}.`;
  const urgentIssues = aggregate.urgentIssues.slice(0, 3).map((x) => `${x.source}: ${x.text.slice(0, 80)}`);
  return { topThemes, sentimentTrend, urgentIssues, source: "Fallback" };
}

async function getUserFeedback(env) {
  if (!env?.CACHE) return [];
  const rows = safeJsonParse(await env.CACHE.get(USER_FEEDBACK_KEY), []);
  return Array.isArray(rows) ? rows.map(withScore) : [];
}

function withScore(row) {
  return { ...row, sentiment_score: row.sentiment === "positive" ? 1 : row.sentiment === "negative" ? -1 : 0 };
}

function normalizeSource(raw) {
  const allowed = ["Twitter", "Discord", "GitHub Issues", "Support Tickets", "Email", "Community Forums"];
  return allowed.includes(raw) ? raw : "";
}

function toEnum(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function normalizeArray(value, fallback, max) {
  if (!Array.isArray(value)) return fallback;
  const cleaned = value.map((x) => String(x).trim()).filter(Boolean).slice(0, max);
  return cleaned.length ? cleaned : fallback;
}

function safeJsonParse(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function extractAiText(output) {
  if (!output) return "";
  if (typeof output === "string") return output;
  if (typeof output.response === "string") return output.response;
  return JSON.stringify(output);
}

function extractJsonObject(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return "{}";
  return text.slice(start, end + 1);
}

function renderDashboardHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Feedback Dashboard</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
    :root{
      --bg:#080d16;
      --card:rgba(17,24,38,.62);
      --card-strong:rgba(12,18,29,.72);
      --stroke:rgba(255,255,255,.12);
      --text:#edf2ff;
      --muted:#afbad6;
      --orange:#f6821f;
      --green:#3ddc97;
      --red:#ff5f6d;
      --yellow:#ffc857;
    }
    *{box-sizing:border-box}
    body{
      margin:0; color:var(--text); font-family:"Plus Jakarta Sans",Segoe UI,Arial,sans-serif;
      background:radial-gradient(circle at 15% 10%, rgba(246,130,31,.22), transparent 35%),
                 radial-gradient(circle at 90% 0%, rgba(124,92,255,.18), transparent 30%),
                 linear-gradient(180deg,#050912,#0a0f1a 45%,#070c14);
      min-height:100vh;
    }
    .wrap{max-width:1280px;margin:0 auto;padding:20px 18px 32px}
    .fade{animation:fadeIn .45s ease both}
    @keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
    .glass{
      background:var(--card);
      border:1px solid var(--stroke);
      border-radius:18px;
      backdrop-filter:blur(18px);
      box-shadow:0 20px 42px rgba(0,0,0,.35);
      transition:transform .25s ease,border-color .25s ease,box-shadow .25s ease,background .25s ease;
    }
    .glass:hover{
      transform:translateY(-3px);
      border-color:rgba(246,130,31,.45);
      background:var(--card-strong);
      box-shadow:0 26px 55px rgba(0,0,0,.44);
    }
    .p16{padding:16px}
    .title{
      font-size:30px;
      font-weight:800;
      letter-spacing:.2px;
      margin:0;
      background:linear-gradient(90deg,#fff,#ffd4b2 38%, #f6821f 60%, #fff);
      -webkit-background-clip:text; background-clip:text; color:transparent;
    }
    .top{display:grid;grid-template-columns:1.5fr .5fr;gap:16px;margin-bottom:16px}
    .statusRow{display:flex;gap:8px;flex-wrap:wrap}
    .status{padding:7px 10px;border-radius:999px;background:rgba(8,12,20,.5);border:1px solid var(--stroke);font-size:12px;color:var(--muted)}
    .status .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:#7984a4}
    .status.ok .dot{background:var(--green)}
    .summary{
      border:1px solid transparent; background:
      linear-gradient(var(--card),var(--card)) padding-box,
      linear-gradient(135deg,#f6821f,rgba(124,92,255,.9),#2de2e6) border-box;
    }
    .controls{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    input,select,textarea,button{
      border:1px solid var(--stroke);
      background:rgba(10,16,28,.7);
      color:var(--text);
      border-radius:10px;
      padding:10px;
      font-size:13px;
    }
    input:focus,select:focus,textarea:focus{
      outline:none;
      border-color:rgba(246,130,31,.55);
      box-shadow:0 0 0 3px rgba(246,130,31,.15);
    }
    button{cursor:pointer; transition:all .18s ease}
    button:hover{border-color:rgba(246,130,31,.55); transform:translateY(-1px)}
    .primary{background:linear-gradient(180deg,rgba(246,130,31,.3),rgba(246,130,31,.12)); border-color:rgba(246,130,31,.6)}
    .main-row{display:grid;grid-template-columns:minmax(0,1fr) 350px;gap:16px;align-items:start;margin-bottom:16px}
    .sidebar-sticky .glass:hover{transform:none;border-color:var(--stroke);box-shadow:0 20px 42px rgba(0,0,0,.35)}
    .stream-col{min-width:0}
    .sidebar-sticky{position:sticky;top:20px;width:350px;max-width:100%}
    .sidebar-panel{padding:10px 12px;display:flex;flex-direction:column;gap:0}
    .sidebar-block{padding:8px 0}
    .sidebar-block:first-child{padding-top:4px}
    .sidebar-block:last-child{padding-bottom:6px}
    .sidebar-block--divider{border-top:1px solid var(--stroke);padding-top:12px;margin-top:0}
    .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}
    .k{padding:12px;border-radius:12px;border:1px solid var(--stroke);background:rgba(8,12,20,.45);position:relative;overflow:hidden}
    .k::after{
      content:"";
      position:absolute;
      inset:auto -30% -60% -30%;
      height:120%;
      background:radial-gradient(circle, rgba(246,130,31,.14), transparent 60%);
      pointer-events:none;
    }
    .n{font-size:24px;font-weight:800}
    .muted{color:var(--muted)}
    .seg{display:inline-flex;border:1px solid var(--stroke);border-radius:999px;overflow:hidden}
    .seg button{border:0;border-right:1px solid var(--stroke);background:transparent;padding:8px 12px}
    .seg button:last-child{border-right:0}
    .seg button.active{background:rgba(246,130,31,.26);color:#fff}
    .stream{display:flex;flex-direction:column;gap:6px}
    .item{
      border:1px solid var(--stroke); border-left:3px solid #7b89aa; border-radius:10px; padding:8px 10px;
      background:rgba(8,12,20,.46); transition:all .2s ease;
    }
    .item:hover{transform:translateX(2px); box-shadow:0 8px 22px rgba(0,0,0,.22)}
    .item.pos{border-left-color:var(--green)} .item.neg{border-left-color:var(--red)} .item.neu{border-left-color:var(--yellow)}
    .tags{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:4px}
    .tag{font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;border:none}
    .tag-src-twitter{background:#1DA1F2;color:#fff}
    .tag-src-discord{background:#5865F2;color:#fff}
    .tag-src-github{background:#8b949e;color:#fff}
    .tag-src-support{background:#f6821f;color:#0a0a0a}
    .tag-src-email{background:#10b981;color:#042f1f}
    .tag-src-forum{background:#8b5cf6;color:#fff}
    .tag-src-default{background:#5c6578;color:#fff}
    .tag-sent-positive{background:rgba(61,220,151,.35);color:#b8f5d9}
    .tag-sent-negative{background:rgba(255,95,109,.4);color:#ffd0d4}
    .tag-sent-neutral{background:rgba(255,200,87,.35);color:#fff3d6}
    .tag-urg-low{background:#4b5563;color:#e5e7eb}
    .tag-urg-medium{background:#2563eb;color:#dbeafe}
    .tag-urg-high{background:#ea580c;color:#ffedd5}
    .tag-urg-critical{background:#dc2626;color:#fff;animation:pulseUrg 1.4s ease-in-out infinite}
    @keyframes pulseUrg{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,.5)}50%{box-shadow:0 0 0 4px rgba(220,38,38,0)}}
    .tag-theme{background:rgba(255,255,255,.08);color:var(--muted);border:1px solid var(--stroke)}
    .fb-body{font-size:15px;line-height:1.6;color:var(--text)}
    .fb-author{font-weight:700;margin-right:6px;color:#fff}
    .fb-time{font-size:11px;color:var(--muted);margin-top:4px}
    .donut-wrap{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
    .donut-visual{width:100px;height:100px;border-radius:50%;position:relative;flex-shrink:0}
    .donut-hole{position:absolute;inset:18px;background:var(--card-strong);border-radius:50%;box-shadow:inset 0 0 0 1px var(--stroke)}
    .donut-legend{font-size:12px;display:flex;flex-direction:column;gap:4px}
    .donut-legend span{display:flex;align-items:center;gap:6px}
    .donut-dot{width:8px;height:8px;border-radius:50%}
    .barRow{margin:6px 0}
    .track{height:8px;border-radius:999px;background:rgba(7,10,18,.7);border:1px solid var(--stroke);overflow:hidden}
    .fill{height:100%;width:0%;transition:width .65s ease;border-radius:999px}
    .sectionTitle{margin:0 0 6px 0;font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;color:var(--muted)}
    .footerForm textarea{width:100%;min-height:90px}
    @media (max-width:1024px){
      .kpis{grid-template-columns:repeat(2,1fr)}
      .top{grid-template-columns:1fr}
      .main-row{grid-template-columns:1fr}
      .sidebar-sticky{position:static;width:100%;top:auto}
    }
    @media (max-width:640px){
      .wrap{padding:16px}
      .title{font-size:24px}
      .kpis{grid-template-columns:1fr}
      .controls{gap:7px}
      input,select,button{width:100%}
    }
  </style>
</head>
<body>
  <div class="wrap fade">
    <div class="top">
      <div class="glass p16 summary">
        <h1 class="title">Feedback Intelligence Dashboard</h1>
        <div class="muted">Cloudflare Workers + D1 + KV + Workers AI</div>
        <div id="summary" style="margin-top:10px"></div>
      </div>
      <div class="glass p16">
        <div class="statusRow" id="statusBadges">
          <span class="status"><span class="dot"></span>Loading status...</span>
        </div>
      </div>
    </div>

    <div class="glass p16" style="margin-bottom:16px">
      <div class="controls">
        <input id="q" placeholder="Search feedback text/theme/source" />
        <select id="source"><option value="__all">All sources</option></select>
        <select id="theme"><option value="__all">All themes</option></select>
        <button id="refresh">Refresh</button>
        <button id="reset">Reset</button>
        <button id="regen" class="primary">Regenerate Summary</button>
      </div>
      <div class="controls">
        <div class="seg" id="sentimentSeg">
          <button data-sent="__all" class="active">All</button><button data-sent="positive">Positive</button><button data-sent="neutral">Neutral</button><button data-sent="negative">Negative</button>
        </div>
        <div class="seg" id="urgencySeg">
          <button data-urg="__all" class="active">All</button><button data-urg="low">Low</button><button data-urg="medium">Medium</button><button data-urg="high">High</button><button data-urg="critical">Critical</button>
        </div>
      </div>
      <div class="kpis" id="kpis" style="margin-top:10px"></div>
    </div>

    <div class="main-row">
      <div class="stream-col glass p16">
        <h3 class="sectionTitle">Feedback Stream</h3>
        <div id="rows" class="stream"></div>
      </div>
      <aside class="sidebar-sticky">
        <div class="glass sidebar-panel">
          <div class="sidebar-block">
            <h3 class="sectionTitle">Sentiment</h3>
            <div id="donut" class="donut-wrap"></div>
          </div>
          <div class="sidebar-block sidebar-block--divider">
            <h3 class="sectionTitle">Theme Breakdown</h3>
            <div id="themes"></div>
          </div>
          <div class="sidebar-block sidebar-block--divider">
            <h3 class="sectionTitle">Source Breakdown</h3>
            <div id="sources"></div>
          </div>
        </div>
      </aside>
    </div>

    <div class="glass p16 footerForm" style="margin-top:16px">
      <h3 class="sectionTitle">Add Feedback</h3>
      <div class="controls">
        <select id="addSource"><option>Twitter</option><option>Discord</option><option>GitHub Issues</option><option>Support Tickets</option><option>Email</option><option>Community Forums</option></select>
        <select id="addUrgency"><option>low</option><option selected>medium</option><option>high</option><option>critical</option></select>
      </div>
      <textarea id="addText" placeholder="Share new customer feedback..."></textarea>
      <div class="controls"><button id="submit" class="primary">Submit Feedback</button><span class="muted" id="submitMsg"></span></div>
    </div>
  </div>

<script>
const S={all:[],filtered:[],q:"",source:"__all",theme:"__all",sentiment:"__all",urgency:"__all"};
const el=(id)=>document.getElementById(id);
const esc=(s)=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const pct=(n)=> (Math.round(n*1000)/10).toFixed(1)+"%";

const THEME_BAR_GRADS=[
  "linear-gradient(90deg,#f6821f,#ffb86c)",
  "linear-gradient(90deg,#7c5cff,#a78bfa)",
  "linear-gradient(90deg,#2de2e6,#67e8f9)",
  "linear-gradient(90deg,#10b981,#6ee7b7)",
  "linear-gradient(90deg,#ec4899,#f9a8d4)",
  "linear-gradient(90deg,#eab308,#fde047)",
  "linear-gradient(90deg,#6366f1,#a5b4fc)",
  "linear-gradient(90deg,#f97316,#fdba74)"
];
const SOURCE_BAR_GRADS=[
  "linear-gradient(90deg,#1DA1F2,#38bdf8)",
  "linear-gradient(90deg,#5865F2,#a5b4fc)",
  "linear-gradient(90deg,#8b949e,#d1d5db)",
  "linear-gradient(90deg,#f6821f,#fcd34d)",
  "linear-gradient(90deg,#10b981,#6ee7b7)",
  "linear-gradient(90deg,#8b5cf6,#c4b5fd)"
];

function counts(rows,key){const m=new Map(); for(const r of rows){const k=r[key]||"Unknown"; m.set(k,(m.get(k)||0)+1)} return [...m.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);}
function themeCounts(rows){const m=new Map(); for(const r of rows){for(const t of (r.themes||[])){m.set(t,(m.get(t)||0)+1)}} return [...m.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);}

function sourceTagClass(src){
  if(src==="Twitter") return "tag tag-src-twitter";
  if(src==="Discord") return "tag tag-src-discord";
  if(src==="GitHub Issues") return "tag tag-src-github";
  if(src==="Support Tickets") return "tag tag-src-support";
  if(src==="Email") return "tag tag-src-email";
  if(src==="Community Forums") return "tag tag-src-forum";
  return "tag tag-src-default";
}
function sentimentTagClass(s){
  if(s==="positive") return "tag tag-sent-positive";
  if(s==="negative") return "tag tag-sent-negative";
  return "tag tag-sent-neutral";
}
function urgencyTagClass(u){
  if(u==="low") return "tag tag-urg-low";
  if(u==="medium") return "tag tag-urg-medium";
  if(u==="high") return "tag tag-urg-high";
  if(u==="critical") return "tag tag-urg-critical";
  return "tag tag-urg-low";
}

function applyFilters(){
  const q=S.q.toLowerCase().trim();
  S.filtered=S.all.filter(r=>{
    if(S.source!=="__all"&&r.source!==S.source) return false;
    if(S.theme!=="__all"&&!(r.themes||[]).includes(S.theme)) return false;
    if(S.sentiment!=="__all"&&r.sentiment!==S.sentiment) return false;
    if(S.urgency!=="__all"&&r.urgency!==S.urgency) return false;
    if(!q) return true;
    return [r.text,r.source,r.urgency,r.sentiment,...(r.themes||[])].join(" ").toLowerCase().includes(q);
  });
}

function renderKpis(){
  const rows=S.filtered,total=rows.length;
  const pos=rows.filter(r=>r.sentiment==="positive").length;
  const neg=rows.filter(r=>r.sentiment==="negative").length;
  const neu=rows.filter(r=>r.sentiment==="neutral").length;
  const high=rows.filter(r=>r.urgency==="high").length;
  const critical=rows.filter(r=>r.urgency==="critical").length;
  const sentimentIndex=total?rows.reduce((a,r)=>a+(r.sentiment_score||0),0)/total:0;
  const urgencyAvg=total?rows.reduce((a,r)=>a+(r.urgency==="critical"?3:r.urgency==="high"?2:r.urgency==="medium"?1:0),0)/total:0;
  const data=[
    ["Items in scope", total, S.all.length+" total loaded"],
    ["Positive rate", pct(total?pos/total:0), pos+" positive"],
    ["Negative rate", pct(total?neg/total:0), neg+" negative"],
    ["Sentiment index", sentimentIndex.toFixed(2), "(-1..+1)"],
    ["High+critical", high+critical, high+" high / "+critical+" critical"],
    ["Critical rate", pct(total?critical/total:0), critical+" critical"],
    ["Avg urgency", urgencyAvg.toFixed(2), "(0 low..3 critical)"],
    ["Not negative", total-neg, neu+" neutral / "+pos+" positive"],
  ];
  el("kpis").innerHTML=data.map(([l,n,h])=>'<div class="k"><div class="n">'+n+'</div><div>'+l+'</div><div class="muted" style="font-size:12px;margin-top:4px">'+h+"</div></div>").join("");
}

function renderFeedbackCards(){
  const rows=S.filtered.slice(0,80);
  el("rows").innerHTML=rows.map(r=>{
    const cls=r.sentiment==="positive"?"pos":r.sentiment==="negative"?"neg":"neu";
    const tags=
      '<span class="'+sourceTagClass(r.source)+'">'+esc(r.source)+"</span>"+
      '<span class="'+sentimentTagClass(r.sentiment)+'">'+esc(r.sentiment)+"</span>"+
      '<span class="'+urgencyTagClass(r.urgency)+'">'+esc(r.urgency)+"</span>"+
      (r.themes||[]).slice(0,2).map((t)=>'<span class="tag tag-theme">'+esc(t)+"</span>").join("");
    const author=esc(r.author||"Anonymous");
    return (
      '<div class="item '+cls+'">'+
        '<div class="tags">'+tags+'</div>'+
        '<div class="fb-body"><strong class="fb-author">'+author+":</strong>"+
        '<span class="fb-text"> '+esc(r.text)+"</span></div>"+
        '<div class="fb-time">'+new Date(r.created_at).toLocaleString()+"</div>"+
      "</div>"
    );
  }).join("") || '<div class="muted">No feedback in current filter scope.</div>';
}

function renderDonut(){
  const rows=S.filtered;
  const pos=rows.filter((r)=>r.sentiment==="positive").length;
  const neu=rows.filter((r)=>r.sentiment==="neutral").length;
  const neg=rows.filter((r)=>r.sentiment==="negative").length;
  const total=pos+neu+neg||1;
  const pPos=(pos/total)*100;
  const pNeu=(neu/total)*100;
  const startNeg=pPos+pNeu;
  const grad="conic-gradient(#3ddc97 0% "+pPos+"%, #ffc857 "+pPos+"% "+startNeg+"%, #ff5f6d "+startNeg+"% 100%)";
  el("donut").innerHTML=
    '<div class="donut-visual" style="background:'+grad+'"><div class="donut-hole"></div></div>'+
    '<div class="donut-legend">'+
    '<span><span class="donut-dot" style="background:#3ddc97"></span>Positive '+pos+" ("+pct(pos/total)+")</span>"+
    '<span><span class="donut-dot" style="background:#ffc857"></span>Neutral '+neu+" ("+pct(neu/total)+")</span>"+
    '<span><span class="donut-dot" style="background:#ff5f6d"></span>Negative '+neg+" ("+pct(neg/total)+")</span>"+
    "</div>";
}

function renderBreakdown(target,list,grads){
  const total=S.filtered.length||1;
  const max=Math.max(1,...list.map((x)=>x.count));
  el(target).innerHTML=list
    .slice(0,8)
    .map((x,i)=>{
      const width=Math.round((x.count/max)*100);
      const share=pct(x.count/total);
      const bg=grads[i%grads.length];
      return (
        '<div class="barRow">'+
        '<div class="muted" style="display:flex;justify-content:space-between;font-size:11px">'+
        "<span>"+esc(x.name)+"</span><span>"+x.count+" • "+share+"</span></div>"+
        '<div class="track"><div class="fill" style="width:'+width+"%;background:"+bg+'"></div></div></div>'
      );
    })
    .join("") || '<div class="muted">No data</div>';
}

function render(){
  applyFilters();
  renderKpis();
  renderFeedbackCards();
  renderDonut();
  renderBreakdown("themes", themeCounts(S.filtered), THEME_BAR_GRADS);
  renderBreakdown("sources", counts(S.filtered,"source"), SOURCE_BAR_GRADS);
}

async function loadMeta(){
  const r=await fetch("/api/meta"); const j=await r.json();
  const badge=(label,ok)=>'<span class="status '+(ok?'ok':'')+'"><span class="dot"></span>'+label+'</span>';
  el("statusBadges").innerHTML=[
    badge("Worker online", true),
    badge("D1 "+(j.hasD1?"bound":"missing"), j.hasD1),
    badge("Workers AI "+(j.hasAI?"bound":"missing"), j.hasAI),
    badge("KV "+(j.hasCache?"bound":"missing"), j.hasCache),
  ].join("");
}

async function loadFeedback(){
  const r=await fetch("/api/feedback"); S.all=await r.json();
  const src=[...new Set(S.all.map(x=>x.source))].sort();
  const th=[...new Set(S.all.flatMap(x=>x.themes||[]))].sort();
  el("source").innerHTML='<option value="__all">All sources</option>'+src.map(s=>'<option>'+esc(s)+'</option>').join("");
  el("theme").innerHTML='<option value="__all">All themes</option>'+th.map(t=>'<option>'+esc(t)+'</option>').join("");
  render();
}

async function loadSummary(force){
  const r=await fetch("/api/summary"+(force?"?force=1":"")); const j=await r.json();
  const top=(j.topThemes||[]).map(t=>'<span class="tag">'+esc(t)+'</span>').join(" ");
  const urgent=(j.urgentIssues||[]).map(x=>'<li>'+esc(x)+'</li>').join("");
  el("summary").innerHTML=
    '<div><strong>AI Summary</strong> <span class="muted">('+esc(j.source||"unknown")+(j.cached?", cached":"")+')</span></div>'+
    '<div style="margin-top:6px"><strong>Top 3 Themes:</strong> '+top+'</div>'+
    '<div style="margin-top:4px"><strong>Sentiment Trend:</strong> '+esc(j.sentimentTrend||"")+'</div>'+
    '<div style="margin-top:4px"><strong>Most Urgent Issues:</strong><ul style="margin:4px 0 0 18px">'+urgent+'</ul></div>';
}

async function submitFeedback(){
  const payload={source:el("addSource").value,urgency:el("addUrgency").value,text:el("addText").value};
  if(!payload.text.trim()){el("submitMsg").textContent="Text required.";return;}
  const r=await fetch("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  if(!r.ok){el("submitMsg").textContent="Submit failed.";return;}
  el("submitMsg").textContent="Saved (AI auto-detected sentiment and theme).";
  el("addText").value="";
  await loadFeedback();
  await loadSummary(false);
}

function wireSeg(container, key, attr){
  container.addEventListener("click", (e)=>{
    const b=e.target.closest("button["+attr+"]"); if(!b) return;
    for(const btn of container.querySelectorAll("button")) btn.classList.remove("active");
    b.classList.add("active");
    S[key]=b.getAttribute(attr);
    render();
  });
}

el("q").addEventListener("input",e=>{S.q=e.target.value;render()});
el("source").addEventListener("change",e=>{S.source=e.target.value;render()});
el("theme").addEventListener("change",e=>{S.theme=e.target.value;render()});
el("refresh").addEventListener("click",async()=>{await loadMeta(); await loadFeedback(); await loadSummary(false)});
el("reset").addEventListener("click",()=>{
  S.q="";S.source="__all";S.theme="__all";S.sentiment="__all";S.urgency="__all";
  el("q").value="";el("source").value="__all";el("theme").value="__all";
  document.querySelectorAll("#sentimentSeg button,#urgencySeg button").forEach(b=>b.classList.remove("active"));
  document.querySelector('#sentimentSeg button[data-sent="__all"]').classList.add("active");
  document.querySelector('#urgencySeg button[data-urg="__all"]').classList.add("active");
  render();
});
el("regen").addEventListener("click",()=>loadSummary(true));
el("submit").addEventListener("click",submitFeedback);
wireSeg(el("sentimentSeg"),"sentiment","data-sent");
wireSeg(el("urgencySeg"),"urgency","data-urg");
(async()=>{await loadMeta();await loadFeedback();await loadSummary(false)})();
</script>
</body></html>`;
}