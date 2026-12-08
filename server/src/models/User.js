import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 40 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['STUDENT', 'HOD', 'ADMIN'], default: 'STUDENT', index: true },
  department: { type: String, default: 'Computer Engineering', index: true },
  fullName: { type: String, trim: true, maxlength: 100, default: '' },
  contactNo: { type: String, trim: true, maxlength: 20, default: '' },
  photo: { type: Buffer, default: null, select: false },
  photoType: { type: String, default: null },
  isActive: { type: Boolean, default: true },
  // Accounts created before this workflow existed default to ACTIVE.
  status: { type: String, enum: ['ACTIVE', 'PENDING_APPROVAL', 'REJECTED'], default: 'ACTIVE', index: true },
  lastLoginAt: { type: Date, default: null },
  failedAttempts: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null }
}, { timestamps: true });

userSchema.methods.setPassword = async function (plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    username: this.username,
    email: this.email,
    role: this.role,
    department: this.department,
    fullName: this.fullName || '',
    contactNo: this.contactNo || '',
    hasPhoto: Boolean(this.photoType),
    isActive: this.isActive,
    status: this.status
  };
};

export default mongoose.model('User', userSchema);
