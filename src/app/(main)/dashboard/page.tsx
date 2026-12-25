import { createProductPageMetadata } from "@/lib/seo/metadata";
import DashboardClient from "./DashboardClient";

export const metadata = createProductPageMetadata({
  title: "Creator Dashboard",
  description: "Manage your Ping World workspace, review activity and access your saved tools and projects.",
  path: "/dashboard",
  keywords: ["creator dashboard","workspace"],
  noIndex: true,
});

export default function DashboardPage() {
  return <DashboardClient />;
}
