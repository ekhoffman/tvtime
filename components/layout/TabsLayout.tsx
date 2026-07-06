import { Outlet } from "react-router-dom";
import { TabsChrome } from "@/components/layout/TabsChrome";

export function TabsLayout() {
  return (
    <div>
      <TabsChrome />
      <Outlet />
    </div>
  );
}
