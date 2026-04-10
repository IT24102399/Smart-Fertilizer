import mongoose, { type InferSchemaType } from 'mongoose'

const FertilizerStockSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, unique: true, index: true, trim: true },
    /** Available quantity in kg (two decimal places in practice). */
    qtyKg: { type: Number, required: true, min: 0, default: 0 },
    /** Price used for admin reporting and order totals (Rs per kg). */
    pricePerKg: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true },
)

export type FertilizerStock = InferSchemaType<typeof FertilizerStockSchema>
export const FertilizerStockModel = mongoose.model('FertilizerStock', FertilizerStockSchema)
