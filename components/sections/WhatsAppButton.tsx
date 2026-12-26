"use client";

import { usePathname } from "next/navigation";
import { FaWhatsapp } from "react-icons/fa";

export default function WhatsAppButton() {
  const pathname = usePathname();

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return null;
  }

  const phone = "919109001109";
  const message = encodeURIComponent(
    "Hello Deepak Khira Enterprises, I have an enquiry."
  );

  return (
    <a
      href={`https://wa.me/${phone}?text=${message}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      title="Chat with us on WhatsApp"
      className="
        fixed bottom-4 right-4 z-40
        flex h-12 w-12 items-center justify-center
        rounded-full bg-[#25D366] text-white
        shadow-lg transition-all duration-300
        hover:scale-110 hover:bg-[#20BA5A]
        focus:outline-none focus:ring-4 focus:ring-green-300
        sm:bottom-5 sm:right-5 sm:h-14 sm:w-14
        md:bottom-6 md:right-6
      "
    >
      <FaWhatsapp className="h-7 w-7 sm:h-8 sm:w-8" />
    </a>
  );
}
