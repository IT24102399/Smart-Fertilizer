import mongoose, { type InferSchemaType } from 'mongoose'

export type AgriCatalogCategory = 'paddy-seeds' | 'agri-tools'
export type AgriCategoryLabel = 'Paddy Seeds' | 'Agricultural Tools'

const AgriCatalogProductSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, unique: true, index: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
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
    pricePerUnit: { type: Number, required: true, min: 0 },
    imageSrc: { type: String, default: '' },
    specs: {
      type: [
        {
          label: { type: String, required: true, trim: true },
          value: { type: String, required: true, trim: true },
        },
      ],
      default: [],
    },
    highlights: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true },
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Seller', default: null, index: true },
    sellerListingId: { type: mongoose.Schema.Types.ObjectId, ref: 'AgriSellerListing', default: null },
    sellerBasePricePerUnit: { type: Number, default: null, min: 0 },
    marketplaceCommissionPercent: { type: Number, default: null, min: 0 },
  },
  { timestamps: true },
)

export type AgriCatalogProduct = InferSchemaType<typeof AgriCatalogProductSchema>
export const AgriCatalogProductModel = mongoose.model('AgriCatalogProduct', AgriCatalogProductSchema)

