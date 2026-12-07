import PortalPage from "@/components/portal-page";
import { requirePortalRole } from "@/lib/server-session";
import { isRestrictedApplicant } from "@/lib/session";
import NotificationList from "./notification-list";

export default async function NotificationsPage() {
  const viewer = await requirePortalRole("student", true);
  return <PortalPage role="student" applicantOnly={isRestrictedApplicant(viewer)} title="Notifications" note="Track application decisions and approved profile changes">
    <NotificationList />
  </PortalPage>;
}
