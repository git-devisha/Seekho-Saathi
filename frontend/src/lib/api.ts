import { z } from 'zod'
import type { Language } from './languages'
import * as S from './schemas'

export const API_BASE = '/api'

/** Typed API error. status 0 = network failure (offline / server down). */
export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const ErrorBodySchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) })

const TEACHER_TOKEN_KEY = 'seekho.teacherToken'
export const teacherToken = {
  get: () => sessionStorage.getItem(TEACHER_TOKEN_KEY),
  set: (t: string) => sessionStorage.setItem(TEACHER_TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TEACHER_TOKEN_KEY),
}

type Opts<T> = {
  method?: string
  body?: unknown
  schema?: z.ZodType<T>
  deviceToken?: string
  teacher?: boolean
  signal?: AbortSignal
}

export async function request<T = unknown>(path: string, opts: Opts<T> = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.deviceToken) headers['X-Device-Token'] = opts.deviceToken
  if (opts.teacher) {
    const t = teacherToken.get()
    if (t) headers.Authorization = `Bearer ${t}`
  }
  let res: Response
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError(0, 'network', 'Network unavailable')
  }
  if (!res.ok) {
    const parsed = ErrorBodySchema.safeParse(await res.json().catch(() => null))
    const err = parsed.success
      ? new ApiError(res.status, parsed.data.error.code, parsed.data.error.message)
      : new ApiError(res.status, 'http_error', res.statusText || `HTTP ${res.status}`)
    if (opts.teacher && res.status === 401 && path !== '/teacher/login') {
      teacherToken.clear()
      onTeacherUnauthorized()
    }
    throw err
  }
  if (res.status === 204) return undefined as T
  const json: unknown = await res.json()
  if (!opts.schema) return json as T
  const out = opts.schema.safeParse(json)
  if (!out.success) throw new ApiError(res.status, 'bad_response', `Unexpected response from ${path}`)
  return out.data
}

let onTeacherUnauthorized = () => {
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/teacher/login')) {
    window.location.assign('/teacher/login')
  }
}
export function setTeacherUnauthorizedHandler(fn: () => void) {
  onTeacherUnauthorized = fn
}

const q = (params: Record<string, string | number | undefined>) =>
  '?' +
  new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string | number] => e[1] !== undefined).map(([k, v]) => [k, String(v)]),
  ).toString()

// ---- Curriculum ----
export const api = {
  bundle: (class_level: number, language: Language) =>
    request(`/curriculum/bundle${q({ class_level, language })}`, { schema: S.BundleSchema }),
  lesson: (id: string, language: Language) =>
    request(`/curriculum/lessons/${encodeURIComponent(id)}${q({ language })}`, { schema: S.LessonSchema }),
  lessons: (class_level: number, subject: S.Subject, language: Language) =>
    request(`/curriculum/lessons${q({ class_level, subject, language })}`, { schema: z.array(S.LessonSummarySchema) }),

  // ---- Students ----
  createStudent: (body: {
    id: string
    display_name: string
    avatar: string
    class_level: number
    language: Language
    classroom_code?: string
  }) => request('/students', { method: 'POST', body, schema: S.CreateStudentResponseSchema }),
  patchStudent: (id: string, token: string, body: Record<string, unknown>) =>
    request(`/students/${id}`, { method: 'PATCH', body, deviceToken: token, schema: S.StudentSchema }),
  deleteStudent: (id: string, token: string) => request(`/students/${id}`, { method: 'DELETE', deviceToken: token }),
  progress: (id: string, token: string) => request(`/students/${id}/progress`, { deviceToken: token, schema: S.ProgressSchema }),
  assignments: (id: string, token: string) =>
    request(`/students/${id}/assignments`, { deviceToken: token, schema: S.StudentAssignmentsSchema }),
  syncEvents: (student_id: string, token: string, events: unknown[]) =>
    request('/sync/events', { method: 'POST', body: { student_id, events }, deviceToken: token, schema: S.SyncResultSchema }),
  tutor: (token: string, body: unknown, signal?: AbortSignal) =>
    request('/tutor/message', { method: 'POST', body, deviceToken: token, schema: S.TutorResponseSchema, signal }),

  // ---- Teacher ----
  login: (email: string, password: string) =>
    request('/teacher/login', { method: 'POST', body: { email, password }, schema: S.LoginResponseSchema, teacher: true }),
  me: () => request('/teacher/me', { teacher: true, schema: S.TeacherSchema }),
  classrooms: () => request('/teacher/classrooms', { teacher: true, schema: z.array(S.ClassroomSchema) }),
  createClassroom: (name: string, class_level: number) =>
    request('/teacher/classrooms', { method: 'POST', body: { name, class_level }, teacher: true, schema: S.ClassroomSchema }),
  classroom: (id: number) => request(`/teacher/classrooms/${id}`, { teacher: true, schema: S.ClassroomDetailSchema }),
  createGroup: (cid: number, name: string, student_ids: string[]) =>
    request(`/teacher/classrooms/${cid}/groups`, { method: 'POST', body: { name, student_ids }, teacher: true, schema: S.GroupSchema }),
  updateGroup: (gid: number, body: { name?: string; student_ids?: string[] }) =>
    request(`/teacher/groups/${gid}`, { method: 'PUT', body, teacher: true, schema: S.GroupSchema }),
  deleteGroup: (gid: number) => request(`/teacher/groups/${gid}`, { method: 'DELETE', teacher: true }),
  teacherAssignments: (cid: number) =>
    request(`/teacher/classrooms/${cid}/assignments`, { teacher: true, schema: z.array(S.AssignmentSchema) }),
  createAssignment: (cid: number, body: { lesson_id: string; group_id?: number; due_date?: string }) =>
    request(`/teacher/classrooms/${cid}/assignments`, { method: 'POST', body, teacher: true, schema: S.AssignmentSchema }),
  deleteAssignment: (aid: number) => request(`/teacher/assignments/${aid}`, { method: 'DELETE', teacher: true }),
  analytics: (cid: number) => request(`/teacher/classrooms/${cid}/analytics`, { teacher: true, schema: S.AnalyticsSchema }),
  teacherStudentProgress: (sid: string) =>
    request(`/teacher/students/${sid}/progress`, { teacher: true, schema: S.ProgressSchema }),
}
