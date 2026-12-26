
import { NextResponse } from "next/server";
import mongoose from "mongoose";

import Product, { type IProduct } from "@/models/Product";
import { requireAdmin } from "@/lib/auth";

// ============================================================
// TYPES
// ============================================================

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

type ProductUpdate = Partial<
  Pick<
    IProduct,
    | "name"
    | "description"
    | "category"
    | "price"
    | "stock"
    | "images"
    | "featured"
    | "status"
  >
>;

type ApiError = {
  message?: string;
  code?: number;
};

// ============================================================
// HELPERS
// ============================================================

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    { status }
  );
}

function validateId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

async function authenticateAdmin() {
  return requireAdmin();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getErrorResponse(error: unknown) {
  const apiError = error as ApiError;

  if (apiError.code === 11000) {
    return errorResponse(
      "A product with the same unique value already exists.",
      409
    );
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return errorResponse(error.message, 400);
  }

  console.error("ADMIN PRODUCT API ERROR:", error);

  return errorResponse(
    "An unexpected error occurred. Please try again.",
    500
  );
}

// ============================================================
// GET PRODUCT BY ID
// ============================================================

export async function GET(
  _req: Request,
  { params }: RouteContext
) {
  try {
    // ADMIN AUTHENTICATION
    const admin = await authenticateAdmin();

    if (!admin) {
      return errorResponse("Unauthorized.", 401);
    }

    // PARAMS
    const { id } = await params;

    if (!id) {
      return errorResponse("Product ID is required.", 400);
    }

    if (!validateId(id)) {
      return errorResponse("Invalid product ID.", 400);
    }

    // FAST DATABASE QUERY
    const product = await Product.findById(id)
      .select("-__v")
      .lean();

    if (!product) {
      return errorResponse("Product not found.", 404);
    }

    return NextResponse.json(
      {
        success: true,
        product,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return getErrorResponse(error);
  }
}

// ============================================================
// UPDATE PRODUCT BY ID
// ============================================================

export async function PUT(
  req: Request,
  { params }: RouteContext
) {
  try {
    // ADMIN AUTHENTICATION
    const admin = await authenticateAdmin();

    if (!admin) {
      return errorResponse("Unauthorized.", 401);
    }

    // PARAMS
    const { id } = await params;

    if (!id) {
      return errorResponse("Product ID is required.", 400);
    }

    if (!validateId(id)) {
      return errorResponse("Invalid product ID.", 400);
    }

    // REQUEST BODY
    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return errorResponse("Invalid JSON request body.", 400);
    }

    if (!isRecord(body)) {
      return errorResponse("Invalid request body.", 400);
    }

    // ALLOWED UPDATE FIELDS ONLY
    const updateData: ProductUpdate = {};

    // NAME
    if (body.name !== undefined) {
      if (typeof body.name !== "string") {
        return errorResponse("Product name must be text.", 400);
      }

      const name = body.name.trim();

      if (name.length < 2 || name.length > 200) {
        return errorResponse(
          "Product name must be between 2 and 200 characters.",
          400
        );
      }

      updateData.name = name;
    }

    // DESCRIPTION
    if (body.description !== undefined) {
      if (typeof body.description !== "string") {
        return errorResponse("Description must be text.", 400);
      }

      const description = body.description.trim();

      if (description.length < 10) {
        return errorResponse(
          "Description must contain at least 10 characters.",
          400
        );
      }

      updateData.description = description;
    }

    // CATEGORY
    if (body.category !== undefined) {
      if (typeof body.category !== "string") {
        return errorResponse("Category must be text.", 400);
      }

      const category = body.category.trim();

      if (category.length < 2) {
        return errorResponse(
          "Category must contain at least 2 characters.",
          400
        );
      }

      updateData.category = category;
    }

    // PRICE
    if (body.price !== undefined) {
      if (
        body.price === null ||
        body.price === "" ||
        typeof body.price === "boolean"
      ) {
        return errorResponse("Invalid product price.", 400);
      }

      const price = Number(body.price);

      if (!Number.isFinite(price) || price < 0) {
        return errorResponse("Invalid product price.", 400);
      }

      updateData.price = price;
    }

    // STOCK
    if (body.stock !== undefined) {
      if (
        body.stock === null ||
        body.stock === "" ||
        typeof body.stock === "boolean"
      ) {
        return errorResponse("Invalid product stock.", 400);
      }

      const stock = Number(body.stock);

      if (
        !Number.isFinite(stock) ||
        stock < 0 ||
        !Number.isInteger(stock)
      ) {
        return errorResponse(
          "Stock must be a valid non-negative whole number.",
          400
        );
      }

      updateData.stock = stock;
    }

    // IMAGES
    if (body.images !== undefined) {
      if (
        !Array.isArray(body.images) ||
        !body.images.every(
          (image): image is string =>
            typeof image === "string" && image.trim().length > 0
        )
      ) {
        return errorResponse(
          "Images must be an array of valid non-empty strings.",
          400
        );
      }

      updateData.images = body.images.map((image) => image.trim());
    }

    // FEATURED
    if (body.featured !== undefined) {
      if (typeof body.featured !== "boolean") {
        return errorResponse(
          "Featured must be a boolean value.",
          400
        );
      }

      updateData.featured = body.featured;
    }

    // STATUS
    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "draft") {
        return errorResponse(
          "Product status must be active or draft.",
          400
        );
      }

      updateData.status = body.status;
    }

    // PREVENT EMPTY UPDATE
    if (Object.keys(updateData).length === 0) {
      return errorResponse(
        "No valid fields provided for update.",
        400
      );
    }

    // FETCH DOCUMENT
    const product = await Product.findById(id);

    if (!product) {
      return errorResponse("Product not found.", 404);
    }

    // APPLY ALLOWED CHANGES
    product.set(updateData);

    // SAVE RUNS MODEL MIDDLEWARE:
    // 1. pre-validate => regenerate slug when name changes
    // 2. pre-save => synchronize inStock with stock
    await product.save();

    // RESPONSE
    const updatedProduct = product.toObject();

    delete updatedProduct.__v;

    return NextResponse.json(
      {
        success: true,
        message: "Product updated successfully.",
        product: updatedProduct,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return getErrorResponse(error);
  }
}

// ============================================================
// DELETE PRODUCT BY ID
// ============================================================

export async function DELETE(
  _req: Request,
  { params }: RouteContext
) {
  try {
    // ADMIN AUTHENTICATION
    const admin = await authenticateAdmin();

    if (!admin) {
      return errorResponse("Unauthorized.", 401);
    }

    // PARAMS
    const { id } = await params;

    if (!id) {
      return errorResponse("Product ID is required.", 400);
    }

    if (!validateId(id)) {
      return errorResponse("Invalid product ID.", 400);
    }

    // DELETE
    const deletedProduct = await Product.findByIdAndDelete(id);

    if (!deletedProduct) {
      return errorResponse("Product not found.", 404);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Product deleted successfully.",
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    return getErrorResponse(error);
  }
}
