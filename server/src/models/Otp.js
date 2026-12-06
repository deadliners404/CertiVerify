import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, index: true },
  codeHash: { type: String, required: true },
  purpose: { type: String, enum: ['RESET', 'REGISTER'], default: 'RESET', index: true },
  channel: { type: String, enum: ['EMAIL', 'SMS', 'CONSOLE'], default: 'EMAIL' },
  registrationId: { type: mongoose.Schema.Types.ObjectId, ref: 'RegistrationRequest', default: null },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null }
}, { timestamps: true });

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('Otp', otpSchema);
