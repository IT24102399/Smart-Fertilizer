import mongoose from 'mongoose'

const FertilizerRecommendationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    district: { type: String, required: true, trim: true },
    agroZone: { type: String, required: true, trim: true },
    season: { type: String, required: true, trim: true },
    soilPh: { type: Number, required: true },
    totalNPercent: { type: Number, required: true },
    availablePMgkg: { type: Number, required: true },
    availableKMgkg: { type: Number, required: true },
    organicCarbonPercent: { type: Number, required: true },
    rainfall30dMm: { type: Number, required: true },
    temperatureMeanC: { type: Number, required: true },
    ureaKgHa: { type: Number, required: true },
    tspKgHa: { type: Number, required: true },
    mopKgHa: { type: Number, required: true },
  },
  { timestamps: true },
)

FertilizerRecommendationSchema.index({ userId: 1, createdAt: -1 })

export const FertilizerRecommendationModel = mongoose.model(
  'FertilizerRecommendation',
  FertilizerRecommendationSchema,
)
