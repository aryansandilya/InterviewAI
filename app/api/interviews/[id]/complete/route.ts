import { auth } from "@clerk/nextjs/server";
import { after, NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  interviews,
  questions,
  answers,
  interviewReports,
} from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { generateInterviewReport, type InterviewReport } from "@/lib/ai/gemini";
import { scoreAnswer } from "@/lib/score-answer";
import { reportWithoutAI } from "@/lib/scoring";

async function generateAndSaveReport(
  id: string,
  userId: string,
  interview: { role: string; experience: string; interviewType: string }
) {
  try {
    const [interviewQuestions, interviewAnswers] = await Promise.all([
      db.query.questions.findMany({
        where: eq(questions.interviewId, id),
        orderBy: (q, { asc }) => [asc(q.orderIndex)],
      }),
      db.query.answers.findMany({
        where: and(eq(answers.interviewId, id), eq(answers.userId, userId)),
      }),
    ]);

    const questionsAndAnswers = await Promise.all(
      interviewQuestions.map(async (q) => {
        const ans = interviewAnswers.find((a) => a.questionId === q.id);
        const text = (ans?.answerText || ans?.transcription || ans?.codeAnswer || "").trim();
        return {
          question: q.questionText,
          answered: text.length > 0,
          answer: text || "No answer provided",
          // The last answer may still be unscored, or the AI may have failed the first time.
          score: !ans || !text ? 0 : (ans.score ?? (await scoreAnswer(ans, q, interview))),
          questionType: q.questionType,
        };
      })
    );

    const answeredQs = questionsAndAnswers.filter((q) => q.answered);
    let report: InterviewReport;

    if (answeredQs.length === 0) {
      // Instant report — no AI needed
      report = {
        overallScore: 0,
        technicalScore: 0,
        communicationScore: 0,
        confidenceScore: 0,
        problemSolvingScore: 0,
        strengths: [],
        weaknesses: ["No questions were answered"],
        improvements: ["Complete the full interview", "Attempt every question"],
        detailedFeedback: "The interview ended before any question was answered. Complete a full session to get feedback.",
        recommendations: ["Start a new interview and answer each question"],
        nextSteps: ["Create a new interview"],
      };
    } else {
      try {
        report = await generateInterviewReport({
          role: interview.role,
          experience: interview.experience,
          interviewType: interview.interviewType,
          questionsAndAnswers,
        });
      } catch (err) {
        console.error("Report generation error:", err);
        report = reportWithoutAI(questionsAndAnswers);
      }
    }

    await db
      .insert(interviewReports)
      .values({
        interviewId: id,
        userId,
        overallScore: report.overallScore,
        technicalScore: report.technicalScore,
        communicationScore: report.communicationScore,
        confidenceScore: report.confidenceScore,
        problemSolvingScore: report.problemSolvingScore,
        strengths: report.strengths,
        weaknesses: report.weaknesses,
        improvements: report.improvements,
        detailedFeedback: report.detailedFeedback,
        recommendations: report.recommendations,
        nextSteps: report.nextSteps,
      })
      .onConflictDoUpdate({
        target: interviewReports.interviewId,
        set: {
          overallScore: report.overallScore,
          technicalScore: report.technicalScore,
          communicationScore: report.communicationScore,
          confidenceScore: report.confidenceScore,
          problemSolvingScore: report.problemSolvingScore,
          strengths: report.strengths,
          weaknesses: report.weaknesses,
          improvements: report.improvements,
          detailedFeedback: report.detailedFeedback,
          recommendations: report.recommendations,
          nextSteps: report.nextSteps,
        },
      });

    await db
      .update(interviews)
      .set({ overallScore: report.overallScore })
      .where(eq(interviews.id, id));
  } catch (err) {
    console.error("Background report error:", err);
  }
}

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    const interview = await db.query.interviews.findFirst({
      where: and(eq(interviews.id, id), eq(interviews.userId, userId)),
    });
    if (!interview) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Already completed — return immediately
    if (interview.status === "completed") {
      return NextResponse.json({ success: true, data: { score: interview.overallScore } });
    }

    const completedAt = new Date();
    const duration = Math.round(
      (completedAt.getTime() - (interview.startedAt ?? interview.createdAt).getTime()) / 1000
    );

    // Mark as completed FIRST — respond immediately
    await db
      .update(interviews)
      .set({ status: "completed", completedAt, duration, updatedAt: new Date() })
      .where(eq(interviews.id, id));

    // after() keeps a serverless function alive until the report is saved.
    after(() =>
      generateAndSaveReport(id, userId, {
        role: interview.role,
        experience: interview.experience,
        interviewType: interview.interviewType,
      })
    );

    // Return immediately — frontend navigates to report page
    return NextResponse.json({ success: true, data: { score: null } });
  } catch (error) {
    console.error("[POST /api/interviews/:id/complete]", error);
    return NextResponse.json({ error: "Failed to complete interview" }, { status: 500 });
  }
}
