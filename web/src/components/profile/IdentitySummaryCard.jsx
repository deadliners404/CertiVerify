import { Shield } from 'lucide-react';
import { formatDate, titleCase } from '../../utils/format.js';
import { Card, DetailList } from '../ui/index.js';

export default function IdentitySummaryCard({ user, profile, isStudent }) {
  const items = [
    { label: 'Username', value: user?.username, mono: true },
    { label: 'Email', value: user?.email },
    { label: 'Role', value: titleCase(user?.role) },
    { label: 'Department', value: profile?.department || user?.department },
    ...(isStudent && profile
      ? [
          { divider: true, key: 'div-student' },
          { label: 'Enrollment no.', value: profile.enrollmentNo, mono: true },
          { label: 'Year of study', value: profile.yearOfStudy },
          { label: 'Academic year', value: profile.academicYear },
          ...(profile.approvedAt ? [{ label: 'Approved on', value: formatDate(profile.approvedAt) }] : [])
        ]
      : [])
  ];

  return (
    <Card cyber className="p-5">
      <div className="flex items-center gap-2 text-emerald-300">
        <Shield className="h-4 w-4" />
        <h2 className="text-[13.5px] font-bold text-white">Institutional identity</h2>
      </div>
      <p className="mt-1 text-[11.5px] text-emerald-100/70">
        {isStudent
          ? 'Enrollment number, role, and department are fixed by the institution and can only be updated by staff or an administrator.'
          : 'Account username, email, role, and department are managed by an administrator.'}
      </p>
      <DetailList dark items={items} className="mt-4" />
    </Card>
  );
}
