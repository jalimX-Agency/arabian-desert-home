import { PageHeader } from "@/components/admin/PageHeader";
import { SettingsNav } from "./SettingsNav";

/** Things set once and rarely touched, one page per subject. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader title="Paramètres" description="Ce que vous réglez une fois et changez rarement." />
      <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <SettingsNav />
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
