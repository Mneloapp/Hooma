import { Button } from "@/components/Button";
import { LocalizedText } from "@/components/LocalizedText";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="font-medium text-hooma-accent">404</p>
      <h1 className="mt-3 text-2xl font-semibold"><LocalizedText ka="გვერდი ვერ მოიძებნა" en="Page not found" /></h1>
      <p className="mt-3 text-hooma-muted">
        <LocalizedText ka="ბმული შესაძლოა შეიცვალა ან ნივთი კატალოგში აღარ არის." en="The link may have changed or this item may no longer be in the catalog." />
      </p>
      <Button className="mt-6" href="/shop"><LocalizedText ka="კატალოგის ნახვა" en="Browse the catalog" /></Button>
    </section>
  );
}
