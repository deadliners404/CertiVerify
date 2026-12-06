import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

const Counter = mongoose.model('Counter', counterSchema);

export const nextSequence = async (key, countExisting) => {
  if (countExisting) {
    const exists = await Counter.exists({ _id: key });
    if (!exists) {
      const baseline = await countExisting();
      await Counter.updateOne({ _id: key }, { $setOnInsert: { seq: baseline } }, { upsert: true });
    }
  }
  const doc = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return doc.seq;
};

export default Counter;
