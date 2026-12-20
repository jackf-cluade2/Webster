import { LegalDoc } from "@/components/LegalDoc";
import { TERMS } from "@/content/legal";

export const metadata = { title: "Terms of service · Webster" };

export default function Page() {
  return <LegalDoc title="Terms of service" text={TERMS} />;
}
