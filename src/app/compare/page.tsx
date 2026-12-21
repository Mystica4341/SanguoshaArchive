import { CompareClient } from "@/components/CompareClient";
import { getCards, getSkillTaxonomy } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "So sánh Biến thể Tướng — Tam Quốc Sát Archive",
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ left?: string; right?: string }>;
}) {
  const sp = await searchParams;
  const [cards, skillTaxonomy] = await Promise.all([
    getCards(),
    getSkillTaxonomy(),
  ]);

  return (
    <CompareClient
      cards={cards}
      skillTaxonomy={skillTaxonomy}
      initialLeftSlug={sp.left}
      initialRightSlug={sp.right}
    />
  );
}
