
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { Pencil } from "lucide-react";
import { normalizeBrandKey } from "@/lib/billing/brand";
import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import { requireAdmin } from "@/lib/auth";
import BillingProduct from "@/models/BillingProduct";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_REGEX = /^[0-9+\-\s()]{7,20}$/;
const MAX_REQUEST_SIZE = 16 * 1024;
const BCRYPT_COST = 12;

// ============================================================
// JSON RESPONSE
// ============================================================

function jsonResponse(
  body: Record<string, unknown>,
  status: number
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

// ============================================================
// MONGODB DUPLICATE KEY ERROR HANDLING
// ============================================================

function isDuplicateKeyError(error: unknown): error is {
  code: number;
  keyPattern?: Record<string, number>;
  message?: string;
} {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function getDuplicateKeyResponse(error: unknown) {
  if (!isDuplicateKeyError(error)) return null;

  const keyPattern = error.keyPattern || {};
  const errorMessage = error.message || "";

  if (
    "assignedBrands" in keyPattern ||
    errorMessage.includes("uniq_active_salesman_brand_per_business")
  ) {
    return jsonResponse(
      {
        success: false,
        code: "BRAND_ALREADY_ASSIGNED",
        message:
          "This brand has just been assigned to another Salesman. Refresh the page and try again.",
      },
      409
    );
  }

  if ("email" in keyPattern || errorMessage.includes("email_1")) {
    return jsonResponse(
      {
        success: false,
        code: "EMAIL_ALREADY_EXISTS",
        message: "This email is already registered.",
      },
      409
    );
  }

  return jsonResponse(
    {
      success: false,
      code: "DUPLICATE_RECORD",
      message: "Duplicate record detected. Please refresh and try again.",
    },
    409
  );
}

// ============================================================
// REQUEST VALIDATION
// ============================================================

function validateRequest(req: Request) {
  const contentLength = Number(
    req.headers.get("content-length") || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_REQUEST_SIZE
  ) {
    return jsonResponse(
      { success: false, message: "Request body is too large." },
      413
    );
  }

  const contentType = req.headers.get("content-type") || "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse(
      {
        success: false,
        message: "Content-Type must be application/json.",
      },
      415
    );
  }

  return null;
}

// ============================================================
// ADMIN VERIFICATION
// ============================================================

async function getAuthorizedAdmin() {
  const authenticatedAdmin = await requireAdmin();

  if (!authenticatedAdmin) {
    return {
      admin: null,
      response: jsonResponse(
        {
          success: false,
          message: "Unauthorized. Admin access required.",
        },
        401
      ),
    };
  }

  await connectDB();

  const admin = await User.findById(authenticatedAdmin.id)
    .select("_id email role isActive");

  if (
    !admin ||
    admin.role !== "admin" ||
    admin.isActive === false
  ) {
    return {
      admin: null,
      response: jsonResponse(
        {
          success: false,
          message: "Admin account is no longer authorized.",
        },
        403
      ),
    };
  }

  return {
    admin,
    response: null,
  };
}

// ============================================================
// GET ADMIN ACTIVE BUSINESS PROFILE
// ============================================================

async function getAdminBusinessProfile(adminId: mongoose.Types.ObjectId) {
  return BusinessProfile.findOne({
    ownerId: adminId,
    isActive: true,
  })
    .select("_id legalName tradeName")
    .lean();
}
   // ============================================================
// BRAND ASSIGNMENT VALIDATION
// ============================================================

