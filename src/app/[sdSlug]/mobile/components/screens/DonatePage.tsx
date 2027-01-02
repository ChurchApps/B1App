"use client";

import { Suspense, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Alert, Box, Button, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import CreditCardIcon from "@mui/icons-material/CreditCard";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ApiHelper,
  AppearanceHelper,
  CurrencyHelper,
  DateHelper,
  Locale,
  UniqueIdHelper,
  UserHelper
} from "@churchapps/apphelper";
import {
  RecurringDonations,
  PaymentMethods,
  SavedPaymentMethod,
  MultiGatewayDonationForm,
  getPaymentProvider
} from "@churchapps/apphelper/donations";
import type { PaymentGateway } from "@churchapps/apphelper/donations";
import { NonAuthDonationWrapper } from "@churchapps/apphelper/website";
import type {
  ChurchInterface,
  DonationInterface,
  PersonInterface
} from "@churchapps/helpers";
import { CampaignProgress } from "@/components/donate/CampaignProgress";
import { useMyDonationsWithPending } from "../../helpers/myRecords";
import UserContext from "@/context/UserContext";
import { ConfigurationInterface } from "@/helpers/ConfigHelper";
import { LoadErrorAlert } from "../LoadErrorAlert";
import { mobileTheme } from "../mobileTheme";
import { memberGivingYearLimit } from "../../helpers/givingYears";
import { currentStatementYear, parseStartMonth, statementYearLabel, statementYearOf } from "../../helpers/statementPeriod";
import { churchCurrency } from "../../helpers/churchCurrency";
import { BackVerb, BigNumber, FilterPills, PageHead, Plate, PlateSection, QuietEmpty, Row, RowList, StatusBadge, TextLink, useSliceView } from "../kit";
import { donationMethodLabel } from "@/helpers/valueLabels";

interface Props {
  config: ConfigurationInterface;
}

interface SubscriptionRow {
  id: string;
  plan?: { amount?: number; interval?: string; interval_count?: number; currency?: string };
  billing_cycle_anchor?: number;
  default_payment_method?: string;
  default_source?: string;
  funds?: { id: string; name: string; amount: number }[];
}

const tc = mobileTheme.colors;

// apphelper's InputBox/DisplayBox are Papers with their own padding + shadow; inside a plate section they read as nested cards.
const flatBoxes = {
  "& #donation-form, & #input-box, & #display-box": { boxShadow: "none", backgroundImage: "none", bgcolor: "transparent", p: 0, mb: 0 },
  "& #input-box-icon, & #display-box-icon": { display: "none" },
  "& #input-box-title, & #display-box-title": { ml: 0, fontSize: 12, lineHeight: "18px", fontWeight: 650, letterSpacing: "0.07em", textTransform: "uppercase", color: tc.eyebrow }
} satisfies SxProps<Theme>;

const campaignSx: SxProps<Theme> = {
  "&:empty": { display: "none" },
  "& [data-testid^='campaign-card-']": { border: 0, borderRadius: 0, p: 0, mb: 0, bgcolor: "transparent" },
  "& [data-testid^='campaign-card-'] + [data-testid^='campaign-card-']": { borderTop: `1px solid ${tc.border}`, mt: "18px", pt: "18px" }
};

const amountOf = (d: DonationInterface): number => d.fund?.amount ?? d.amount ?? 0;
const isPending = (d: DonationInterface) => d.status === "pending";

