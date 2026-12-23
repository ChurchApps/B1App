"use client";

import UserContext, { UserProvider } from "@/context/UserContext";
import { ApiHelper, Locale, UserHelper } from "@churchapps/apphelper";
import type { ErrorAppDataInterface, ErrorLogInterface, LoginResponseInterface } from "@churchapps/helpers";
import React, { useContext, useEffect } from "react";
import { ErrorHelper } from "@churchapps/apphelper";
import { ErrorMessages } from "@churchapps/apphelper";
import { EnvironmentHelper } from "@/helpers";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { CookieProviderWrapper } from "@/components/CookieProviderWrapper";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { labelLanguage } from "@/helpers/language";
import { setViewerLanguage } from "@/helpers/dateLocale";
import { LABELS_CHANGED } from "@/components/SkipLink";
import { useHashScroll } from "@/hooks/useHashScroll";
import { useParams, usePathname } from "next/navigation";
import { useCookies } from "react-cookie";
import { hydrateUserSession } from "@/app/[sdSlug]/mobile/hooks/hydrateUserSession";



if (typeof window !== "undefined") EnvironmentHelper.init();

// Restore the member's session from the jwt cookie written at login (website or /mobile)
// so website pages don't show them as logged out. Login/logout pages manage the cookie.
function WebsiteSessionRestore() {
  const context = useContext(UserContext);
  const params = useParams<{ sdSlug?: string }>();
  const pathname = usePathname() || "";
  const [cookies] = useCookies(["jwt"]);

  useEffect(() => {
    if (pathname.split("/").some(segment => segment === "login" || segment === "logout")) return;
    if (UserHelper.user?.id || !cookies.jwt) return;
    ApiHelper.postAnonymous("/users/login", { jwt: cookies.jwt }, "MembershipApi")
      .then((resp: LoginResponseInterface) => { if (resp?.user) return hydrateUserSession(resp, context, { sdSlug: params?.sdSlug }); })
      .catch(() => { /* expired or invalid jwt: stay anonymous */ });
  }, []);

  return null;
}

// embed: the /embed/* routes, framed by another website. They stay anonymous (no session restore, so a framed
// page never acts as the signed-in member) and carry no analytics.
// primaryColor: the church's saved website Primary color, so color="primary" buttons match the palette.
function ClientLayout({ children, embed = false, primaryColor }: { children: React.ReactNode; embed?: boolean; primaryColor?: string }) {
  const [errors, setErrors] = React.useState<string[]>([]);
  // Hold hydration until the labels are in. Swapping them in afterwards means remounting the page: every request made
  // twice, videos restarted and anything already typed lost.
  const labels = EnvironmentHelper.firstLabels();
  if (labels) React.use(labels);
  const [relabeled, setRelabeled] = React.useState(false);
  const [settled, setSettled] = React.useState(false);
  const location = (typeof (window) === "undefined") ? null : window.location;

  useEffect(() => {
    // The cached page is in English for everyone; a visitor who reads another language gets theirs by one remount.
    const pending = labelLanguage(navigator.language) === "en" ? EnvironmentHelper.lateLabels : EnvironmentHelper.initLocale();
    if (!pending) setSettled(true);
    else {
      pending.then(() => {
        setViewerLanguage(navigator.language);
        window.dispatchEvent(new Event(LABELS_CHANGED));
        setRelabeled(true);
        setSettled(true);
      });
    }
    // Error handling configuration
    ErrorHelper.init(getErrorAppData, customErrorHandler);
  }, []);

  useHashScroll(settled);


  const getErrorAppData = () => {
    const result: ErrorAppDataInterface = {
      churchId: UserHelper.currentUserChurch?.church?.id || "",
      userId: UserHelper.user?.id || "",
      originUrl: location?.toString() || "",
      application: "B1"
    };
    return result;
  };

  const customErrorHandler = (error: ErrorLogInterface) => {
    switch (error.errorType) {
      case "401": setErrors([Locale.label("common.accessDenied").replace("{}", error.message || "")]); break;
      case "500": setErrors([Locale.label("common.serverError").replace("{}", error.message || "")]); break;
    }
  };


  const mdTheme = React.useMemo(() => createTheme({
    palette: { ...(primaryColor ? { primary: { main: primaryColor } } : {}), secondary: { main: "#444444" } },
    components: {
      MuiTextField: {
        defaultProps: { margin: "normal" },
        styleOverrides: { root: { "& .MuiOutlinedInput-root": { backgroundColor: "rgba(255, 255, 255, 0.8)" } } }
      },
      MuiFormControl: { defaultProps: { margin: "normal" } },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            borderRadius: 6
          }
        }
      }
    },
    typography: { fontFamily: 'var(--bodyFont), "Roboto", "Helvetica", "Arial", sans-serif' },
    shape: { borderRadius: 6 }
  }), [primaryColor]);

  return (
    <CookieProviderWrapper>
      {!embed && <GoogleAnalytics />}
      <ThemeProvider theme={mdTheme}>
        <UserProvider>
          {!embed && <WebsiteSessionRestore />}
          <ErrorMessages errors={errors} />
          <React.Fragment key={relabeled ? "relabeled" : "as-sent"}>{children}</React.Fragment>
        </UserProvider>
      </ThemeProvider>
    </CookieProviderWrapper>
  );
}
export default ClientLayout;
