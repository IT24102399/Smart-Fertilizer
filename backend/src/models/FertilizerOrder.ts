import mongoose, { type InferSchemaType } from 'mongoose'

const OrderLineSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    categoryLabel: { type: String, default: '' },
    qtyKg: { type: Number, required: true },
    pricePerKg: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
)

const ShippingSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    address: { type: String, required: true },
    address2: { type: String, default: '' },
    district: { type: String, required: true },
    postal: { type: String, default: '' },
    country: { type: String, default: 'Sri Lanka' },
  },
  { _id: false },
)

const PaymentSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    cardMasked: { type: String },
    nameOnCard: { type: String },
  },
  { _id: false },
)

const FulfillmentEventSchema = new mongoose.Schema(
  {
    at: { type: Date, required: true },
    status: { type: String, required: true, trim: true },
    message: { type: String, required: false, trim: true, maxlength: 2000 },
  },
  { _id: false },
)

const FertilizerOrderSchema = new mongoose.Schema(
  {
    orderCode: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, sparse: true },
    lines: { type: [OrderLineSchema], required: true },
    shipping: { type: ShippingSchema, required: true },
    payment: { type: PaymentSchema, required: true },
    subtotalRs: { type: Number, required: true },
    shippingRs: { type: Number, required: true },
    discountRs: { type: Number, default: 0 },
    totalRs: { type: Number, required: true },
    status: { type: String, default: 'confirmed', trim: true, index: true },
    estimatedDeliveryAt: { type: Date, default: null },
    trackingRef: { type: String, default: '', trim: true, maxlength: 200 },
    adminInternalNote: { type: String, default: '', trim: true, maxlength: 4000 },
    fulfillmentEvents: { type: [FulfillmentEventSchema], default: [] },
  },
  { timestamps: true },
)

export type FertilizerOrder = InferSchemaType<typeof FertilizerOrderSchema>
export const FertilizerOrderModel = mongoose.model('FertilizerOrder', FertilizerOrderSchema)
