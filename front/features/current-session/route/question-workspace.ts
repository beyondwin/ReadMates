import type { questionDraftApi, PublishedRow, QuestionDraft, QuestionVersions } from "../api/question-drafts";
import {
  buildQuestionPayload, normalizeInitialQuestionInputs, type CurrentSessionQuestionInput as Input,
} from "../model/current-session-form-model";
import type { DraftState } from "../model/question-draft-state";

type Gateway = Pick<ReturnType<typeof questionDraftApi>, "save" | "discard" | "submit"> & {
  load: () => Promise<{ draft: QuestionDraft; published: PublishedRow[] }>;
  isConflict: (error: unknown) => boolean;
  isExpired?: (error: unknown) => boolean;
  isDenied: (error: unknown) => boolean;
};

function blank(): DraftState {
  return { phase: "loading", inputs: normalizeInitialQuestionInputs([]), published: [], dirty: false, hasDraft: false };
}
const versionsOf = ({ draftVersion, submissionVersion }: QuestionVersions) => ({ draftVersion, submissionVersion });
const rows = (inputs: Input[]) => inputs.map(({ questionId, text }) => ({ questionId, text }));

// One writer per mounted account, membership and meeting. Never persist unconfirmed text in a shared cache.
export class QuestionWorkspace {
  private state = blank();
  private listeners = new Set<() => void>();
  private versions?: QuestionVersions;
  private running?: Promise<void>;
  private composing = false;
  private timer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  private stopped = false;
  private opened = false;
  constructor(private readonly api: Gateway) {}

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private patch(changes: Partial<DraftState>) {
    if (this.stopped) return;
    this.state = { ...this.state, ...changes };
    this.listeners.forEach(listener => listener());
  }
  stop = () => {
    this.opened = false;
    this.stopped = true;
    this.generation++;
    clearTimeout(this.timer);
  };

  open = () => {
    if (!this.opened) return this.load();
  };

  async load(conflict = false) {
    this.opened = true;
    this.stopped = false;
    const generation = ++this.generation;
    clearTimeout(this.timer);
    this.patch({ phase: "loading" });
    try {
      const { draft, published } = await this.api.load();
      if (generation !== this.generation) return;
      this.versions = versionsOf(draft);
      const original = normalizeInitialQuestionInputs(published);
      const hasDraft = Boolean(draft.updatedAt);
      const restored = hasDraft ? normalizeInitialQuestionInputs(
        draft.questions.map(({ questionId, text }, index) => ({ priority: index + 1, questionId: questionId ?? undefined, text })),
      ) : original;
      const stale = hasDraft && draft.baseSubmissionVersion !== draft.submissionVersion;
      if (conflict || stale) {
        this.patch({
          phase: "conflict", published: original, hasDraft,
          inputs: conflict ? this.state.inputs : restored, dirty: true, remote: stale ? original : restored,
        });
      } else {
        this.patch({ phase: hasDraft ? "restored" : "ready", published: original, inputs: restored, hasDraft, dirty: false });
      }
    } catch (error) {
      if (generation !== this.generation) return;
      this.versions = undefined;
      if (this.api.isDenied(error)) this.deny();
      else this.patch({ phase: "unavailable" });
    }
  }
  private deny() {
    this.versions = undefined;
    this.patch({ ...blank(), phase: "denied", remote: undefined });
  }
  private schedule() {
    clearTimeout(this.timer);
    if (this.composing || this.stopped || this.running || this.state.phase !== "dirty") return;
    this.timer = setTimeout(() => void this.flush(), 1000);
  }
  compose = (active: boolean) => {
    this.composing = active;
    this.schedule();
  };
  edit = (inputs: Input[]) => {
    if (!this.versions || this.stopped || ["loading", "discarding"].includes(this.state.phase)) return;
    const phase = this.running || this.state.remote ? this.state.phase : "dirty";
    this.patch({ inputs, dirty: true, phase });
    this.schedule();
  };
  chooseRemote = () => {
    if (!this.state.remote) return;
    if (this.state.hasDraft && this.state.remote === this.state.published) {
      void this.discard();
      return;
    }
    this.patch({ inputs: this.state.remote, remote: undefined, phase: this.state.hasDraft ? "restored" : "ready", dirty: false });
  };
  keepLocal = () => {
    if (!this.state.remote) return;
    const ids = new Set(this.state.published.map(row => row.questionId));
    this.patch({ remote: undefined, phase: "dirty" });
    this.edit(this.state.inputs.map(row => ids.has(row.questionId) ? row : { ...row, questionId: undefined }));
    void this.flush();
  };
  retry = () => {
    if (!this.versions) void this.load(this.state.dirty);
    else void this.flush();
  };
  private acceptSubmission(result: QuestionVersions & { questions: PublishedRow[] }, inputs: Input[]) {
    this.versions = versionsOf(result);
    // A row may have moved or changed while the request was in flight.
    const idByClient = new Map(result.questions.map(row => [inputs[row.priority - 1].clientId, row.questionId]));
    const dirty = this.state.inputs !== inputs;
    const updated = this.state.inputs.map(row => ({ ...row, questionId: idByClient.get(row.clientId) }));
    this.patch({
      published: normalizeInitialQuestionInputs(result.questions), inputs: updated, dirty,
      hasDraft: false, phase: dirty ? "dirty" : "submitted",
    });
  }

