import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2, Upload } from 'lucide-react';
import api from '../../services/api.js';
import { AlertBanner, Button, Card, ConfirmModal, UserAvatar } from '../ui/index.js';

/** Reusable profile photo picker, upload, preview, and removal card. */
export default function ProfilePhotoCard({ user, photoUrl, isStudent, onUpdated, toast }) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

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
    if (!selectedFile || busy) return;
    setBusy(true);
    setPhotoError('');
    try {
      const fd = new FormData();
      fd.append('photo', selectedFile);
      const res = await api.upload('/auth/profile/photo', fd);
      onUpdated?.(res);
      clearSelectedPhoto();
      toast?.success('Profile photo updated');
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    if (busy) return;
    setBusy(true);
    setPhotoError('');
    try {
      const res = await api.del('/auth/profile/photo');
      onUpdated?.(res);
      setConfirmRemove(false);
      toast?.success('Profile photo removed');
    } catch (err) {
      setConfirmRemove(false);
      setPhotoError(err.message);
      toast?.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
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

        {photoError && <AlertBanner tone="error" className="mt-3">{photoError}</AlertBanner>}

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
              <Button type="button" size="sm" icon={Upload} loading={busy} onClick={uploadPhoto}>Save photo</Button>
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={clearSelectedPhoto}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" icon={Camera} onClick={() => fileInputRef.current?.click()}>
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

      <ConfirmModal
        open={confirmRemove}
        onClose={() => { if (!busy) setConfirmRemove(false); }}
        onConfirm={removePhoto}
        loading={busy}
        dismissable={!busy}
        title="Remove profile photo?"
        description="Your account will fall back to your initials until you upload a new photo."
        confirmLabel="Remove photo"
        variant="danger"
      />
    </>
  );
}
