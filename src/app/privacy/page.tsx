import { LegalDoc } from "@/components/LegalDoc";
import { PRIVACY } from "@/content/legal";

export const metadata = { title: "Privacy policy · Webster" };

export default function Page() {
  return <LegalDoc title="Privacy policy" text={PRIVACY} />;
}
