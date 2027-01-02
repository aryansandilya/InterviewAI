import { eq } from "drizzle-orm";
import { evaluateAnswer } from "@/lib/ai/gemini";
import { db } from "@/lib/db";
import { answers } from "@/lib/db/schema";
import type { Score } from "@/lib/scoring";

/** Ask the AI for a score and save it. Returns null, and saves nothing, if that fails. */
export async function scoreAnswer(
  answer: { id: string; answerText: string | null; transcription: string | null; codeAnswer: string | null },
  question: { questionText: string; questionType: string; expectedAnswer: string | null },
  interview: { role: string; experience: string }
): Promise<Score> {
  try {
    const evaluation = await evaluateAnswer({
      question: question.questionText,
      answer: (answer.answerText || answer.transcription || answer.codeAnswer || "").trim(),
      questionType: question.questionType,
      expectedAnswer: question.expectedAnswer || undefined,
      role: interview.role,
      experience: interview.experience,
    });
    await db.update(answers).set(evaluation).where(eq(answers.id, answer.id));
    return evaluation.score;
  } catch (error) {
    console.error("Answer could not be scored:", error);
    return null;
  }
}
