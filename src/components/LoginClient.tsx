"use client";

import { useContext, useEffect, useLayoutEffect, useState } from "react";
import { Alert, type PaperProps } from "@mui/material";
import { Locale } from "@churchapps/apphelper";
import { Layout } from "@/components";
import { LoginPage } from "@churchapps/apphelper/login";
import UserContext from "@/context/UserContext";
import { PersonHelper } from "@/helpers";
import { useRouter, useSearchParams } from "next/navigation";

interface Props {
  showLogo?: boolean;
  redirectAfterLogin?: string;
  loginContainerCssProps?: PaperProps;
  keyName?: string;
}

export function LoginClient({ showLogo, redirectAfterLogin, loginContainerCssProps, keyName }: Props) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const context = useContext(UserContext);
  // Read synchronously (this component is ssr:false) so LoginPage's mount-time init sees an existing session's jwt.
  const [cookies] = useState<Record<string, string>>(() => {
    const cookieObj: Record<string, string> = {};
    document.cookie.split(";").forEach(cookie => {
      const [key, value] = cookie.trim().split("=");
      if (key && value) {
        cookieObj[key] = value;
      }
    });
    return cookieObj;
  });

  const handleRedirect = (url: string) => {
    PersonHelper.person = context!.person;
    let target = "/";
    try { if (new URL(url, window.location.origin).origin === window.location.origin) target = url; } catch { /* invalid URL */ }
    // LoginPage awaits this callback, so a thrown NEXT_REDIRECT from redirect() would be caught as a login error.
    router.push(target);
  };

  const [queryJwt] = useState(() => searchParams.get("jwt") || "");
  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("jwt")) return;
    params.delete("jwt");
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash);
  }, []);

  const [hashJwt, setHashJwt] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const fromHash = params.get("jwt") || "";
    if (fromHash) {
      setHashJwt(fromHash);
      const clean = window.location.pathname + window.location.search;
      window.history.replaceState(null, "", clean);
    }
  }, []);
  const jwt = hashJwt || queryJwt || cookies.jwt;

  return (
    <Layout withoutNavbar>


      {process.env.NEXT_PUBLIC_STAGE === "demo" && (<Alert severity="error" style={{ marginTop: 0 }}>
        <b>{Locale.label("loginClient.demoTitle")}</b> {Locale.label("loginClient.demoBody")}<br />
        {Locale.label("loginClient.demoCredentials")}
      </Alert>)}
      <LoginPage
        auth={searchParams.get("auth") || ""}
        context={context!}
        jwt={jwt}
        appName="B1"
        showLogo={showLogo}
        loginContainerCssProps={loginContainerCssProps}
        keyName={keyName}
        returnUrl={searchParams.get("returnUrl") || redirectAfterLogin || "/mobile"}
        handleRedirect={handleRedirect}
        defaultEmail={process.env.NEXT_PUBLIC_STAGE === "demo" ? "demo@b1.church" : undefined}
        defaultPassword={process.env.NEXT_PUBLIC_STAGE === "demo" ? "password" : undefined}
        showFooter={true}
        containerStyle={{ paddingBottom: 96 }}
      />

    </Layout>
  );
}
