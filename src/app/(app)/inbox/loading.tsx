import { ListPageSkeleton } from "@/components/app/list-page-skeleton";

export default function Loading() {
  return <ListPageSkeleton withFilters={false} rows={8} />;
}
