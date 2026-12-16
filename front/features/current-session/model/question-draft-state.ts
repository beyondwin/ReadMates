import type { CurrentSessionQuestionInput as Input } from "./current-session-form-model";

export type DraftPhase = "loading" | "unavailable" | "denied" | "expired" | "ready" | "dirty" | "saving" | "saved"
  | "restored" | "submitting" | "submitted" | "discarding" | "discarded" | "failed" | "conflict";
export type DraftState = {
  inputs: Input[];
  published: Input[];
  phase: DraftPhase;
  remote?: Input[];
  hasDraft: boolean;
  dirty: boolean;
};
export type PrivateDraft = DraftState & {
  open: () => void;
  loading: boolean;
  blocked: boolean;
  compose: (active: boolean) => void;
  edit: (questions: Input[]) => void;
  flush: () => Promise<void>;
  submit: () => Promise<void>;
  discard: () => Promise<void>;
  retry: () => void;
  chooseRemote: () => void;
  keepLocal: () => void;
};
