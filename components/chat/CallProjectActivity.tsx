"use client";
import { useEffect, useState } from "react";

type Project = { id: string; title: string; project_type: string; status: string; updated_at: string };
type Version = { id: string; label: string; version_number: number };

export default function CallProjectActivity() {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, select] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (!document.hidden) {
        try {
          const options = { credentials: "same-origin", cache: "no-store", signal: controller.signal } as const;
          const response = await fetch("/api/projects", options);
          if (!response.ok) throw new Error("Project activity is unavailable.");
          const data = await response.json() as { projects: Project[] };
          const current = data.projects.filter(project => ["website", "app", "game"].includes(project.project_type));
          if (controller.signal.aborted) return;
          setProjects(current);
          if (selected && current.some(project => project.id === selected)) {
            const response = await fetch(`/api/projects/${encodeURIComponent(selected)}/versions`, options);
            if (!response.ok) throw new Error("Saved checkpoints are unavailable.");
            const data = await response.json() as { versions: Version[] };
            if (controller.signal.aborted) return;
            setVersions(data.versions.slice(0, 3));
          }
          setStatus("");
        } catch (error) {
          if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "Project activity is unavailable.");
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 15000);
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [open, selected]);

  const project = projects.find(project => project.id === selected);
  return <details className="klin-call-project" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Project activity</summary>
    <label>Project <select value={selected} onChange={event => { select(event.target.value); setVersions([]); }}>
      <option value="">Select a project</option>
      {projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
    </select></label>
    {project && <p>{project.status} · Updated {new Date(project.updated_at).toLocaleTimeString()}</p>}
    {versions.length > 0 && <ul>{versions.map(version => <li key={version.id}>Version {version.version_number} · {version.label}</li>)}</ul>}
    {status && <p role="status">{status}</p>}
  </details>;
}
