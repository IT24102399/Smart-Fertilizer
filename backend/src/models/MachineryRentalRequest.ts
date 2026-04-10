import mongoose from 'mongoose'

const MachineryRentalRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    equipmentId: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: { type: String, required: true, trim: true },
    durationDays: { type: Number, required: true, min: 1, max: 30 },
    quantity: { type: Number, required: true, min: 1, max: 20, default: 1 },
    dailyRate: { type: Number, required: true, min: 0, default: 0 },
    preferredTime: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    farmAddress: { type: String, required: true, trim: true },
    notes: { type: String, default: '', trim: true },
    status: {
      type: String,
      required: true,
      default: 'pending',
      enum: ['pending', 'confirmed', 'completed', 'cancelled'],
    },
  },
  { timestamps: true },
)

MachineryRentalRequestSchema.index({ userId: 1, createdAt: -1 })
MachineryRentalRequestSchema.index({ equipmentId: 1, district: 1, status: 1 })

export const MachineryRentalRequestModel = mongoose.model(
  'MachineryRentalRequest',
  MachineryRentalRequestSchema,
)
