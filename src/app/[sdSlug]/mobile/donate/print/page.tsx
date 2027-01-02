"use client";
import React, { useContext, useEffect, useState } from "react";
import UserContext from "@/context/UserContext";
import { AuthGuard } from "@/components/AuthGuard";
import type { DonationInterface, FundDonationInterface, FundInterface } from "@churchapps/helpers";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { ArrayHelper, CurrencyHelper, DateHelper } from "@churchapps/helpers";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { loadChurchAppearance } from "../../loadChurchAppearance";
import { memberGivingYearLimit } from "../../helpers/givingYears";
import { currentStatementYear, parseStartMonth, statementRangeDates, statementYearLabel, statementYearOf } from "../../helpers/statementPeriod";
import { donationMethodLabel } from "@/helpers/valueLabels";

type Params = Promise<{ sdSlug: string; }>;

const DEFAULT_ACCENT = "#1565C0";

export default function PrintPage({ params }: { params: Params }) {
  const router = useRouter();
  const [sdSlug, setSdSlug] = useState<string>("");
  const [accentColor, setAccentColor] = useState<string>(DEFAULT_ACCENT);
  const searchparams = useSearchParams();
  const yearParam = parseInt(searchparams.get("year") || "", 10);
  const prevParam = searchparams.get("prev") === "1";
  // Statement years follow the church's "Statement year starts in" month (January unless set), read with the settings.
  const [startMonth, setStartMonth] = useState<number>(1);
  const pickYear = (month: number) => {
    const thisYear = currentStatementYear(month);
    if (yearParam > 1900 && yearParam <= thisYear) return yearParam;
    return prevParam ? thisYear - 1 : thisYear;
  };
  const currYear = pickYear(startMonth);
  const yearLabel = statementYearLabel(currYear, startMonth);
  const context = useContext(UserContext);

  useEffect(() => {
    params.then(({ sdSlug }) => setSdSlug(sdSlug));
  }, [params]);

  useEffect(() => {
    if (!sdSlug) return;
    loadChurchAppearance(sdSlug).then((app) => {
      if (app?.primaryColor) setAccentColor(app.primaryColor);
    });
  }, [sdSlug]);

  const [funds, setFunds] = useState<FundInterface[]>([]);
  const [fundDonations, setFundDonations] = useState<FundDonationInterface[]>([]);
  const [donations, setDonations] = useState<DonationInterface[]>([]);
  const [currency, setCurrency] = useState<string>("usd");
  const [churchSettings, setChurchSettings] = useState<Record<string, string>>({});
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
  const [blocked, setBlocked] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [logoReady, setLogoReady] = useState(false);

  // Wait for the church logo before printing so it isn't blank on paper, same as B1Admin's usePrintLogo.
  const preloadLogo = (url: string) => {
    if (!url) { setLogoReady(true); return; }
    const img = new Image();
    img.onload = () => setLogoReady(true);
    img.onerror = () => setLogoReady(true);
    img.src = url;
    setTimeout(() => setLogoReady(true), 3000);
  };


  const loadData = async () => {
    const churchId = context?.userChurch?.church?.id;
    const settings: Record<string, string> = (churchId && await ApiHelper.get("/settings/public/" + churchId, "MembershipApi").catch((): null => null)) || {};
    setChurchSettings(settings);
    const month = parseStartMonth(settings.statementYearStartMonth);
    const year = pickYear(month);
    setStartMonth(month);
    if (settings.currency) setCurrency(settings.currency.toLowerCase());
    preloadLogo(settings.logoLight || "");
    if (year > memberGivingYearLimit(settings)) {
      setBlocked(true);
      return;
    }
    const requests = [
      ApiHelper.get("/funds", "GivingApi").then((f: FundInterface[]) => { setFunds(f); }),
      ApiHelper.get("/fundDonations/my", "GivingApi").then((fd: FundDonationInterface[]) => { setFundDonations(fd); }),
      ApiHelper.get("/gateways", "GivingApi").then((gws: { currency?: string }[]) => {
        if (Array.isArray(gws) && gws[0]?.currency) setCurrency(gws[0].currency);
      }),
      ApiHelper.get("/donations/exchange-rates", "GivingApi").then((table: { rates?: Record<string, number> }) => { setExchangeRates(table?.rates || {}); }).catch(() => {}),
      ApiHelper.get("/donations/my", "GivingApi").then((d: DonationInterface[]) => {
        const result: DonationInterface[] = [];
        d.forEach((don: DonationInterface) => {
          if (statementYearOf(DateHelper.toDate(don.donationDate), month) === year) result.push(don);
        });
        setDonations(result);
      })
    ];
    await Promise.allSettled(requests);
    setDataLoaded(true);
  };

  useEffect(() => {
    if (!dataLoaded || !logoReady) return;
    const t = setTimeout(() => {
      window.print();
      if (window.history.length > 1) router.back();
      else window.close();
    }, 300);
    return () => clearTimeout(t);
  }, [dataLoaded, logoReady]);

  const toStatementCurrency = (amount: number, donation: DonationInterface) =>
    CurrencyHelper.convertAmount(amount, donation?.currency || currency, currency, exchangeRates);

  const getDate = () => {
    const date = DateHelper.prettyDate(new Date());
    const time = DateHelper.prettyTime(new Date());
    const dateTime = `${date} ${time}`;
    return dateTime;
  };

  const getTotalContributions = () => {
    let result = 0;
    fundDonations.forEach((d) => {
      const donation = ArrayHelper.getOne(donations, "id", d.donationId);
      if (donation) {
        result += toStatementCurrency(d.amount || 0, donation);
      }
    });
    return CurrencyHelper.formatCurrencyWithLocale(result, currency);
  };

  const getFundArray = () => {
    const result: { fund: string; amount: number }[] = [];
    fundDonations.forEach((fd) => {
      const fund = ArrayHelper.getOne(funds, "id", fd.fundId);
      const donation = ArrayHelper.getOne(donations, "id", fd.donationId);
      if (donation) {

        result.push({ fund: fund?.name || "", amount: toStatementCurrency(fd.amount || 0, donation) });
      }
    });
    return result;
  };

  // The Memo column only appears when a gift that year has one, so other statements keep their layout.
  const showMemo = fundDonations.some((fd) => !!(ArrayHelper.getOne(donations, "id", fd.donationId) as DonationInterface | null)?.memo);

  const tableDonations = () => {
    const result: React.ReactElement[] = [];
    fundDonations.forEach((fd) => {
      const donation: DonationInterface | null = ArrayHelper.getOne(donations, "id", fd.donationId);
      const fund = ArrayHelper.getOne(funds, "id", fd.fundId);
      if (donation) {
        // An In-Kind gift recorded with no amount prints the item and leaves the value to the donor.
        const noAmount = donation.method === "In-Kind" && !fd.amount;
        // A check prints its number; card digits and transaction ids stay off the statement.
        const details = donation.method === "Check" ? donation.methodDetails?.trim() : noAmount ? donation.methodDetails : "";
        result.push(<tr key={fd.id || fd.donationId} style={{ height: "28px" }}>
          <td style={{ borderBottom: "2px solid var(--print-accent)", borderRight: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "20%", paddingLeft: "5px" }}>{DateHelper.prettyDate(DateHelper.toDate(donation.donationDate))}</td>
          <td style={{ borderBottom: "2px solid var(--print-accent)", borderRight: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "15%", paddingLeft: "5px" }}>{[donationMethodLabel(donation.method), details].filter(Boolean).join(" - ")}</td>
          <td style={{ borderBottom: "2px solid var(--print-accent)", borderRight: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: showMemo ? "20%" : "45%", paddingLeft: "5px" }}>{fund?.name}</td>
          {showMemo && <td data-testid="statement-memo" style={{ borderBottom: "2px solid var(--print-accent)", borderRight: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "25%", paddingLeft: "5px" }}>{donation.memo}</td>}
          <td style={{ borderBottom: "2px solid var(--print-accent)", borderLeft: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "right", width: "20%", paddingRight: "5px" }}>{noAmount ? "" : CurrencyHelper.formatCurrencyWithLocale(fd.amount || 0, donation?.currency || currency)}</td>
        </tr>);
      }
    });
    return result;
  };

  const tableFundTotal = () => {
    const fundArray = getFundArray();
    const result: { fund: string; total: number }[] = [];
    fundArray.forEach((fd) => {
      const existing = ArrayHelper.getOne(result, "fund", fd.fund);
      if (existing) {
        existing.total += fd.amount;
      } else {
        result.push({ fund: fd.fund, total: fd.amount });
      }
    });
    const tableValues: React.ReactElement[] = [];

    result.filter((tv) => tv.total).forEach((tv) => {
      tableValues.push(<tr key={tv.fund} style={{ height: "24px" }}>
        <td style={{ borderBottom: "2px solid var(--print-accent)", borderRight: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "70%", paddingLeft: "5px" }}>{tv.fund}</td>
        <td style={{ borderBottom: "2px solid var(--print-accent)", borderLeft: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "right", width: "30%", paddingRight: "5px" }}>{CurrencyHelper.formatCurrencyWithLocale(tv.total, currency)}</td>
      </tr>);
    });
    return tableValues;
  };

  // ponytail: duplicate of B1Admin's GivingStatementDocument legal block. Ceiling: the two
  // templates drift apart. Upgrade path: move the statement document into apphelper.
  // Its wording is set by each country's tax authority, so it is not translated.
  const legalBlock = () => {
    const format = churchSettings.statementFormat;
    if (!format) return null;
    let eligible = 0;
    let nonEligible = 0;
    fundDonations.forEach((fd) => {
      const donation = ArrayHelper.getOne(donations, "id", fd.donationId);
      if (!donation) return;
      const fund: FundInterface = ArrayHelper.getOne(funds, "id", fd.fundId);
      const amount = toStatementCurrency(fd.amount || 0, donation);
      if (fund?.taxDeductible === false) nonEligible += amount;
      else eligible += amount;
    });
    const church = context?.userChurch?.church;
    const orgAddress = churchSettings.statementOrgAddress || [church?.address1, church?.address2, church?.city, church?.country, church?.zip].filter(Boolean).join(", ");
    const contact = context?.person?.contactInfo;
    const donorAddress = [contact?.address1, contact?.address2, contact?.city, contact?.state, contact?.zip].filter(Boolean).join(", ");
    const title = format === "canada" ? "Official Receipt for Income Tax Purposes" : format === "australia" ? "Receipt for Donation" : "Donation Receipt";
    const numberLabel = format === "australia" ? "ABN" : "Charity registration number";
    return (
      <div data-testid="statement-legal-block" style={{ border: "2px solid var(--print-accent)", padding: "16px", margin: "16px 0" }}>
        <h2 style={{ marginTop: 0 }}>{title}</h2>
        <p>Receipt number: {currYear}-{context?.person?.id}</p>
        <p>{numberLabel}: {churchSettings.statementRegistrationNumber}</p>
        <p>Date issued: {DateHelper.prettyDate(new Date()).toString()}</p>
        {format === "canada" && <p>Place of issue: {churchSettings.statementCityOfIssue}</p>}
        <p>{church?.name}{orgAddress ? ", " + orgAddress : ""}</p>
        <p>{context?.person?.name?.display}{donorAddress ? ", " + donorAddress : ""}</p>
        {format === "australia" && <p>{church?.name} is endorsed as a Deductible Gift Recipient. Donations of $2 or more are tax deductible.</p>}
        {format === "newZealand" && <p>Donation</p>}
        <p style={{ fontWeight: "bold" }}>Eligible amount of gift for income tax purposes: {CurrencyHelper.formatCurrencyWithLocale(eligible, currency)}</p>
        {nonEligible > 0 && <p>Gifts not eligible for a tax receipt: {CurrencyHelper.formatCurrencyWithLocale(nonEligible, currency)}</p>}
        {format !== "australia" && <p style={{ borderTop: "1px solid #333", width: "260px", paddingTop: "4px" }}>{churchSettings.statementSignatory} — Authorized signature</p>}
        {format === "canada" && <p>Canada Revenue Agency: canada.ca/charities-giving</p>}
      </div>
    );
  };

  // Anonymous visitors are bounced to /mobile/login by AuthGuard; don't fire the
  // giving requests or the print/router.back() timer while that redirect is in flight.
  useEffect(() => { if (context?.user) loadData(); }, [context?.user]);

  const churchName = context?.userChurch?.church?.name || "";
  // A church-written disclaimer replaces the standard sentence; React prints it as plain text.
  const disclaimer = (churchSettings.statementDisclaimer?.trim() || Locale.label("mobile.giving.statementDisclaimer")).split("{churchName}").join(churchName);
  const periodText = () => {
    if (startMonth === 1) return Locale.label("mobile.giving.statementPeriodYear").replace("{year}", String(currYear));
    const { start, end } = statementRangeDates(currYear, startMonth);
    return Locale.label("mobile.giving.statementPeriod").replace("{start}", DateHelper.prettyDate(start)).replace("{end}", DateHelper.prettyDate(end));
  };

  // The standard layout has no legal block, so a filled-in Tax ID and organization address print with the
  // church's details instead. Country formats already show both in their legal block.
  const standardTaxId = !churchSettings.statementFormat ? churchSettings.statementRegistrationNumber?.trim() || "" : "";
  const standardOrgAddress = !churchSettings.statementFormat ? churchSettings.statementOrgAddress?.trim() || "" : "";

  if (blocked) return <AuthGuard sdSlug={sdSlug}><p style={{ padding: "24px", fontFamily: "Roboto, sans-serif" }}>{Locale.label("mobile.giving.statementUnavailable")}</p></AuthGuard>;

  return (
    <AuthGuard sdSlug={sdSlug}>
      <div style={{ margin: "0px", padding: "0px", height: "100%", width: "100%", backgroundColor: "white", fontFamily: "Roboto, sans-serif", "--print-accent": accentColor } as React.CSSProperties}>
        <style>{`
          .statement-page { max-width: 800px; margin: 0 auto; padding: 32px 40px; box-sizing: border-box; }
          @media (max-width: 480px) { .statement-page { padding: 16px; } }
          @media print { @page { margin: 0; } body { margin: 0; } }
        `}</style>
        <div style={{ margin: "0px", padding: "0px", borderTop: "24px solid var(--print-accent)", width: "100%" }}></div>

        <div className="statement-page">
          <div style={{ margin: "0px 0px 32px 0px", padding: "0px", width: "100%", textAlign: "center" }}>
            {churchSettings.logoLight && <img src={churchSettings.logoLight} alt={churchName} data-testid="print-church-logo" style={{ display: "block", maxHeight: 60, maxWidth: 240, objectFit: "contain", margin: "0 auto 16px" }} />}
            <h1>{Locale.label("mobile.giving.statementTitle").replace("{year}", yearLabel)}</h1>
            <p data-testid="statement-period">{periodText()}</p>
            <p>{Locale.label("mobile.giving.statementIssued").replace("{}", getDate())}</p>
          </div>
          <div style={{ margin: "0px", padding: "0px", borderTop: "2px solid var(--print-accent)", width: "100%" }}></div>

          <div style={{ display: "flex", flexWrap: "wrap", columnGap: "16px", overflowWrap: "anywhere" }}>
            <div style={{ flex: "1 1 280px", minWidth: 0 }}>
              <h1>{context?.person?.name?.display}</h1>
              <p>{context?.person?.contactInfo?.address1}</p>
              <p>{context?.person?.contactInfo?.address2}</p>
              <p>{context?.person?.contactInfo?.mobilePhone}</p>
              <p>{context?.person?.contactInfo?.email}</p>
              {context?.person?.donorNumber && <p data-testid="statement-donor-number">{Locale.label("mobile.giving.donorNumber")} {context.person.donorNumber}</p>}
            </div>
            <div style={{ flex: "1 1 280px", minWidth: 0 }}>
              <h1>{context?.userChurch?.church?.name}</h1>
              {standardOrgAddress ? (
                <p data-testid="statement-org-address" style={{ whiteSpace: "pre-line" }}>{standardOrgAddress}</p>
              ) : (
                <>
                  <p>{context?.userChurch?.church?.address1}</p>
                  <p>{context?.userChurch?.church?.address2}</p>
                  <p>{context?.userChurch?.church?.city}, {context?.userChurch?.church?.country}, {context?.userChurch?.church?.zip}</p>
                </>
              )}
              {standardTaxId && <p data-testid="statement-tax-id">{Locale.label("mobile.giving.taxId")} {standardTaxId}</p>}
            </div>
          </div>
          <div style={{ margin: "0px", padding: "0px", borderTop: "2px solid var(--print-accent)", width: "100%" }}></div>

          {legalBlock()}

          <div>
            <h1>{Locale.label("mobile.giving.statementSummary")}</h1>
            <div style={{ display: "flex", flexWrap: "wrap", columnGap: "16px" }}>
              <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                <h2>{Locale.label("mobile.giving.statementTotal")}</h2>
                <div style={{ minHeight: "80px", padding: "12px 0", boxSizing: "border-box", width: "100%", textAlign: "center", border: "4px solid var(--print-accent)", fontSize: "clamp(24px, 8vw, 40px)", overflowWrap: "anywhere", display: "flex", alignItems: "center", justifyContent: "center" }}>{getTotalContributions()}</div>
              </div>
              <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                <h2>{Locale.label("mobile.giving.statementFunds")}</h2>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead style={{ height: "24px" }}>
                    <tr>
                      <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "70%", paddingLeft: "5px" }}>{Locale.label("mobile.giving.statementFund")}</th>
                      <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "right", width: "30%", paddingRight: "5px" }}>{Locale.label("mobile.giving.statementAmount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableFundTotal()}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div>
            <h1>{Locale.label("mobile.giving.statementDetails")}</h1>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead style={{ height: "28px" }}>
                <tr>
                  <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "15%", paddingLeft: "5px" }}>{Locale.label("common.date")}</th>
                  <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "15%", paddingLeft: "5px" }}>{Locale.label("mobile.giving.statementMethod")}</th>
                  <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: showMemo ? "25%" : "50%", paddingLeft: "5px" }}>{Locale.label("mobile.giving.statementFund")}</th>
                  {showMemo && <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "25%", paddingLeft: "5px" }}>{Locale.label("mobile.giving.statementMemo")}</th>}
                  <th style={{ borderBottom: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "right", width: "20%", paddingRight: "5px" }}>{Locale.label("mobile.giving.statementAmount")}</th>
                </tr>
              </thead>
              <tbody>
                {tableDonations()}
                <tr style={{ height: "28px" }}>
                  <td style={{ borderTop: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "15%", paddingLeft: "5px" }}></td>
                  <td style={{ borderTop: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "left", width: "15%", paddingLeft: "5px" }}></td>
                  <td colSpan={showMemo ? 2 : 1} style={{ borderTop: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "right", width: "50%", paddingRight: "5px", fontWeight: "bold" }}>{Locale.label("mobile.giving.statementTotal")}</td>
                  <td style={{ borderTop: "2px solid var(--print-accent)", borderCollapse: "collapse", textAlign: "right", width: "20%", paddingRight: "5px", fontWeight: "bold" }}>{getTotalContributions()}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: "40px", padding: "16px", backgroundColor: "#F8F9FA", borderRadius: "4px", fontSize: "12px", color: "#666", lineHeight: 1.6 }}>
            <p data-testid="statement-note" style={{ margin: 0 }}><strong>{Locale.label("mobile.giving.statementNoteLabel")}</strong> {Locale.label("mobile.giving.statementNote").replace("{churchName}", churchName).replace("{year}", yearLabel)}</p>
            <p data-testid="statement-disclaimer" style={{ fontSize: "10px", margin: "4px 0 0 0", whiteSpace: "pre-line" }}>{disclaimer}</p>
            {churchSettings.givingNote && <p data-testid="statement-giving-note" style={{ whiteSpace: "pre-line", margin: "8px 0 0 0" }}>{churchSettings.givingNote}</p>}
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
