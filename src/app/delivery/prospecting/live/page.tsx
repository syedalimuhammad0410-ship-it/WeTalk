import { pageContext } from "@/lib/server/page";
import { snapshot } from "@/lib/server/delivery/prospecting";
import { LiveResearch } from "@/components/delivery/live-research";

export const metadata = { title: "Live Research" };

export default async function LiveResearchPage() {
  const ctx = await pageContext();
  return <LiveResearch initial={JSON.parse(JSON.stringify(await snapshot(ctx.workspace.id)))} />;
}
