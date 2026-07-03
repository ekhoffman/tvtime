import { notFound } from "next/navigation";
import { ShowHeader } from "@/components/show-detail/ShowHeader";
import { getShowDetail } from "@/lib/data/shows";

export default async function ShowLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const show = await getShowDetail(Number(id));
  if (!show) notFound();

  return (
    <div className="h-full overflow-y-auto">
      <ShowHeader show={show} />
      {children}
    </div>
  );
}
