import { ThemeToggle } from "@/components/general/ThemeToggle";

export const LibraryHeader = () => (
  <header className="flex items-start justify-between gap-6 pt-8">
    <h1 className="max-w-3xl font-wide text-[clamp(2.4rem,6vw,4.6rem)] font-extrabold leading-[1.02] tracking-[-0.01em]">
      {/* Set the way you'd say it: slow words wide, quick words narrow. */}
      <span className="block"><span style={{ fontStretch: "66%" }}>Say it </span><span style={{ fontStretch: "150%" }}>once.</span></span>
      <span className="block"><span style={{ fontStretch: "60%" }}>Edit the </span><span style={{ fontStretch: "130%" }}>words.</span></span>
    </h1>
    <ThemeToggle />
  </header>
);
