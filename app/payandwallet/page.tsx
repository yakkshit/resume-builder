import { redirect } from "next/navigation";

export default function PayAndWalletRedirectPage() {
  redirect("/profile?tab=usage");
}
