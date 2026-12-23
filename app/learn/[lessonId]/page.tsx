import { notFound } from "next/navigation";
import { lessons, getLesson } from "@/lib/curriculum";
import { LessonScreen } from "@/components/lesson";
import { ReadScreen } from "@/components/read";
export function generateStaticParams() { return lessons.map((lesson) => ({ lessonId: lesson.id })); }
export async function generateMetadata({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  return { title: getLesson(lessonId)?.title ?? "Lesson" };
}
export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const lesson = getLesson(lessonId);
  if (!lesson) notFound();
  return lesson.kind === "written" ? <ReadScreen key={lesson.id} lesson={lesson} /> : <LessonScreen key={lesson.id} lesson={lesson} />;
}
