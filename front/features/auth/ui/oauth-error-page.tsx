import type { OAuthErrorViewModel } from "@/shared/auth/oauth-error";
import { ErrorExperience } from "@/shared/ui/error-experience";

export function OAuthErrorPage({ view }: { view: OAuthErrorViewModel }) {
  return (
    <div className="nr-reader">
      <header className="nr-header">
        <img src="/assets/reader/logo.svg" alt="ReadMates" />
      </header>
      <ErrorExperience
        variant="auth"
        eyebrow={view.eyebrow}
        heading={view.heading}
        body={view.body}
        reassurance={view.reassurance}
        primaryAction={view.primaryAction}
        secondaryAction={view.secondaryAction}
        helpText={view.helpText}
      />
    </div>
  );
}
