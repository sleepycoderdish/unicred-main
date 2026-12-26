// The backend's notification links don't all match this app's routes, so
// translate them here. This also fixes notifications that are already saved.
const REDIRECTS = [
  [/^\/results\/publications\/(\d+)$/,  (_role, id) => `/hod/results/${id}`],
  [/^\/results\/session\/\d+$/,         () => '/student/results'],
  [/^\/reappear\/department$/,          () => '/hod/reappear'],
  [/^\/reappear\/my-applications$/,     () => '/student/reappear'],
  [/^\/timetables$/,                    () => '/hod/timetable'],
  [/^\/dashboard\/sessions$/,           (role) => (role === 'hod' ? '/hod/sessions' : null)],
]

/**
 * Returns the page to open for a notification, or null if this app has none
 * for the user's role.
 */
export function notificationPath(link, role) {
  if (!link) return null
  for (const [pattern, toPath] of REDIRECTS) {
    const match = link.match(pattern)
    if (match) return toPath(role, match[1])
  }
  return /^\/(student|faculty|hod)\//.test(link) ? link : null
}
