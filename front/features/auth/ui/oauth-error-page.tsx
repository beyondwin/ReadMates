import { ReaderIcon } from "@readmates/design-system";
import type { OAuthErrorViewModel } from "@/shared/auth/oauth-error";

export function OAuthErrorPage({ view }: { view: OAuthErrorViewModel }) {
  return (
    <div className="nr-reader">
      <header className="nr-header">
        <a href="/"><img src="/assets/reader/logo.svg" alt="ReadMates" /></a>
      </header>
      <main className="nr-quiet nr-auth-error">
        <h1>{view.heading}</h1>
        <p>{view.body}</p>
        {view.reassurance && <p>{view.reassurance}</p>}
        <a className="nr-write" href={view.primaryAction.href}>
          {view.primaryAction.label} <ReaderIcon name="next" size={20} />
        </a>
        {view.secondaryAction && (
          <a className="nr-quiet-link" href={view.secondaryAction.href}>
            {view.secondaryAction.label} <ReaderIcon name="next" size={20} />
          </a>
        )}
        {view.helpText && <p className="nr-quiet-help">{view.helpText}</p>}
      </main>
    </div>
  );
}
