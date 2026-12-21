import { HelpLink } from "../../components/HelpLink";
import type { GetAccessToken } from "../../lib/api";
import { ProjectsPanel, type TierLimitHandler } from "../panels";

export function ProjectsPage({
  getAccessTokenSilently,
  onTierLimit,
}: {
  getAccessTokenSilently: GetAccessToken;
  onTierLimit: TierLimitHandler;
}) {
  return (
    <>
      <h2>
        Projects
        <HelpLink articleId="what-is-ai-connect" label="Help — Getting Started" />
      </h2>
      <ProjectsPanel
        getAccessTokenSilently={getAccessTokenSilently}
        onTierLimit={onTierLimit}
      />
    </>
  );
}
