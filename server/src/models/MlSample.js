import mongoose from 'mongoose';

const mlSampleSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
    applicationNo: { type: String, required: true },
    documentTypeCode: { type: String, default: '' },
    features: { type: mongoose.Schema.Types.Mixed, required: true },
    label: { type: Number, enum: [0, 1], required: true }, // 0 = authentic approved, 1 = suspicious/tampered rejected
    source: { type: String, default: 'reviewer_decision' },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, default: '' }
  },
  { timestamps: true }
);

export default mongoose.model('MlSample', mlSampleSchema);
