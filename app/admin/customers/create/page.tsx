"use client";

import CustomerForm from "@/components/customers/CustomerForm";

export default function CreateCustomerPage() {
  const businessProfileId = "6b0857c66c445d979531951d"; // Replace with actual business profile ID

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <CustomerForm
        businessProfileId={businessProfileId}
        onSuccess={(customer) => {
          console.log("Created customer:", customer);
          // Navigate to customer listing if desired.
        }}
        onCancel={() => {
          window.history.back();
        }}
      />
    </div>
  );
}
