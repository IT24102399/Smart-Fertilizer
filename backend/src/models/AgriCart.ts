import mongoose, { type InferSchemaType } from 'mongoose'

const CartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, trim: true },
    qtyUnits: { type: Number, required: true, min: 1 },
  },
  { _id: false },
)

const AgriCartSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, sparse: true },
    items: { type: [CartItemSchema], default: [] },
  },
  { timestamps: true },
)

export type AgriCart = InferSchemaType<typeof AgriCartSchema>
export const AgriCartModel = mongoose.model('AgriCart', AgriCartSchema)

