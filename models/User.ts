
import mongoose from "mongoose";

// ============================================================
// USER INTERFACE
// ============================================================

export interface IUser {
  name: string;
  email: string;
  password: string;
  role: "user" | "admin";
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

// ============================================================
// USER SCHEMA
// ============================================================

const UserSchema = new mongoose.Schema<IUser>(
  {
    // ========================================================
    // NAME
    // ========================================================

    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    // ========================================================
    // EMAIL
    // ========================================================

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      validate: {
        validator: (value: string) =>
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        message: "Please enter a valid email address.",
      },
    },

    // ========================================================
    // PASSWORD
    // ========================================================

    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },

    // ========================================================
    // ROLE
    // ========================================================

    role: {
      type: String,
      enum: {
        values: ["user", "admin"],
        message: "Invalid user role.",
      },
      default: "user",
      required: true,
      index: true,
    },

    // ========================================================
    // ACCOUNT STATUS
    // ========================================================

    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ============================================================
// MODEL
// ============================================================

const User =
  mongoose.models.User ||
  mongoose.model<IUser>("User", UserSchema);

export default User;
