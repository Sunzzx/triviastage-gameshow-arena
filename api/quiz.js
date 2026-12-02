// Vercel Serverless Function: /api/quiz?topic=...&count=8&difficulty=standard
// Builds verifiable 4-option game-show questions for ANY user-chosen topic
// using live Wikipedia Search + Summary APIs with deterministic distractor synthesis.

const WIKI_HEADERS = {
  "User-Agent": "TriviaStageArena/1.0 (https://github.com/Sunzzx/triviastage-gameshow-arena)",
  Accept: "application/json",
};

export function shuffle(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function cleanSentence(text) {
  return String(text || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

export function pickDistractors(answer, pool, count = 3) {
  const normAns = answer.trim().toLowerCase();
  const seen = new Set([normAns]);
  const out = [];
  for (const item of shuffle(pool)) {
    const candidate = String(item || "").trim();
    if (!candidate) continue;
    const norm = candidate.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(candidate);
    if (out.length === count) break;
  }
  return out;
}

export function buildQuestionFromSummary(summary, allSummaries, index) {
  const title = (summary?.title || "").trim();
  const extract = cleanSentence(summary?.extract || "");
  if (!title || extract.length < 40) return null;

  const sentences = extract
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28);
  if (sentences.length === 0) return null;

  const otherTitles = allSummaries
    .map((s) => (s?.title || "").trim())
    .filter((t) => t && t.toLowerCase() !== title.toLowerCase());

  const fallbackPool = [
    "Heuristic Optimization",
    "Distributed Consensus",
    "Signal Processing",
    "Spectral Analysis",
    "Combinatorial Logic",
    "Stochastic Modeling",
  ];

  // Mode 1: Year / milestone question if a 4-digit year appears in the extract
  const yearSentence = sentences.find((s) => /\b(1[5-9]\d{2}|20[0-2]\d)\b/.test(s));
  if (index % 3 === 1 && yearSentence) {
    const ym = yearSentence.match(/\b(1[5-9]\d{2}|20[0-2]\d)\b/);
    if (ym) {
      const year = Number(ym[1]);
      const prompt = yearSentence.replace(ym[1], "______");
      const yearDistractors = shuffle([year - 12, year - 4, year + 5, year + 11, year - 21])
        .filter((y) => y >= 1400 && y <= 2026 && y !== year)
        .slice(0, 3)
        .map(String);
      if (yearDistractors.length === 3) {
        const options = shuffle([String(year), ...yearDistractors]);
        return {
          id: `q-${index + 1}`,
          tier: index >= 6 ? "Boss Round" : index >= 3 ? "Challenger" : "Warmup",
          points: index >= 6 ? 300 : index >= 3 ? 200 : 100,
          prompt: `Fill in the missing year related to ${title}: "${prompt}"`,
          options,
          correctIndex: options.indexOf(String(year)),
          hint: `Look within ${Math.floor(year / 10) * 10}s era milestones for ${title}.`,
          explanation: yearSentence,
          sourceTitle: title,
          sourceUrl: summary?.content_urls?.desktop?.page || "",
        };
      }
    }
  }

  // Mode 2: Definition / concept identification (mask title in lead sentence)
  const lead = sentences[0];
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const masked = lead.replace(new RegExp(`\\b${escaped}\\b`, "ig"), "________");
  const distractors = pickDistractors(title, [...otherTitles, ...fallbackPool], 3);
  if (distractors.length < 3) return null;

  const options = shuffle([title, ...distractors]);
  const promptText =
    masked !== lead
      ? `Which concept or subject completes this host clue? "${masked}"`
      : `Which topic is described as: "${lead}"`;

  return {
    id: `q-${index + 1}`,
    tier: index >= 6 ? "Boss Round" : index >= 3 ? "Challenger" : "Warmup",
    points: index >= 6 ? 300 : index >= 3 ? 200 : 100,
    prompt: promptText,
    options,
    correctIndex: options.indexOf(title),
    hint: summary?.description
      ? `Host clue: ${summary.description}.`
      : `Starts with "${title.slice(0, 2)}" and has ${title.length} characters.`,
    explanation: lead,
    sourceTitle: title,
    sourceUrl: summary?.content_urls?.desktop?.page || "",
  };
}

async function fetchTopicSummaries(topic, limit = 14) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    topic
  )}&srlimit=${limit}&format=json&origin=*`;
  const searchRes = await fetch(searchUrl, { headers: WIKI_HEADERS });
  if (!searchRes.ok) {
    throw new Error(`Knowledge search failed (${searchRes.status})`);
  }
  const searchJson = await searchRes.json();
  const hits = searchJson?.query?.search || [];
  const titles = hits.map((h) => h.title).filter(Boolean);

  const summaryResults = await Promise.all(
    titles.slice(0, limit).map(async (t) => {
      try {
        const r = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t)}`,
          { headers: WIKI_HEADERS }
        );
        if (!r.ok) return null;
        const data = await r.json();
        if (data?.type === "disambiguation") return null;
        return data;
      } catch {
        return null;
      }
    })
  );

  return summaryResults.filter(Boolean);
}

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const topic = (url.searchParams.get("topic") || "").trim();
  const count = Math.min(Math.max(Number(url.searchParams.get("count") || 8), 3), 12);

  if (!topic) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Query parameter 'topic' is required." }));
    return;
  }

  try {
    const summaries = await fetchTopicSummaries(topic, 16);
    const questions = [];
    for (let i = 0; i < summaries.length && questions.length < count; i += 1) {
      const q = buildQuestionFromSummary(summaries[i], summaries, questions.length);
      if (q) questions.push(q);
    }

    if (questions.length < 3) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          error: `Not enough structured facts found for "${topic}". Try a broader or more specific topic.`,
        })
      );
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.end(
      JSON.stringify({
        topic,
        totalQuestions: questions.length,
        generatedAt: new Date().toISOString(),
        questions,
      })
    );
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message || "Failed to generate topic quiz." }));
  }
}
