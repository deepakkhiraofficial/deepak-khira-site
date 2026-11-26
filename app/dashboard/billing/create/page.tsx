import BillingHeader from "@/components/billing/BillingHeader";
import InvoiceForm from "@/components/billing/InvoiceForm";

export default function CreateInvoicePage() {
  return (
    <div>
      <BillingHeader
        title="Create GST Invoice"
        subtitle="Add customer and product details to create an invoice."
        action={false}
      />

      <InvoiceForm />
    </div>
  );
}
