import { CartPanel } from "@/components/CartDrawer";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = { ...privatePageMetadata, title: "კალათა" };

export default function CartPage() {
  return <CartPanel inline />;
}
