"use client";
import { useState } from "react";

/** Which business the agent works for: one of the customer's sites, a client's, or another one they describe. */
export function BusinessPicker({ own, clients, initial, inputClass }: { own: { id: string; name: string }[]; clients: { id: string; name: string }[]; initial: string; inputClass: string }) {
  const [id, setId] = useState(initial);
  const any = own.length + clients.length > 0;
  return (
    <>
      {any && (
        <label className="text-sm text-slate-300">
          Which business?
          <select name="site_id" value={id} onChange={(e) => setId(e.target.value)} className={inputClass}>
            {own.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            {clients.length > 0 && (
              <optgroup label="Client sites you help with">
                {clients.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            )}
            <option value="">Another business</option>
          </select>
        </label>
      )}
      {(!any || id === "") && (
        <label className="text-sm text-slate-300 sm:col-span-2">
          Describe the business
          <input name="business" className={inputClass} placeholder="Rosa's Bakery, family bakery in Austin, custom cakes" />
        </label>
      )}
    </>
  );
}
