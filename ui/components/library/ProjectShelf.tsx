import type { ProjectInfo } from "@/services/editor";
import { clock } from "@/lib/utils";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const ProjectShelf = ({ projects, open }: { projects?: ProjectInfo[]; open: (id: string) => void }) => {
  if (!projects?.length) return null;
  return (
    <section>
      <h2 className="mb-4 text-lg font-bold">Your videos</h2>
      <ul className="flex flex-wrap items-end gap-5">
        {projects.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => open(p.id)} className="group flex flex-col gap-2.5 rounded-2xl text-left">
              <span className="relative block h-64 overflow-hidden rounded-2xl bg-secondary" style={{ aspectRatio: `${p.width} / ${p.height}` }}>
                <img src={`/media/${p.id}/poster.jpg`} alt="" className="size-full object-cover object-[50%_30%] transition-transform duration-500 group-hover:scale-[1.04]" />
                <span className="absolute bottom-2 left-2 rounded-full bg-now px-2.5 py-0.5 font-wide text-xs font-bold tabular-nums text-[#17211f]">{clock(p.seconds)}</span>
              </span>
              <span className="max-w-52 px-0.5">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block text-[13px] text-muted-foreground">{when(p.createdAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
