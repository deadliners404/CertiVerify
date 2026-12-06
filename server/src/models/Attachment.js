import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requirementKey: { type: String, required: true },
  requirementLabel: { type: String, default: '' },
  originalName: { type: String, required: true, maxlength: 200 },
  extension: { type: String, enum: ['pdf', 'jpg', 'jpeg', 'png'], required: true },
  contentType: { type: String, required: true },
  size: { type: Number, required: true },
  sha256: { type: String, required: true, index: true },
  phash: { type: String, default: null, index: true },
  ocrText: { type: String, default: '' },
  data: { type: Buffer, required: true, select: false }
}, { timestamps: true });

export default mongoose.model('Attachment', attachmentSchema);
