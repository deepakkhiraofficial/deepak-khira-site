
import mongoose from "mongoose";

// ============================================================
// USER INTERFACE
// ============================================================

export interface IUser {
  name: string;
  email: string;
  password: string;
  role: "user" | "admin" | "salesman";
  isActive: boolean;

  // Salesman business assignment
  ownerId?: mongoose.Types.ObjectId;
  businessProfileId?: mongoose.Types.ObjectId;

  // Multiple brand assignment for salesman
  assignedBrands?: string[];

  createdAt?: Date;
  updatedAt?: Date;
}

// ============================================================
// USER SCHEMA
// ============================================================

const UserSchema = new mongoose.Schema<IUser>(
  {
    // NAME
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    // EMAIL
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

    // PASSWORD
    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },

    // ROLE
    role: {
      type: String,
      enum: {
        values: ["user", "admin", "salesman"],
        message: "Invalid user role.",
      },
      default: "user",
      required: true,
      index: true,
    },

    // ACCOUNT STATUS
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },

    // SALESMAN OWNER
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
      index: true,
    },

    // SALESMAN BUSINESS PROFILE
    businessProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BusinessProfile",
      default: undefined,
      index: true,
    },

    // SALESMAN ASSIGNED BRANDS
    assignedBrands: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 100,
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ============================================================
// INDEXES
// ============================================================

UserSchema.index({
  role: 1,
  ownerId: 1,
  businessProfileId: 1,
});

// ============================================================
// MODEL
// ============================================================

const User =
  mongoose.models.User ||
  mongoose.model<IUser>("User", UserSchema);

export default User;
