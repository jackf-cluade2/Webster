import "server-only";

// The company details in the Terms, Privacy and Refund policies. They come from settings, so nobody has to edit the
// policies to fill them in. Until all are set, the pages show the missing ones in [brackets] and say they aren't final.
const DETAILS = [
  { token: "[Webster legal entity name]", env: "LEGAL_NAME" },
  { token: "[registered address]", env: "LEGAL_ADDRESS" },
  { token: "[state or country]", env: "LEGAL_STATE" },
  { token: "[date]", env: "POLICY_DATE" },
  { token: "[support email]", env: "NEXT_PUBLIC_SUPPORT_EMAIL" },
];

export const missingLegalDetails = () => DETAILS.filter((d) => !process.env[d.env]?.trim()).map((d) => d.env);

export function fillLegalDetails(text: string) {
  return DETAILS.reduce((t, d) => {
    const value = process.env[d.env]?.trim();
    return value ? t.replaceAll(d.token, value) : t;
  }, text);
}
