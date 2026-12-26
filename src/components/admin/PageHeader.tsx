/** Same top of page everywhere in the admin: title, one line of help, actions on the right. */
export function PageHeader({ title, description, children, section }: {
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** A part of a page that already has its own title. */
  section?: boolean;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {section
          ? <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>
          : <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">{title}</h1>}
        {description && <p className="mt-1 max-w-2xl text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
