import { useCallback, useEffect, useState } from "react";

import type { GetAccessToken } from "../../lib/api";
import { IntegrationCatalog } from "../IntegrationCatalog";
import type { IntegrationType } from "../panels";
import { IntegrationsPanel, type TierLimitHandler } from "../panels";

export function IntegrationsPage({
  getAccessTokenSilently,
  onTierLimit,
}: {
  getAccessTokenSilently: GetAccessToken;
  onTierLimit: TierLimitHandler;
}) {
  // GitHub's install flow returns to /settings/integrations?github_installed=1
  // &installation_id=<id> (or ?github_error=<reason>), which main.tsx forwards
  // here with the query intact. Stash the id for IntegrationsPanel (it opens
  // the GitHub wizard at its final step) and clean the URL so a refresh
  // doesn't retrigger. Same logic as the pre-10.1 App.
  const [githubReturnInstallationId, setGithubReturnInstallationId] = useState<
    number | undefined
  >(undefined);
  const [githubErrorMsg, setGithubErrorMsg] = useState<string | null>(null);
  const [rows, setRows] = useState<
    { integration_type: IntegrationType; status: string }[] | null
  >(null);
  const onListChanged = useCallback(
    (r: { integration_type: IntegrationType; status: string }[]) => setRows(r),
    [],
  );
  const [requestedType, setRequestedType] = useState<
    { type: IntegrationType; nonce: number } | undefined
  >(undefined);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("github_installed") === "1") {
      const idStr = params.get("installation_id");
      const id = idStr ? Number(idStr) : Number.NaN;
      if (Number.isFinite(id) && id > 0) setGithubReturnInstallationId(id);
      window.history.replaceState({}, "", window.location.pathname);
    } else if (params.get("github_error")) {
      setGithubErrorMsg(params.get("github_error"));
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // IntegrationsPanel carries its own "Integrations" heading.
  return (
    <>
      {githubErrorMsg ? (
        <p className="error">
          GitHub install failed: {githubErrorMsg}.{" "}
          <button
            type="button"
            className="linklike"
            onClick={() => setGithubErrorMsg(null)}
          >
            Dismiss
          </button>
        </p>
      ) : null}
      <IntegrationCatalog
        getAccessTokenSilently={getAccessTokenSilently}
        rows={rows}
        onSetUp={(type) => setRequestedType({ type, nonce: Date.now() })}
      />
      <IntegrationsPanel
        getAccessTokenSilently={getAccessTokenSilently}
        onTierLimit={onTierLimit}
        githubReturnInstallationId={githubReturnInstallationId}
        onGithubReturnHandled={() => setGithubReturnInstallationId(undefined)}
        requestedType={requestedType}
        onListChanged={onListChanged}
      />
    </>
  );
}
