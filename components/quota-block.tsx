import { EgressNote } from "@/components/egress-note";

export { isQuotaError } from "@/lib/quota";

export function QuotaBlock() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-medium tracking-tight">Database reads are paused</h1>
      <EgressNote />
    </div>
  );
}
