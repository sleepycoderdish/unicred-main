// src/router.jsx
// ─────────────────────────────────────────────────────────────
// Step 7 — All client-side routes defined here.
//
// Route structure:
//   /                    → Landing page (public)
//   /auth/*              → Auth pages (public, outside AppShell)
//   /student/*           → Student dashboard (ProtectedRoute + RoleGuard)
//   /faculty/*           → Faculty dashboard (ProtectedRoute + RoleGuard)
//   /hod/*               → HOD dashboard (ProtectedRoute + RoleGuard)
//   /admin/*             → Admin dashboard (ProtectedRoute + RoleGuard)
//
// Lazy loading:
//   All dashboard pages are lazy-loaded (code-split) so the initial
//   bundle stays small. Auth pages are eagerly imported since they're
//   often the first thing the user sees.
//
// ProtectedRoute:
//   Wraps all /student, /faculty, /hod, /admin routes.
//   Checks auth state and attempts silent token refresh on mount.
//
// RoleGuard:
//   Nested inside ProtectedRoute. Ensures the user's role matches
//   the route they're trying to access.
//
// Phase 3 additions (Achievements + Internships):
//   - Student: view/create/manage own achievements + internships
//   - Faculty: review queue for achievements assigned to them
//   - HOD: read-only department-wide dashboards
//   These follow the exact same lazy + guardedPage pattern as every
//   other route below, so nothing new to learn here.
// ─────────────────────────────────────────────────────────────

// src/router.jsx — Updated with AppShell + admin sub-routes
import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider, Link } from 'react-router-dom'
import { ProtectedRoute } from '@/components/guards/ProtectedRoute'
import { RoleGuard }      from '@/components/guards/RoleGuard'
import { PageLoader }     from '@/components/ui/Loader'
import { AppShell }       from '@/layouts/AppShell'
import { ROLES, ROUTES }  from '@/config/constants'
import useAuthStore        from '@/store/auth.store'

/**
 * NotFound — 404 page.
 * "Go back" destination is role-aware:
 *   Authenticated   → their role dashboard (session stays intact, no reload)
 *   Unauthenticated → landing page
 */
function NotFound() {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  const getDashboard    = useAuthStore(s => s.getDashboard)
  const destination     = isAuthenticated ? getDashboard() : ROUTES.LANDING

  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:'100vh', gap:16, color:'var(--text-secondary)', fontFamily:'var(--font-sans)' }}>
      <h1 style={{ fontSize:'4rem', color:'var(--text-muted)', margin:0 }}>404</h1>
      <p>Page not found.</p>
      <Link to={destination} style={{ color:'var(--accent-sky)', fontSize:'0.875rem' }}>
        {isAuthenticated ? 'Go to dashboard' : 'Go home'}
      </Link>
    </div>
  )
}

// Eager
import Login          from '@/pages/auth/Login'
import Register       from '@/pages/auth/Register'
import VerifyEmail    from '@/pages/auth/VerifyEmail'
import ForgotPassword from '@/pages/auth/ForgotPassword'
import ResetPassword  from '@/pages/auth/ResetPassword'

// Lazy — admin
const AdminDashboard  = lazy(() => import('@/pages/admin/Dashboard'))
const DepartmentsPage = lazy(() => import('@/pages/admin/departments/DepartmentsPage'))
const FacultiesPage   = lazy(() => import('@/pages/admin/faculties/FacultiesPage'))

// Lazy — admin: subscription management
const SubscriptionPage = lazy(() => import('@/pages/admin/subscription/SubscriptionPage'))
const InvoicesPage     = lazy(() => import('@/pages/admin/invoices/InvoicesPage'))

// Lazy — public school registration wizard
const RegisterSchool   = lazy(() => import('@/pages/registration/RegisterSchool'))

// Announcements — one shared page for admin/hod/faculty/student (same
// "one component, several role routes" pattern as SyllabusViewPage).
const AnnouncementsPage = lazy(() => import('@/pages/announcements/AnnouncementsPage'))
const AnnouncementDetailPage = lazy(() => import('@/pages/announcements/AnnouncementDetailPage'))
const ConnectAiPage = lazy(() => import('@/pages/connect-ai/ConnectAiPage')) // shared by all roles

// Lazy — other roles
const StudentDashboard = lazy(() => import('@/pages/student/Dashboard'))
const FacultyDashboard = lazy(() => import('@/pages/faculty/Dashboard'))
const HodDashboard     = lazy(() => import('@/pages/hod/Dashboard'))
const Landing          = lazy(() => import('@/pages/landing/Landing'))

