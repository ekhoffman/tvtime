import { WatchListView } from "@/components/watch-list/WatchListView";
import { getWatchListSections } from "@/lib/data/watch-list";
import { DEV_USER_ID } from "@/lib/data/dev-user";

export default async function WatchListPage() {
  const sections = await getWatchListSections(DEV_USER_ID);
  return <WatchListView initial={sections} />;
}
