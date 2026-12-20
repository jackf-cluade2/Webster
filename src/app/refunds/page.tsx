import { LegalDoc } from "@/components/LegalDoc";
import { REFUNDS } from "@/content/legal";

export const metadata = { title: "Refund policy · Webster" };

export default function Page() {
  return <LegalDoc title="Refund policy" text={REFUNDS} />;
}
