import { createContext } from "react";

export { ReaderClubName as HostClubName } from "@/shared/ui/reader-club";
export const HostMembershipId = createContext<string | null>(null);
