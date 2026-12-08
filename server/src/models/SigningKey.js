import mongoose from 'mongoose';

const signingKeySchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    publicKey: { type: String, required: true },
    privateKey: { type: String, required: true, select: false },
    fingerprint: { type: String, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('SigningKey', signingKeySchema);
