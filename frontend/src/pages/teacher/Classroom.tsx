import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Button, EmptyState, ErrorState, LoadingState } from '../../components/ui'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { SUBJECTS, type ClassroomDetail, type Group, type Subject } from '../../lib/schemas'

const TABS = ['students', 'groups', 'assignments', 'analytics'] as const
type Tab = (typeof TABS)[number]

const pct = (x: number) => `${Math.round(x * 100)}%`
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString() : '—')

export default function Classroom() {
  const { id } = useParams()
  const cid = Number(id)
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'students'
  const detail = useQuery({ queryKey: ['teacher', 'classroom', cid], queryFn: () => api.classroom(cid), enabled: Number.isFinite(cid) })
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  if (detail.isPending) return <LoadingState />
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
  const c = detail.data

  const select = (i: number) => {
    const next = TABS[(i + TABS.length) % TABS.length]
    setParams({ tab: next }, { replace: true })
    tabRefs.current[TABS.indexOf(next)]?.focus()
  }

  return (
    <div className="flex flex-col gap-5">
      <Link to="/teacher" className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-peacock">
        <ArrowLeft className="size-4" aria-hidden /> {t('teacher.classrooms')}
      </Link>
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-body text-2xl font-semibold">{c.name}</h1>
        <span className="text-ink-soft">{t('common.classN', { n: c.class_level })}</span>
        <span>
          {t('teacher.joinCode')}: <strong className="font-mono text-lg tracking-widest">{c.join_code}</strong>
        </span>
      </header>

      <div role="tablist" aria-label={t('teacher.sections')} className="flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((k, i) => (
          <button
            key={k}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') select(i + 1)
              if (e.key === 'ArrowLeft') select(i - 1)
            }}
            className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold ${
              tab === k ? 'border-peacock text-peacock' : 'border-transparent text-ink-soft hover:text-ink'
            }`}
          >
            {t(`teacher.tab.${k}`)}
          </button>
        ))}
      </div>

      <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'students' && <StudentsTab c={c} />}
        {tab === 'groups' && <GroupsTab c={c} />}
        {tab === 'assignments' && <AssignmentsTab c={c} />}
        {tab === 'analytics' && <AnalyticsTab cid={c.id} />}
      </section>
    </div>
  )
}

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2.5 w-24 overflow-hidden rounded-full bg-sky" role="img" aria-label={`${label}: ${pct(value)}`}>
        <span className="block h-full rounded-full bg-peacock" style={{ width: pct(Math.max(0, Math.min(1, value))) }} />
      </span>
      <span className="tabular-nums">{pct(value)}</span>
    </span>
  )
}

function StudentsTab({ c }: { c: ClassroomDetail }) {
  const { t } = useI18n()
  const nav = useNavigate()
  if (!c.students.length) return <EmptyState title={t('teacher.noStudents')} body={t('teacher.noStudentsBody', { code: c.join_code })} />
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-desk text-ink-soft">
          <tr>
            <th className="px-4 py-3 font-semibold">{t('teacher.student')}</th>
            <th className="px-4 py-3 font-semibold">{t('teacher.mastery')}</th>
            <th className="px-4 py-3 font-semibold">{t('teacher.lessonsDone')}</th>
            <th className="px-4 py-3 font-semibold">{t('teacher.lastActivity')}</th>
          </tr>
        </thead>
        <tbody>
          {c.students.map((s) => (
            <tr key={s.id} className="cursor-pointer border-t border-line hover:bg-peacock-soft/40" onClick={() => nav(`/teacher/students/${s.id}`, { state: { name: s.display_name } })}>
              <td className="px-4 py-2">
                <Link to={`/teacher/students/${s.id}`} state={{ name: s.display_name }} className="inline-flex min-h-10 items-center gap-2 font-semibold text-peacock underline-offset-2 hover:underline">
                  <span aria-hidden>{s.avatar}</span> {s.display_name}
                </Link>
              </td>
              <td className="px-4 py-2">
                <Bar value={s.mastery} label={t('teacher.mastery')} />
              </td>
              <td className="px-4 py-2 tabular-nums">{s.lessons_completed}</td>
              <td className="px-4 py-2">{fmtDate(s.last_activity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function GroupForm({ c, group, onDone }: { c: ClassroomDetail; group?: Group; onDone: () => void }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [name, setName] = useState(group?.name ?? '')
  const [members, setMembers] = useState<string[]>(group?.student_ids ?? [])
  const save = useMutation({
    mutationFn: () => (group ? api.updateGroup(group.id, { name: name.trim(), student_ids: members }) : api.createGroup(c.id, name.trim(), members)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['teacher', 'classroom', c.id] })
      onDone()
    },
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) save.mutate()
      }}
      className="flex flex-col gap-3 rounded-xl border border-peacock bg-white p-4"
    >
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t('teacher.groupName')}
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} className="min-h-11 max-w-sm rounded-lg border border-line px-3 text-base font-normal" />
      </label>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t('teacher.members')}</legend>
        {c.students.length ? (
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {c.students.map((s) => (
              <label key={s.id} className="flex min-h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-peacock"
                  checked={members.includes(s.id)}
                  onChange={(e) => setMembers((m) => (e.target.checked ? [...m, s.id] : m.filter((x) => x !== s.id)))}
                />
                {s.avatar} {s.display_name}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t('teacher.noStudents')}</p>
        )}
      </fieldset>
      {save.isError && <p role="alert" className="text-sm text-kumkum">{t('error.generic')}</p>}
      <div className="flex gap-2">
        <Button type="submit" compact disabled={save.isPending || !name.trim()}>
          {t('common.save')}
        </Button>
        <Button variant="quiet" compact onClick={onDone}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}

function GroupsTab({ c }: { c: ClassroomDetail }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const del = useMutation({
    mutationFn: (gid: number) => api.deleteGroup(gid),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher', 'classroom', c.id] }),
  })
  const names = new Map(c.students.map((s) => [s.id, s.display_name]))
  return (
    <div className="flex flex-col gap-3">
      {editing === 'new' ? (
        <GroupForm c={c} onDone={() => setEditing(null)} />
      ) : (
        <Button compact className="self-start" onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden /> {t('teacher.newGroup')}
        </Button>
      )}
      {!c.groups.length && editing !== 'new' && <EmptyState title={t('teacher.noGroups')} body={t('teacher.noGroupsBody')} />}
      <ul className="flex flex-col gap-3">
        {c.groups.map((g) =>
          editing === g.id ? (
            <li key={g.id}>
              <GroupForm c={c} group={g} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={g.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{g.name}</p>
                <p className="text-sm text-ink-soft">{g.student_ids.map((id) => names.get(id) ?? '?').join(', ') || t('teacher.noMembers')}</p>
              </div>
              <Button variant="quiet" compact onClick={() => setEditing(g.id)}>
                <Pencil className="size-4" aria-hidden /> {t('common.edit')}
              </Button>
              <Button
                variant="quiet"
                compact
                className="text-kumkum"
                disabled={del.isPending}
                onClick={() => window.confirm(t('teacher.confirmDeleteGroup', { name: g.name })) && del.mutate(g.id)}
              >
                <Trash2 className="size-4" aria-hidden /> {t('common.delete')}
              </Button>
            </li>
          ),
        )}
      </ul>
    </div>
  )
}

function AssignmentsTab({ c }: { c: ClassroomDetail }) {
  const { t, lang } = useI18n()
  const qc = useQueryClient()
  const [cls, setCls] = useState(c.class_level)
  const [subject, setSubject] = useState<Subject>('math')
  const [lessonId, setLessonId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [due, setDue] = useState('')
  const list = useQuery({ queryKey: ['teacher', 'assignments', c.id], queryFn: () => api.teacherAssignments(c.id) })
  const lessons = useQuery({ queryKey: ['teacher', 'lessons', cls, subject, lang], queryFn: () => api.lessons(cls, subject, lang) })
  const refresh = () => qc.invalidateQueries({ queryKey: ['teacher', 'assignments', c.id] })
  const create = useMutation({
    mutationFn: () =>
      api.createAssignment(c.id, { lesson_id: lessonId, ...(groupId ? { group_id: Number(groupId) } : {}), ...(due ? { due_date: due } : {}) }),
    onSuccess: () => {
      setLessonId('')
      void refresh()
    },
  })
  const del = useMutation({ mutationFn: (aid: number) => api.deleteAssignment(aid), onSuccess: refresh })
  const groupName = new Map(c.groups.map((g) => [g.id, g.name]))
  const field = 'min-h-11 rounded-lg border border-line bg-white px-3 text-base font-normal'

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (lessonId) create.mutate()
        }}
        className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.classLevel')}
          <select value={cls} onChange={(e) => (setCls(Number(e.target.value)), setLessonId(''))} className={field}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {t('common.classN', { n })}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.subject')}
          <select value={subject} onChange={(e) => (setSubject(e.target.value as Subject), setLessonId(''))} className={field}>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {t(`subject.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold lg:col-span-2">
          {t('teacher.lesson')}
          <select value={lessonId} onChange={(e) => setLessonId(e.target.value)} required className={field} disabled={lessons.isPending}>
            <option value="">{lessons.isPending ? t('common.loading') : lessons.isError ? t('error.generic') : t('teacher.pickLesson')}</option>
            {lessons.data?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.group')}
          <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={field}>
            <option value="">{t('teacher.wholeClass')}</option>
            {c.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.dueDate')}
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={field} />
        </label>
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-6">
          <Button type="submit" compact disabled={!lessonId || create.isPending}>
            <Plus className="size-4" aria-hidden /> {t('teacher.assign')}
          </Button>
          {create.isError && <p role="alert" className="text-sm text-kumkum">{t('error.generic')}</p>}
        </div>
      </form>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data.length ? (
        <EmptyState title={t('teacher.noAssignments')} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-desk text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('teacher.lesson')}</th>
                <th className="px-4 py-3 font-semibold">{t('teacher.group')}</th>
                <th className="px-4 py-3 font-semibold">{t('teacher.dueDate')}</th>
                <th className="px-4 py-3 font-semibold">{t('teacher.completed')}</th>
                <th className="px-4 py-3">
                  <span className="sr-only">{t('common.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <span className="font-semibold">{a.title}</span>
                    <span className="block text-ink-soft">{t(`subject.${a.subject}`)}</span>
                  </td>
                  <td className="px-4 py-2">{a.group_id ? (groupName.get(a.group_id) ?? '—') : t('teacher.wholeClass')}</td>
                  <td className="px-4 py-2">{fmtDate(a.due_date)}</td>
                  <td className="px-4 py-2 tabular-nums">
                    {a.completed_count} / {a.total_count}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button
                      variant="quiet"
                      compact
                      className="text-kumkum"
                      disabled={del.isPending}
                      aria-label={`${t('common.delete')}: ${a.title}`}
                      onClick={() => window.confirm(t('teacher.confirmDeleteAssignment', { title: a.title })) && del.mutate(a.id)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function AnalyticsTab({ cid }: { cid: number }) {
  const { t } = useI18n()
  const q = useQuery({ queryKey: ['teacher', 'analytics', cid], queryFn: () => api.analytics(cid) })
  if (q.isPending) return <LoadingState />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const a = q.data
  if (!a.has_data) return <EmptyState title={t('teacher.noData')} body={t('teacher.noDataBody')} />

  const card = 'flex flex-col gap-3 rounded-xl border border-line bg-white p-4'
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card} aria-labelledby="an-subj">
        <h2 id="an-subj" className="font-body text-lg font-semibold">
          {t('teacher.subjectMastery')}
        </h2>
        {a.subjects.length ? (
          <ul className="flex flex-col gap-2">
            {a.subjects.map((s) => (
              <li key={s.subject} className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm">
                <span className="font-semibold">{t(`subject.${s.subject}`)}</span>
                <span className="flex flex-wrap items-center gap-3">
                  <Bar value={s.avg_mastery} label={t('teacher.mastery')} />
                  <span className="text-ink-soft">{t('teacher.answered', { n: s.answered })}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t('teacher.none')}</p>
        )}
      </section>

      <section className={card} aria-labelledby="an-help">
        <h2 id="an-help" className="font-body text-lg font-semibold">
          {t('teacher.needingHelp')}
        </h2>
        {a.students_needing_help.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {a.students_needing_help.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <Link to={`/teacher/students/${s.id}`} state={{ name: s.display_name }} className="inline-flex min-h-10 items-center font-semibold text-peacock hover:underline">
                  {s.display_name}
                </Link>
                <Bar value={s.mastery} label={t('teacher.mastery')} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t('teacher.none')}</p>
        )}
      </section>

      <section className={`${card} lg:col-span-2`} aria-labelledby="an-gaps">
        <h2 id="an-gaps" className="font-body text-lg font-semibold">
          {t('teacher.gaps')}
        </h2>
        {a.gaps.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-ink-soft">
                <tr>
                  <th className="py-2 pr-4 font-semibold">{t('teacher.question')}</th>
                  <th className="py-2 pr-4 font-semibold">{t('teacher.attempts')}</th>
                  <th className="py-2 font-semibold">{t('teacher.correctRate')}</th>
                </tr>
              </thead>
              <tbody>
                {a.gaps.map((g) => (
                  <tr key={`${g.lesson_id}-${g.question_id}`} className="border-t border-line">
                    <td className="py-2 pr-4">{g.prompt}</td>
                    <td className="py-2 pr-4 tabular-nums">{g.attempts}</td>
                    <td className="py-2">
                      <Bar value={g.correct_rate} label={t('teacher.correctRate')} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-ink-soft">{t('teacher.none')}</p>
        )}
      </section>

      <section className={card} aria-labelledby="an-mis">
        <h2 id="an-mis" className="font-body text-lg font-semibold">
          {t('teacher.misconceptions')}
        </h2>
        {a.misconceptions.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {a.misconceptions.map((m) => (
              <li key={m.label} className="flex justify-between gap-2">
                <span>{m.label.replace(/[-_]/g, ' ')}</span>
                <span className="tabular-nums text-ink-soft">{t('teacher.times', { n: m.count })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t('teacher.none')}</p>
        )}
      </section>

      <section className={card} aria-labelledby="an-rec">
        <h2 id="an-rec" className="font-body text-lg font-semibold">
          {t('teacher.recommendations')}
        </h2>
        {a.recommendations.length ? (
          <ul className="flex flex-col gap-2 text-sm">
            {a.recommendations.map((r) => (
              <li key={r.lesson_id}>
                <span className="font-semibold">{r.title}</span>
                <span className="block text-ink-soft">{r.reason}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t('teacher.none')}</p>
        )}
      </section>
    </div>
  )
}
