import mongoose from 'mongoose';

// Admin-editable definition of a document the institution can issue.
// Adding a new document type requires no code change.
const formFieldSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true },
  label: { type: String, required: true },
  type: { type: String, enum: ['text', 'textarea', 'date', 'select', 'number'], default: 'text' },
  required: { type: Boolean, default: false },
  placeholder: { type: String, default: '' },
  help: { type: String, default: '' },
  options: { type: [String], default: [] }
}, { _id: false });

const requirementSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true },
  label: { type: String, required: true },
  required: { type: Boolean, default: true },
  accept: { type: [String], default: ['pdf', 'jpg', 'png'] },
  maxSizeMB: { type: Number, default: 4 }
}, { _id: false });

const documentTypeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  shortName: { type: String, default: '' },
  category: { type: String, enum: ['ACADEMIC', 'TRANSFER', 'IDENTITY', 'OTHER'], default: 'ACADEMIC' },
  description: { type: String, default: '' },
  icon: { type: String, default: 'FileText' },
  accent: { type: String, default: 'blue' },
  formFields: { type: [formFieldSchema], default: [] },
  requirements: { type: [requirementSchema], default: [] },
  template: {
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    bodyParagraphs: { type: [String], default: [] },
    footerNote: { type: String, default: '' },
    signatoryRole: { type: String, default: 'Principal' },
    sealText: { type: String, default: 'OFFICE OF THE PRINCIPAL' }
  },
  processingDays: { type: Number, default: 3 },
  validityDays: { type: Number, default: 0 },
  includePhoto: { type: Boolean, default: false },
  requiresHodApproval: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
  order: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('DocumentType', documentTypeSchema);
