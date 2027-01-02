export const dynamic = "force-dynamic";
import { auth } from "@clerk/nextjs/server";
import { after, NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { answers, questions, interviews } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { SubmitAnswerSchema } from "@/types";
import { scoreAnswer } from "@/lib/score-answer";
import { ZodError } from "zod";

const NO_ANSWER = {
  score: 0,
  feedback: "No answer was provided.",
  strengths: [] as string[],
  improvements: ["Always attempt an answer, even if unsure"],
};
const NOT_SCORED = { score: null, feedback: null, strengths: null, improvements: null };

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const data = SubmitAnswerSchema.parse(body);

    const [question, interview] = await Promise.all([
      db.query.questions.findFirst({
        where: and(eq(questions.id, data.questionId), eq(questions.interviewId, data.interviewId)),
      }),
      db.query.interviews.findFirst({
        where: and(eq(interviews.id, data.interviewId), eq(interviews.userId, userId)),
      }),
    ]);

    if (!question) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    if (!interview) return NextResponse.json({ error: "Interview not found" }, { status: 404 });

    // Mark interview in_progress if pending
    if (interview.status === "pending") {
      await db.update(interviews)
        .set({ status: "in_progress", startedAt: new Date(), updatedAt: new Date() })
        .where(eq(interviews.id, data.interviewId));
    }

    const answerContent = (data.answerText || data.transcription || data.codeAnswer || "").trim();
    const hasAnswer = answerContent.length >= 5;

    // Save first and score afterwards, so that the next question does not wait for the AI.
    const values = {
      answerText: data.answerText ?? null,
      codeAnswer: data.codeAnswer ?? null,
      transcription: data.transcription ?? null,
      timeTaken: data.timeTaken ?? null,
      ...(hasAnswer ? NOT_SCORED : NO_ANSWER),
    };
    const existing = await db.query.answers.findFirst({
      where: and(eq(answers.questionId, data.questionId), eq(answers.userId, userId)),
    });
    const [saved] = existing
      ? await db.update(answers).set({ ...values, updatedAt: new Date() })
          .where(eq(answers.id, existing.id)).returning()
      : await db.insert(answers).values({
          ...values, questionId: data.questionId, interviewId: data.interviewId, userId,
        }).returning();

    if (hasAnswer) {
      // after() keeps a serverless function alive until the work is done.
      after(() => scoreAnswer(saved, question, interview));
    }

    return NextResponse.json({ success: true, data: { score: values.score } });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    console.error("[POST /api/answers]", error);
    return NextResponse.json({ error: "Failed to submit answer" }, { status: 500 });
  }
}
