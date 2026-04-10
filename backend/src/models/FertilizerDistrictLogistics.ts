import mongoose, { type InferSchemaType } from 'mongoose'

const FertilizerDistrictLogisticsSchema = new mongoose.Schema(
  {
    district: { type: String, required: true, unique: true, trim: true, index: true },
    hubName: { type: String, default: '', trim: true },
    contactPhone: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true, maxlength: 4000 },
    defaultLeadDays: { type: Number, default: null, min: 0, max: 365 },
  },
  { timestamps: true },
)

export type FertilizerDistrictLogistics = InferSchemaType<typeof FertilizerDistrictLogisticsSchema>
export const FertilizerDistrictLogisticsModel = mongoose.model(
  'FertilizerDistrictLogistics',
  FertilizerDistrictLogisticsSchema,
)
