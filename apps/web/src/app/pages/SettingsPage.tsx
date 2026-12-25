import type { GetAccessToken } from "../../lib/api";
import { KeysPanel, PlatformCredentialsPanel, PromptTester } from "../panels";

export function SettingsPage({
  getAccessTokenSilently,
}: {
  getAccessTokenSilently: GetAccessToken;
}) {
  return (
    <>
      <h2>Settings</h2>
      <KeysPanel getAccessTokenSilently={getAccessTokenSilently} />
      <PlatformCredentialsPanel getAccessTokenSilently={getAccessTokenSilently} />
      <PromptTester getAccessTokenSilently={getAccessTokenSilently} />
    </>
  );
}
