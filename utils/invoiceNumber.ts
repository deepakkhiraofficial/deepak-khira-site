
import mongoose, {
    ClientSession,
    Types,
  } from "mongoose";
  
  import InvoiceSequence from "@/models/InvoiceSequence";
  
  // ============================================
  // TYPES
  // ============================================
  
  export interface InvoiceNumberOptions {
    ownerId: string | Types.ObjectId;
  
    businessProfileId: string | Types.ObjectId;
  
    invoiceDate?: Date;
  
    series?: string;
  
    padding?: number;
  }
  
  export interface GeneratedInvoiceNumber {
    invoiceNumber: string;
    financialYear: string;
    series: string;
    sequenceNumber: number;
  }
  
  // ============================================
  // CONFIGURATION
  // ============================================
  
  const DEFAULT_SERIES = "INV";
  const DEFAULT_PADDING = 4;
  const INDIA_TIMEZONE = "Asia/Kolkata";
  
  const ALLOWED_SERIES = [
    "INV",
    "RET",
    "WHO",
    "CN",
    "DN",
  ] as const;
  
  // ============================================
  // CUSTOM ERROR
  // ============================================
  
  export class InvoiceSequenceConflictError extends Error {
    constructor() {
      super(
        "Concurrent invoice sequence creation detected. Retry transaction."
      );
  
      this.name = "InvoiceSequenceConflictError";
    }
  }
  
  // ============================================
  // OBJECT ID VALIDATION
  // ============================================
  
  function toObjectId(
    value: string | Types.ObjectId,
    fieldName: string
  ): Types.ObjectId {
  
    if (value instanceof Types.ObjectId) {
      return value;
    }
  
    if (!Types.ObjectId.isValid(value)) {
      throw new Error(`Invalid ${fieldName}`);
    }
  
    return new Types.ObjectId(value);
  }
  
  // ============================================
  // SERIES VALIDATION
  // ============================================
  
  function validateSeries(series: string): string {
  
    const normalized = series.trim().toUpperCase();
  
    if (!/^[A-Z0-9-]{2,10}$/.test(normalized)) {
      throw new Error("Invalid invoice series format");
    }
  
    if (
      !ALLOWED_SERIES.includes(
        normalized as (typeof ALLOWED_SERIES)[number]
      )
    ) {
      throw new Error(`Unsupported invoice series: ${normalized}`);
    }
  
    return normalized;
  }
  
  // ============================================
  // FINANCIAL YEAR
  // Indian Financial Year: April - March
  // ============================================
  
  export function getFinancialYear(
    date: Date = new Date()
  ): string {
  
    if (
      !(date instanceof Date) ||
      Number.isNaN(date.getTime())
    ) {
      throw new Error("Invalid invoice date");
    }
  
    const parts = new Intl.DateTimeFormat("en-IN", {
      timeZone: INDIA_TIMEZONE,
      year: "numeric",
      month: "2-digit",
    }).formatToParts(date);
  
    const year = Number(
      parts.find((part) => part.type === "year")?.value
    );
  
    const month = Number(
      parts.find((part) => part.type === "month")?.value
    );
  
    if (!year || !month) {
      throw new Error("Unable to determine financial year");
    }
  
    const startYear = month >= 4 ? year : year - 1;
    const endYear = startYear + 1;
  
    return `${startYear}-${String(endYear).slice(-2)}`;
  }
  
  // ============================================
  // DUPLICATE KEY DETECTION
  // ============================================
  
  function isDuplicateKeyError(error: unknown): boolean {
  
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      return (error as { code?: number }).code === 11000;
    }
  
    return false;
  }
  
  // ============================================
  // GENERATE NEXT INVOICE NUMBER
  // MUST RUN INSIDE A MONGODB TRANSACTION
  // ============================================
  
  export async function generateInvoiceNumber(
    options: InvoiceNumberOptions,
    session: ClientSession
  ): Promise<GeneratedInvoiceNumber> {
  
    if (!session?.inTransaction()) {
      throw new Error(
        "Invoice numbering must run inside a MongoDB transaction"
      );
    }
  
    const ownerId = toObjectId(
      options.ownerId,
      "ownerId"
    );
  
    const businessProfileId = toObjectId(
      options.businessProfileId,
      "businessProfileId"
    );
  
    const invoiceDate = options.invoiceDate ?? new Date();
  
    const financialYear = getFinancialYear(invoiceDate);
  
    const series = validateSeries(
      options.series ?? DEFAULT_SERIES
    );
  
    const padding = options.padding ?? DEFAULT_PADDING;
  
    if (
      !Number.isInteger(padding) ||
      padding < 1 ||
      padding > 10
    ) {
      throw new Error("Invoice padding must be between 1 and 10");
    }
  
    try {
  
      // Atomic increment:
      // Concurrent requests cannot receive the same counter.
  
      const sequence = await InvoiceSequence.findOneAndUpdate(
        {
          businessProfileId,
          financialYear,
          series,
        },
        {
          $inc: {
            lastNumber: 1,
          },
  
          $setOnInsert: {
            ownerId,
            businessProfileId,
            financialYear,
            series,
          },
        },
        {
          new: true,
          upsert: true,
          session,
          setDefaultsOnInsert: true,
          runValidators: true,
        }
      );
  
      if (!sequence) {
        throw new Error("Unable to generate invoice sequence");
      }
  
      const sequenceNumber = sequence.lastNumber;
  
      if (
        !Number.isSafeInteger(sequenceNumber) ||
        sequenceNumber < 1
      ) {
        throw new Error("Invalid invoice sequence number");
      }
  
      const paddedNumber = String(sequenceNumber).padStart(
        padding,
        "0"
      );
  
      const invoiceNumber =
        `${series}/${financialYear}/${paddedNumber}`;
  
      return {
        invoiceNumber,
        financialYear,
        series,
        sequenceNumber,
      };
  
    } catch (error) {
  
      // First-time concurrent upserts can conflict
      // on the unique MongoDB index.
      //
      // The current transaction must abort.
      // The caller must retry the entire transaction.
  
      if (isDuplicateKeyError(error)) {
        throw new InvoiceSequenceConflictError();
      }
  
      throw error;
    }
  }
  
  // ============================================
  // TRANSACTION RETRY WRAPPER
  // ============================================
  
  export async function withInvoiceNumberTransaction<T>(
    callback: (session: ClientSession) => Promise<T>,
    maxAttempts = 3
  ): Promise<T> {
  
    if (
      !Number.isInteger(maxAttempts) ||
      maxAttempts < 1 ||
      maxAttempts > 5
    ) {
      throw new Error("Invalid transaction retry count");
    }
  
    for (
      let attempt = 1;
      attempt <= maxAttempts;
      attempt++
    ) {
  
      const session = await mongoose.startSession();
  
      try {
  
        let result!: T;
  
        await session.withTransaction(async () => {
          result = await callback(session);
        });
  
        return result;
  
      } catch (error) {
  
        if (
          error instanceof InvoiceSequenceConflictError &&
          attempt < maxAttempts
        ) {
          continue;
        }
  
        throw error;
  
      } finally {
        await session.endSession();
      }
    }
  
    throw new Error("Invoice transaction failed after retries");
  }
  
  // ============================================
  // EXPORT DEFAULT SERIES
  // ============================================
  
  export const INVOICE_SERIES = {
    GENERAL: "INV",
    RETAIL: "RET",
    WHOLESALE: "WHO",
    CREDIT_NOTE: "CN",
    DEBIT_NOTE: "DN",
  } as const;
  