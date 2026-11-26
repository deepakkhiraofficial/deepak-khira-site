
export interface Invoice {
    _id: string;
    invoiceNumber: string;
    invoiceStatus: "DRAFT" | "ISSUED" | "CANCELLED";
    invoiceDate: string;
    dueDate?: string;
    grandTotal: number;
    paidAmount?: number;
    balanceAmount?: number;
    paymentStatus?: "UNPAID" | "PARTIAL" | "PAID";
    customer?: {
      name?: string;
      phone?: string;
      gstin?: string;
    };
    customerSnapshot?: {
      name?: string;
      phone?: string;
      gstin?: string;
    };
    items?: {
      productName: string;
      hsnCode?: string;
      quantity: number;
      rate: number;
      totalAmount?: number;
    }[];
  }
  
  export const money = (value = 0) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);
  
  export const getCustomerName = (invoice: Invoice) =>
    invoice.customer?.name ||
    invoice.customerSnapshot?.name ||
    "Walk-in Customer";
  