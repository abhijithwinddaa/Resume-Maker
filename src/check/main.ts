import { detectInAppBrowser } from "../inAppBrowser/detect";
import { initInteractions } from "../landing/interactions";
import { checkResume } from "../scoring/instantCheck";
import { MIN_READABLE_WORDS, readPlainResume, type PlainResume } from "../scoring/plainText";
import { ROLES, findRole } from "../scoring/roles";
import { bandOf } from "../scoring/wording";
import { initAnalytics, trackEvent, trackPageView } from "../utils/analytics";
import { recordCampaignAttribution } from "../utils/campaignAttribution";
import { clearCheckedResume, saveCheckedResume, type CheckedResume } from "../utils/checkedResume";
import { LIMITS } from "../utils/inputValidation";
import { renderResult } from "./view";

/* The instant check. Everything happens in this browser: the resume is never
   sent anywhere, and analytics only learns the role and a rough score. */

const JOB_POST = "job-post";
const MIN_JOB_POST = 30;

type ResumeInput = Pick<CheckedResume, "text" | "links" | "fileName">;

interface Loaded extends ResumeInput {
  resume: PlainResume;
  source: "pdf" | "text";
}

function pick<T extends HTMLElement>(root: Document, name: string): T {
  const found = root.querySelector<T>(`[data-${name}]`);
  if (!found) throw new Error(`Missing [data-${name}]`);
  return found;
}

/** Keeps campaign tags, so sign-ups can still be traced to a reel. */
export function continueUrl(search: string): string {
  const params = new URLSearchParams(search);
  for (const name of ["role", "from", "cta", "mode"]) params.delete(name);
  params.set("mode", "edit");
  params.set("from", "check");
  return `/app/?${params.toString()}`;
}

function fileProblem(file: File): string | null {
  // Some Android phones leave the type empty, so the name counts too.
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    return "That isn't a PDF. Save it as a PDF, or paste the text instead.";
  }
  if (file.size === 0) return "That file is empty. Try another one.";
  if (file.size > LIMITS.MAX_PDF_SIZE_BYTES) {
    return `That file is over ${LIMITS.MAX_PDF_SIZE_MB} MB. Save a smaller copy, or paste the text instead.`;
  }
  return null;
}

