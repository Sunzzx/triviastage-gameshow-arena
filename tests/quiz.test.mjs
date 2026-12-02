import assert from "node:assert/strict";
import test from "node:test";
import handler, {
  buildQuestionFromSummary,
  cleanSentence,
  pickDistractors,
} from "../api/quiz.js";

test("cleanSentence strips parentheticals and normalizes whitespace", () => {
  assert.equal(
    cleanSentence("Quantum computing (QC)   uses   qubits."),
    "Quantum computing uses qubits."
  );
});

test("pickDistractors returns 3 unique items excluding the answer", () => {
  const res = pickDistractors("Qubit", ["Qubit", "qubit", "Bit", "Gate", "Wave", "Spin"], 3);
  assert.equal(res.length, 3);
  assert.ok(!res.some((x) => x.toLowerCase() === "qubit"));
  assert.equal(new Set(res.map((x) => x.toLowerCase())).size, 3);
});

test("buildQuestionFromSummary produces concept and year-milestone questions", () => {
  const summaries = [
    {
      title: "Qubit",
      description: "Basic unit of quantum information",
      extract: "A qubit is the basic unit of quantum information in quantum computing. It was formalized in 1995 by Benjamin Schumacher.",
      content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Qubit" } },
    },
    { title: "Quantum gate", extract: "Quantum gate operates on qubits in circuits.", content_urls: {} },
    { title: "Quantum entanglement", extract: "Quantum entanglement links particle states.", content_urls: {} },
    { title: "Quantum annealing", extract: "Quantum annealing solves optimization problems.", content_urls: {} },
  ];

  const q0 = buildQuestionFromSummary(summaries[0], summaries, 0);
  assert.ok(q0);
  assert.equal(q0.options.length, 4);
  assert.equal(q0.options[q0.correctIndex], "Qubit");
  assert.equal(q0.tier, "Warmup");

  const q1 = buildQuestionFromSummary(summaries[0], summaries, 1);
  assert.ok(q1);
  assert.equal(q1.options[q1.correctIndex], "1995");
});

test("handler rejects empty topic with 400", async () => {
  let status = 0;
  let body = "";
  const res = {
    set statusCode(v) { status = v; },
    get statusCode() { return status; },
    setHeader() {},
    end(chunk) { body = String(chunk || ""); },
  };
  await handler({ url: "/api/quiz?topic=" }, res);
  assert.equal(status, 400);
  assert.ok(JSON.parse(body).error.includes("required"));
});
