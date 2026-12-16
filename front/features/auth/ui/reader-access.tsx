import type { ReactNode } from "react";
import { Link } from "./auth-link";

export function ReaderAccess({ children, logout, restricted = false }: {
  children: ReactNode;
  logout?: ReactNode;
  restricted?: boolean;
}) {
  return (
    <div className="nr-reader">
      <header className="nr-header nr-access-header">
        <Link to="/"><img src="/assets/reader/logo.svg" alt="ReadMates" /></Link>
        {logout}
      </header>
      <main className={`nr-quiet nr-access${restricted ? " nr-unavailable-club" : ""}`}>
        {children}
      </main>
    </div>
  );
}
