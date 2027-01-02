/**
 * What a score may be. A score is a number the AI gave, zero for a question that was
 * not answered, or null: answered, but not scored because the AI service failed. Null
 * is shown as "Not scored" and never replaced by a guess.
 */
export type Score = number | null;

/** An AI's score, if it is a number from 0 to 100. */
export function readScore(value: unknown): Score {
  return typeof value === "number" && value >= 0 && value <= 100 ? value : null;
}

/** The mean of the answers that were scored. Null if none was. */
export function averageScore(scores: Score[]): Score {
  const scored = scores.filter((score) => score !== null);
  if (scored.length === 0) return null;
  return Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length);
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** The report when the AI cannot write one. It only states what is known. */
export function reportWithoutAI(questions: { answered: boolean; score: Score }[]) {
  const answered = questions.filter((q) => q.answered);
  const unanswered = questions.length - answered.length;
  const unscored = answered.filter((q) => q.score === null).length;
  const overallScore = averageScore(answered.map((q) => q.score));
  return {
    overallScore,
    technicalScore: null,
    communicationScore: null,
    confidenceScore: null,
    problemSolvingScore: null,
    strengths: [] as string[],
    weaknesses: unanswered ? [`${count(unanswered, "question")} not answered`] : ([] as string[]),
    improvements: [] as string[],
    detailedFeedback: [
      "The AI service did not respond, so there is no written feedback for this interview.",
      `You answered ${answered.length} of ${count(questions.length, "question")}.`,
      overallScore === null ? "No answer was scored." : `Your scored answers average ${overallScore} out of 100.`,
      overallScore !== null && unscored ? `${count(unscored, "answer")} could not be scored and ${unscored === 1 ? "is" : "are"} not counted.` : "",
    ].filter(Boolean).join(" "),
    recommendations: [] as string[],
    nextSteps: [] as string[],
  };
}
