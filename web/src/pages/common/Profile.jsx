import { useEffect, useId, useRef, useState } from 'react';
import { Check, RotateCcw, Save, UserCheck } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import {
  AlertBanner, Button, Card, Field, Input, PageHeader, Select, Textarea
} from '../../components/ui/index.js';
import ProfilePhotoCard from '../../components/profile/ProfilePhotoCard.jsx';
import IdentitySummaryCard from '../../components/profile/IdentitySummaryCard.jsx';

const toDateInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

const initialForm = (user, profile) => ({
  fullName: user?.fullName || profile?.fullName || '',
  contactNo: user?.contactNo || profile?.contactNo || '',
  dateOfBirth: toDateInput(profile?.dateOfBirth),
  gender: profile?.gender || '',
  guardianName: profile?.guardianName || '',
  address: profile?.address || ''
});

export default function Profile() {
  const { user, profile, photoUrl, setUser, setProfile, bumpPhoto } = useAuth();
  const toast = useToast();

  const fullNameId = useId();
  const fullNameErrId = useId();
  const contactId = useId();
  const dobId = useId();
  const genderId = useId();
  const guardianId = useId();
  const addressId = useId();

  const [form, setForm] = useState(() => initialForm(user, profile));
  const savedBaseRef = useRef(JSON.stringify(initialForm(user, profile)));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const nextBase = initialForm(user, profile);
    const nextJson = JSON.stringify(nextBase);
    setForm((curr) => (JSON.stringify(curr) === savedBaseRef.current ? nextBase : curr));
    savedBaseRef.current = nextJson;
  }, [user, profile]);

  const baseForm = initialForm(user, profile);
  const isDirty = JSON.stringify(form) !== JSON.stringify(baseForm);
  const isStudent = user?.role === 'STUDENT';
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const setField = (key) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    if (formError) setFormError('');
  };

  const validateFullName = (value) => {
    const trimmed = value.trim();
    if (!trimmed) return 'Full name is required.';
    if (trimmed.length < 2) return 'Full name must be at least 2 characters.';
    if (trimmed.length > 100) return 'Full name must be 100 characters or fewer.';
    return '';
  };

  const handlePhotoUpdated = (res) => {
    setUser(res.user);
    if (res.profile !== undefined) setProfile(res.profile);
    bumpPhoto();
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (saving) return;

    const nameErr = validateFullName(form.fullName);
    if (nameErr) {
      setFieldErrors({ fullName: nameErr });
      document.getElementById(fullNameId)?.focus();
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        fullName: form.fullName.trim(),
        contactNo: form.contactNo.trim(),
        ...(isStudent
          ? {
              dateOfBirth: form.dateOfBirth || null,
              gender: form.gender,
              guardianName: form.guardianName.trim(),
              address: form.address.trim()
            }
          : {})
      };
      const res = await api.put('/auth/profile', payload);
      const savedForm = initialForm(res.user, res.profile ?? profile);
      savedBaseRef.current = JSON.stringify(savedForm);
      setForm(savedForm);
      setUser(res.user);
      if (res.profile !== undefined) setProfile(res.profile);
      toast.success('Profile updated');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-in">
      <PageHeader
        eyebrow="Account settings"
        title="My profile"
        subtitle="Manage your profile photo and contact details used across your institutional workspace."
      />

      <div className="grid gap-5 lg:grid-cols-[0.95fr_1.45fr]">
        <div className="space-y-4">
          <ProfilePhotoCard
            user={user}
            photoUrl={photoUrl}
            isStudent={isStudent}
            onUpdated={handlePhotoUpdated}
            toast={toast}
          />
          <IdentitySummaryCard user={user} profile={profile} isStudent={isStudent} />
        </div>

        <Card className="p-5 sm:p-6">
          <form onSubmit={saveProfile} noValidate className="space-y-5">
            <fieldset className="space-y-4">
              <legend className="flex items-center gap-2 text-[15px] font-bold text-ink-950">
                <UserCheck className="h-4 w-4 text-brand-500" />
                Edit personal details
              </legend>

              {formError && <AlertBanner tone="error">{formError}</AlertBanner>}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" htmlFor={fullNameId} errorId={fullNameErrId} required error={fieldErrors.fullName}>
                  <Input
                    id={fullNameId}
                    name="fullName"
                    value={form.fullName}
                    onChange={setField('fullName')}
                    onBlur={(e) => {
                      const err = validateFullName(e.target.value);
                      if (err) setFieldErrors((prev) => ({ ...prev, fullName: err }));
                    }}
                    placeholder="Enter your full name"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    required
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={fieldErrors.fullName ? fullNameErrId : undefined}
                    error={fieldErrors.fullName}
                  />
                </Field>

                <Field label="Contact number" htmlFor={contactId} hint="10-digit mobile number preferred">
                  <Input
                    id={contactId}
                    name="contactNo"
                    type="tel"
                    inputMode="tel"
                    value={form.contactNo}
                    onChange={setField('contactNo')}
                    placeholder="9876543210"
                    autoComplete="tel"
                    maxLength={20}
                  />
                </Field>
              </div>

              {isStudent && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Date of birth" htmlFor={dobId}>
                      <Input id={dobId} name="dateOfBirth" type="date" max={todayLocal} value={form.dateOfBirth} onChange={setField('dateOfBirth')} />
                    </Field>

                    <Field label="Gender" htmlFor={genderId}>
                      <Select id={genderId} name="gender" value={form.gender} onChange={setField('gender')}>
                        <option value="">Prefer not to say</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </Select>
                    </Field>
                  </div>

                  <Field label="Guardian / parent name" htmlFor={guardianId}>
                    <Input id={guardianId} name="guardianName" value={form.guardianName} onChange={setField('guardianName')} placeholder="Parent or local guardian full name" maxLength={100} />
                  </Field>

                  <Field label="Residential address" htmlFor={addressId}>
                    <Textarea id={addressId} name="address" rows={3} value={form.address} onChange={setField('address')} placeholder="House / street, city, district, PIN code" autoComplete="street-address" maxLength={300} />
                  </Field>

                  <p className="rounded-xl border border-ink-200/80 bg-surface-2/70 px-3 py-2 text-[11.5px] leading-relaxed text-ink-500">
                    <Check className="mr-1 inline h-3.5 w-3.5 text-brand-500" />
                    Updates apply to future certificate applications. Previously issued certificates retain their cryptographically signed snapshot.
                  </p>
                </>
              )}
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-200/70 pt-4">
              {isDirty && (
                <Button
                  type="button"
                  variant="secondary"
                  icon={RotateCcw}
                  disabled={saving}
                  onClick={() => {
                    setForm(baseForm);
                    setFieldErrors({});
                    setFormError('');
                  }}
                >
                  Reset
                </Button>
              )}
              <Button type="submit" loading={saving} icon={Save} disabled={!isDirty && Boolean(form.fullName.trim())}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
