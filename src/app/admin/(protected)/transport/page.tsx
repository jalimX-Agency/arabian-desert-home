import { redirect } from "next/navigation";

/** Moved into the settings; kept for bookmarks. */
export default function TransportMoved() {
  redirect("/admin/parametres/transport");
}
