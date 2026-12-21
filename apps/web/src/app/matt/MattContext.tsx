import { createContext, useContext } from "react";

// Lets any workspace page hand Matt a mode and some input (prefilled, never
// auto-sent: the user still presses Send), and lets the Code view offer
// "Insert into editor" on Matt's replies.
export interface MattSeed {
  skillId: string;
  input: string;
  nonce: number;
}

export interface MattApi {
  ask: (skillId: string, input: string) => void;
  // The Code view registers this while it is mounted; null elsewhere.
  insertTarget: ((text: string) => void) | null;
  setInsertTarget: (fn: ((text: string) => void) | null) => void;
  // Extra page facts for Matt's prompt (e.g. the open project's name, state
  // and template). Pages set it while mounted and clear it on unmount.
  setPageContext: (text: string | null) => void;
}

export const MattContext = createContext<MattApi>({
  ask: () => undefined,
  insertTarget: null,
  setInsertTarget: () => undefined,
  setPageContext: () => undefined,
});

export function useMatt(): MattApi {
  return useContext(MattContext);
}
