import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppProviders } from './AppProviders'
import { StudentLayout } from './components/StudentLayout'
import { LoadingState } from './components/ui'
import { startSync } from './lib/sync'
import Home from './pages/student/Home'
import Learn from './pages/student/Learn'
import LessonPage from './pages/student/Lesson'
import Onboarding from './pages/student/Onboarding'
import Practice from './pages/student/Practice'
import ProgressPage from './pages/student/Progress'
import SettingsPage from './pages/student/Settings'
import Tutor from './pages/student/Tutor'
import Welcome from './pages/student/Welcome'

// Teacher portal is loaded on demand so children's phones never parse it.
const TeacherLayout = lazy(() => import('./components/TeacherLayout').then((m) => ({ default: m.TeacherLayout })))
const Classroom = lazy(() => import('./pages/teacher/Classroom'))
const Classrooms = lazy(() => import('./pages/teacher/Classrooms'))
const TeacherLogin = lazy(() => import('./pages/teacher/Login'))
const TeacherStudentProgress = lazy(() => import('./pages/teacher/StudentProgress'))

export default function App() {
  useEffect(() => startSync(), [])
  return (
    <AppProviders>
      <BrowserRouter>
        <Suspense fallback={<LoadingState />}>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route element={<StudentLayout />}>
            <Route path="/home" element={<Home />} />
            <Route path="/learn/:subject" element={<Learn />} />
            <Route path="/lesson/:id" element={<LessonPage />} />
            <Route path="/practice/:lessonId" element={<Practice />} />
            <Route path="/tutor" element={<Tutor />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="/teacher/login" element={<TeacherLogin />} />
          <Route path="/teacher" element={<TeacherLayout />}>
            <Route index element={<Classrooms />} />
            <Route path="classrooms/:id" element={<Classroom />} />
            <Route path="students/:sid" element={<TeacherStudentProgress />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProviders>
  )
}
