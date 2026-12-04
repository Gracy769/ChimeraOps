import { useState } from 'react';
import { getAdminToken, setAdminToken } from '../runtime/adminToken';

/** One-time entry of the admin token, kept in sessionStorage. Needed only for real-credential actions. */
export function AdminTokenField() {
  const [value, setValue] = useState(getAdminToken());
  return (
    <label className="flex flex-wrap items-center gap-2 text-xs text-[#C9C9C0]">
      Admin token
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
        className="w-64 rounded-lg border border-[#2A2A26] bg-[#0E0E0D] px-2 py-1 font-mono text-xs text-[#E5E5DE]"
      />
    </label>
  );
}
