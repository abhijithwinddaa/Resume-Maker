import { ROLES } from "../scoring/roles";
import { useAppStore } from "../store/appStore";
import "./TargetPicker.css";

const PASTED = "pasted";
const PASTE_ONE = "paste-one";

interface TargetPickerProps {
  /** Opens the screen where a job post can be pasted. */
  onPasteJobPost: () => void;
}

/** Which job the score is for. The same roles as in the free check. */
export function TargetPicker({ onPasteJobPost }: TargetPickerProps) {
  const hasPost = useAppStore((s) => Boolean(s.jdText.trim()));
  const targetRole = useAppStore((s) => s.targetRole);
  const setTargetRole = useAppStore((s) => s.setTargetRole);

  return (
    <label className="target-picker">
      <span>Checked for</span>
      <select
        value={targetRole ?? (hasPost ? PASTED : "")}
        onChange={({ target: { value } }) => {
          if (value === PASTE_ONE) onPasteJobPost();
          else setTargetRole(value === PASTED ? null : value);
        }}
      >
        {!targetRole && !hasPost && <option value="">Pick a job</option>}
        {ROLES.map((role) => (
          <option key={role.id} value={role.id}>
            {role.label}
          </option>
        ))}
        {hasPost && <option value={PASTED}>The job post I pasted</option>}
        <option value={PASTE_ONE}>{hasPost ? "Another job post…" : "I have a job post…"}</option>
      </select>
    </label>
  );
}
