"use client";
import PortalSidebar from "@/components/portal-sidebar";
export default function Sidebar({role}:{role:"student"|"registrar"|"admin"}) { return <PortalSidebar role={role} applicantOnly={false}/>; }
