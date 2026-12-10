import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import api from '../../services/api.js';
import { EmptyState, PageHeader, SearchInput, Skeleton, Table } from '../../components/ui/index.js';

export default function Students() {
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    api.get('/staff/students').then(setItems).catch(() => setItems([]));
  }, []);

  const filtered = (items || []).filter((s) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return `${s.fullName} ${s.enrollmentNo} ${s.department}`.toLowerCase().includes(q);
  });

  return (
    <div className="animate-in">
      <PageHeader title="Students" subtitle="Student records visible to your department." />

      <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or enrollment" />

      {!items && <Skeleton className="h-64" />}
      {items && filtered.length === 0 && <EmptyState icon={Users} title="No students found" description="No record matches this search." />}

      {filtered.length > 0 && (
        <Table label="Department students" head={['Student', 'Enrollment', 'Department', 'Year', 'Account']}>
          {filtered.map((student) => (
            <tr key={student._id} className="hover:bg-brand-500/5">
              <td className="px-4 py-3 text-[12.5px] font-semibold text-ink-950">{student.fullName}</td>
              <td className="px-4 py-3 font-mono text-[12px] text-ink-600">{student.enrollmentNo}</td>
              <td className="px-4 py-3 text-[12px] text-ink-600">{student.department}</td>
              <td className="px-4 py-3 text-[12px] text-ink-600">{student.yearOfStudy}</td>
              <td className="px-4 py-3">
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${student.user?.isActive ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-ink-200 bg-surface-2 text-ink-500'}`}>
                  {student.user?.isActive ? 'Active' : 'Inactive'}
                </span>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
