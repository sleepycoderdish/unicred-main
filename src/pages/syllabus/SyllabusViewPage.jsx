// src/pages/syllabus/SyllabusViewPage.jsx
// ─────────────────────────────────────────────────────────────
// Read-only syllabus view for faculty and students. Shows the syllabus
// files their HOD uploaded, grouped by course/subject. Department scoping
// is enforced by the backend (GET /api/syllabus).
// ─────────────────────────────────────────────────────────────

import { PageHeader } from '@/components/ui/PageHeader'
import { FlatCard } from '@/components/ui/GlassCard'
import { CardLoader } from '@/components/ui/Loader'
import { useSyllabus } from '@/hooks/useSyllabus'

const fileLink = { color: 'var(--text-accent)', textDecoration: 'none', fontWeight: 500, fontSize: '0.85rem' }

function groupBySubject(files) {
  const map = new Map()
  for (const f of files) {
    const key = f.subject?.id ?? f.subjectId
    if (!map.has(key)) map.set(key, { subject: f.subject, files: [] })
    map.get(key).files.push(f)
  }
  return [...map.values()]
}

export function SyllabusFileLink({ file, index }) {
  return (
    <a href={file.fileUrl} target="_blank" rel="noreferrer" style={fileLink}>
      {file.title || `Syllabus file ${index + 1}`}
    </a>
  )
}

export default function SyllabusViewPage() {
  const { data: files = [], isLoading, error } = useSyllabus()
  const groups = groupBySubject(files)

  return (
    <div>
      <PageHeader title="Syllabus" subtitle="Course syllabus published by your department" />

      {isLoading ? (
        <CardLoader lines={4} />
      ) : error ? (
        <p style={{ color: 'var(--danger)' }}>Couldn't load the syllabus.</p>
      ) : groups.length === 0 ? (
        <FlatCard style={{ textAlign: 'center', padding: '64px 20px' }}>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No syllabus has been published yet.</p>
        </FlatCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 760 }}>
          {groups.map((g) => (
            <FlatCard key={g.files[0].id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <p style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {g.subject?.name || 'Subject'}
                </p>
                {g.subject?.courseCode && (
                  <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{g.subject.courseCode}</p>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                {g.files.map((f, i) => <SyllabusFileLink key={f.id} file={f} index={i} />)}
              </div>
            </FlatCard>
          ))}
        </div>
      )}
    </div>
  )
}
