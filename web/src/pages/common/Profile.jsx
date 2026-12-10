import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, Save, Trash2, Upload, Shield, UserCheck } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { formatDate, titleCase } from '../../utils/format.js';
import {
  Button, Card, ConfirmModal, Field, Input, PageHeader, Select, Textarea, UserAvatar
} from '../../components/ui/index.js';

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

  const fileInputRef = useRef(null);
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

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    const nextBase = initialForm(user, profile);
    const nextJson = JSON.stringify(nextBase);
    setForm((curr) => (JSON.stringify(curr) === savedBaseRef.current ? nextBase : curr));
    savedBaseRef.current = nextJson;
  }, [user, profile]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const baseForm = initialForm(user, profile);
  const isDirty = JSON.stringify(form) !== JSON.stringify(baseForm);
  const isStudent = user?.role === 'STUDENT';
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const setField = (key) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
    if (formError) setFormError('');
  };

  const validateFullName = (value) => {
    const trimmed = value.trim();
    if (!trimmed) return 'Full name is required.';
    if (trimmed.length < 2) return 'Full name must be at least 2 characters.';
    if (trimmed.length > 100) return 'Full name must be 100 characters or fewer.';
    return '';
  };

  const pickPhoto = (file) => {
    setPhotoError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setPhotoError('Please choose a JPG or PNG image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError('Photo must be smaller than 2 MB.');
      return;
    }
    setSelectedFile(file);
  };

  const clearSelectedPhoto = () => {
    setSelectedFile(null);
    setPhotoError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadPhoto = async () => {
    if (!selectedFile || photoBusy) return;
    setPhotoBusy(true);
    setPhotoError('');
    try {
      const fd = new FormData();
      fd.append('photo', selectedFile);
      const res = await api.upload('/auth/profile/photo', fd);
      setUser(res.user);
      if (res.profile !== undefined) setProfile(res.profile);
      bumpPhoto();
      clearSelectedPhoto();
      toast.success('Profile photo updated');
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    if (photoBusy) return;
    setPhotoBusy(true);
    setPhotoError('');
    try {
      const res = await api.del('/auth/profile/photo');
      setUser(res.user);
      if (res.profile !== undefined) setProfile(res.profile);
      bumpPhoto();
      setConfirmRemove(false);
      toast.success('Profile photo removed');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPhotoBusy(false);
    }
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
        contactNo: form.contactNo.trim()
      };
      if (isStudent) {
        payload.dateOfBirth = form.dateOfBirth || null;
        payload.gender = form.gender;
        payload.guardianName = form.guardianName.trim();
        payload.address = form.address.trim();
      }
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
          <Card className="p-5">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <UserAvatar
                user={user}
                photoUrl={previewUrl || photoUrl}
                size="xl"
                className="brand-gradient text-white ring-2 ring-brand-400/30 shadow-soft"
              />
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-bold text-ink-950">Profile photo</h2>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-500">
                  JPG or PNG, max 2 MB. Shown in your workspace{isStudent ? ' and printed on photo-enabled certificates' : ''}.
                </p>
              </div>
            </div>

            {photoError && (
              <p role="alert" className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">
                {photoError}
              </p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              aria-label="Choose profile photo file"
              onChange={(e) => pickPhoto(e.target.files?.[0])}
            />

            {selectedFile ? (
              <div className="mt-4 space-y-3 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
                <p className="truncate text-[12px] font-medium text-ink-800">
                  Selected: <span className="font-mono text-[11.5px]">{selectedFile.name}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" icon={Upload} loading={photoBusy} onClick={uploadPhoto}>
                    Save photo
                  </Button>
                  <Button type="button" size="sm" variant="secondary" disabled={photoBusy} onClick={clearSelectedPhoto}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={Camera}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {user?.hasPhoto ? 'Change photo' : 'Upload photo'}
                </Button>
                {user?.hasPhoto && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    onClick={() => setConfirmRemove(true)}
                    className="text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-300"
                  >
                    Remove
                  </Button>
                )}
              </div>
            )}
          </Card>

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
            <dl className="mt-4 space-y-2 text-[12.5px]">
              <div className="flex justify-between gap-3">
                <dt className="text-emerald-200/75">Username</dt>
                <dd className="font-mono text-white">{user?.username}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-emerald-200/75">Email</dt>
                <dd className="truncate font-medium text-white">{user?.email}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-emerald-200/75">Role</dt>
                <dd className="font-medium text-emerald-100">{titleCase(user?.role)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-emerald-200/75">Department</dt>
                <dd className="text-right font-medium text-white">{profile?.department || user?.department}</dd>
              </div>
              {isStudent && profile && (
                <>
                  <div className="my-2 border-t border-white/10" />
                  <div className="flex justify-between gap-3">
                    <dt className="text-emerald-200/75">Enrollment no.</dt>
                    <dd className="font-mono text-emerald-100">{profile.enrollmentNo}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-emerald-200/75">Year of study</dt>
                    <dd className="font-medium text-white">{profile.yearOfStudy}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-emerald-200/75">Academic year</dt>
                    <dd className="font-medium text-white">{profile.academicYear}</dd>
                  </div>
                  {profile.approvedAt && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-emerald-200/75">Approved on</dt>
                      <dd className="font-medium text-white">{formatDate(profile.approvedAt)}</dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </Card>
        </div>

        <Card className="p-5 sm:p-6">
          <form onSubmit={saveProfile} noValidate className="space-y-5">
            <fieldset className="space-y-4">
              <legend className="flex items-center gap-2 text-[15px] font-bold text-ink-950">
                <UserCheck className="h-4 w-4 text-brand-500" />
                Edit personal details
              </legend>

              {formError && (
                <div role="alert" aria-live="polite" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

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
                      <Input
                        id={dobId}
                        name="dateOfBirth"
                        type="date"
                        max={todayLocal}
                        value={form.dateOfBirth}
                        onChange={setField('dateOfBirth')}
                      />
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
                    <Input
                      id={guardianId}
                      name="guardianName"
                      value={form.guardianName}
                      onChange={setField('guardianName')}
                      placeholder="Parent or local guardian full name"
                      maxLength={100}
                    />
                  </Field>

                  <Field label="Residential address" htmlFor={addressId}>
                    <Textarea
                      id={addressId}
                      name="address"
                      rows={3}
                      value={form.address}
                      onChange={setField('address')}
                      placeholder="House / street, city, district, PIN code"
                      autoComplete="street-address"
                      maxLength={300}
                    />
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

      <ConfirmModal
        open={confirmRemove}
        onClose={() => { if (!photoBusy) setConfirmRemove(false); }}
        onConfirm={removePhoto}
        loading={photoBusy}
        dismissable={!photoBusy}
        title="Remove profile photo?"
        description="Your account will fall back to your initials until you upload a new photo."
        confirmLabel="Remove photo"
        variant="danger"
      />
    </div>
  );
}
