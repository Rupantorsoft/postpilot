import { workspaceInitials, workspaceTone } from "@/lib/workspace-ui";

export function WorkspaceTile({ id, name, size = "md" }: { id: string; name: string; size?: "sm" | "md" | "lg" }) {
  const dims = size === "sm" ? "h-7 w-7 rounded-lg text-[11px]" : size === "lg" ? "h-14 w-14 rounded-2xl text-lg" : "h-9 w-9 rounded-xl text-xs";
  return (
    <span className={`flex shrink-0 items-center justify-center bg-gradient-to-br font-display font-bold ${dims} ${workspaceTone(id)}`} aria-hidden="true">
      {workspaceInitials(name)}
    </span>
  );
}