export function startCheck(root: Document): void {
  const roles = pick(root, "roles");
  const jobBox = pick(root, "job-box");
  const job = pick<HTMLTextAreaElement>(root, "job");
  const jobButton = pick<HTMLButtonElement>(root, "job-check");
  const file = pick<HTMLInputElement>(root, "file");
  const fileLabel = pick(root, "file-label");
  const pasteBox = pick<HTMLDetailsElement>(root, "paste-box");
  const paste = pick<HTMLTextAreaElement>(root, "paste");
  const pasteButton = pick<HTMLButtonElement>(root, "paste-check");
  const drop = pick(root, "drop");
  const status = pick(root, "status");
  const result = pick(root, "result");
  const search = root.defaultView?.location.search ?? "";
  // Cut where the app cuts it, or a very long post would score differently there.
  const jobPost = () => job.value.trim().slice(0, LIMITS.MAX_JD_LENGTH);

  let loaded: Loaded | null = null;
  let choice = findRole(new URLSearchParams(search).get("role"))?.id ?? "";
  let readings = 0;

  const say = (message: string, kind: "info" | "error" = "info", link?: { text: string; href: string }) => {
    status.textContent = message;
    status.dataset.kind = kind;
    if (!link) return;
    const a = root.createElement("a");
    a.href = link.href;
    a.textContent = link.text;
    status.append(" ", a);
  };

  const choose = (value: string) => {
    choice = value;
    for (const input of roles.querySelectorAll<HTMLInputElement>("input")) input.checked = input.value === value;
    jobBox.hidden = value !== JOB_POST;
  };

  const makePicker = (): HTMLElement => {
    const label = root.createElement("label");
    label.className = "ck-picker";
    const select = root.createElement("select");
    for (const role of ROLES) select.append(new Option(role.label, role.id, false, role.id === choice));
    select.append(new Option("The job post I pasted", JOB_POST, false, choice === JOB_POST));
    select.addEventListener("change", () => {
      choose(select.value);
      trackEvent("instant_check_role_changed", { role: choice });
      if (choice === JOB_POST && job.value.trim().length < MIN_JOB_POST) {
        jobBox.scrollIntoView({ block: "center" });
        job.focus({ preventScroll: true });
      }
      update(true);
    });
    label.append("Checked for ", select);
    return label;
  };

  /** Shows the result when there is a resume and something to compare it with.
      `inPlace` is for the picker inside the result: nothing should jump. */
  function update(inPlace = false): void {
    if (!loaded) return;
    const role = findRole(choice);
    const post = role?.post ?? (choice === JOB_POST ? jobPost() : "");
    if (!role && post.length < MIN_JOB_POST) {
      result.hidden = true;
      say(choice === JOB_POST ? "Resume read. Now paste the job post above." : "Resume read. Now pick a job above.");
      if (!choice) roles.scrollIntoView({ block: "center" });
      return;
    }

    const check = checkResume(loaded.resume, post);
    result.replaceChildren(
      renderResult({
        check,
        roleLabel: role?.label ?? null,
        foundSections: loaded.resume.sections.length > 0,
        continueHref: continueUrl(search),
        // Google blocks its sign-in there, and another browser wouldn't have the resume.
        continueNote: detectInAppBrowser(navigator.userAgent)
          ? "The editor is free and needs a sign-in. Sign in with your email here, and your resume comes with you."
          : "Your resume comes with you. The editor is free and needs a sign-in, so your work is saved.",
        picker: makePicker(),
      }),
    );
    result.hidden = false;
    say("");
    if (inPlace) {
      result.querySelector("select")?.focus({ preventScroll: true });
    } else {
      result.scrollIntoView({ block: "start" });
      result.querySelector<HTMLElement>("#ck-result-title")?.focus({ preventScroll: true });
    }
    trackEvent("instant_check_completed", {
      role: role?.id ?? JOB_POST,
      score_band: bandOf(check.total).id,
      source: loaded.source,
      first_fix: check.fixes[0]?.kind ?? "none",
    });
  }

  function load(input: ResumeInput, source: Loaded["source"]): void {
    clearCheckedResume(); // an earlier one must not turn up in the editor
    const resume = readPlainResume(input.text, input.links);
    if (resume.words < MIN_READABLE_WORDS) {
      loaded = null;
      result.hidden = true;
      trackEvent("instant_check_failed", { reason: "too_little_text", source });
      if (source === "text") {
        say("That's too short to check. Paste your whole resume.", "error");
        return;
      }
      pasteBox.open = true;
      say(
        "We can't read the text in this PDF. It's probably a scan or a picture, and a company's software may not read it either. Paste the text instead, or sign in and add it in the editor.",
        "error",
        { text: "Open the editor", href: continueUrl(search) },
      );
      return;
    }
    loaded = { ...input, resume, source };
    update();
  }

  async function loadFile(chosen: File): Promise<void> {
    const problem = fileProblem(chosen);
    if (problem) {
      trackEvent("instant_check_failed", { reason: "wrong_file", source: "pdf" });
      say(problem, "error");
      return;
    }
    const reading = ++readings;
    fileLabel.textContent = "Reading…";
    say("Reading your resume…");
    trackEvent("instant_check_started", { source: "pdf" });
    try {
      const { readPdf } = await import("./readPdf");
      const { text, links } = await readPdf(chosen);
      if (reading !== readings) return; // they picked another file meanwhile
      load({ text, links, fileName: chosen.name }, "pdf");
    } catch (error) {
      if (reading !== readings) return;
      const locked = error instanceof Error && error.name === "PasswordException";
      trackEvent("instant_check_failed", { reason: locked ? "locked" : "unreadable", source: "pdf" });
      say(
        locked
          ? "This PDF has a password. Save a copy without one, or paste the text instead."
          : "We couldn't open that file. Check your connection and try again, or paste the text instead.",
        "error",
      );
      pasteBox.open = true;
    } finally {
      if (reading === readings) fileLabel.textContent = loaded ? "Choose another PDF" : "Choose your PDF";
    }
  }

  for (const [value, text] of [...ROLES.map((r) => [r.id, r.label]), [JOB_POST, "I have a job post"]]) {
    const label = root.createElement("label");
    label.className = "ck-role";
    const input = root.createElement("input");
    input.type = "radio";
    input.name = "role";
    input.value = value;
    const span = root.createElement("span");
    span.textContent = text;
    label.append(input, span);
    roles.append(label);
  }
  choose(choice);

  roles.addEventListener("change", (event) => {
    choose((event.target as HTMLInputElement).value);
    trackEvent("instant_check_role_picked", { role: choice });
    if (choice === JOB_POST) job.focus();
    // On a phone the list of jobs fills the screen and hides the next step.
    else if (!loaded) drop.scrollIntoView({ block: "nearest" });
    update();
  });
  jobButton.addEventListener("click", () => {
    if (loaded) update();
    else if (job.value.trim().length < MIN_JOB_POST) say("Paste the job post first.", "error");
    else {
      say("Got it. Now add your resume.");
      drop.scrollIntoView({ block: "center" });
    }
  });
  file.addEventListener("change", () => {
    const chosen = file.files?.[0];
    file.value = ""; // so the same file can be picked again after an edit
    if (chosen) void loadFile(chosen);
  });
  pasteButton.addEventListener("click", () => {
    readings += 1; // a PDF still being read must not replace this
    fileLabel.textContent = "Choose your PDF";
    trackEvent("instant_check_started", { source: "text" });
    load({ text: paste.value.slice(0, LIMITS.MAX_RESUME_TEXT_LENGTH), links: [], fileName: null }, "text");
  });
  result.addEventListener("click", (event) => {
    if (!(event.target as Element).closest("[data-continue]") || !loaded) return;
    const { text, links, fileName } = loaded;
    const role = findRole(choice)?.id ?? null;
    saveCheckedResume(
      {
        text: text.slice(0, LIMITS.MAX_RESUME_TEXT_LENGTH),
        links,
        fileName,
        role,
        jobPost: role ? "" : jobPost(),
      },
      Date.now(),
    );
    trackEvent("instant_check_continue_clicked", { role: choice });
  });

  for (const type of ["dragover", "dragleave", "drop"]) {
    drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.toggle("is-over", type === "dragover");
      const dropped = (event as DragEvent).dataTransfer?.files?.[0];
      if (type === "drop" && dropped) void loadFile(dropped);
    });
  }
}

export function boot(): void {
  // No screen recording here: the page shows people's own resume lines.
  initAnalytics({ recording: "off" });
  trackPageView("/check/");
  recordCampaignAttribution("/check/");
  initInteractions(document);
  startCheck(document);
}

if (document.querySelector("[data-check]")) boot();
