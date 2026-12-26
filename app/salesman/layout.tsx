import SalesmanAppShell from "@/components/salesman/SalesmanAppShell";

export default function SalesmanLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <SalesmanAppShell>{children}</SalesmanAppShell>;
}
