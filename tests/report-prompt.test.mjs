import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadReportGenerator(reply) {
  const calls = [];
  class FakeOpenAI {
    chat = {
      completions: {
        create: async (request) => {
          calls.push(request);
          return { choices: [{ message: { content: reply } }] };
        },
      },
    };
  }
  const source = readFileSync(new URL("../lib/ai/gemini.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (name) => (name === "openai" ? { __esModule: true, default: FakeOpenAI } : require(name)),
    process: { env: {} },
  });
  return { calls, generateInterviewReport: exports.generateInterviewReport };
}

const params = {
  role: "Backend Engineer",
  experience: "0-1 years",
  interviewType: "technical",
  questionsAndAnswers: [
    { question: "What is an index?", answer: "A lookup structure", score: 64, questionType: "technical" },
  ],
};

test("report prompt contains the submitted answers and their scores", async () => {
  const { calls, generateInterviewReport } = loadReportGenerator('{"overallScore": 64}');
  await generateInterviewReport(params);
  const prompt = calls[0].messages.at(-1).content;
  assert.match(prompt, /What is an index\?/);
  assert.match(prompt, /A lookup structure/);
  assert.match(prompt, /Score: 64\/100/);
});

test("report prompt ignores camera metrics even if a caller passes them", async () => {
  const { calls, generateInterviewReport } = loadReportGenerator('{"overallScore": 64}');
  await generateInterviewReport({
    ...params,
    emotionSummary: { averageConfidence: 0.91, averageAttention: 0.93, averageEyeContact: 0.9, averageStress: 0.1 },
  });
  assert.doesNotMatch(calls[0].messages.at(-1).content, /emotion|attention|91%|93%/i);
});
