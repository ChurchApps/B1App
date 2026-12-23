import { Layout } from "@/components";
import { LogoutPage } from "@churchapps/apphelper/login";
import { LogoutCaches } from "./LogoutCaches";

export const dynamic = "force-dynamic";

export default function Logout() {
  return (
    <Layout withoutNavbar>
      <LogoutCaches />
      <LogoutPage />
    </Layout>
  );
}
