import { createContext } from "react";

export const AdminHostClubs = createContext<ReadonlySet<string>>(new Set());
export const AdminClubNames = createContext<ReadonlyMap<string, string>>(new Map());