async function resolveAssignedBrands(
  value: unknown,
  adminId: mongoose.Types.ObjectId,
  businessProfileId: mongoose.Types.ObjectId
): Promise<{ brands: string[]; error?: string }> {
  if (value === undefined) {
    return { brands: [] };
  }

  if (!Array.isArray(value) || value.length > 100) {
    return {
      brands: [],
      error: "Assigned brands must be an array with maximum 100 brands.",
    };
  }

  const requestedBrands: string[] = [];

  for (const item of value) {
    if (
      typeof item !== "string" ||
      !item.trim() ||
      item.trim().length > 100
    ) {
      return {
        brands: [],
        error: "Invalid brand name in assignment.",
      };
    }

    requestedBrands.push(
      item.normalize("NFKC").trim().replace(/\s+/g, " ")
    );
  }

  const availableRaw = await BillingProduct.distinct("brand", {
    ownerId: adminId,
    businessProfileId,
    isActive: true,
    brand: { $exists: true, $nin: ["", null] },
  });

  const availableBrands = new Map<string, string>();

  for (const item of availableRaw) {
    if (typeof item !== "string" || !item.trim()) {
      continue;
    }

    const originalName = item
      .normalize("NFKC")
      .trim()
      .replace(/\s+/g, " ");

    const key = normalizeBrandKey(originalName);

    if (!key) continue;

    const existing = availableBrands.get(key);

    if (existing && existing !== originalName) {
      return {
        brands: [],
        error: `Duplicate brand variants detected: "${existing}" and "${originalName}". Please merge them first.`,
      };
    }

    availableBrands.set(key, originalName);
  }

  const resolvedBrands = new Set<string>();

  for (const requested of requestedBrands) {
    const key = normalizeBrandKey(requested);
    const canonical = availableBrands.get(key);

    if (!canonical) {
      return {
        brands: [],
        error: `Brand "${requested}" does not belong to this Business Profile or has no active product.`,
      };
    }

    resolvedBrands.add(canonical);
  }

  return {
    brands: Array.from(resolvedBrands),
  };
}

// ============================================================
// UNIQUE BRAND OWNERSHIP VALIDATION
// ============================================================

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findBrandAssignmentConflict(
  brands: string[],
  adminId: mongoose.Types.ObjectId,
  businessProfileId: mongoose.Types.ObjectId,
  excludeSalesmanId?: mongoose.Types.ObjectId
): Promise<{ brand: string; salesmanName: string } | null> {
  if (brands.length === 0) return null;

  const brandRegexes = brands.map(
    (brand) => new RegExp(`^${escapeRegex(brand.trim())}$`, "i")
  );

  const query: Record<string, unknown> = {
    role: "salesman",
    ownerId: adminId,
    businessProfileId,
    isArchived: { $ne: true },
    assignedBrands: { $in: brandRegexes },
  };

  if (excludeSalesmanId) {
    query._id = { $ne: excludeSalesmanId };
  }

  const conflictingSalesman = await User.findOne(query)
    .select("_id name assignedBrands")
    .lean();

  if (!conflictingSalesman) return null;

  const conflictingBrand = (conflictingSalesman.assignedBrands || []).find(
    (assigned: string) =>
      brands.some(
        (requested) =>
          requested.trim().toLowerCase() === assigned.trim().toLowerCase()
      )
  );

  if (!conflictingBrand) return null;

  return {
    brand: conflictingBrand,
    salesmanName: conflictingSalesman.name,
  };
}

// ============================================================
// POST — CREATE SALESMAN
// ============================================================

