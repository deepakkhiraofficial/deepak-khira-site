
import mongoose from "mongoose";
import BillingProduct from "@/models/BillingProduct";

export class ProductIdentityCoordinationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProductIdentityCoordinationError";
  }
}

type CoordinateProductIdentityOptions = {
  productIds: Array<string | mongoose.Types.ObjectId>;
  ownerId: string | mongoose.Types.ObjectId;
  businessProfileId: string | mongoose.Types.ObjectId;
  session: mongoose.ClientSession;
};

/**
 * Coordinates concurrent operations through writes to the
 * same BillingProduct documents inside the caller's transaction.
 *
 * IMPORTANT:
 * The caller must execute this utility inside an active
 * MongoDB transaction.
 */
export async function coordinateProductIdentity(
  options: CoordinateProductIdentityOptions
): Promise<void> {
  const {
    productIds,
    ownerId,
    businessProfileId,
    session,
  } = options;

  if (!session.inTransaction()) {
    throw new ProductIdentityCoordinationError(
      "Product identity coordination requires an active transaction."
    );
  }

  if (
    !mongoose.Types.ObjectId.isValid(ownerId) ||
    !mongoose.Types.ObjectId.isValid(businessProfileId)
  ) {
    throw new ProductIdentityCoordinationError(
      "Invalid product ownership context."
    );
  }

  if (!Array.isArray(productIds)) {
    throw new ProductIdentityCoordinationError(
      "Invalid product ID collection."
    );
  }

  const normalizedIds = productIds.map((id) => {
    const value = String(id);

    if (!mongoose.Types.ObjectId.isValid(value)) {
      throw new ProductIdentityCoordinationError(
        `Invalid product ID: ${value}`
      );
    }

    return value.toLowerCase();
  });

  const uniqueIds = [...new Set(normalizedIds)].sort();

  if (uniqueIds.length === 0) {
    return;
  }

  // Deterministic ordering reduces cross-transaction
  // write-conflict risk when multiple products are involved.
  for (const productId of uniqueIds) {
    const result = await BillingProduct.updateOne(
      {
        _id: new mongoose.Types.ObjectId(productId),
        ownerId,
        businessProfileId,
      },
      {
        $inc: {
          identityRevision: 1,
        },
      },
      {
        session,
        runValidators: true,
      }
    );

    if (result.matchedCount !== 1) {
      throw new ProductIdentityCoordinationError(
        `Product not found or ownership mismatch: ${productId}`
      );
    }
  }
}
