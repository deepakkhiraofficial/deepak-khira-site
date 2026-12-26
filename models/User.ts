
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

  // ARCHIVE MANAGEMENT
  isArchived: boolean;
  archivedAt?: Date | null;
  archivedBy?: mongoose.Types.ObjectId | null;

  // ADMIN ROLE & ACCESS CONTROL
  adminType?: AdminType;
  adminPermissions?: string[];

  // SALESMAN BUSINESS ASSIGNMENT
  ownerId?: mongoose.Types.ObjectId;
  businessProfileId?: mongoose.Types.ObjectId;

  // SALESMAN MULTIPLE BRAND ASSIGNMENT
  assignedBrands?: string[];

    // SALESMAN PROFILE
    profile?: {
      mobile?: string;
      photo?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      joiningDate?: Date;
      employeeId?: string;
      emergencyContact?: string;
      remarks?: string;
    };

  // TIMESTAMPS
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

    // USER ROLE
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

    // ========================================================
    // ARCHIVE MANAGEMENT
    // ========================================================

    isArchived: {
      type: Boolean,
      default: false,
      required: true,
      index: true,
    },

    archivedAt: {
      type: Date,
      default: null,
    },

    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // ADMIN TYPE
    adminType: {
      type: String,
      enum: {
        values: ["PRIMARY", "NORMAL"],
        message: "Invalid admin type.",
      },
      default: undefined,
    },

    // ADMIN PERMISSIONS
    adminPermissions: {
      type: [
        {
          type: String,
          trim: true,
        },
      ],
      default: [],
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

        // SALESMAN PROFILE
        profile: {
          type: new mongoose.Schema(
            {
              mobile: {
                type: String,
                trim: true,
                maxlength: 20,
                default: "",
              },
              photo: {
                type: String,
                trim: true,
                default: "",
              },
              address: {
                type: String,
                trim: true,
                maxlength: 500,
                default: "",
              },
              city: {
                type: String,
                trim: true,
                maxlength: 100,
                default: "",
              },
              state: {
                type: String,
                trim: true,
                maxlength: 100,
                default: "",
              },
              pinCode: {
                type: String,
                trim: true,
                maxlength: 10,
                default: "",
              },
              joiningDate: {
                type: Date,
                default: null,
              },
              employeeId: {
                type: String,
                trim: true,
                maxlength: 50,
                default: "",
              },
              emergencyContact: {
                type: String,
                trim: true,
                maxlength: 20,
                default: "",
              },
              remarks: {
                type: String,
                trim: true,
                maxlength: 1000,
                default: "",
              },
            },
            { _id: false }
          ),
          default: () => ({}),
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

// ============================================================
// DATABASE-LEVEL UNIQUE SALESMAN BRAND OWNERSHIP
// ============================================================

// One brand can belong to only one non-archived Salesman
// within the same Admin and Business Profile.
//
// MongoDB unique multikey index protects every value in
// assignedBrands across different Salesman documents.
// Collation makes brand comparison case-insensitive.

UserSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    assignedBrands: 1,
  },
  {
    name: "uniq_active_salesman_brand_per_business",
    unique: true,

    partialFilterExpression: {
      role: "salesman",
      isArchived: false,
    },

    collation: {
      locale: "en",
      strength: 2,
    },
  }
);

UserSchema.index({
  role: 1,
  ownerId: 1,
  businessProfileId: 1,
});

UserSchema.index({
  role: 1,
  ownerId: 1,
  businessProfileId: 1,
  isArchived: 1,
});

// ============================================================
// MODEL
// ============================================================

const User =
  mongoose.models.User ||
  mongoose.model<IUser>("User", UserSchema);

export default User;