export async function POST(req: Request) {
  try {
    // 1. Admin authentication and verification
    const { admin, response } = await getAuthorizedAdmin();

    if (response || !admin) {
      return response!;
    }

    // 2. Request validation
    const validationResponse = validateRequest(req);

    if (validationResponse) {
      return validationResponse;
    }

    // 3. Parse JSON
    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse(
        { success: false, message: "Invalid JSON request body." },
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonResponse(
        { success: false, message: "Invalid request data." },
        400
      );
    }

    const requestBody = body as Record<string, unknown>;

    
const rawProfile =
typeof requestBody.profile === "object" &&
requestBody.profile !== null &&
!Array.isArray(requestBody.profile)
  ? (requestBody.profile as Record<string, unknown>)
  : {};

function readProfileText(key: string, maxLength: number) {
const value = rawProfile[key];

if (value === undefined || value === null) return "";

if (typeof value !== "string") return "";

return value.trim().slice(0, maxLength);
}

const joiningDateValue = rawProfile.joiningDate;

const joiningDate =
typeof joiningDateValue === "string" && joiningDateValue.trim()
  ? new Date(joiningDateValue)
  : null;

if (joiningDate && Number.isNaN(joiningDate.getTime())) {
return jsonResponse(
  { success: false, message: "Invalid joining date." },
  400
);
}

const mobile = readProfileText("mobile", 20);

if (!mobile || !MOBILE_REGEX.test(mobile)) {
  return jsonResponse(
    {
      success: false,
      message: "Valid mobile number is required.",
    },
    400
  );
}

const salesmanProfile = {
mobile,
photo: readProfileText("photo", 1000),
address: readProfileText("address", 500),
city: readProfileText("city", 100),
state: readProfileText("state", 100),
pinCode: readProfileText("pinCode", 10),
joiningDate,
employeeId: readProfileText("employeeId", 50),
emergencyContact: readProfileText("emergencyContact", 20),
remarks: readProfileText("remarks", 1000),
};


    // 4. Accept only allowed fields
    const name =
      typeof requestBody.name === "string"
        ? requestBody.name.trim()
        : "";

    const email =
      typeof requestBody.email === "string"
        ? requestBody.email.trim().toLowerCase()
        : "";

    const password =
      typeof requestBody.password === "string"
        ? requestBody.password
        : "";

    // 5. Validate name
    if (name.length < 2 || name.length > 100) {
      return jsonResponse(
        {
          success: false,
          message: "Name must be between 2 and 100 characters.",
        },
        400
      );
    }

    // 6. Validate email
    if (
      !email ||
      email.length > 254 ||
      !EMAIL_REGEX.test(email)
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Please enter a valid email address.",
        },
        400
      );
    }

    // 7. Validate password
    const passwordBytes = new TextEncoder().encode(password).length;

    if (password.length < 12) {
      return jsonResponse(
        {
          success: false,
          message: "Password must contain at least 12 characters.",
        },
        400
      );
    }

    if (passwordBytes > 72) {
      return jsonResponse(
        {
          success: false,
          message: "Password must not exceed 72 UTF-8 bytes.",
        },
        400
      );
    }

    if (
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return jsonResponse(
        {
          success: false,
          message:
            "Password must include uppercase, lowercase, number and special character.",
        },
        400
      );
    }

    // 8. Find Admin's active Business Profile
    const businessProfile = await getAdminBusinessProfile(
      admin._id
    );

    if (!businessProfile) {
      return jsonResponse(
        {
          success: false,
          message: "No active Business Profile found for this Admin.",
        },
        404
      );
    }
      // 8A. Validate assigned brands
const brandAssignment = await resolveAssignedBrands(
  requestBody.assignedBrands,
  admin._id,
  businessProfile._id
);

if (brandAssignment.error) {
  return jsonResponse(
    {
      success: false,
      message: brandAssignment.error,
    },
    400
  );
}

    const brandConflict = await findBrandAssignmentConflict(
      brandAssignment.brands,
      admin._id,
      businessProfile._id
    );

    if (brandConflict) {
      return jsonResponse(
        {
          success: false,
          code: "BRAND_ALREADY_ASSIGNED",
          message: `Brand "${brandConflict.brand}" is already assigned to Salesman "${brandConflict.salesmanName}".`,
        },
        409
      );
    }

    // 9. Check duplicate email
    const existingUser = await User.findOne({ email }).select("_id");

    if (existingUser) {
      return jsonResponse(
        {
          success: false,
          message: "This email is already registered.",
        },
        409
      );
    }

    // 10. Hash password
    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_COST
    );

    // 11. Create Salesman with server-controlled mapping
    const salesman = await User.create({
      name,
      email,
      password: hashedPassword,
      role: "salesman",
      isActive: true,
      ownerId: admin._id,
      businessProfileId: businessProfile._id,
      assignedBrands: brandAssignment.brands,
      profile: salesmanProfile,
    });

    // 12. Success response
    return jsonResponse(
      {
        success: true,
        message:
          "Salesman account created and linked to Business Profile successfully.",
        salesman: {
          id: salesman._id.toString(),
          name: salesman.name,
          email: salesman.email,
          role: salesman.role,
          isActive: salesman.isActive,
          ownerId: admin._id.toString(),
          assignedBrands: salesman.assignedBrands || [],
          businessProfileId: businessProfile._id.toString(),
          businessProfile: {
            legalName: businessProfile.legalName,
            tradeName: businessProfile.tradeName,
          },
          createdAt: salesman.createdAt,
        },
      },
      201
    );
  } catch (error: unknown) {
    const duplicateResponse = getDuplicateKeyResponse(error);

    if (duplicateResponse) {
      return duplicateResponse;
    }

    console.error(
      "SALESMAN CREATE API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message:
          "Unable to create salesman account. Please try again later.",
      },
      500
    );
  }
}