// Lazy — admin sub-pages
const GradingSystemPage  = lazy(() => import('@/pages/admin/grading/GradingSystemPage'))
const AdminInvitePage    = lazy(() => import('@/pages/admin/invite/InvitePage'))

// Shared "My Profile" page — available to every authenticated role.
const ProfilePage        = lazy(() => import('@/pages/profile/ProfilePage'))

// Admin — browse and view any user's profile.
const AdminUsersPage     = lazy(() => import('@/pages/admin/users/UsersPage'))
const AdminUserProfilePage = lazy(() => import('@/pages/admin/users/UserProfilePage'))

// Syllabus — HOD manages; faculty & students view their department's.
const HodSyllabusPage    = lazy(() => import('@/pages/hod/syllabus/SyllabusPage'))
const SyllabusViewPage   = lazy(() => import('@/pages/syllabus/SyllabusViewPage'))

// Lazy — HOD sub-pages
const HodInvitePage      = lazy(() => import('@/pages/hod/invite/InvitePage'))

// Lazy — invited-member profile completion (faculty + hod share this page)
const FacultyProfilePage = lazy(() => import('@/pages/faculty/profile/ProfilePage'))

// Lazy — HOD sub-pages
const StudentRegistrationPage = lazy(() => import('@/pages/hod/students/StudentRegistrationPage'))
const PublicationsPage   = lazy(() => import('@/pages/hod/results/PublicationsPage'))
const PublicationReview  = lazy(() => import('@/pages/hod/results/PublicationReview'))
const ReappearReviewPage = lazy(() => import('@/pages/hod/reappear/ReappearReviewPage'))
const SessionsPage       = lazy(() => import('@/pages/hod/sessions/SessionsPage'))
const SubjectsPage       = lazy(() => import('@/pages/hod/subjects/SubjectsPage'))
const HodAssignmentsPage = lazy(() => import('@/pages/hod/assignments/HodAssignmentsPage'))
const TimetablePage      = lazy(() => import('@/pages/hod/timetable/TimetablePage'))

// Lazy — Faculty sub-pages
const MarkUploadPage     = lazy(() => import('@/pages/faculty/results/MarkUploadPage'))
const ReappearMarksPage  = lazy(() => import('@/pages/faculty/reappear/ReappearMarksPage'))
const AssignmentsPage    = lazy(() => import('@/pages/faculty/assignments/AssignmentsPage'))
const FacultyTimetablePage = lazy(() => import('@/pages/faculty/timetable/FacultyTimetablePage'))

// Lazy — Student sub-pages
const MySessionPage        = lazy(() => import('@/pages/student/session/MySessionPage'))
const ResultsPage          = lazy(() => import('@/pages/student/results/ResultsPage'))
const CgpaPage             = lazy(() => import('@/pages/student/results/CgpaPage'))
const StudentReappearPage  = lazy(() => import('@/pages/student/reappear/ReappearPage'))
const MyProfilePage        = lazy(() => import('@/pages/student/profile/StudentProfilePage'))
const StudentSubjectsPage  = lazy(() => import('@/pages/student/subjects/SubjectsPage'))
const SubjectDetailPage    = lazy(() => import('@/pages/student/subjects/SubjectDetailPage'))
const StudentTimetablePage = lazy(() => import('@/pages/student/timetable/StudentTimetablePage'))

// Lazy — Phase 3: Achievements (student + faculty + hod)
const AchievementsPage       = lazy(() => import('@/pages/student/achievements/AchievementsPage'))
const AchievementDetail      = lazy(() => import('@/pages/student/achievements/AchievementDetail'))
const ReviewQueuePage        = lazy(() => import('@/pages/faculty/achievements/ReviewQueuePage'))
const ReviewDetailPage       = lazy(() => import('@/pages/faculty/achievements/ReviewDetailPage'))
const AchievementsDashboard  = lazy(() => import('@/pages/hod/achievements/AchievementsDashboard'))

// Lazy — Phase 3: Internships (student + hod)
const InternshipsPage      = lazy(() => import('@/pages/student/internships/InternshipsPage'))
const InternshipsDashboard = lazy(() => import('@/pages/hod/internships/InternshipsDashboard'))

const Fallback = () => <PageLoader message="Loading..." />

