export function PageHeading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-2xl pt-4 pb-3">
      <h1 className="display-title">{title}</h1>
      <p className="mt-3 text-base text-muted-foreground">{children}</p>
    </div>
  );
}
