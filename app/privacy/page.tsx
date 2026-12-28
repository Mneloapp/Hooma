import type { Metadata } from "next";
import Link from "next/link";
import { LocalizedText } from "@/components/LocalizedText";
import { publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "კონფიდენციალურობის პოლიტიკა",
  description: "როგორ აგროვებს, იყენებს და იცავს Hooma მომხმარებლის პერსონალურ მონაცემებს.",
  path: "/privacy",
});

const sections = [
  {
    title: "რა მონაცემებს ვამუშავებთ",
    copy: "ანგარიშის შექმნის, შეკვეთის შესრულებისა და მხარდაჭერის მოთხოვნაზე პასუხისთვის შესაძლოა დავამუშავოთ სახელი, ელფოსტა, ტელეფონი, მიწოდების მისამართი, მომხმარებლის მიერ რუკაზე მონიშნული ზუსტი კოორდინატები, შეკვეთებისა და გადახდის სტატუსის ისტორია, Hooma+ წევრობის პერიოდი და პირველი 10 ერთეულის გამოყენების ბალანსი, ინდივიდუალური შეკვეთის ფაილები, საკონტაქტო ფორმაში მითითებული საკითხი, შეტყობინება და შეკვეთის კოდი, ასევე პლატფორმის უსაფრთხოებისთვის საჭირო ტექნიკური ჩანაწერები. Hooma არ ინახავს საბანკო ბარათის სრულ მონაცემებს.",
  },
  {
    title: "რისთვის ვიყენებთ მონაცემებს",
    copy: "მონაცემები გამოიყენება ანგარიშის სამართავად, შეკვეთის მისაღებად და დასამზადებლად, მიწოდებისა და ტრეკინგისთვის, მხარდაჭერის მოთხოვნის, საჩივრის ან პერსონალურ მონაცემებთან დაკავშირებული საკითხის განსახილველად, მომხმარებელთან კომუნიკაციისთვის, თაღლითობის პრევენციისთვის, სერვისის გასაუმჯობესებლად და კანონით გათვალისწინებული საბუღალტრო თუ საგადასახადო ვალდებულებების შესასრულებლად.",
  },
  {
    title: "Hooma-ს AI ასისტენტი",
    copy: "ჩატის გამოყენებისას მხოლოდ მიმდინარე კითხვა და უსაფრთხოებისთვის საჭირო შეზღუდული ტექნიკური მონაცემები შეიძლება დამუშავდეს ჩვენს AI მომსახურების მომწოდებელთან პასუხის შესაქმნელად და ბოროტად გამოყენების თავიდან ასაცილებლად. პასუხის შექმნის მოთხოვნა იგზავნება შენახვის გამორთული რეჟიმით, ხოლო Hooma ჩატის ტექსტს საკუთარ მონაცემთა ბაზაში არ ინახავს. ჩატში არ უნდა შეიყვანო პაროლი, საბანკო ბარათის მონაცემები, ტელეფონი, ელფოსტა ან სხვა მგრძნობიარე ინფორმაცია. ასისტენტს პირად შეკვეთებზე წვდომა არ აქვს.",
  },
  {
    title: "Google-ით ავტორიზაცია",
    copy: "Google-ით შესვლისას Hooma ითხოვს მხოლოდ ავტორიზაციისთვის აუცილებელ საბაზისო მონაცემებს: ანგარიშის იდენტიფიკატორს, სახელს, ელფოსტასა და პროფილის სურათს, თუ ის ხელმისაწვდომია. Hooma არ ითხოვს Gmail-ის, Google Drive-ის ან სხვა Google სერვისების შიგთავსზე წვდომას.",
  },
  {
    title: "ვისთან შეიძლება გაზიარდეს მონაცემები",
    copy: "სერვისის მუშაობისთვის მონაცემები შეიძლება დამუშავდეს ჩვენს ტექნიკურ მომწოდებლებთან, მათ შორის ჰოსტინგის, მონაცემთა ბაზის, ავტორიზაციის, ტრანზაქციული ელფოსტისა და სამუშაო ელფოსტის პროვაიდერებთან. საკონტაქტო ფორმის შეტყობინება დაცულად ინახება Hooma-ს მონაცემთა ბაზაში და ელფოსტით მიეწოდება მხარდაჭერის გუნდს. ონლაინ გადახდას ამუშავებს საქართველოს ბანკი (BOG) საკუთარ დაცულ გვერდზე; შეკვეთის შესრულებისთვის საჭირო ნაწილი შეიძლება გადაეცეს BOG-ს ან საკურიერო პარტნიორს, ხოლო კანონით მოთხოვნილი ინფორმაცია — ბუღალტერს ან უფლებამოსილ ორგანოს. პერსონალურ მონაცემებს არ ვყიდით.",
  },
  {
    title: "შენახვა და უსაფრთხოება",
    copy: "მონაცემებს, მათ შორის მხარდაჭერის მიმოწერასა და საკონტაქტო მოთხოვნებს, ვინახავთ მხოლოდ იმ ვადით, რაც საჭიროა საკითხის მოსაგვარებლად, ანგარიშისა და შეკვეთის სამართავად ან სამართლებრივი ვალდებულებების შესასრულებლად. ვიყენებთ წვდომის შეზღუდვას, დაშიფრულ კავშირს და როლებზე დაფუძნებულ უფლებებს. ინტერნეტში მონაცემთა გადაცემის არც ერთი მეთოდი არ არის აბსოლუტურად ურისკო, ამიტომ უსაფრთხოების ზომებს მუდმივად ვაახლებთ.",
  },
  {
    title: "შენი უფლებები",
    copy: "შეგიძლია მოითხოვო შენ შესახებ დაცული მონაცემების გაცნობა, შესწორება ან კანონით დაშვებულ ფარგლებში წაშლა. ასევე შეგიძლია გააუქმო ანგარიში ან Google-თან დაკავშირებული ავტორიზაცია. მოთხოვნისთვის გამოიყენე Hooma-ს საკონტაქტო გვერდი.",
  },
  {
    title: "Cookies და სესია",
    copy: "Hooma იყენებს ავტორიზაციის სესიის cookies-სა და ბრაუზერის ლოკალურ საცავს ანგარიშში შესვლის, კალათის, ენისა და მიწოდების ქალაქის დასამახსოვრებლად. აუცილებელი cookies-ის გარეშე ანგარიშის ზოგი ფუნქცია ვერ იმუშავებს.",
  },
  {
    title: "პოლიტიკის ცვლილება",
    copy: "პლატფორმის ან სამართლებრივი მოთხოვნების ცვლილებისას ეს პოლიტიკა შეიძლება განახლდეს. მოქმედი ვერსია ყოველთვის ამ გვერდზე გამოქვეყნდება განახლების თარიღთან ერთად.",
  },
];

