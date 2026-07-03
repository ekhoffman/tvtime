import { TabsChrome } from "@/components/layout/TabsChrome";

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <TabsChrome />
      {children}
    </div>
  );
}
