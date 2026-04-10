import mongoose, { type InferSchemaType } from 'mongoose'

/** Legacy `feedback` kept for existing documents; prefer `general` for new submissions. */
const FEEDBACK_TOPICS = [
  'general',
  'feedback',
  'fertilizers_products',
  'delivery_logistics',
  'machinery_rental',
  'agri_consultation',
  'billing_payments',
  'website_app',
  'complaint',
  'suggestion',
  'bug',
] as const
const FEEDBACK_STATUSES = ['submitted', 'read'] as const

const UserFeedbackSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    topic: {
      type: String,
      enum: FEEDBACK_TOPICS,
      default: 'general',
    },
    subject: { type: String, trim: true, maxlength: 200, default: '' },
    message: { type: String, required: true, trim: true, maxlength: 8000 },
    status: {
      type: String,
      enum: FEEDBACK_STATUSES,
      default: 'submitted',
      index: true,
    },
    adminNote: { type: String, trim: true, maxlength: 4000, default: '' },
  },
  { timestamps: true },
)

UserFeedbackSchema.index({ userId: 1, createdAt: -1 })
UserFeedbackSchema.index({ status: 1, createdAt: -1 })

export type UserFeedback = InferSchemaType<typeof UserFeedbackSchema>
export const UserFeedbackModel = mongoose.model('UserFeedback', UserFeedbackSchema)
export { FEEDBACK_TOPICS, FEEDBACK_STATUSES }
