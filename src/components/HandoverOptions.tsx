// Two choices on every handover: keep working access, and who pays for the site afterwards.
export function HandoverOptions({ canPay }: { canPay: boolean }) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-obsidian/40 p-3 text-sm">
      <label className="flex cursor-pointer gap-3 text-slate-200">
        <input type="checkbox" name="keep_access" value="1" defaultChecked className="mt-1 shrink-0 self-start accent-emerald" />
        <span>
          Keep access so I can keep helping
          <span className="block text-xs text-slate-500">
            You can still update the site, run monthly refreshes and check in with your client. They own it and can remove you any time.
          </span>
        </span>
      </label>
      <fieldset>
        <legend className="text-slate-200">Who pays for the site after the handover?</legend>
        <label className="mt-2 flex cursor-pointer gap-3 text-slate-300">
          <input type="radio" name="billing" value="client" defaultChecked className="mt-1 shrink-0 self-start accent-emerald" />
          <span>
            My client
            <span className="block text-xs text-slate-500">The site stays online for free. They pick their own plan to make changes.</span>
          </span>
        </label>
        <label className={`mt-2 flex gap-3 ${canPay ? "cursor-pointer text-slate-300" : "text-slate-600"}`}>
          <input type="radio" name="billing" value="sender" disabled={!canPay} className="mt-1 shrink-0 self-start accent-emerald" />
          <span>
            I keep paying
            <span className="block text-xs text-slate-500">
              {canPay
                ? "The site stays on your plan, so your client pays Webster nothing. Good for agencies that bill clients themselves. You can stop any time."
                : "Needs an active plan."}
            </span>
          </span>
        </label>
      </fieldset>
    </div>
  );
}
