import { complete, cloudAvailable } from './cloud.js';
import env from '../../config/env.js';

/**
 * Generates an institutional revocation reason and administrative summary when a
 * user account with active issued certificates is permanently deleted.
 * Issued certificates are never deleted so the append-only hash chain remains valid;
 * instead, active certificates are automatically marked REVOKED.
 */
export const draftDeletionRevocation = async ({ targetUser, studentProfile, actorUser, activeDocs = [] }) => {
  const count = activeDocs.length;
  const displayName = studentProfile?.fullName || targetUser.fullName || targetUser.username;
  const docNums = activeDocs.map((d) => d.documentNumber).filter(Boolean);
  const sampleNums = docNums.slice(0, 3).join(', ') + (docNums.length > 3 ? ` (+${docNums.length - 3} more)` : '');

  const fallbackReason =
    `Revoked automatically upon permanent deletion of account "${targetUser.username}" (${displayName}) ` +
    `by ${actorUser?.username || 'admin'}; ${count} active certificate${count === 1 ? '' : 's'} invalidated while preserving ledger integrity.`;

  let reason = fallbackReason;
  let source = 'local';

  if (cloudAvailable() && count > 0) {
    const cloudDraft = await complete({
      system:
        `You write a single formal institutional revocation reason for ${env.institution.name}. ` +
        'Output plain text only (15 to 45 words, no quotes, no markdown). ' +
        'State clearly that the certificate was revoked automatically because the holder account was permanently deleted while verification records remain preserved.',
      prompt: [
        `Deleted account: ${targetUser.username} (${displayName})`,
        `Role: ${targetUser.role}, Department: ${targetUser.department}`,
        `Active certificates revoked (${count}): ${sampleNums || 'issued certificate(s)'}`,
        `Action triggered by: ${actorUser?.username || 'ADMIN'}`
      ].join('\n'),
      maxTokens: 160
    });

    const cleaned = String(cloudDraft || '')
      .replace(/^["']|["']$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length >= 15 && cleaned.length <= 450) {
      reason = cleaned;
      source = 'cloud';
    }
  }

  return {
    reason: reason.slice(0, 500),
    source,
    revokedCount: count,
    documentNumbers: docNums,
    summary: `AI automation (${source === 'cloud' ? 'Cloud AI' : 'Local AI'}) automatically revoked ${count} active certificate${count === 1 ? '' : 's'} for ${displayName} while preserving verification history.`
  };
};
