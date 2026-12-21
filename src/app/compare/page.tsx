import { CompareClient } from "@/components/CompareClient";
import { getCards, getSkillTaxonomy } from "@/lib/data-service";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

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
  const [cards, skillTaxonomy, { profile }] = await Promise.all([
    getCards(),
    getSkillTaxonomy(),
    getCurrentUserWithProfile(),
  ]);

  return (
    <CompareClient
      cards={cards}
      skillTaxonomy={skillTaxonomy}
      initialLeftSlug={sp.left}
      initialRightSlug={sp.right}
      isAdmin={profile?.role === "admin"}
    />
  );
}
