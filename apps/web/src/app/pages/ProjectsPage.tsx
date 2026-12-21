import type { GetAccessToken } from "../../lib/api";
import { ProjectsPanel, type TierLimitHandler } from "../panels";

// ProjectsPanel carries its own "Projects" heading and help link.
export function ProjectsPage({
  getAccessTokenSilently,
  onTierLimit,
}: {
  getAccessTokenSilently: GetAccessToken;
  onTierLimit: TierLimitHandler;
}) {
  return (
    <ProjectsPanel
      getAccessTokenSilently={getAccessTokenSilently}
      onTierLimit={onTierLimit}
    />
  );
}
