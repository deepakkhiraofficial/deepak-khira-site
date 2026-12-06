export interface ICustomer {
    _id?: string;
  
    name: string;
    phone: string;
    email?: string;
  
    customerType: "RETAIL" | "WHOLESALE";
  
    gstin?: string;
    gstinVerified?: boolean;
    gstinVerifiedAt?: Date;
  
    address?: string;
    city?: string;
    district?: string;
    state?: string;
    stateCode?: string;
    pincode?: string;
    postOffice?: string;
  }