// ============================================================
// PATCH — ASSIGN BUSINESS PROFILE TO EXISTING SALESMAN
// ============================================================


export async function PATCH(req: Request) {
  try {
    const { admin, response } = await getAuthorizedAdmin();

    if (response || !admin) {
      return response!;
    }

    const validationResponse = validateRequest(req);
    if (validationResponse) {
      return validationResponse;
    }

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse(
        { success: false, message: "Invalid JSON request body." },
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonResponse(
        { success: false, message: "Invalid request data." },
        400
      );
    }

    const data = body as Record<string, unknown>;
    const { action, salesmanId } = data;

    if (
      typeof salesmanId !== "string" ||
      !mongoose.isValidObjectId(salesmanId)
    ) {
      return jsonResponse(
        { success: false, message: "Valid salesmanId is required." },
        400
      );
    }

    // ========================================================
    // ARCHIVE / RESTORE SALESMAN
    // ========================================================

    if (action === "archive" || action === "restore") {
      // Verify the Admin's active Business Profile.
      const businessProfile = await getAdminBusinessProfile(admin._id);

      if (!businessProfile) {
        return jsonResponse(
          { success: false, message: "Active Business Profile not found." },
          404
        );
      }

      // Strict ownership and Business Profile verification.
      const salesman = await User.findOne({
        _id: salesmanId,
        role: "salesman",
        ownerId: admin._id,
        businessProfileId: businessProfile._id,
      });

      if (!salesman) {
        return jsonResponse(
          { success: false, message: "Salesman not found or access denied." },
          404
        );
      }

      // ARCHIVE
      if (action === "archive") {
        if (salesman.isArchived === true) {
          return jsonResponse(
            { success: false, message: "Salesman is already archived." },
            409
          );
        }

        salesman.isArchived = true;
        salesman.isActive = false;
        salesman.archivedAt = new Date();
        salesman.archivedBy = admin._id;

        await salesman.save();

        return jsonResponse(
          {
            success: true,
            message: "Salesman archived successfully.",
            salesman: {
              id: salesman._id.toString(),
              name: salesman.name,
              email: salesman.email,
              isArchived: salesman.isArchived,
              isActive: salesman.isActive,
              archivedAt: salesman.archivedAt,
            },
          },
          200
        );
      }

      // RESTORE
      if (salesman.isArchived !== true) {
        return jsonResponse(
          { success: false, message: "Salesman is not archived." },
          409
        );
      }

      salesman.isArchived = false;
      salesman.isActive = false;
      salesman.archivedAt = null;
      salesman.archivedBy = null;

      await salesman.save();

      return jsonResponse(
        {
          success: true,
          message: "Salesman restored successfully. Activate the account separately.",
          salesman: {
            id: salesman._id.toString(),
            name: salesman.name,
            email: salesman.email,
            isArchived: salesman.isArchived,
            isActive: salesman.isActive,
            archivedAt: salesman.archivedAt,
          },
        },
        200
      );
    }


    // ========================================================
    // UPDATE COMPLETE SALESMAN PROFILE
    // ========================================================

    if (action === "profile-update") {
      const name =
        typeof data.name === "string" ? data.name.trim() : "";

      const email =
        typeof data.email === "string"
          ? data.email.trim().toLowerCase()
          : "";

      if (name.length < 2 || name.length > 100) {
        return jsonResponse(
          { success: false, message: "Name must be between 2 and 100 characters." },
          400
        );
      }

      if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
        return jsonResponse(
          { success: false, message: "Please enter a valid email address." },
          400
        );
      }

      if (
        typeof data.profile !== "object" ||
        data.profile === null ||
        Array.isArray(data.profile)
      ) {
        return jsonResponse(
          { success: false, message: "Valid profile details are required." },
          400
        );
      }

      const rawProfile = data.profile as Record<string, unknown>;

      const readProfileText = (key: string, maxLength: number) => {
        const value = rawProfile[key];

        if (value === undefined || value === null) return "";
        if (typeof value !== "string") return "";

        return value.trim().slice(0, maxLength);
      };

      const mobile = readProfileText("mobile", 20);

if (!mobile || !MOBILE_REGEX.test(mobile)) {
  return jsonResponse(
    {
      success: false,
      message: "Valid mobile number is required.",
    },
    400
  );
}

      const joiningDateValue = rawProfile.joiningDate;

      const joiningDate =
        typeof joiningDateValue === "string" && joiningDateValue.trim()
          ? new Date(joiningDateValue)
          : null;

      if (joiningDate && Number.isNaN(joiningDate.getTime())) {
        return jsonResponse(
          { success: false, message: "Invalid joining date." },
          400
        );
      }

      const businessProfile = await getAdminBusinessProfile(admin._id);

      if (!businessProfile) {
        return jsonResponse(
          { success: false, message: "Active Business Profile not found." },
          404
        );
      }

      const salesman = await User.findOne({
        _id: salesmanId,
        role: "salesman",
        ownerId: admin._id,
        businessProfileId: businessProfile._id,
        isArchived: { $ne: true },
      });

      if (!salesman) {
        return jsonResponse(
          { success: false, message: "Salesman not found or access denied." },
          404
        );
      }

      const duplicateEmail = await User.findOne({
        email,
        _id: { $ne: salesman._id },
      }).select("_id");

      if (duplicateEmail) {
        return jsonResponse(
          { success: false, message: "This email is already registered." },
          409
        );
      }

      let assignedBrands = salesman.assignedBrands || [];

      if (Object.prototype.hasOwnProperty.call(data, "assignedBrands")) {
        const brandAssignment = await resolveAssignedBrands(
          data.assignedBrands,
          admin._id,
          businessProfile._id
        );

        if (brandAssignment.error) {
          return jsonResponse(
            { success: false, message: brandAssignment.error },
            400
          );
        }

        assignedBrands = brandAssignment.brands;
      }

      const brandConflict = await findBrandAssignmentConflict(
        assignedBrands,
        admin._id,
        businessProfile._id,
        salesman._id
      );

      if (brandConflict) {
        return jsonResponse(
          {
            success: false,
            code: "BRAND_ALREADY_ASSIGNED",
            message: `Brand "${brandConflict.brand}" is already assigned to Salesman "${brandConflict.salesmanName}".`,
          },
          409
        );
      }

      salesman.name = name;
      salesman.email = email;
      salesman.assignedBrands = assignedBrands;

      salesman.profile = {
        mobile,
        photo: readProfileText("photo", 1000),
        address: readProfileText("address", 500),
        city: readProfileText("city", 100),
        state: readProfileText("state", 100),
        pinCode: readProfileText("pinCode", 10),
        joiningDate,
        employeeId: readProfileText("employeeId", 50),
        emergencyContact: readProfileText("emergencyContact", 20),
        remarks: readProfileText("remarks", 1000),
      };

      await salesman.save();

      return jsonResponse(
        {
          success: true,
          message: "Salesman profile updated successfully.",
          salesman: {
            id: salesman._id.toString(),
            name: salesman.name,
            email: salesman.email,
            isActive: salesman.isActive,
            assignedBrands: salesman.assignedBrands || [],
            profile: salesman.profile || {},
          },
        },
        200
      );
    }


    // UPDATE NAME AND EMAIL
    if (action === "update") {
      const name =
        typeof data.name === "string" ? data.name.trim() : "";

      const email =
        typeof data.email === "string"
          ? data.email.trim().toLowerCase()
          : "";

      if (name.length < 2 || name.length > 100) {
        return jsonResponse(
          { success: false, message: "Name must be between 2 and 100 characters." },
          400
        );
      }

      if (
        !email ||
        email.length > 254 ||
        !EMAIL_REGEX.test(email)
      ) {
        return jsonResponse(
          { success: false, message: "Please enter a valid email address." },
          400
        );
      }

      const salesman = await User.findOne({
        _id: salesmanId,
        role: "salesman",
        ownerId: admin._id,
      });
      if (!salesman) {
        return jsonResponse(
          { success: false, message: "Salesman not found or access denied." },
          404
        );
      }

      if (salesman.isArchived === true) {
        return jsonResponse(
          {
            success: false,
            message: "Archived Salesman cannot be updated. Restore the account first.",
          },
          403
        );
      }

      const duplicateEmail = await User.findOne({
        email,
        _id: { $ne: salesman._id },
      }).select("_id");

      if (duplicateEmail) {
        return jsonResponse(
          { success: false, message: "This email is already registered." },
          409
        );
      }

      salesman.name = name;
      salesman.email = email;

      await salesman.save();

      return jsonResponse(
        {
          success: true,
          message: "Salesman details updated successfully.",
          salesman: {
            id: salesman._id.toString(),
            name: salesman.name,
            email: salesman.email,
            isActive: salesman.isActive,
          },
        },
        200
      );
    }

    // ACTIVATE / DEACTIVATE SALESMAN
    if (action === "status") {
      if (typeof data.isActive !== "boolean") {
        return jsonResponse(
          { success: false, message: "isActive must be a boolean." },
          400
        );
      }

      const salesman = await User.findOne({
        _id: salesmanId,
        role: "salesman",
        ownerId: admin._id,
      });

      if (!salesman) {
        return jsonResponse(
          { success: false, message: "Salesman not found or access denied." },
          404
        );
      }

      if (salesman.isArchived === true) {
        return jsonResponse(
          {
            success: false,
            message: "Archived Salesman cannot be activated or deactivated. Restore the account first.",
          },
          403
        );
      }

      salesman.isActive = data.isActive;
      await salesman.save();

      return jsonResponse(
        {
          success: true,
          message: data.isActive
            ? "Salesman account activated successfully."
            : "Salesman account deactivated successfully.",
          salesman: {
            id: salesman._id.toString(),
            name: salesman.name,
            email: salesman.email,
            isActive: salesman.isActive,
          },
        },
        200
      );
    }

    // EXISTING BRAND ASSIGNMENT — BACKWARD COMPATIBILITY
    const businessProfile = await getAdminBusinessProfile(admin._id);

    if (!businessProfile) {
      return jsonResponse(
        { success: false, message: "Active Business Profile not found." },
        404
      );
    }

    const salesman = await User.findOne({
      _id: salesmanId,
      role: "salesman",
      ownerId: admin._id,
      businessProfileId: businessProfile._id,
      isArchived: { $ne: true },
      isActive: { $ne: false },
    });

    if (!salesman) {
      return jsonResponse(
        { success: false, message: "Active Salesman not found or access denied." },
        404
      );
    }

    let assignedBrands = salesman.assignedBrands || [];

    if (
      Object.prototype.hasOwnProperty.call(data, "assignedBrands")
    ) {
      const brandAssignment = await resolveAssignedBrands(
        data.assignedBrands,
        admin._id,
        businessProfile._id
      );

      if (brandAssignment.error) {
        return jsonResponse(
          { success: false, message: brandAssignment.error },
          400
        );
      }
      assignedBrands = brandAssignment.brands;
    }

    // Prevent assigning a brand already owned by another Salesman
const brandConflict = await findBrandAssignmentConflict(
  assignedBrands,
  admin._id,
  businessProfile._id,
  salesman._id
);

if (brandConflict) {
  return jsonResponse(
    {
      success: false,
      code: "BRAND_ALREADY_ASSIGNED",
      message: `Brand "${brandConflict.brand}" is already assigned to Salesman "${brandConflict.salesmanName}". Please remove it from that Salesman first.`,
    },
    409
  );
} 
    salesman.ownerId = admin._id;
    salesman.businessProfileId = businessProfile._id;
    salesman.assignedBrands = assignedBrands;

    await salesman.save();

    return jsonResponse(
      {
        success: true,
        message: "Salesman brand assignment updated successfully.",
        salesman: {
          id: salesman._id.toString(),
          name: salesman.name,
          email: salesman.email,
          role: salesman.role,
          isActive: salesman.isActive,
          ownerId: admin._id.toString(),
          businessProfileId: businessProfile._id.toString(),
          assignedBrands,
          businessProfile: {
            legalName: businessProfile.legalName,
            tradeName: businessProfile.tradeName,
          },
        },
      },
      200
    );
  } catch (error: unknown) {
    const duplicateResponse = getDuplicateKeyResponse(error);

    if (duplicateResponse) {
      return duplicateResponse;
    }

    console.error(
      "SALESMAN PATCH API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      { success: false, message: "Unable to update salesman. Please try again." },
      500
    );
  }
}

