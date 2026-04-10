import mongoose from 'mongoose'

const ConsultationDocumentSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    storageKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    uploadedAt: { type: Date, default: () => new Date() },
  },
  { _id: true },
)

const ConsultationRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: { type: String, required: true },
    timeSlot: { type: String, required: true },
    district: { type: String, required: true },
    category: { type: String, required: true },
    serviceType: {
      type: String,
      required: true,
      enum: ['Online service', 'Onsite visit'],
    },
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    address: { type: String, required: true, trim: true },
    notes: { type: String, default: '', trim: true },
    urgentPestOutbreak: { type: Boolean, default: false },
    assignedOfficerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AgriculturalOfficer',
      default: null,
      index: true,
    },
    assignedAgentName: { type: String, default: '', trim: true },
    officerInstructions: { type: String, default: '', trim: true },
    meetingUrl: { type: String, default: '', trim: true },
    documents: { type: [ConsultationDocumentSchema], default: [] },
    status: {
      type: String,
      required: true,
      default: 'pending',
      enum: ['pending', 'assigned', 'in_progress', 'completed', 'cancelled', 'in_review'],
    },
  },
  { timestamps: true },
)

ConsultationRequestSchema.index({ date: 1, timeSlot: 1, district: 1, serviceType: 1, status: 1 })

export const ConsultationRequestModel = mongoose.model('ConsultationRequest', ConsultationRequestSchema)
