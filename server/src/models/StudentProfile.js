import mongoose from 'mongoose';

const studentProfileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  enrollmentNo: { type: String, required: true, unique: true, trim: true, uppercase: true },
  fullName: { type: String, required: true, trim: true },
  department: { type: String, required: true },
  yearOfStudy: { type: String, required: true },
  academicYear: { type: String, required: true },
  dateOfBirth: { type: Date, default: null },
  gender: { type: String, default: '' },
  contactNo: { type: String, default: '' },
  guardianName: { type: String, default: '' },
  address: { type: String, default: '' },
  // Official photo taken from the approved registration request.
  photo: { type: Buffer, default: null, select: false },
  photoType: { type: String, default: null },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  approvedAt: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model('StudentProfile', studentProfileSchema);
