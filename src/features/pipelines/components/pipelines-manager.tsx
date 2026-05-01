"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  deletePipelineAction,
  deleteStageAction,
} from "@/features/pipelines/actions";
import { PipelineFormDialog } from "./pipeline-form-dialog";
import { StageFormDialog } from "./stage-form-dialog";
import type { Pipeline, PipelineStage } from "@/lib/db/schema";

type PipelineWithStages = Pipeline & { stages: PipelineStage[] };

const KIND_BADGES: Record<
  string,
  { label: string; variant: "default" | "outline" | "secondary" }
> = {
  open: { label: "Open", variant: "outline" },
  won: { label: "Won", variant: "default" },
  lost: { label: "Lost", variant: "secondary" },
};

export function PipelinesManager({
  pipelines,
}: {
  pipelines: PipelineWithStages[];
}) {
  const removePipeline = useAction(deletePipelineAction, {
    onSuccess() {
      toast.success("Pipeline deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const removeStage = useAction(deleteStageAction, {
    onSuccess() {
      toast.success("Stage deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {pipelines.length}{" "}
          {pipelines.length === 1 ? "pipeline" : "pipelines"}
        </p>
        <PipelineFormDialog mode="create">
          <Button size="sm">
            <Plus className="size-4" />
            New pipeline
          </Button>
        </PipelineFormDialog>
      </div>

      {pipelines.map((p) => {
        const nextPosition = p.stages.length;
        return (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="space-y-1">
                <CardTitle className="text-base flex items-center gap-2">
                  {p.name}
                  {p.isDefault && (
                    <Badge variant="outline">Default</Badge>
                  )}
                </CardTitle>
                <p className="text-muted-foreground text-xs">
                  {p.stages.length}{" "}
                  {p.stages.length === 1 ? "stage" : "stages"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <PipelineFormDialog mode="edit" pipeline={p}>
                  <Button size="sm" variant="ghost">
                    <Pencil className="size-4" />
                  </Button>
                </PipelineFormDialog>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={removePipeline.isExecuting || p.isDefault}
                  onClick={() => {
                    if (
                      confirm(
                        `Delete pipeline "${p.name}"? Deals on this pipeline will lose their stage.`,
                      )
                    ) {
                      removePipeline.execute({ id: p.id });
                    }
                  }}
                  title={
                    p.isDefault ? "Set another pipeline as default first" : ""
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="divide-border/60 divide-y rounded-md border">
                {p.stages.map((s) => {
                  const badge = KIND_BADGES[s.kind] ?? KIND_BADGES.open!;
                  return (
                    <li
                      key={s.id}
                      className="flex items-center gap-3 px-3 py-2 text-sm"
                    >
                      <span
                        className="inline-block size-3 rounded-full"
                        style={{ background: `var(--color-${s.color}-500, currentColor)` }}
                        aria-label={s.color}
                      />
                      <span className="font-medium">{s.name}</span>
                      <Badge variant={badge.variant} className="text-[10px]">
                        {badge.label}
                      </Badge>
                      <span className="text-muted-foreground ml-auto tabular-nums text-xs">
                        {s.probability}% · pos {s.position}
                      </span>
                      <StageFormDialog mode="edit" stage={s}>
                        <Button size="sm" variant="ghost">
                          <Pencil className="size-4" />
                        </Button>
                      </StageFormDialog>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={removeStage.isExecuting}
                        onClick={() => {
                          if (
                            confirm(
                              `Delete stage "${s.name}"? Deals at this stage will lose their stage.`,
                            )
                          ) {
                            removeStage.execute({ id: s.id });
                          }
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </li>
                  );
                })}
                {p.stages.length === 0 && (
                  <li className="text-muted-foreground p-3 text-center text-sm">
                    No stages yet.
                  </li>
                )}
              </ul>

              <div className="mt-3">
                <StageFormDialog
                  mode="create"
                  pipelineId={p.id}
                  nextPosition={nextPosition}
                >
                  <Button size="sm" variant="outline">
                    <Plus className="size-4" />
                    Add stage
                  </Button>
                </StageFormDialog>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
