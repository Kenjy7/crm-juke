"use client";

import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { toggleTaskAction } from "@/features/tasks/actions";

export function TaskToggle({
  id,
  initialCompleted,
}: {
  id: string;
  initialCompleted: boolean;
}) {
  const [completed, setCompleted] = useState(initialCompleted);

  const toggle = useAction(toggleTaskAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      setCompleted(initialCompleted); // revert
    },
  });

  return (
    <Checkbox
      checked={completed}
      onCheckedChange={(value) => {
        const next = value === true;
        setCompleted(next);
        toggle.execute({ id, completed: next });
      }}
      aria-label={completed ? "Mark as not done" : "Mark as done"}
    />
  );
}
