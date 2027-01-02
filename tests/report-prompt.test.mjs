import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(file, modules) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (name) => modules[name] ?? require(name),
    process: { env: {} },
  });
  return exports;
}

const scoring = load("../lib/scoring.ts", {});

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
  const ai = load("../lib/ai/gemini.ts", {
    openai: { __esModule: true, default: FakeOpenAI },
    "../scoring": scoring,
  });
  return { calls, ...ai };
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

const question = { question: "What is an index?", answer: "A lookup structure", questionType: "technical", role: "Backend", experience: "0-1" };

test("an AI reply without a usable score is an error, not a score", async () => {
  for (const reply of ['{"feedback": "Nice"}', '{"score": "high"}', '{"score": 250}', "Sorry, I cannot help."]) {
    await assert.rejects(loadReportGenerator(reply).evaluateAnswer(question), reply);
  }
  const good = await loadReportGenerator('{"score": 64, "feedback": "Fine"}').evaluateAnswer(question);
  assert.equal(good.score, 64);
});

test("the prompt says when an answer was not scored", async () => {
  const { calls, generateInterviewReport } = loadReportGenerator('{"overallScore": 64}');
  await generateInterviewReport({ ...params, questionsAndAnswers: [{ ...params.questionsAndAnswers[0], score: null }] });
  assert.match(calls[0].messages.at(-1).content, /Score: not scored/);
});

test("without the AI, a report has no invented numbers", () => {
  const none = scoring.reportWithoutAI([{ answered: true, score: null }, { answered: false, score: 0 }]);
  assert.equal(none.overallScore, null);
  assert.match(none.detailedFeedback, /answered 1 of 2 questions\. No answer was scored\./);

  const some = scoring.reportWithoutAI([
    { answered: true, score: 80 }, { answered: true, score: 61 }, { answered: true, score: null },
  ]);
  assert.equal(some.overallScore, 71);
  assert.equal(some.communicationScore, null);
  assert.match(some.detailedFeedback, /1 answer could not be scored and is not counted/);
});
