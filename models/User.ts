
import mongoose from "mongoose";

// ============================================================
// USER TYPES
// ============================================================

export type UserRole = "user" | "admin" | "salesman";

export type AdminType = "PRIMARY" | "NORMAL";

// ============================================================
// USER INTERFACE
// ============================================================

export interface IUser {
  name: string;
  email: string;
  password: string;

  role: UserRole;
  isActive: boolean;

  // ==========================================================
  // ADMIN ROLE & ACCESS CONTROL
  // ==========================================================

  adminType?: AdminType;

  adminPermissions?: string[];

  // ==========================================================
  // SALESMAN BUSINESS ASSIGNMENT
  // ==========================================================

  ownerId?: mongoose.Types.ObjectId;

  businessProfileId?: mongoose.Types.ObjectId;

  // ==========================================================
  // SALESMAN MULTIPLE BRAND ASSIGNMENT
  // ==========================================================

  assignedBrands?: string[];

  // ==========================================================
  // TIMESTAMPS
  // ==========================================================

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
    // USER ROLE
    // ========================================================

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

    // ========================================================
    // ACCOUNT STATUS
    // ========================================================

    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },

    // ========================================================
    // ADMIN TYPE
    // ========================================================

    adminType: {
      type: String,

      enum: {
        values: ["PRIMARY", "NORMAL"],
        message: "Invalid admin type.",
      },

      default: undefined,
    },

    // ========================================================
    // ADMIN PERMISSIONS
    // ========================================================

    adminPermissions: {
      type: [
        {
          type: String,
          trim: true,
        },
      ],

      default: [],
    },

    // ========================================================
    // SALESMAN OWNER
    // ========================================================

    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
      index: true,
    },

    // ========================================================
    // SALESMAN BUSINESS PROFILE
    // ========================================================

    businessProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BusinessProfile",
      default: undefined,
      index: true,
    },

    // ========================================================
    // SALESMAN ASSIGNED BRANDS
    // ========================================================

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
