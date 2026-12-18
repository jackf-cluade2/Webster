import { DashboardShell, card, input, primaryBtn } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { updatePassword } from "@/app/login/actions";

export const metadata = { title: "New password · Webster" };

// Reads the signed-in session on every request.
export const instant = false;

export default async function PasswordPage({ searchParams }: PageProps<"/dashboard/password">) {
  const { error } = await searchParams;
  return (
    <DashboardShell>
      <div className={`${card} mx-auto max-w-md`}>
        <h1 className="text-2xl font-bold text-white">Choose a new password</h1>
        {typeof error === "string" && <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        <form action={updatePassword} className="mt-6 space-y-4">
          <label className="block text-sm text-slate-300">
            New password
            <input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} />
          </label>
          <SubmitButton pendingText="Saving…" className={primaryBtn}>Save password</SubmitButton>
        </form>
      </div>
    </DashboardShell>
  );
}
