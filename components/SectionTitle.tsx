
export function SectionTitle({
  as: Heading = "h2",
  eyebrow,
  title,
  copy,
}: {
  as?: "h1" | "h2";
  eyebrow?: string;
  title: string;
  copy?: string;
}) {
  return (
    <div className="mx-auto mb-10 max-w-3xl text-center">
      {eyebrow ? <p className="text-sm font-semibold text-hooma-accent">{eyebrow}</p> : null}
      <Heading className="mt-3 text-2xl font-semibold leading-snug text-hooma-text md:text-4xl">{title}</Heading>
      {copy ? <p className="mt-4 text-base leading-7 text-hooma-muted md:text-lg">{copy}</p> : null}
    </div>
  );
}
