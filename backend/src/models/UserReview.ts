import mongoose, { type InferSchemaType } from 'mongoose'

const REVIEW_STATUSES = ['pending', 'published', 'hidden'] as const

const UserReviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, trim: true, maxlength: 120, default: '' },
    message: { type: String, trim: true, maxlength: 8000, default: '' },
    status: {
      type: String,
      enum: REVIEW_STATUSES,
      default: 'pending',
      index: true,
    },
    adminNote: { type: String, trim: true, maxlength: 4000, default: '' },
  },
  { timestamps: true },
)

UserReviewSchema.index({ userId: 1, createdAt: -1 })
UserReviewSchema.index({ status: 1, createdAt: -1 })

export type UserReview = InferSchemaType<typeof UserReviewSchema>
export const UserReviewModel = mongoose.model('UserReview', UserReviewSchema)
export { REVIEW_STATUSES }
