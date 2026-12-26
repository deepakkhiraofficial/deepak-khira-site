
import BillingProduct from "@/models/BillingProduct";

export function normalizeBrandKey(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-IN");
}

/**
 * Returns the existing display name when the same brand
 * already exists in the same Business Profile.
 *
 * Never searches outside the supplied owner/profile scope.
 */
export async function resolveCanonicalBrand({
  brand,
  ownerId,
  businessProfileId,
  session,
}: {
  brand: string;
  ownerId: string;
  businessProfileId: string;
  session?: any;
}): Promise<string> {
  const requested = brand
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ");

  if (!requested) return "";

  const query = BillingProduct.find({
    ownerId,
    businessProfileId,
    brand: { $nin: ["", null] },
  })
    .select("brand")
    .lean();

  if (session) query.session(session);

  const products = await query;

  const match = products.find(
    (product) =>
      typeof product.brand === "string" &&
      normalizeBrandKey(product.brand) === normalizeBrandKey(requested)
  );

  return match?.brand?.trim() || requested;
}

