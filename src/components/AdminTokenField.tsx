import { KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { getAdminToken, setAdminToken } from '../runtime/adminToken';

/** One-time entry of the admin token, kept in sessionStorage. Needed only for real-credential actions. */
export function AdminTokenField() {
  const [value, setValue] = useState(getAdminToken());
  const hasToken = Boolean(value.trim());

  return (
    <label className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#282B23] bg-[#131411] px-3.5 py-2.5 text-xs text-[#C9C9C0]">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#303B1D] bg-[#192012] text-[#B3DF5B]">
          <KeyRound className="h-3.5 w-3.5" />
        </span>
        <div>
          <div className="flex items-center gap-2 font-semibold text-[#F1F1EC]">
            <span>Admin token</span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${
                hasToken
                  ? 'border border-[#384D1B] bg-[#1C2611] text-[#B3DF5B]'
                  : 'border border-[#31312B] bg-[#1A1A17] text-[#8E8E86]'
              }`}
            >
              {hasToken ? 'Armed in Session' : 'Session Gate'}
            </span>
          </div>
          <p className="text-[11px] text-[#8A8A82]">
            Required only for live E2B sandbox execution, Neon branching &amp; external dispatch
          </p>
        </div>
      </div>

      <div className="relative flex items-center">
        <input
          type="password"
          value={value}
          autoComplete="off"
          placeholder="needed for E2B, Neon and dispatch"
          aria-label="Admin token"
          onChange={(e) => {
            setValue(e.target.value);
            setAdminToken(e.target.value.trim());
          }}
          className="w-64 rounded-lg border border-[#2D3127] bg-[#0E0E0D] px-3 py-1.5 pr-8 font-mono text-xs text-[#E5E5DE] placeholder-[#65655E] focus:border-[#B3DF5B] focus:outline-none"
        />
        {hasToken && (
          <ShieldCheck
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#B3DF5B]"
          />
        )}
      </div>
    </label>
  );
}
