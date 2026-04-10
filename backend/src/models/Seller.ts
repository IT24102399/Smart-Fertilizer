import mongoose, { type InferSchemaType } from 'mongoose'

const SellerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    phone: { type: String, required: true, trim: true },

    registrationNumber: { type: String, required: true, trim: true },
    storeType: { type: String, required: true, trim: true },
    onlineStore: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    website: { type: String, required: false, trim: true },

    addressLine1: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    region: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },

    taxNumber: { type: String, required: true, trim: true },

    role: {
      type: String,
      enum: ['customer', 'admin', 'seller'],
      default: 'seller',
    },

    passwordHash: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved',
      required: true,
    },
  },
  { timestamps: true },
)

export type Seller = InferSchemaType<typeof SellerSchema>
export const SellerModel = mongoose.model('Seller', SellerSchema)

