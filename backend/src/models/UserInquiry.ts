import mongoose, { type InferSchemaType } from 'mongoose'

const INQUIRY_STATUSES = ['open', 'resolved'] as const

const INQUIRY_CATEGORIES = [
  'fertilizers_products',
  'orders_delivery',
  'machinery_rental',
  'agri_consultation',
  'billing_payments',
  'account_security',
  'website_app',
  'seller_partner',
  'other',
] as const

const UserInquirySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: {
      type: String,
      enum: INQUIRY_CATEGORIES,
      default: 'other',
      index: true,
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 8000 },
    status: {
      type: String,
      enum: INQUIRY_STATUSES,
      default: 'open',
      index: true,
    },
    adminReply: { type: String, trim: true, maxlength: 8000, default: '' },
    internalNote: { type: String, trim: true, maxlength: 4000, default: '' },
  },
  { timestamps: true },
)

UserInquirySchema.index({ userId: 1, createdAt: -1 })
UserInquirySchema.index({ status: 1, createdAt: -1 })

export type UserInquiry = InferSchemaType<typeof UserInquirySchema>
export const UserInquiryModel = mongoose.model('UserInquiry', UserInquirySchema)
export { INQUIRY_STATUSES, INQUIRY_CATEGORIES }
