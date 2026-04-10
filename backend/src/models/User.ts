import mongoose, { type InferSchemaType } from 'mongoose'

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true },
)

export type User = InferSchemaType<typeof UserSchema>
export const UserModel = mongoose.model('User', UserSchema)

