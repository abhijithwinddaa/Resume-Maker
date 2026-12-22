import React from "react";
import { useUser } from "../auth";
import { isAdminEmail } from "../utils/adminAccess";
import FeedbackPanel from "./FeedbackPanel";

interface ExportControlsProps {
  exportToastMessage: string | null;
  showFeedbackPanel: boolean;
  setShowFeedbackPanel: (v: boolean) => void;
  feedbackInitialTab: "my" | "community" | "admin";
  /** The app opened the panel itself, right after a download. */
  feedbackAskedAfterDownload: boolean;
}

export const ExportControls: React.FC<ExportControlsProps> = ({
  exportToastMessage,
  showFeedbackPanel,
  setShowFeedbackPanel,
  feedbackInitialTab,
  feedbackAskedAfterDownload,
}) => {
  const { user } = useUser();
  const userEmail =
    user?.emailAddresses.find((e) => e.id === user?.primaryEmailAddressId)
      ?.emailAddress || "";

  return (
    <>
      {exportToastMessage && (
        <div className="toast-overlay" role="status" aria-live="polite">
          <div className="toast-content">
            <div className="spinner" aria-hidden="true" />
            <span>{exportToastMessage}</span>
          </div>
        </div>
      )}

      {showFeedbackPanel && user?.id && userEmail && (
        <FeedbackPanel
          onClose={() => setShowFeedbackPanel(false)}
          userId={user.id}
          userEmail={userEmail}
          isAdmin={isAdminEmail(userEmail)}
          askedAfterDownload={feedbackAskedAfterDownload}
          initialTab={feedbackInitialTab}
        />
      )}
    </>
  );
};

export default ExportControls;
