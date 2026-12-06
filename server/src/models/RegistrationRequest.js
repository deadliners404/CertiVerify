import mongoose from 'mongoose';

// A student's registration is a request, not an account. Nothing is usable for
// sign-in until an HOD of that department approves it here.
const registrationRequestSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true, index: true },
  username: { type: String, required: true, lowercase: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  phone: { type: String, default: '' },
  passwordHash: { type: String, required: true },

  fullName: { type: String, required: true, trim: true },
  enrollmentNo: { type: String, required: true, uppercase: true, trim: true, index: true },
  department: { type: String, required: true, index: true },
  yearOfStudy: { type: String, required: true },
  academicYear: { type: String, required: true },
  dateOfBirth: { type: Date, default: null },
  gender: { type: String, default: '' },
  contactNo: { type: String, default: '' },

  photo: { type: Buffer, required: true, select: false },
  photoType: { type: String, required: true },
  photoSize: { type: Number, default: 0 },

  otpVerified: { type: Boolean, default: false },
  otpChannel: { type: String, enum: ['EMAIL', 'SMS', 'CONSOLE'], default: 'EMAIL' },
  otpVerifiedAt: { type: Date, default: null },

  status: {
    type: String,
    enum: ['PENDING_OTP', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'],
    default: 'PENDING_OTP',
    index: true
  },
  submittedAt: { type: Date, default: null },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decidedByName: { type: String, default: null },
  decidedAt: { type: Date, default: null },
  remarks: { type: String, default: '' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

registrationRequestSchema.index({ status: 1, submittedAt: 1 });

export default mongoose.model('RegistrationRequest', registrationRequestSchema);
