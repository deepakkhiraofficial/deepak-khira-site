import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingProduct from "@/models/BillingProduct";  
import BillingStockLedger from "@/models/BillingStockLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MOVEMENT_TYPES = [
  "OPENING",
  "PURCHASE",
  "SALE",
  "PURCHASE_RETURN",
  "SALE_RETURN",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
] as const;

type MovementType = (typeof MOVEMENT_TYPES)[number];   

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json(
    { success, message, data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",        
      },
    }
  );
}

function isValidObjectId(value: string | null): value is string {
  return Boolean(value && mongoose.Types.ObjectId.isValid(value));
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); 
}

// Interpret YYYY-MM-DD as an Indian calendar date.    
function parseISTDate(
  value: string,
  endOfDay = false
): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`
  );

  if (
    Number.isNaN(date.getTime()) ||
    date.toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    }) !== value
  ) {
    return null;
  }

  return date;
}

export async function GET(request: NextRequest) {      
  try {
    // 1. Authentication and permission check
    const admin = await requireAdminPermission(
      "admin.distributor.stock-ledger.view"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;       

    // 2. Business profile validation
    const businessProfileId = params.get("businessProfileId");

    if (!isValidObjectId(businessProfileId)) {
      return respond(
        false,
        "A valid business profile is required.",       
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);
    const profileObjectId = new mongoose.Types.ObjectId(
      businessProfileId
    );

    const businessProfile = await BusinessProfile.findOne({
      _id: profileObjectId,
      ownerId: ownerObjectId,
      isActive: true,
    })
      .select("_id legalName tradeName registrationType")
      .lean();

    if (!businessProfile) {
      return respond(
        false,
        "Business profile not found or inactive.",     
        null,
        404
      );
    }

    // 3. Pagination
    const pageValue = Number(params.get("page") || 1); 
    const limitValue = Number(params.get("limit") || 20);

    if (
      !Number.isInteger(pageValue) ||
      pageValue < 1 ||
      !Number.isInteger(limitValue) ||
      limitValue < 1
    ) {
      return respond(
        false,
        "Invalid pagination values.",
        null,
        400
      );
    }

    const page = pageValue;
    const limit = Math.min(limitValue, 100);
    const skip = (page - 1) * limit;

    // 4. Base ownership filter
    const filter: Record<string, any> = {
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
    };

    // 5. Product filter
    const productId = params.get("productId");

    if (productId) {
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return respond(false, "Invalid product ID.", null, 400);
      }

      const productExists = await BillingProduct.exists({
        _id: productId,
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,
        productType: "GOODS",
      });

      if (!productExists) {
        return respond(
          false,
          "Product not found in this business profile.",
          null,
          404
        );
      }

      filter.productId = new mongoose.Types.ObjectId(productId);
    }

    // 6. Movement type filter
    const movementType = params.get("movementType");   

    if (movementType) {
      if (
        !MOVEMENT_TYPES.includes(movementType as MovementType)
      ) {
        return respond(
          false,
          "Invalid stock movement type.",
          null,
          400
        );
      }

      filter.movementType = movementType;
    }

    // 7. Date filters (IST calendar dates)
    const from = params.get("from");
    const to = params.get("to");

    if (from || to) {
      const dateFilter: Record<string, Date> = {};     

      if (from) {
        const startDate = parseISTDate(from);

        if (!startDate) {
          return respond(
            false,
            "Invalid from date. Use YYYY-MM-DD.",      
            null,
            400
          );
        }

        dateFilter.$gte = startDate;
      }

      if (to) {
        const endDate = parseISTDate(to, true);        

        if (!endDate) {
          return respond(
            false,
            "Invalid to date. Use YYYY-MM-DD.",        
            null,
            400
          );
        }

        dateFilter.$lte = endDate;
      }

      if (
        dateFilter.$gte &&
        dateFilter.$lte &&
        dateFilter.$gte > dateFilter.$lte
      ) {
        return respond(
          false,
          "From date cannot be after to date.",        
          null,
          400
        );
      }

      filter.movementDate = dateFilter;
    }

    // 8. Search by product, reference number or notes 
    const search = (params.get("search") || "").trim();

    if (search.length > 100) {
      return respond(
        false,
        "Search text cannot exceed 100 characters.",   
        null,
        400
      );
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      const matchingProducts = await BillingProduct.find({
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,
        productType: "GOODS",
        $or: [
          { name: regex },
          { sku: regex },
          { brand: regex },
        ],
      })
        .select("_id")
        .limit(200)
        .lean();

      const matchingProductIds = matchingProducts.map( 
        (product) => product._id
      );

      filter.$or = [
        { referenceNumber: regex },
        { notes: regex },
        ...(matchingProductIds.length
          ? [{ productId: { $in: matchingProductIds } }]
          : []),
      ];
    }

    // 9. Fetch records and count
    const [movements, totalRecords] = await Promise.all([
      BillingStockLedger.find(filter)
        .select(
          "productId movementType referenceModel referenceId referenceNumber quantityIn quantityOut balanceAfter unit movementDate notes createdAt"
        )
        .populate({
          path: "productId",
          select: "name sku brand unit",
        })
        .sort({
          movementDate: -1,
          _id: -1,
        })
        .skip(skip)
        .limit(limit)
        .lean(),

      BillingStockLedger.countDocuments(filter),       
    ]);

    // 10. Sanitize response
    const records = movements.map((movement: any) => { 
      const product = movement.productId;

      return {
        _id: movement._id.toString(),

        product: product
          ? {
              _id: product._id.toString(),
              name: product.name || "Unknown product", 
              sku: product.sku || "",
              brand: product.brand || "",
              unit: product.unit || movement.unit || "PCS",
            }
          : null,

          movementType: movement.movementType,
          referenceModel: movement.referenceModel,     

          referenceId: movement.referenceId
            ? movement.referenceId.toString()
            : null,

          referenceNumber: movement.referenceNumber || "",
        quantityIn: Number(movement.quantityIn || 0),  
        quantityOut: Number(movement.quantityOut || 0),
        balanceAfter: Number(movement.balanceAfter || 0),

        unit: movement.unit || "PCS",
        movementDate: movement.movementDate,
        notes: movement.notes || "",
        createdAt: movement.createdAt,
      };
    });

    // 11. Response
    const totalPages = Math.ceil(totalRecords / limit);

    return respond(
      true,
      "Stock ledger fetched successfully.",
      {
        businessProfile: {
          id: businessProfile._id.toString(),
          legalName: businessProfile.legalName,        
          tradeName: businessProfile.tradeName,        
          registrationType: businessProfile.registrationType,
        },

        filters: {
          productId: productId || null,
          movementType: movementType || null,
          from: from || null,
          to: to || null,
          search: search || null,
        },

        pagination: {
          page,
          limit,
          totalRecords,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },

        summary: {
          recordsOnPage: records.length,
        },

        records,
      }
    );
  } catch (error) {
    console.error("[DISTRIBUTOR STOCK LEDGER API ERROR]", error);

    return respond(
      false,
      "Unable to fetch stock ledger.",
      null,
      500
    );
  }
}