// ============================================================
// GET — AVAILABLE BRANDS AND ADMIN SALESMEN
// ============================================================

export async function GET() {
  try {
    const { admin, response } = await getAuthorizedAdmin();

    if (response || !admin) {
      return response!;
    }

    const businessProfile = await getAdminBusinessProfile(admin._id);

    if (!businessProfile) {
      return jsonResponse(
        {
          success: false,
          message: "Active Business Profile not found.",
        },
        404
      );
    }

    
const [availableRaw, salesmen, archivedSalesmen] = await Promise.all([
  BillingProduct.distinct("brand", {
    ownerId: admin._id,
    businessProfileId: businessProfile._id,
    isActive: true,
    brand: { $exists: true, $nin: ["", null] },
  }),

  // ACTIVE SALESMEN (includes legacy records without isArchived)
  User.find({
    role: "salesman",
    ownerId: admin._id,
    businessProfileId: businessProfile._id,
    isArchived: { $ne: true },
  })
    .select(
      "_id name email role isActive isArchived profile  assignedBrands createdAt"
    )
    .sort({ createdAt: -1 })
    .lean(),

  // ARCHIVED SALESMEN
  User.find({
    role: "salesman",
    ownerId: admin._id,
    businessProfileId: businessProfile._id,
    isArchived: true,
  })
    .select(
      "_id name email role isActive isArchived profile archivedAt archivedBy assignedBrands createdAt"
    )
    .sort({ archivedAt: -1 })
    .lean(),
]);


    const brands = Array.from(
      new Set(
        availableRaw
          .filter(
            (brand): brand is string =>
              typeof brand === "string" && !!brand.trim()
          )
          .map((brand) => brand.trim())
      )
    ).sort((a, b) => a.localeCompare(b));

    return jsonResponse(
      {
        success: true,
        message: "Salesmen and available brands fetched successfully.",
        businessProfile: {
          id: businessProfile._id.toString(),
          legalName: businessProfile.legalName,
          tradeName: businessProfile.tradeName,
        },
        availableBrands: brands,
       
salesmen: salesmen.map((salesman) => ({
  id: salesman._id.toString(),
  name: salesman.name,
  email: salesman.email,
  profile: salesman.profile || {},
  isActive: salesman.isActive,
  isArchived: salesman.isArchived ?? false,
  assignedBrands: salesman.assignedBrands || [],
  createdAt: salesman.createdAt,
})),

archivedSalesmen: archivedSalesmen.map((salesman) => ({
  id: salesman._id.toString(),
  name: salesman.name,
  email: salesman.email,
  isActive: salesman.isActive,
  isArchived: salesman.isArchived,
  archivedAt: salesman.archivedAt,
  assignedBrands: salesman.assignedBrands || [],
  createdAt: salesman.createdAt,
})),

      },
      200
    );
  } catch (error) {
    console.error(
      "SALESMAN GET API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to fetch salesman data.",
      },
      500
    );
  }
}
