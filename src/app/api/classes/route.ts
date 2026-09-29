import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { listEnrollments } from "@/lib/server/db";
import { canViewCourseContent, getStudentCourse, listLiveSessions, listPublicCourses } from "@/lib/server/content";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false }, { status: 401 });
  const ids = user.role === "teacher" || user.role === "admin"
    ? listPublicCourses().filter((course) => canViewCourseContent(user, course.id)).map((course) => course.id)
    : listEnrollments(user.id).map((item) => item.course_id);
  const classes = ids.flatMap((courseId) => {
    const course = getStudentCourse(courseId);
    if (!course || !canViewCourseContent(user, courseId)) return [];
    return listLiveSessions(courseId).filter((session) => !session.scheduledAt || Date.parse(session.scheduledAt) + 2 * 60 * 60 * 1000 >= Date.now())
      .map((session) => ({ ...session, courseId, courseTitle: course.title,
        title: course.chapters.find((chapter) => chapter.id === session.chapterId)?.lessons.find((lesson) => lesson.id === session.lessonId)?.title
          ?? course.chapters.find((chapter) => chapter.id === session.chapterId)?.title ?? course.title }));
  }).sort((a, b) => Date.parse(a.scheduledAt ?? "1970-01-01") - Date.parse(b.scheduledAt ?? "1970-01-01"));
  return NextResponse.json({ success: true, classes }, { headers: { "Cache-Control": "private, no-store" } });
}
