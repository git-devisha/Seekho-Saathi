import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, EmptyState, ErrorState, LoadingState } from '../../components/ui'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'

export default function Classrooms() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const list = useQuery({ queryKey: ['teacher', 'classrooms'], queryFn: api.classrooms })
  const [name, setName] = useState('')
  const [cls, setCls] = useState(3)
  const create = useMutation({
    mutationFn: () => api.createClassroom(name.trim(), cls),
    onSuccess: () => {
      setName('')
      void qc.invalidateQueries({ queryKey: ['teacher', 'classrooms'] })
    },
  })

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-body text-2xl font-semibold">{t('teacher.classrooms')}</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) create.mutate()
        }}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white p-4"
      >
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-semibold">
          {t('teacher.classroomName')}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={60}
            className="min-h-11 rounded-lg border border-line px-3 text-base font-normal focus:border-peacock"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('teacher.classLevel')}
          <select value={cls} onChange={(e) => setCls(Number(e.target.value))} className="min-h-11 rounded-lg border border-line bg-white px-3 text-base font-normal">
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {t('common.classN', { n })}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" compact disabled={create.isPending || !name.trim()} className="min-h-11">
          <Plus className="size-4" aria-hidden /> {t('teacher.createClassroom')}
        </Button>
        {create.isError && (
          <p role="alert" className="w-full text-sm text-kumkum">
            {t('error.generic')}
          </p>
        )}
        {create.data && (
          <p role="status" className="w-full rounded-lg bg-leaf-soft p-3 text-sm">
            {t('teacher.created', { name: create.data.name })} <strong className="font-mono text-base tracking-widest">{create.data.join_code}</strong>
          </p>
        )}
      </form>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data.length ? (
        <EmptyState title={t('teacher.noClassrooms')} body={t('teacher.noClassroomsBody')} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((c) => (
            <li key={c.id}>
              <Link to={`/teacher/classrooms/${c.id}`} className="flex h-full flex-col gap-2 rounded-xl border border-line bg-white p-4 hover:border-peacock">
                <span className="flex items-center gap-2 text-lg font-semibold">
                  {c.name}
                  <ChevronRight className="ml-auto size-5 text-ink-soft" aria-hidden />
                </span>
                <span className="text-sm text-ink-soft">{t('common.classN', { n: c.class_level })}</span>
                <span className="flex items-center gap-4 text-sm">
                  <span className="flex items-center gap-1">
                    <Users className="size-4" aria-hidden /> {t('teacher.studentCount', { n: c.student_count })}
                  </span>
                  <span>
                    {t('teacher.joinCode')}: <strong className="font-mono tracking-widest">{c.join_code}</strong>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
