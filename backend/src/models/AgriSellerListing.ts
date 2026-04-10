import mongoose, { type InferSchemaType } from 'mongoose'

const SpecSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
  },
  { _id: false },
)

const AgriSellerListingSchema = new mongoose.Schema(
  {
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seller', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    shortDescription: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ['paddy-seeds', 'agri-tools'],
      trim: true,
    },
    categoryLabel: { type: String, required: true, trim: true },
    unitLabel: { type: String, required: true, trim: true },
    unitStep: { type: Number, required: true, min: 0 },
    imageSrc: { type: String, default: '' },
    specs: { type: [SpecSchema], default: [] },
    highlights: { type: [String], default: [] },
    sellerBasePricePerUnit: { type: Number, required: true, min: 0 },
    initialQtyUnits: { type: Number, required: true, min: 0 },
    rejectionReason: { type: String, default: '', trim: true, maxlength: 2000 },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: '', trim: true },
    approvedProductId: { type: String, default: '', trim: true },
  },
  { timestamps: true },
)

export type AgriSellerListing = InferSchemaType<typeof AgriSellerListingSchema>
export const AgriSellerListingModel = mongoose.model('AgriSellerListing', AgriSellerListingSchema)
