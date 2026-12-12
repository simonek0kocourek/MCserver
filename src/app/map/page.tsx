import type { Metadata } from "next";
import PublicMapClient from "@/components/PublicMapClient";
import { isAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live Map — play.sim0nek.com",
  description: "Live interactive 3D world map and online players for play.sim0nek.com.",
};

export default async function PublicMapPage() {
  const isAdmin = await isAuthenticated();
  return <PublicMapClient isAdmin={isAdmin} />;
}
