import { useOutletContext } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import type { Profile } from "@/lib/profile";
export type AccountContext = { user: User; profile: Profile | null; profileError: boolean; aal: string | null; reload: () => Promise<void>; setProfile: (p: Profile) => void; setUser: (u: User) => void };
export const useAccount = () => useOutletContext<AccountContext>();
