import mongoose, { type InferSchemaType } from 'mongoose'

const AgriStockSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, unique: true, index: true, trim: true },
    /** Available quantity in units (seed bags / tool kits). */
    qtyUnits: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
)

export type AgriStock = InferSchemaType<typeof AgriStockSchema>
export const AgriStockModel = mongoose.model('AgriStock', AgriStockSchema)