const sectionsEn = [
  { title: "Data we process", copy: "To create an account, fulfill an order, and respond to support requests, we may process your name, email, phone number, delivery address, exact coordinates you select on the map, order and payment-status history, Hooma+ membership periods and first-10-unit usage balance, custom-order files, the topic, message, and order reference entered in the contact form, and technical records needed for platform security. Hooma does not store full payment-card details." },
  { title: "How we use data", copy: "We use data to manage accounts, receive and produce orders, provide delivery and tracking, review support requests, complaints, and personal-data inquiries, communicate with customers, prevent fraud, improve the service, and meet legal accounting and tax obligations." },
  { title: "Hooma AI assistant", copy: "When you use chat, only the current question and limited technical data needed for safety may be processed by our AI service provider to generate an answer and prevent abuse. The answer-generation request is sent with storage disabled, and Hooma does not retain chat text in its own database. Do not enter passwords, bank-card details, phone numbers, email addresses, or other sensitive information in chat. The assistant cannot access personal orders." },
  { title: "Google sign-in", copy: "When you sign in with Google, Hooma requests only the basic information needed for authentication: account identifier, name, email, and profile image when available. Hooma does not request access to Gmail, Google Drive, or content from other Google services." },
  { title: "Who may process data", copy: "Our technical providers may process data to operate hosting, databases, authentication, transactional email, and the support mailbox. Contact-form messages are stored securely in Hooma’s database and delivered by email to the support team. Bank of Georgia (BOG) processes online payment on its secure hosted page; information required to fulfill an order may be shared with BOG or a courier partner, and legally required information with an accountant or competent authority. We do not sell personal data." },
  { title: "Retention and security", copy: "We retain data, including support correspondence and contact requests, only for as long as needed to resolve the issue, manage an account or order, or meet legal obligations. We use access controls, encrypted connections, and role-based permissions. No internet transmission method is entirely risk-free, so we continuously update our security measures." },
  { title: "Your rights", copy: "You can request access to, correction of, or—where permitted by law—deletion of your stored data. You can also close your account or revoke Google-linked authorization. Use the Hooma contact page to submit a request." },
  { title: "Cookies and sessions", copy: "Hooma uses authentication-session cookies and browser local storage to remember sign-in, cart contents, language, and delivery city. Some account features cannot work without essential cookies." },
  { title: "Policy changes", copy: "We may update this policy when the platform or legal requirements change. The current version and its update date will always be published on this page." },
];

export default function PrivacyPage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-hooma-accent"><LocalizedText ka="Hooma-ს კონფიდენციალურობა" en="Hooma privacy" /></p>
      <h1 className="mt-4 text-2xl font-medium [overflow-wrap:anywhere] sm:text-4xl"><LocalizedText ka="კონფიდენციალურობის პოლიტიკა" en="Privacy policy" /></h1>
      <p className="mt-4 text-sm text-hooma-muted"><LocalizedText ka="ბოლო განახლება: 5 აგვისტო, 2026" en="Last updated: August 5, 2026" /></p>
      <p className="mt-8 text-lg leading-8 text-hooma-muted">
        <LocalizedText ka="ეს პოლიტიკა განმარტავს, როგორ ამუშავებს Hooma მომხმარებლის პერსონალურ მონაცემებს ონლაინ მაღაზიისა და მასთან დაკავშირებული სერვისების მუშაობისას." en="This policy explains how Hooma processes personal data while operating its online store and related services." />
      </p>

      <div className="mt-12 space-y-10">
        {sections.map((section, index) => (
          <article key={section.title}>
            <h2 className="text-2xl font-semibold tracking-tight"><LocalizedText ka={section.title} en={sectionsEn[index].title} /></h2>
            <p className="mt-3 leading-7 text-hooma-muted"><LocalizedText ka={section.copy} en={sectionsEn[index].copy} /></p>
          </article>
        ))}
      </div>

      <div className="mt-12 rounded-[2rem] bg-white/70 p-6 shadow-soft">
        <h2 className="text-xl font-semibold"><LocalizedText ka="კონტაქტი" en="Contact" /></h2>
        <p className="mt-3 leading-7 text-hooma-muted">
          <LocalizedText ka="პერსონალურ მონაცემებთან დაკავშირებული შეკითხვის ან მოთხოვნისთვის დაგვიკავშირდი Hooma-ს საკონტაქტო გვერდიდან." en="For questions or requests about personal data, contact us through Hooma’s contact page." />
        </p>
        <Link href="/contact" className="mt-5 inline-flex rounded-full bg-hooma-text px-5 py-3 text-sm font-semibold text-white">
          <LocalizedText ka="დაგვიკავშირდი" en="Contact us" />
        </Link>
      </div>
    </section>
  );
}