const Amount = ({ value, pending }: { value: string; pending?: boolean }) => (
  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px", flex: "none" }}>
    <Typography component="span" sx={{ fontSize: 15, fontWeight: 600, color: tc.text, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
    {pending && <StatusBadge tone="warn">{Locale.label("mobile.screens.pending")}</StatusBadge>}
  </Box>
);

function DonatePageInner({ config }: Props) {
  const context = useContext(UserContext);
  const personId = context?.userChurch?.person?.id || UserHelper.currentUserChurch?.person?.id;
  const church: ChurchInterface | undefined = config?.church;
  const churchLogo = AppearanceHelper.getLogo(config?.appearance, "", "", "#FFF");
  const queryClient = useQueryClient();
  const isAuthenticated = !!context?.user?.firstName && !UniqueIdHelper.isMissing(personId);
  // Recorded cash and check gifts don't need a payment gateway; only giving online does.
  const canGiveOnline = config?.allowDonations !== false;
  const donationsEnabled = isAuthenticated;
  const pathname = usePathname() || "/mobile/donate";
  const [view, setView] = useSliceView();
  const settings = config?.appearance as Record<string, unknown> | undefined;
  // Years here are statement years (B1Admin > Settings > Giving "Statement year starts in"), so each year matches its printed statement.
  const startMonth = parseStartMonth(settings?.statementYearStartMonth);
  const currentYear = currentStatementYear(startMonth);
  const yearLimit = memberGivingYearLimit(settings);
  const historyVisible = yearLimit > 0;
  const latestYear = Math.min(currentYear, yearLimit);
  const givingNote = String(settings?.givingNote ?? "").trim();

  const [message, setMessage] = useState<string | null>(null);
  const [historyYear, setHistoryYear] = useState<string>(String(latestYear));

  const { data: allDonations = [], isLoading: donationsLoading, isLoadingError: donationsFailed, refetch: refetchDonations } = useMyDonationsWithPending(personId, donationsEnabled);

  interface PaymentData {
    paymentMethods: SavedPaymentMethod[];
    customerId: string | null;
    person: PersonInterface | null;
    currency: string;
    paymentGateways: PaymentGateway[];
  }

  const { data: paymentData, isLoading: isMethodsLoading, isLoadingError: methodsFailed, refetch: refetchMethods } = useQuery<PaymentData>({
    queryKey: ["donate-payment-data", personId],
    queryFn: async () => {
      const gateways: PaymentGateway[] = await ApiHelper.get("/gateways", "GivingApi");
      if (!gateways?.length) {
        // No provider: churches that record gifts by hand still have a church currency setting.
        const settings: Record<string, string> = (church?.id && await ApiHelper.getAnonymous("/settings/public/" + church.id, "MembershipApi").catch((): null => null)) || {};
        return { paymentMethods: [], customerId: null, person: null, currency: churchCurrency(gateways, settings), paymentGateways: [] };
      }
      const [methodsResult, personResult] = await Promise.all([
        ApiHelper.get("/paymentmethods/personid/" + personId, "GivingApi") as Promise<{ provider?: string; customerId?: string }[]>,
        ApiHelper.get("/people/" + personId, "MembershipApi") as Promise<PersonInterface>
      ]);
      const pms: SavedPaymentMethod[] = [];
      let customerId: string | null = null;
      if (Array.isArray(methodsResult)) {
        for (const pm of methodsResult) {
          if (getPaymentProvider(pm.provider).capabilities.savedCard) pms.push(new SavedPaymentMethod(pm));
          if (pm.customerId && !customerId) customerId = pm.customerId;
        }
      }
      return { paymentMethods: pms, customerId, person: personResult || null, currency: churchCurrency(gateways), paymentGateways: gateways };
    },
    enabled: donationsEnabled && canGiveOnline,
    // Always refetch on mount — never serve stale financial state.
    staleTime: 0
  });

  // Exchange rates for the church currency, fetched and cached by the Api. Gifts keep their own currency in the
  // list; only the year totals are converted, and the rates are never supplied by the browser.
  const { data: exchangeRates = {} } = useQuery<Record<string, number>>({
    queryKey: ["donate-exchange-rates", personId],
    queryFn: async () => {
      const table = await ApiHelper.get("/donations/exchange-rates", "GivingApi");
      return table?.rates || {};
    },
    enabled: donationsEnabled
  });

  const paymentMethods = paymentData?.paymentMethods ?? null;
  const customerId = paymentData?.customerId ?? null;
  const person = paymentData?.person ?? null;
  const pageCurrency = paymentData?.currency ?? "usd";
  const paymentGateways = paymentData?.paymentGateways ?? [];

  const { data: subscriptions = [], isLoadingError: subscriptionsFailed, refetch: refetchSubscriptions } = useQuery<SubscriptionRow[]>({
    queryKey: ["donate-subscriptions", customerId],
    queryFn: async () => {
      if (!customerId) return [];
      const subResult: { data?: SubscriptionRow[] } = await ApiHelper.get(
        "/customers/" + customerId + "/subscriptions",
        "GivingApi"
      );
      const rows: SubscriptionRow[] = subResult?.data || [];
      return Promise.all(
        rows.map(async (s): Promise<SubscriptionRow> => {
          const funds: SubscriptionRow["funds"] = await ApiHelper.get(
            "/subscriptionfunds?subscriptionId=" + s.id,
            "GivingApi"
          );
          return { ...s, funds };
        })
      );
    },
    enabled: donationsEnabled && !!customerId,
    staleTime: 0
  });

  // Totals also need the church currency, which comes with the payment data.
  const totalsFailed = donationsFailed || methodsFailed;
  const totalsLoading = donationsLoading || isMethodsLoading;
  const retryTotals = () => {
    if (donationsFailed) void refetchDonations();
    if (methodsFailed) void refetchMethods();
  };
  const recurringFailed = methodsFailed || subscriptionsFailed;
  const retryRecurring = () => void (methodsFailed ? refetchMethods() : refetchSubscriptions());

  const handleDataUpdate = (msg?: string) => {
    setMessage(msg || null);
    setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ["donations", personId] });
      queryClient.invalidateQueries({ queryKey: ["donate-payment-data", personId] });
      queryClient.invalidateQueries({ queryKey: ["donate-subscriptions", customerId] });
    }, 2000);
  };

  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), 5000);
    return () => window.clearTimeout(id);
  }, [message]);

  const toChurchCurrency = (d: DonationInterface) =>
    CurrencyHelper.convertAmount(amountOf(d), d.currency || pageCurrency, pageCurrency, exchangeRates);
  const isConvertedGift = (d: DonationInterface) => {
    const giftCurrency = (d.currency || pageCurrency).toUpperCase();
    return giftCurrency !== pageCurrency.toUpperCase() && !!exchangeRates[giftCurrency];
  };
  const giftYear = (d: DonationInterface) => statementYearOf(DateHelper.toDate(d.donationDate), startMonth) ?? 0;
  const donations = useMemo(() => allDonations.filter((d) => giftYear(d) <= yearLimit), [allDonations, yearLimit, startMonth]);

  const sortedDonations = useMemo(
    () => [...donations].sort((a, b) => DateHelper.toDate(b.donationDate).getTime() - DateHelper.toDate(a.donationDate).getTime()),
    [donations]
  );

  // A pending gift is not money received yet, so it is only counted as pending.
  const summarize = (list: DonationInterface[]) => {
    const received = list.filter((d) => !isPending(d));
    return {
      total: received.reduce((sum, d) => sum + toChurchCurrency(d), 0),
      count: received.length,
      pending: list.length - received.length,
      isConverted: received.some(isConvertedGift)
    };
  };

  const ytd = useMemo(
    () => summarize(donations.filter((d) => giftYear(d) === latestYear)),
    [donations, pageCurrency, exchangeRates, latestYear, startMonth]
  );

  const years = useMemo(() => {
    const set = new Set<number>([latestYear]);
    donations.forEach((d) => set.add(giftYear(d)));
    return [...set].sort((a, b) => b - a);
  }, [donations, latestYear, startMonth]);

  const historyDonations = useMemo(
    () => (historyYear === "all" ? sortedDonations : sortedDonations.filter((d) => String(giftYear(d)) === historyYear)),
    [sortedDonations, historyYear, startMonth]
  );
  const history = useMemo(() => summarize(historyDonations), [historyDonations, pageCurrency, exchangeRates]);

  const giftsLabel = (n: number) => (n === 1 ? Locale.label("mobile.giving.giftCountOne") : Locale.label("mobile.giving.giftCount")).replace("{}", String(n));

  const getSubPaymentMethod = (sub: SubscriptionRow) => {
    const pm = (paymentMethods || []).find(
      (p) => p.id === (sub.default_payment_method || sub.default_source)
    );
    if (!pm) return Locale.label("mobile.screens.paymentMethodNotFound");
    return `${pm.name} ****${pm.last4 || ""}`;
  };

  const handlePrintStatement = (year?: string) => {
    if (typeof window === "undefined") return;
    window.open("/mobile/donate/print" + (year ? "?year=" + year : ""), "_blank", "noopener,noreferrer");
  };

  const sliceHref = (slice: string) => `${pathname}?view=${slice}`;
  const backToGiving = <BackVerb label={Locale.label("mobile.giving.backToGiving")} href={pathname} />;
  const noteSection = givingNote && (
    <PlateSection>
      <Typography data-testid="giving-note" sx={{ fontSize: 14, color: tc.textSecondary, whiteSpace: "pre-line" }}>{givingNote}</Typography>
    </PlateSection>
  );
  const messageAlert = message && (
    <Alert severity="success" sx={{ mx: { xs: "12px", md: 0 }, mb: "12px", borderRadius: "10px" }}>{message}</Alert>
  );

  if (!canGiveOnline && !isAuthenticated) {
    return (
      <Box>
        <PageHead title={Locale.label("mobile.screenTitles.donation")} />
        <Plate>
          <PlateSection>
            <Typography sx={{ fontSize: 15, fontWeight: 600, color: tc.text }}>{Locale.label("mobile.screens.givingNotSetUp")}</Typography>
            <QuietEmpty>{Locale.label("mobile.screens.givingNotSetUpBody")}</QuietEmpty>
          </PlateSection>
        </Plate>
      </Box>
    );
  }

  const donationRow = (d: DonationInterface, i: number) => {
    const method = d.method;
    const methodDetails = d.methodDetails;
    const subtitle = DateHelper.prettyDate(DateHelper.toDate(d.donationDate)) + (method ? ` · ${donationMethodLabel(method)}${methodDetails ? ` - ${methodDetails}` : ""}` : "");
    // An In-Kind gift recorded with no amount shows only its item, never $0.00.
    const noAmount = method === "In-Kind" && !amountOf(d);
    return (
      <Row
        key={d.id || i}
        title={d.fund?.name || "—"}
        subtitle={subtitle}
        trailing={noAmount ? undefined : <Amount value={CurrencyHelper.formatCurrencyWithLocale(amountOf(d), d.currency || pageCurrency)} pending={isPending(d)} />}
      />
    );
  };

  if (!isAuthenticated) {
    return (
      <Box>
        <PageHead
          title={Locale.label("mobile.screenTitles.donation")}
          lede={Locale.label("mobile.screens.supportChurch").replace("{}", church?.name || Locale.label("mobile.screens.ourChurch"))}
        />
        {messageAlert}
        <Plate>
          <PlateSection sx={flatBoxes}>
            {church?.id
              ? <NonAuthDonationWrapper churchId={church.id} showHeader={false} churchLogo={churchLogo} mainContainerCssProps={{ sx: { boxShadow: "none", padding: 0 } }} />
              : <QuietEmpty>{Locale.label("mobile.screens.unableToLoadChurch")}</QuietEmpty>}
          </PlateSection>
          <PlateSection>
            <Typography sx={{ fontSize: 14, color: tc.textSecondary }}>
              {Locale.label("mobile.screens.alreadyHaveAccount")}{" "}
              <TextLink href="/mobile/login?returnUrl=/mobile/donate">{Locale.label("mobile.screens.signInToManageGifts")}</TextLink>
            </Typography>
          </PlateSection>
        </Plate>
      </Box>
    );
  }

  if (view === "give" && canGiveOnline) {
    return (
      <Box>
        {backToGiving}
        <PageHead title={Locale.label("mobile.giving.give")} />
        {messageAlert}
        <Plate>
          {noteSection}
          <PlateSection sx={flatBoxes}>
            {isMethodsLoading
              ? <QuietEmpty>{Locale.label("mobile.screens.loadingForm")}</QuietEmpty>
              : methodsFailed ? <LoadErrorAlert onRetry={() => refetchMethods()} /> : (
                // The slice can open on cached methods; remount when the refetch changes them so the form picks its default again.
                <MultiGatewayDonationForm
                  key={(paymentMethods || []).map((pm) => pm.id).join(",")}
                  person={person!}
                  customerId={customerId!}
                  paymentMethods={paymentMethods || []}
                  paymentGateways={paymentGateways}
                  donationSuccess={handleDataUpdate}
                  church={church!}
                  churchLogo={churchLogo}
                />
              )}
          </PlateSection>
        </Plate>
      </Box>
    );
  }

  if (view === "manage" && canGiveOnline) {
    return (
      <Box>
        {backToGiving}
        <PageHead title={Locale.label("mobile.giving.manageTitle")} />
        {messageAlert}
        <Plate>
          {isMethodsLoading
            ? <PlateSection><QuietEmpty>{Locale.label("mobile.screens.loading")}</QuietEmpty></PlateSection>
            : methodsFailed ? <PlateSection><LoadErrorAlert onRetry={() => refetchMethods()} /></PlateSection> : (
              <>
                {subscriptionsFailed && <PlateSection title={Locale.label("mobile.screens.recurring")}><LoadErrorAlert onRetry={() => refetchSubscriptions()} /></PlateSection>}
                {subscriptions.length > 0 && (
                  <PlateSection sx={{ ...flatBoxes, "& #display-box-content": { overflowX: "auto !important" }, "& .MuiTable-root": { minWidth: 600 } }}>
                    <RecurringDonations customerId={customerId!} paymentMethods={paymentMethods || []} appName="B1App" dataUpdate={handleDataUpdate} />
                  </PlateSection>
                )}
                <PlateSection sx={flatBoxes}>
                  <PaymentMethods person={person!} customerId={customerId!} paymentMethods={paymentMethods || []} appName="B1App" dataUpdate={handleDataUpdate} />
                </PlateSection>
              </>
            )}
        </Plate>
      </Box>
    );
  }

  if (view === "history" && historyVisible) {
    const months: { key: string; label: string; items: DonationInterface[] }[] = [];
    historyDonations.forEach((d) => {
      const dt = DateHelper.toDate(d.donationDate);
      const key = `${dt.getFullYear()}-${dt.getMonth()}`;
      let group = months[months.length - 1];
      if (!group || group.key !== key) {
        group = { key, label: dt.toLocaleDateString(undefined, historyYear === "all" ? { month: "long", year: "numeric" } : { month: "long" }), items: [] };
        months.push(group);
      }
      group.items.push(d);
    });
    const yearOptions = [...years.map((y) => ({ value: String(y), label: statementYearLabel(y, startMonth) })), { value: "all", label: Locale.label("mobile.giving.allYears") }];
    return (
      <Box>
        {backToGiving}
        <PageHead title={Locale.label("mobile.screens.tabHistory")} />
        <Plate>
          {noteSection}
          <PlateSection>
            <FilterPills options={yearOptions} value={historyYear} onChange={setHistoryYear} label={Locale.label("mobile.giving.years")} />
            {totalsLoading
              ? <QuietEmpty sx={{ mt: "14px" }}>{Locale.label("mobile.screens.loading")}</QuietEmpty>
              : totalsFailed ? <Box sx={{ mt: "14px" }}><LoadErrorAlert onRetry={retryTotals} /></Box> : (
                <Box sx={{ mt: "14px", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                  <Box>
                    <Box data-testid="giving-period-total"><BigNumber>{CurrencyHelper.formatCurrencyWithLocale(history.total, pageCurrency)}</BigNumber></Box>
                    <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>
                      {giftsLabel(history.count)}{history.pending > 0 && ` · ${Locale.label("mobile.giving.pendingCount").replace("{}", String(history.pending))}`}
                    </Typography>
                    {history.isConverted && (
                      <Typography data-testid="giving-period-converted-note" sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label("mobile.screens.convertedAtCurrentRates")}</Typography>
                    )}
                  </Box>
                  {historyYear !== "all" && history.count > 0 && (
                    <TextLink onClick={() => handlePrintStatement(historyYear)}>{Locale.label("mobile.screens.printStatement")}</TextLink>
                  )}
                </Box>
              )}
          </PlateSection>
          {!donationsLoading && !donationsFailed && historyDonations.length === 0 && (
            <PlateSection><QuietEmpty>{Locale.label("mobile.screens.noRecentTransactions")}</QuietEmpty></PlateSection>
          )}
          {months.map((m) => (
            <PlateSection key={m.key} title={m.label}>
              <RowList>{m.items.map(donationRow)}</RowList>
            </PlateSection>
          ))}
        </Plate>
      </Box>
    );
  }

  const recent = sortedDonations.slice(0, 3);

  return (
    <Box>
      <PageHead title={Locale.label("mobile.screenTitles.donation")} lede={church?.name}>
        {canGiveOnline && <Button variant="contained" onClick={() => setView("give")}>{Locale.label("mobile.giving.give")}</Button>}
        {donations.some((d) => !isPending(d)) && <Button variant="outlined" onClick={() => handlePrintStatement(String(latestYear))}>{Locale.label("mobile.screens.printStatement")}</Button>}
      </PageHead>
      {messageAlert}
      <Plate>
        {noteSection}
        {!canGiveOnline && (
          <PlateSection><QuietEmpty>{Locale.label("mobile.screens.onlineGivingNotSetUp")}</QuietEmpty></PlateSection>
        )}
        {historyVisible && (
          <PlateSection title={statementYearLabel(latestYear, startMonth)} action={<TextLink href={sliceHref("history")}>{Locale.label("mobile.giving.allHistory")}</TextLink>}>
            {totalsLoading ? <QuietEmpty>{Locale.label("mobile.screens.loading")}</QuietEmpty> : totalsFailed ? <LoadErrorAlert onRetry={retryTotals} /> : (<>
              <Box data-testid="giving-ytd-total"><BigNumber>{CurrencyHelper.formatCurrencyWithLocale(ytd.total || 0, pageCurrency)}</BigNumber></Box>
              <Typography sx={{ fontSize: 13.5, color: tc.textSecondary }}>
                {latestYear === currentYear
                  ? (ytd.count === 1 ? Locale.label("mobile.screens.totalThisYearGift") : Locale.label("mobile.screens.totalThisYearGifts")).replace("{}", String(ytd.count))
                  : giftsLabel(ytd.count)}
              </Typography>
              {ytd.isConverted && (
                <Typography data-testid="giving-ytd-converted-note" sx={{ fontSize: 13.5, color: tc.textSecondary }}>{Locale.label("mobile.screens.convertedAtCurrentRates")}</Typography>
              )}
            </>)}
          </PlateSection>
        )}

        {canGiveOnline && <PlateSection title={Locale.label("mobile.screens.recurring")} action={<TextLink href={sliceHref("manage")}>{Locale.label("mobile.screens.tabManage")}</TextLink>}>
          {recurringFailed ? <LoadErrorAlert onRetry={retryRecurring} /> : subscriptions.length === 0
            ? <QuietEmpty>{Locale.label("mobile.giving.noRecurring")}</QuietEmpty>
            : (
              <RowList>
                {subscriptions.map((sub) => {
                  const intervalCount = sub.plan?.interval_count || 1;
                  const every = Locale.label(`mobile.giving.every.${sub.plan?.interval || "month"}${intervalCount > 1 ? "" : "One"}`).replace("{}", String(intervalCount));
                  const subCurrency = sub.plan?.currency || pageCurrency;
                  const funds = (sub.funds || []).map((f) => f.name).join(", ");
                  return (
                    <Row
                      key={sub.id}
                      title={CurrencyHelper.formatCurrencyWithLocale((sub.plan?.amount || 0) / 100, subCurrency) + (funds ? ` · ${funds}` : "")}
                      subtitle={`${every} · ${getSubPaymentMethod(sub)}`}
                    />
                  );
                })}
              </RowList>
            )}
        </PlateSection>}

        {historyVisible && (
          <PlateSection
            title={Locale.label("mobile.screens.recentActivity")}
            action={canGiveOnline && recent.length > 0 && <TextLink onClick={() => setView("give")}>{Locale.label("mobile.giving.repeatLastGift")}</TextLink>}
          >
            {donationsLoading && <QuietEmpty>{Locale.label("mobile.screens.loading")}</QuietEmpty>}
            {donationsFailed && <LoadErrorAlert onRetry={() => refetchDonations()} />}
            {!donationsLoading && !donationsFailed && recent.length === 0 && <QuietEmpty>{Locale.label("mobile.screens.donationsWillAppear")}</QuietEmpty>}
            {recent.length > 0 && <RowList>{recent.map(donationRow)}</RowList>}
          </PlateSection>
        )}

        {canGiveOnline && <PlateSection title={Locale.label("mobile.giving.paymentMethods")} action={<TextLink href={sliceHref("manage")}>{Locale.label("mobile.screens.tabManage")}</TextLink>}>
          {isMethodsLoading && <QuietEmpty>{Locale.label("mobile.screens.loading")}</QuietEmpty>}
          {methodsFailed && <LoadErrorAlert onRetry={() => refetchMethods()} />}
          {!isMethodsLoading && !methodsFailed && !paymentMethods?.length && <QuietEmpty>{Locale.label("mobile.giving.noPaymentMethods")}</QuietEmpty>}
          {!!paymentMethods?.length && (
            <RowList>
              {paymentMethods.map((pm) => (
                <Row
                  key={pm.id}
                  leading={pm.type === "bank" ? <AccountBalanceIcon sx={{ color: tc.textSecondary }} /> : <CreditCardIcon sx={{ color: tc.textSecondary }} />}
                  title={pm.type === "paypal" ? (pm.email || pm.name) : `${pm.name || ""} ****${pm.last4 || ""}`}
                  subtitle={pm.exp_month && pm.exp_year ? `${String(pm.exp_month).padStart(2, "0")}/${String(pm.exp_year).slice(-2)}` : undefined}
                />
              ))}
            </RowList>
          )}
        </PlateSection>}

        {church?.id && (
          <PlateSection sx={campaignSx}>
            <CampaignProgress churchId={church.id} isAuthenticated={isAuthenticated} currency={pageCurrency} />
          </PlateSection>
        )}
      </Plate>
    </Box>
  );
}

export const DonatePage = (props: Props) => (
  <Suspense>
    <DonatePageInner {...props} />
  </Suspense>
);
