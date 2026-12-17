import { z } from 'zod'
import { LANGUAGE_CODES } from './languages'

export const LanguageSchema = z.enum(LANGUAGE_CODES)
export const SubjectSchema = z.enum(['english', 'hindi', 'kannada', 'math', 'evs', 'social'])
export type Subject = z.infer<typeof SubjectSchema>
export const SUBJECTS: Subject[] = ['english', 'hindi', 'kannada', 'math', 'evs', 'social']

const opt = <T extends z.ZodType>(s: T) => s.nullish()

export const MisconceptionSchema = z.object({ wrong_answer: z.string(), label: z.string(), explanation: z.string() })

export const QuestionSchema = z.object({
  id: z.string(),
  type: z.enum(['mcq', 'number', 'text']),
  prompt: z.string(),
  options: opt(z.array(z.string())),
  answer: z.string(),
  accepted_answers: opt(z.array(z.string())),
  explanation: z.string(),
  hint: z.string(),
  difficulty: z.number(),
  misconceptions: opt(z.array(MisconceptionSchema)),
})
export type Question = z.infer<typeof QuestionSchema>

export const LessonSummarySchema = z.object({
  id: z.string(),
  class_level: z.number(),
  subject: SubjectSchema,
  topic_key: z.string(),
  title: z.string(),
  language: LanguageSchema,
  fallback_language: z.boolean(),
})
export type LessonSummary = z.infer<typeof LessonSummarySchema>

export const LessonSchema = LessonSummarySchema.extend({
  objectives: z.array(z.string()),
  concepts: z.array(z.string()),
  explanation: z.string(),
  examples: z.array(z.string()),
  activities: z.array(z.string()),
  revision: z.array(z.string()).optional(),
  questions: z.array(QuestionSchema),
  source: z.object({ framework: z.string(), reference: z.string(), note: z.string() }),
  teaches_language: opt(LanguageSchema),
})
export type Lesson = z.infer<typeof LessonSchema>

export const BundleSchema = z.object({ version: z.string(), lessons: z.array(LessonSchema) })
export type Bundle = z.infer<typeof BundleSchema>

export const StudentSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  avatar: z.string(),
  class_level: z.number(),
  language: LanguageSchema,
  classroom_id: opt(z.number()),
})
export const CreateStudentResponseSchema = z.object({ student: StudentSchema, device_token: z.string() })

export const RecommendationSchema = z.object({
  lesson_id: z.string(),
  title: z.string(),
  reason_code: z.enum(['continue', 'review_gap', 'next_topic', 'assigned']),
  reason: z.string(),
})
export type Recommendation = z.infer<typeof RecommendationSchema>

export const ProgressSchema = z.object({
  lessons: z.array(
    z.object({
      lesson_id: z.string(),
      title: z.string(),
      subject: SubjectSchema,
      status: z.enum(['not_started', 'in_progress', 'completed']),
      attempts: z.number(),
      correct: z.number(),
      answered: z.number(),
      mastery: z.number(),
      last_activity: opt(z.string()),
    }),
  ),
  subjects: z.array(z.object({ subject: SubjectSchema, mastery: z.number(), lessons_completed: z.number() })),
  recommendations: z.array(RecommendationSchema),
})
export type Progress = z.infer<typeof ProgressSchema>

export const StudentAssignmentsSchema = z.array(
  z.object({
    id: z.number(),
    lesson_id: z.string(),
    title: z.string(),
    subject: SubjectSchema,
    due_date: opt(z.string()),
    completed: z.boolean(),
  }),
)
export type StudentAssignment = z.infer<typeof StudentAssignmentsSchema>[number]

export const SyncResultSchema = z.object({
  accepted: z.array(z.string()),
  duplicates: z.array(z.string()),
  rejected: z.array(z.object({ event_id: z.string(), reason: z.string() })),
})

export const VisualActivitySchema = z.object({
  kind: z.enum(['counting', 'number_line', 'grouping']),
  items: z.number(),
  emoji: z.string(),
  caption: z.string(),
})
export type VisualActivity = z.infer<typeof VisualActivitySchema>

export const TutorResponseSchema = z.object({
  text: z.string(),
  language: LanguageSchema,
  explanation_type: z.enum(['concept', 'example', 'hint', 'feedback', 'simplified', 'question', 'redirect', 'fallback']),
  follow_up_question: opt(z.object({ lesson_id: z.string(), question_id: z.string(), prompt: z.string() })),
  quiz_question: opt(QuestionSchema),
  visual_activity: opt(VisualActivitySchema),
  recommendation: opt(RecommendationSchema),
  evaluation: opt(
    z.object({ correct: z.boolean(), misconception: opt(z.object({ label: z.string(), explanation: z.string() })) }),
  ),
  sources: z.array(z.object({ lesson_id: z.string(), title: z.string(), reference: z.string() })),
  provider: z.string(),
  tools_used: z.array(z.string()),
})
export type TutorResponse = z.infer<typeof TutorResponseSchema>

// Teacher
export const TeacherSchema = z.object({ id: z.number(), name: z.string(), email: z.string() })
export const LoginResponseSchema = z.object({ access_token: z.string(), teacher: TeacherSchema })
export const ClassroomSchema = z.object({
  id: z.number(),
  name: z.string(),
  class_level: z.number(),
  join_code: z.string(),
  student_count: z.number(),
})
export type Classroom = z.infer<typeof ClassroomSchema>
export const GroupSchema = z.object({ id: z.number(), name: z.string(), student_ids: z.array(z.string()) })
export type Group = z.infer<typeof GroupSchema>
export const ClassroomDetailSchema = ClassroomSchema.extend({
  students: z.array(
    z.object({
      id: z.string(),
      display_name: z.string(),
      avatar: z.string(),
      mastery: z.number(),
      lessons_completed: z.number(),
      last_activity: opt(z.string()),
    }),
  ),
  groups: z.array(GroupSchema),
})
export type ClassroomDetail = z.infer<typeof ClassroomDetailSchema>
export const AssignmentSchema = z.object({
  id: z.number(),
  lesson_id: z.string(),
  title: z.string(),
  subject: SubjectSchema,
  group_id: opt(z.number()),
  due_date: opt(z.string()),
  completed_count: z.number(),
  total_count: z.number(),
})
export type Assignment = z.infer<typeof AssignmentSchema>
export const AnalyticsSchema = z.object({
  has_data: z.boolean(),
  subjects: z.array(z.object({ subject: SubjectSchema, avg_mastery: z.number(), answered: z.number() })),
  gaps: z.array(
    z.object({ lesson_id: z.string(), question_id: z.string(), prompt: z.string(), attempts: z.number(), correct_rate: z.number() }),
  ),
  misconceptions: z.array(z.object({ label: z.string(), count: z.number() })),
  students_needing_help: z.array(z.object({ id: z.string(), display_name: z.string(), mastery: z.number() })),
  recommendations: z.array(z.object({ lesson_id: z.string(), title: z.string(), reason: z.string() })),
})
export type Analytics = z.infer<typeof AnalyticsSchema>
