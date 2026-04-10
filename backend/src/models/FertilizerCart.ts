import mongoose, { type InferSchemaType } from 'mongoose'

const CartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, trim: true },
    qtyKg: { type: Number, required: true, min: 0.5 },
  },
  { _id: false },
)

const FertilizerCartSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, sparse: true },
    items: { type: [CartItemSchema], default: [] },
  },
  { timestamps: true },
)

export type FertilizerCart = InferSchemaType<typeof FertilizerCartSchema>
export const FertilizerCartModel = mongoose.model('FertilizerCart', FertilizerCartSchema)