/**
 * guardedPage — wraps a page in ProtectedRoute + RoleGuard + AppShell.
 * All dashboard routes go through this so sidebar/layout is consistent.
 */
function guardedPage(element, allowedRoles) {
  return (
    <ProtectedRoute>
      <RoleGuard allowedRoles={allowedRoles}>
        <AppShell>
          <Suspense fallback={<Fallback />}>{element}</Suspense>
        </AppShell>
      </RoleGuard>
    </ProtectedRoute>
  )
}

const router = createBrowserRouter([
  // Public
  { path: '/',                      element: <Suspense fallback={<Fallback />}><Landing /></Suspense> },
  { path: '/auth/login',            element: <Login /> },
  { path: '/auth/register',         element: <Register /> },
  { path: '/auth/verify-email',     element: <VerifyEmail /> },
  { path: '/auth/forgot-password',  element: <ForgotPassword /> },
  { path: '/auth/reset-password',   element: <ResetPassword /> },
  { path: ROUTES.REGISTER_SCHOOL,   element: <Suspense fallback={<Fallback />}><RegisterSchool /></Suspense> },

  // Shared — any authenticated role can view/edit their own profile
  { path: '/profile',               element: guardedPage(<ProfilePage />, [ROLES.STUDENT, ROLES.FACULTY, ROLES.HOD, ROLES.ADMIN]) },

  // Admin
  { path: '/admin',                 element: guardedPage(<AdminDashboard />,  [ROLES.ADMIN]) },
  { path: '/admin/departments',     element: guardedPage(<DepartmentsPage />, [ROLES.ADMIN]) },
  { path: '/admin/faculties',       element: guardedPage(<FacultiesPage />,   [ROLES.ADMIN]) },
  { path: '/admin/subscription',    element: guardedPage(<SubscriptionPage />, [ROLES.ADMIN]) },
  { path: '/admin/invoices',        element: guardedPage(<InvoicesPage />,     [ROLES.ADMIN]) },
  { path: '/admin/announcements',   element: guardedPage(<AnnouncementsPage />, [ROLES.ADMIN]) },
  { path: '/admin/announcements/:id', element: guardedPage(<AnnouncementDetailPage />, [ROLES.ADMIN]) },
  { path: '/admin/connect-ai', element: guardedPage(<ConnectAiPage />, [ROLES.ADMIN]) },

  // Student
  { path: '/student',               element: guardedPage(<StudentDashboard />, [ROLES.STUDENT]) },

  // Faculty
  { path: '/faculty',               element: guardedPage(<FacultyDashboard />, [ROLES.FACULTY]) },

  // HOD
  { path: '/hod',                   element: guardedPage(<HodDashboard />,     [ROLES.HOD]) },

  // Admin sub-routes
  { path: '/admin/grading',        element: guardedPage(<GradingSystemPage />,  [ROLES.ADMIN]) },
  { path: '/admin/invite',         element: guardedPage(<AdminInvitePage />,    [ROLES.ADMIN]) },
  { path: '/admin/users',          element: guardedPage(<AdminUsersPage />,       [ROLES.ADMIN]) },
  { path: '/admin/users/:id',      element: guardedPage(<AdminUserProfilePage />, [ROLES.ADMIN]) },

  // HOD sub-routes
  { path: '/hod/sessions',         element: guardedPage(<SessionsPage />,       [ROLES.HOD]) },
  { path: '/hod/subjects',         element: guardedPage(<SubjectsPage />,       [ROLES.HOD]) },
  { path: '/hod/assignments',      element: guardedPage(<HodAssignmentsPage />, [ROLES.HOD]) },
  { path: '/hod/results',          element: guardedPage(<PublicationsPage />,   [ROLES.HOD]) },
  { path: '/hod/results/:id',      element: guardedPage(<PublicationReview />,  [ROLES.HOD]) },
  { path: '/hod/reappear',         element: guardedPage(<ReappearReviewPage />, [ROLES.HOD]) },
  { path: '/hod/timetable',        element: guardedPage(<TimetablePage />,            [ROLES.HOD]) },
  { path: '/hod/syllabus',         element: guardedPage(<HodSyllabusPage />,          [ROLES.HOD]) },
  { path: '/hod/students',         element: guardedPage(<StudentRegistrationPage />, [ROLES.HOD]) },
  { path: '/hod/invite',           element: guardedPage(<HodInvitePage />,           [ROLES.HOD]) },

  // HOD sub-routes — Phase 3 (read-only dashboards)
  { path: '/hod/achievements',     element: guardedPage(<AchievementsDashboard />, [ROLES.HOD]) },
  { path: '/hod/internships',      element: guardedPage(<InternshipsDashboard />,  [ROLES.HOD]) },
  { path: '/hod/announcements',    element: guardedPage(<AnnouncementsPage />,     [ROLES.HOD]) },
  { path: '/hod/announcements/:id', element: guardedPage(<AnnouncementDetailPage />, [ROLES.HOD]) },
  { path: '/hod/connect-ai', element: guardedPage(<ConnectAiPage />, [ROLES.HOD]) },

  // Invited member completes their own profile (faculty or hod)
  { path: '/faculty/profile',      element: guardedPage(<FacultyProfilePage />, [ROLES.FACULTY, ROLES.HOD]) },

  // Faculty sub-routes
  { path: '/faculty/assignments',  element: guardedPage(<AssignmentsPage />,    [ROLES.FACULTY, ROLES.HOD]) },
  { path: '/faculty/marks',        element: guardedPage(<MarkUploadPage />,     [ROLES.FACULTY, ROLES.HOD]) },
  { path: '/faculty/reappear',     element: guardedPage(<ReappearMarksPage />,  [ROLES.FACULTY, ROLES.HOD]) },
  { path: '/faculty/timetable',    element: guardedPage(<FacultyTimetablePage />, [ROLES.FACULTY, ROLES.HOD]) },
  { path: '/faculty/syllabus',     element: guardedPage(<SyllabusViewPage />,     [ROLES.FACULTY]) },
  { path: '/faculty/announcements', element: guardedPage(<AnnouncementsPage />,   [ROLES.FACULTY]) },
  { path: '/faculty/announcements/:id', element: guardedPage(<AnnouncementDetailPage />, [ROLES.FACULTY]) },
  { path: '/faculty/connect-ai', element: guardedPage(<ConnectAiPage />, [ROLES.FACULTY]) },

  // Faculty sub-routes — Phase 3 (achievement review queue)
  // HOD is included because an HOD also has a Faculty record and can review too.
  { path: '/faculty/achievements',            element: guardedPage(<ReviewQueuePage />,  [ROLES.FACULTY, ROLES.HOD]) },
  { path: '/faculty/achievements/:id/review', element: guardedPage(<ReviewDetailPage />, [ROLES.FACULTY, ROLES.HOD]) },

  // Student sub-routes
  { path: '/student/results',              element: guardedPage(<ResultsPage />,          [ROLES.STUDENT]) },
  { path: '/student/cgpa',                 element: guardedPage(<CgpaPage />,             [ROLES.STUDENT]) },
  { path: '/student/reappear',             element: guardedPage(<StudentReappearPage />,  [ROLES.STUDENT]) },
  { path: '/student/session',              element: guardedPage(<MySessionPage />,         [ROLES.STUDENT]) },
  { path: '/student/myProfile',            element: guardedPage(<MyProfilePage />,         [ROLES.STUDENT]) },
  { path: '/student/subjects',             element: guardedPage(<StudentSubjectsPage />,   [ROLES.STUDENT]) },
  { path: '/student/subjects/:subjectId',  element: guardedPage(<SubjectDetailPage />,     [ROLES.STUDENT]) },
  { path: '/student/timetable',            element: guardedPage(<StudentTimetablePage />,  [ROLES.STUDENT]) },
  { path: '/student/syllabus',             element: guardedPage(<SyllabusViewPage />,       [ROLES.STUDENT]) },
  { path: '/student/announcements',        element: guardedPage(<AnnouncementsPage />,      [ROLES.STUDENT]) },
  { path: '/student/announcements/:id',    element: guardedPage(<AnnouncementDetailPage />, [ROLES.STUDENT]) },
  { path: '/student/connect-ai', element: guardedPage(<ConnectAiPage />, [ROLES.STUDENT]) },

  // Student sub-routes — Phase 3 (achievements + internships)
  { path: '/student/achievements',     element: guardedPage(<AchievementsPage />,  [ROLES.STUDENT]) },
  { path: '/student/achievements/:id', element: guardedPage(<AchievementDetail />, [ROLES.STUDENT]) },
  { path: '/student/internships',      element: guardedPage(<InternshipsPage />,   [ROLES.STUDENT]) },

  // 404
  { path: '*', element: <NotFound /> },
])


export function AppRouter() { return <RouterProvider router={router} /> }
export default AppRouter
