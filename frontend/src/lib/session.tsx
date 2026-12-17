import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { clearAllLocalData, profiles, settings, type PendingDelete, type Profile } from './db'
import { requestSync } from './sync'

export type NewProfile = Pick<Profile, 'display_name' | 'avatar' | 'class_level' | 'language'> & { classroom_code?: string }

type Session = {
  ready: boolean
  profile: Profile | null
  speechRate: number
  setSpeechRate: (r: number) => Promise<void>
  selectProfile: (id: string | null) => Promise<void>
  createProfile: (p: NewProfile) => Promise<Profile>
  updateProfile: (patch: Partial<Pick<Profile, 'display_name' | 'avatar' | 'class_level' | 'language'>>) => Promise<void>
  /** Deletes this profile locally and on the server (now, or on next sync if offline). */
  deleteProfile: () => Promise<void>
  clearAll: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [speechRate, setRate] = useState(0.9)

  useEffect(() => {
    let alive = true
    void (async () => {
      const id = await settings.get<string | null>('currentProfile', null)
      const p = id ? await profiles.get(id) : undefined
      const rate = await settings.get('speechRate', 0.9)
      if (!alive) return
      setProfile(p ?? null)
      setRate(rate)
      setReady(true)
    })()
    return () => {
      alive = false
    }
  }, [])

  const selectProfile = useCallback(async (id: string | null) => {
    await settings.set('currentProfile', id)
    setProfile(id ? ((await profiles.get(id)) ?? null) : null)
  }, [])

  const createProfile = useCallback(
    async (input: NewProfile) => {
      const p: Profile = {
        ...input,
        display_name: input.display_name.trim(),
        classroom_code: input.classroom_code?.trim() || undefined,
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
      }
      await profiles.put(p)
      await selectProfile(p.id)
      void requestSync() // registers with the server when online
      return p
    },
    [selectProfile],
  )

  const updateProfile = useCallback<Session['updateProfile']>(
    async (patch) => {
      if (!profile) return
      const next = await profiles.update(profile.id, { ...patch, dirty: !!profile.device_token })
      if (next) setProfile(next)
      void requestSync()
    },
    [profile],
  )

  const deleteProfile = useCallback(async () => {
    if (!profile) return
    if (profile.device_token) {
      const pending = await settings.get<PendingDelete[]>('pendingDeletes', [])
      await settings.set('pendingDeletes', [...pending, { id: profile.id, token: profile.device_token }])
    }
    await profiles.remove(profile.id)
    await selectProfile(null)
    await requestSync()
  }, [profile, selectProfile])

  const clearAll = useCallback(async () => {
    await clearAllLocalData()
    setProfile(null)
  }, [])

  const setSpeechRate = useCallback(async (r: number) => {
    setRate(r)
    await settings.set('speechRate', r)
  }, [])

  const value = useMemo(
    () => ({ ready, profile, speechRate, setSpeechRate, selectProfile, createProfile, updateProfile, deleteProfile, clearAll }),
    [ready, profile, speechRate, setSpeechRate, selectProfile, createProfile, updateProfile, deleteProfile, clearAll],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const c = useContext(SessionContext)
  if (!c) throw new Error('useSession outside SessionProvider')
  return c
}

/** For screens that require a selected profile (guarded by StudentLayout). */
export function useProfile(): Profile {
  const { profile } = useSession()
  if (!profile) throw new Error('No profile selected')
  return profile
}

