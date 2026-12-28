import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/Button";
import { LocalizedText } from "@/components/LocalizedText";

export const metadata = { title: "ჩვენ შესახებ" };

export default function AboutPage() {
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-16">
      <div className="relative aspect-[16/10] overflow-hidden rounded-xl lg:aspect-square">
        <Image src="/homepage/hobbies-diy-category-hero.webp" alt="" fill priority
          className="object-cover object-right" sizes="(min-width: 1024px) 50vw, 100vw" />
      </div>
      <div>
        <p className="text-sm font-semibold text-hooma-accent">
          <LocalizedText ka="Hooma-ს შესახებ" en="About Hooma" />
        </p>
        <h1 className="mt-3 text-3xl font-semibold leading-snug sm:text-4xl">
          <LocalizedText ka="შენ ირჩევ. ჩვენ ვამზადებთ." en="You choose. We make it." />
        </h1>
        <div className="mt-5 space-y-4 leading-7 text-hooma-muted">
          <p><LocalizedText
            ka="სად დავდო პულტი, რომ აღარ დავკარგო? როგორ დავატიო ყველა სანელებელი ერთ თაროზე? Hooma-ში სწორედ ასეთი ყოველდღიური კითხვებით ვიწყებთ."
            en="Where can I keep the remote so it stops disappearing? How can I fit all my spices on one shelf? At Hooma, we start with everyday questions like these." /></p>
          <p><LocalizedText
            ka="ჩვენი სახელოსნო თბილისშია. არჩეულ ნივთს შეკვეთის შემდეგ ვამზადებთ, ვამოწმებთ და კურიერს გადავცემთ. თუ სხვა ზომა ან ფორმა გჭირდება, მოგვწერე და გამოგვიგზავნე ფოტო ან ესკიზი."
            en="We make each piece to order in Tbilisi and check it before handing it to a courier. If you need a different size or shape, send us a photo or a sketch." /></p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button href="/shop"><LocalizedText ka="კატალოგის ნახვა" en="Browse the catalog" /><ArrowRight className="ml-2" size={16} /></Button>
          <Button variant="secondary" href="/account/custom-orders"><LocalizedText ka="ინდივიდუალური შეკვეთა" en="Custom order" /></Button>
        </div>
      </div>
    </section>
  );
}
