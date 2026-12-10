import mongoose from 'mongoose';

const aiReasonSchema = new mongoose.Schema({
  code: String,
  label: String,
  weight: Number,
  detail: String
}, { _id: false });

const applicationSchema = new mongoose.Schema({
  applicationNo: { type: String, required: true, unique: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  documentType: { type: mongoose.Schema.Types.ObjectId, ref: 'DocumentType', required: true, index: true },
  documentTypeCode: { type: String, required: true, index: true },
  documentTypeName: { type: String, required: true },
  profileSnapshot: {
    fullName: String,
    enrollmentNo: String,
    department: String,
    yearOfStudy: String,
    academicYear: String,
    contactNo: String,
    dateOfBirth: Date
  },
  formData: { type: mongoose.Schema.Types.Mixed, default: {} },
  status: {
    type: String,
    enum: ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
    default: 'DRAFT',
    index: true
  },
  submittedAt: { type: Date, default: null },
  decidedAt: { type: Date, default: null },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decidedByName: { type: String, default: null },
  remarks: { type: String, default: '' },
  ai: {
    score: { type: Number, default: null },
    level: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', null], default: null },
    reasons: { type: [aiReasonSchema], default: [] },
    ocr: { type: mongoose.Schema.Types.Mixed, default: null },
    duplicates: { type: mongoose.Schema.Types.Mixed, default: null },
    tamper: { type: mongoose.Schema.Types.Mixed, default: null },
    ml: { type: mongoose.Schema.Types.Mixed, default: null },
    python: { type: mongoose.Schema.Types.Mixed, default: null },
    cloud: { type: mongoose.Schema.Types.Mixed, default: null },
    analyzedAt: { type: Date, default: null }
  },
  timeline: [{
    status: String,
    at: { type: Date, default: Date.now },
    by: String,
    note: String
  }]
}, { timestamps: true });

applicationSchema.index({ status: 1, submittedAt: -1 });

export default mongoose.model('Application', applicationSchema);