  // A lost response is not evidence of failure. Only acknowledge an exact, single-version
  // advance with no newer private draft. Otherwise keep the local text for explicit recovery.
  private async confirmSubmission(before: QuestionVersions, inputs: Input[]) {
    try {
      const { draft, published } = await this.api.load();
      const sent = buildQuestionPayload(inputs);
      if (draft.submissionVersion !== before.submissionVersion + 1 ||
          draft.draftVersion !== before.draftVersion + 1 || draft.updatedAt ||
          published.length !== sent.length ||
          !sent.every(row => published.some(item => item.priority === row.priority &&
            item.text === row.text && (!row.questionId || item.questionId === row.questionId)))) return false;
      this.acceptSubmission({ ...versionsOf(draft), questions: published }, inputs);
      return true;
    } catch (error) {
      if (!this.api.isDenied(error)) return false;
      this.deny();
      return true;
    }
  }

  private async write(kind: "saving" | "submitting" | "discarding") {
    if (!this.versions || this.running || this.stopped || this.composing || this.state.phase === "loading") return;
    if (this.state.remote && kind !== "discarding") return;
    clearTimeout(this.timer);
    const { inputs } = this.state;
    const before = this.versions;
    const run = async () => {
      this.patch({ phase: kind });
      try {
        if (kind === "discarding") {
          const result = await this.api.discard(before);
          this.versions = versionsOf(result);
          this.patch({ inputs: this.state.published, remote: undefined, phase: "discarded", hasDraft: false, dirty: false });
        } else if (kind === "submitting") {
          const result = await this.api.submit(before, buildQuestionPayload(inputs));
          this.acceptSubmission(result, inputs);
        } else {
          const result = await this.api.save(before, rows(inputs));
          this.versions = versionsOf(result);
          const dirty = this.state.inputs !== inputs;
          this.patch({ hasDraft: true, phase: dirty ? "dirty" : "saved", dirty });
        }
      } catch (error) {
        if (this.stopped) return;
        if (this.api.isExpired?.(error)) {
          this.versions = undefined;
          this.patch({ phase: "expired", dirty: true });
        } else if (this.api.isDenied(error)) this.deny();
        else if (this.api.isConflict(error)) await this.load(true);
        else if (kind !== "submitting" || !(await this.confirmSubmission(before, inputs))) {
          this.patch({ phase: "failed", dirty: true });
        }
      }
    };
    this.running = run();
    try { await this.running; } finally {
      this.running = undefined;
      this.schedule();
    }
  }
  flush = async () => {
    if (this.running) await this.running;
    if (this.state.dirty && !this.state.remote) await this.write("saving");
  };
  submit = async () => {
    if (this.running) {
      if (this.state.phase !== "saving") return;
      await this.running;
      if (this.snapshot().phase === "failed") return;
    }
    await this.write("submitting");
  };
  discard = () => this.write("discarding");
}
