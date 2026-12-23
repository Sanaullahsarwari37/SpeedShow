"use client";

import * as React from "react";
import { Check, Clock, Copy, Eye, EyeOff, Hash, MapPin, Network, RefreshCw, Server, ShieldAlert, WifiOff, X, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Chip, Skeleton } from "@/components/ui/primitives";
import { Surface, SurfaceHeader } from "@/components/ui/surface";
import { useCopy } from "@/hooks/use-ui";
import type { NetworkInfo } from "@/lib/types";
import { cn, joinParts } from "@/lib/utils";

interface Props {
  data: NetworkInfo | undefined;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
}

function Cell({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-3 bg-surface/50 px-5 py-4 sm:px-6">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 text-sm font-medium break-words">{children}</dd>
      </div>
    </div>
  );
}

/** Your public IP as the headline, then provider, network, location and time zone. */
export const NetworkCard = React.memo(function NetworkCard({ data, isLoading, isError, isFetching, onRetry }: Props) {
  const [revealed, setRevealed] = React.useState(false);
  const hidden = !data || !revealed || isError;
  React.useEffect(() => {
    const mask = () => { if (document.hidden) setRevealed(false); };
    document.addEventListener("visibilitychange", mask);
    return () => document.removeEventListener("visibilitychange", mask);
  }, []);
  const [copied, copy] = useCopy();

  return (
    <Surface aria-labelledby="connection-title" className="flex flex-col">
      <SurfaceHeader
        id="connection-title"
        icon={Network}
        title={data?.source === "local-preview" ? "Local server network" : "Connection details"}
        actions={
          <>
            <Button variant="ghost" size="icon" aria-label={hidden ? "Show IP address" : "Hide IP address"} disabled={!data || isError} data-tip={hidden ? "Show IP address" : "Hide IP address"} onClick={() => setRevealed(hidden)}>
              {hidden ? <EyeOff /> : <Eye />}
            </Button>
            <Button variant="ghost" size="icon" aria-label="Refresh connection details" data-tip="Refresh connection details" onClick={() => { setRevealed(false); onRetry(); }} disabled={isFetching}>
              <RefreshCw className={cn(isFetching && "animate-spin")} />
            </Button>
          </>
        }
      />

      {isLoading ? (
        <div role="status" aria-busy="true" aria-label="Loading connection details">
          <div className="space-y-3 px-5 py-6 sm:px-6">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-5 w-40" />
          </div>
          <div className="grid grid-cols-1 gap-px border-t border-border bg-muted sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 bg-surface/50 px-5 py-4 sm:px-6">
                <Skeleton className="size-8 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-2.5 w-16" />
                  <Skeleton className="h-4 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : !data ? (
        <div role="alert" className="flex flex-col items-center px-6 py-10 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-accent text-primary">
            <WifiOff className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-4 font-medium">Couldn't detect your network details</p>
          <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">The lookup service didn't respond. Your speed test still works.</p>
          <Button size="sm" className="mt-5" onClick={onRetry} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && "animate-spin")} /> Try again
          </Button>
        </div>
      ) : (
        <>
          {isError && <p role="status" className="px-5 pt-4 text-sm text-muted-foreground">
            Refresh failed. Showing the last known connection.
          </p>}
          <div className="px-5 py-6 sm:px-6">
            <p className="text-xs text-muted-foreground">Public IP address</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span
                className="min-w-0 font-mono text-lg font-semibold tracking-tight break-all sm:text-2xl"
              >
                {hidden ? <><span aria-hidden="true">•••• •••• ••••</span><span className="sr-only">Hidden</span></> : data.ip}
              </span>
              <Button variant="glass" size="sm" onClick={() => void copy(data.ip)} aria-live="polite">
                {copied === "done" ? <Check className="text-emerald-600 dark:text-emerald-400" /> : copied === "failed" ? <X /> : <Copy />}
                {copied === "done" ? "Copied" : copied === "failed" ? "Couldn't copy" : "Copy"}
                <span className="sr-only"> IP address</span>
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {data.version ? <Chip>IPv{data.version}</Chip> : null}
              {data.vpn.reasons.length > 0 ? (
                <Chip tone={data.vpn.detected ? "warning" : "neutral"} icon={data.vpn.detected ? ShieldAlert : Server}>
                  {data.vpn.reasons[0] ?? "VPN / proxy"}
                </Chip>
              ) : null}
            </div>
          </div>

          <dl className="grid flex-1 grid-cols-1 gap-px border-t border-border bg-muted sm:grid-cols-2 lg:grid-cols-4">
            <Cell icon={Server} label={data.isp ? "Internet provider" : "Network operator"}>
              {data.isp ?? data.org ?? "Unknown"}
            </Cell>
            <Cell icon={Hash} label="Autonomous system">
              <span className="font-mono text-[0.85rem]">{data.asn ?? "—"}</span>
              {data.isp && data.org && data.org !== data.isp ? <span className="block break-words text-xs font-normal text-muted-foreground">{data.org}</span> : null}
            </Cell>
            <Cell icon={MapPin} label="Approx. location (from IP)">
              {joinParts([data.city, data.region, data.country]) || "Unknown"}
            </Cell>
            <Cell icon={Clock} label="Time zone">
              {data.timezone ? data.timezone.replace(/_/g, " ") : "Unknown"}
            </Cell>
          </dl>
        </>
      )}
    </Surface>
  );
});
