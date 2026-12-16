// Scoped to the buyer home. The shared SectionHeader remains unchanged.
export function HomeSectionHeader({ title, href, onClick }: { title: string; href?: string; onClick?: () => void }) {
  const content = (
    <>
      <h2 className="text-title-2">{title}</h2>
      {href && (
        <span aria-hidden="true" className="flex min-h-11 items-center text-caption text-muted-foreground">
          Все ›
        </span>
      )}
    </>
  );
  return href ? (
    <a
      className="bn-section-link flex items-center justify-between gap-3"
      href={href}
      aria-label={`Все ${title.toLocaleLowerCase("ru")}`}
      onClick={(event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (onClick) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      {content}
    </a>
  ) : (
    <div className="flex items-center justify-between gap-3">{content}</div>
  );
}
