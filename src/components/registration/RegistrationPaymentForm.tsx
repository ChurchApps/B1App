"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import ReCAPTCHA from "react-google-recaptcha";
import { Alert, Box, Button, CircularProgress, Divider, Icon, MenuItem, Select, Stack, TextField, Typography } from "@mui/material";
import { ApiHelper, Locale } from "@churchapps/apphelper";
import { getPaymentProvider, GuestCaptcha } from "@churchapps/apphelper/donations";
import type { ChargeContext, MemberEntryHandle, PaymentGateway, PaymentProvider } from "@churchapps/apphelper/donations";
import { formatMoney, type RegistrationPayment, type RegistrationResult } from "./useEventRegistration";

interface SavedMethod {
  id: string;
  type: string;
  provider: string;
  name?: string;
  last4?: string;
  customerId?: string;
}

interface Props {
  churchId: string;
  personId?: string;
  personEmail?: string;
  personName?: string;
  amount: number;
  currency?: string;
  summaryLines: { label: string; amount: number }[];
  subtotal: number;
  discountAmount: number;
  couponCode: string;
  setCouponCode: (v: string) => void;
  appliedCoupon: { code: string; discountType: string; value: number } | null;
  couponError: string;
  applyCoupon: () => void;
  removeCoupon: () => void;
  onPay: (payment: RegistrationPayment) => Promise<RegistrationResult | null>;
  onFinalized: (result: RegistrationResult | null) => void;
  onBack: () => void;
  hideCoupon?: boolean;
  // Churches with no online giving: register now with a balance due, paid to the church later.
  onPayLater?: () => Promise<RegistrationResult | null>;
  // The event also offers pay later beside online payment.
  allowPayLater?: boolean;
  // Charged now when attendee types take a deposit; the rest of amount stays as a balance.
  dueNow?: number;
}

// Runs inside the provider's wrapper so its SDK context is available for finalize (e.g. 3DS).
const PaymentEntry: React.FC<{
  provider: PaymentProvider;
  gateway: PaymentGateway;
  churchId: string;
  personId?: string;
  personEmail?: string;
  personName?: string;
  amount: number;
  currency?: string;
  savedMethods: SavedMethod[];
  onPay: (payment: RegistrationPayment) => Promise<RegistrationResult | null>;
  onFinalized: (result: RegistrationResult | null) => void;
}> = ({ provider, gateway, churchId, personId, personEmail, personName, amount, currency, savedMethods, onPay, onFinalized }) => {
  const entryRef = useRef<MemberEntryHandle>(null);
  const hasSaved = savedMethods.length > 0;
  const [selectedMethod, setSelectedMethod] = useState<string>(hasSaved ? savedMethods[0].id : "new");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const useNew = selectedMethod === "new" || !hasSaved;

  // Guests must pass the captcha; the Api refuses their card saves and charges without its pass.
  const isGuest = !personId;
  const bypassCaptcha = process.env.NEXT_PUBLIC_BYPASS_RECAPTCHA === "true";
  const captchaRef = useRef<ReCAPTCHA>(null);
  const captchaPass = useRef("");
  const [captchaPassed, setCaptchaPassed] = useState(bypassCaptcha);

  const clearCaptcha = () => {
    captchaPass.current = "";
    setCaptchaPassed(bypassCaptcha);
  };

  const handleCaptchaChange = (value: string | null) => {
    if (!value) { clearCaptcha(); return; }
    GuestCaptcha.verify(value, churchId)
      .then((result) => { captchaPass.current = result.pass; setCaptchaPassed(result.status === "success"); })
      .catch(clearCaptcha);
  };

  // A failed payment needs a fresh check, so the retry carries a new pass.
  const resetCaptcha = () => {
    if (!isGuest) return;
    clearCaptcha();
    captchaRef.current?.reset();
  };

  // Registrations carry no church or recurring info; the member entry only reads the fields below.
  const getContext = (): {
    provider: string;
    gatewayId?: string;
    churchId: string;
    amount: number;
    funds: { id: string; amount: number }[];
    person: { id?: string; email?: string; name?: string };
    currency?: string;
    captchaPass?: string;
  } => ({
    provider: provider.key,
    gatewayId: gateway?.id,
    churchId,
    amount,
    funds: [],
    person: { id: personId, email: personEmail, name: personName },
    currency,
    captchaPass: captchaPass.current
  });

  const handlePay = async () => {
    setError("");
    if (isGuest && !captchaPassed) {
      setError(Locale.label("registration.payment.captchaRequired"));
      return;
    }
    setProcessing(true);
    try {
      let payment: RegistrationPayment;
      if (useNew) {
        if (!entryRef.current) throw new Error(Locale.label("registration.payment.cardNotReady"));
        const token = await entryRef.current.tokenize();
        // Gateways read method id from token/id; customerId scopes saved method; paymentMethodId for KF numeric-id path.
        payment = { provider: provider.key, gatewayId: gateway?.id, token: token.id, customerId: token.customerId, paymentMethodId: token.id, type: token.type };
      } else {
        const m = savedMethods.find((s) => s.id === selectedMethod);
        payment = { provider: m?.provider || provider.key, gatewayId: gateway?.id, token: m?.id, customerId: m?.customerId, paymentMethodId: m?.id, type: m?.type || "card" };
      }
      if (captchaPass.current) payment.captchaPass = captchaPass.current;
      const result = await onPay(payment);
      if (result?.error) {
        setError(result.error);
        resetCaptcha();
        return;
      }
      // Provider finalize (e.g. 3DS). Test cards 4242 never require this.
      if (result?.payment && result?.status === "pending" && provider.finalizeResult) {
        const fin = await provider.finalizeResult(result.payment);
        if (fin?.requiresAction && !fin?.success) {
          setError(fin.error || Locale.label("registration.payment.authFailed"));
          return;
        }
      }
      onFinalized(result);
    } catch (e) {
      setError((e as Error | undefined)?.message || Locale.label("registration.errors.registrationFailed"));
      resetCaptcha();
    } finally {
      setProcessing(false);
    }
  };

  const MemberEntry = provider.MemberEntry;

  return (
    <Box>
      {hasSaved && (
        <Select
          fullWidth
          size="small"
          value={selectedMethod}
          onChange={(e) => setSelectedMethod(e.target.value)}
          data-testid="reg-payment-method-select"
          sx={{ mb: 2 }}
        >
          {savedMethods.map((m) => (
            <MenuItem key={m.id} value={m.id}>{m.name || m.type} {m.last4 ? `••••${m.last4}` : ""}</MenuItem>
          ))}
          <MenuItem value="new">{Locale.label("registration.payment.newCard")}</MenuItem>
        </Select>
      )}

      {useNew && MemberEntry && (
        <Box sx={{ p: 1.5, border: "1px solid", borderColor: "divider", borderRadius: 1, mb: 2 }}>
          <MemberEntry ref={entryRef} gateway={gateway} getContext={getContext as () => ChargeContext} />
        </Box>
      )}

      {isGuest && !bypassCaptcha && (
        <Box sx={{ mb: 2 }}>
          <ReCAPTCHA sitekey={process.env.NEXT_PUBLIC_GOOGLE_RECAPTCHA_SITE_KEY || ""} ref={captchaRef} onChange={handleCaptchaChange} onExpired={clearCaptcha} onErrored={clearCaptcha} />
        </Box>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Button
        variant="contained"
        fullWidth
        size="large"
        onClick={handlePay}
        disabled={processing}
        data-testid="reg-pay-button"
        startIcon={processing ? <CircularProgress size={18} color="inherit" /> : <Icon>lock</Icon>}
      >
        {processing ? Locale.label("registration.registering") : Locale.label("registration.payment.payAndRegister").replace("{}", formatMoney(amount, gateway?.currency || currency))}
      </Button>
    </Box>
  );
};

export const RegistrationPaymentForm: React.FC<Props> = (props) => {
  const { churchId, personId, amount, summaryLines, subtotal, discountAmount, appliedCoupon } = props;
  const chargeAmount = props.dueNow ?? amount;
  const [gateway, setGateway] = useState<PaymentGateway | null>(null);
  const [savedMethods, setSavedMethods] = useState<SavedMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [payingLater, setPayingLater] = useState(false);
  const [payLaterError, setPayLaterError] = useState("");
  const displayCurrency = gateway?.currency || props.currency;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const resp: PaymentGateway[] | { gateways?: PaymentGateway[] } = await ApiHelper.getAnonymous("/donate/gateways/" + churchId, "GivingApi");
        const list: PaymentGateway[] = Array.isArray(resp) ? resp : resp?.gateways || [];
        const gw = list.find((g) => g.enabled !== false) || list[0] || null;
        if (!active) return;
        setGateway(gw);
        if (gw && personId) {
          const prov = getPaymentProvider(gw.provider);
          if (prov.capabilities.savedCard) {
            try {
              const methods: SavedMethod[] = await ApiHelper.get("/paymentmethods/personid/" + personId, "GivingApi");
              if (active) setSavedMethods(Array.isArray(methods) ? methods : []);
            } catch { /* no saved methods */ }
          }
        }
      } catch (e) {
        if (active) setLoadError((e as Error | undefined)?.message || Locale.label("registration.payment.noGateway"));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [churchId, personId]);

  const handlePayLater = async () => {
    setPayLaterError("");
    setPayingLater(true);
    try {
      const result = await props.onPayLater?.();
      if (result?.error) setPayLaterError(result.error);
    } catch {
      setPayLaterError(Locale.label("registration.errors.registrationFailed"));
    } finally {
      setPayingLater(false);
    }
  };

  const provider = useMemo(() => (gateway ? getPaymentProvider(gateway.provider) : null), [gateway]);

  const summary = (
    <Box sx={{ mb: 2 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>{Locale.label("registration.payment.orderSummary")}</Typography>
      <Stack spacing={0.5}>
        {summaryLines.map((l, i) => (
          <Box key={i} sx={{ display: "flex", justifyContent: "space-between" }}>
            <Typography variant="body2">{l.label}</Typography>
            <Typography variant="body2">{formatMoney(l.amount, displayCurrency)}</Typography>
          </Box>
        ))}
        {appliedCoupon && (
          <Box sx={{ display: "flex", justifyContent: "space-between", color: "success.main" }}>
            <Typography variant="body2">{Locale.label("registration.payment.discount")} ({appliedCoupon.code})</Typography>
            <Typography variant="body2">-{formatMoney(discountAmount, displayCurrency)}</Typography>
          </Box>
        )}
        <Divider sx={{ my: 0.5 }} />
        <Box sx={{ display: "flex", justifyContent: "space-between" }}>
          <Typography variant="body1" sx={{ fontWeight: 700 }}>{Locale.label("registration.payment.total")}</Typography>
          <Typography variant="body1" sx={{ fontWeight: 700 }} data-testid="reg-total">{formatMoney(amount, displayCurrency)}</Typography>
        </Box>
        {chargeAmount < amount && (
          <>
            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{Locale.label("registration.payment.dueToday")}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="reg-due-today">{formatMoney(chargeAmount, displayCurrency)}</Typography>
            </Box>
            <Box sx={{ display: "flex", justifyContent: "space-between", color: "text.secondary" }}>
              <Typography variant="body2">{Locale.label("registration.payment.balanceLater")}</Typography>
              <Typography variant="body2" data-testid="reg-balance-later">{formatMoney(Math.round((amount - chargeAmount) * 100) / 100, displayCurrency)}</Typography>
            </Box>
          </>
        )}
      </Stack>
    </Box>
  );

  const couponField = (
    <Box sx={{ mb: 2 }}>
      {appliedCoupon ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography variant="body2" sx={{ color: "success.main" }}>
            {Locale.label("registration.coupon.applied").replace("{}", appliedCoupon.code)}
          </Typography>
          <Button size="small" onClick={props.removeCoupon}>{Locale.label("registration.coupon.remove")}</Button>
        </Box>
      ) : (
        <Box sx={{ display: "flex", gap: 1 }}>
          <TextField
            size="small"
            label={Locale.label("registration.coupon.label")}
            value={props.couponCode}
            onChange={(e) => props.setCouponCode(e.target.value)}
            data-testid="reg-coupon-input"
            fullWidth
          />
          <Button variant="outlined" onClick={props.applyCoupon} data-testid="reg-coupon-apply">{Locale.label("registration.coupon.apply")}</Button>
        </Box>
      )}
      {props.couponError && <Typography variant="caption" sx={{ color: "error.main" }}>{props.couponError}</Typography>}
    </Box>
  );

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>{Locale.label("registration.payment.title")}</Typography>
      {summary}
      {!props.hideCoupon && couponField}
      {loading && <Box sx={{ textAlign: "center", py: 3 }}><CircularProgress size={28} /></Box>}
      {!loading && loadError && <Alert severity="error">{loadError}</Alert>}
      {!loading && !loadError && !gateway && (
        <Box>
          <Alert severity="info" data-testid="reg-no-gateway">
            {Locale.label("registration.payment.noGateway")} {Locale.label("registration.payment.payLaterNote")}
          </Alert>
          {props.onPayLater && (
            <Button
              fullWidth
              variant="contained"
              sx={{ mt: 2 }}
              disabled={payingLater}
              data-testid="reg-pay-later"
              onClick={handlePayLater}
            >
              {payingLater ? Locale.label("registration.registering") : Locale.label("registration.payment.registerPayLater")}
            </Button>
          )}
        </Box>
      )}
      {!loading && !loadError && gateway && provider && (
        provider.MemberWrapper ? (
          <provider.MemberWrapper gateway={gateway}>
            <PaymentEntry
              provider={provider}
              gateway={gateway}
              churchId={churchId}
              personId={personId}
              personEmail={props.personEmail}
              personName={props.personName}
              amount={chargeAmount}
              currency={props.currency}
              savedMethods={savedMethods}
              onPay={props.onPay}
              onFinalized={props.onFinalized}
            />
          </provider.MemberWrapper>
        ) : (
          <PaymentEntry
            provider={provider}
            gateway={gateway}
            churchId={churchId}
            personId={personId}
            personEmail={props.personEmail}
            personName={props.personName}
            amount={chargeAmount}
            currency={props.currency}
            savedMethods={savedMethods}
            onPay={props.onPay}
            onFinalized={props.onFinalized}
          />
        )
      )}
      {!loading && !loadError && gateway && props.allowPayLater && props.onPayLater && (
        <Box sx={{ mt: 2 }}>
          <Divider sx={{ mb: 2 }} />
          <Typography variant="body2" sx={{ color: "text.secondary", mb: 1 }}>{Locale.label("registration.payment.payLaterCashCheck")}</Typography>
          <Button
            fullWidth
            variant="outlined"
            disabled={payingLater}
            data-testid="reg-pay-later"
            onClick={handlePayLater}
          >
            {payingLater ? Locale.label("registration.registering") : Locale.label("registration.payment.registerPayLater")}
          </Button>
        </Box>
      )}
      {payLaterError && <Alert severity="error" sx={{ mt: 2 }} data-testid="reg-pay-later-error">{payLaterError}</Alert>}
      <Button sx={{ mt: 2 }} onClick={props.onBack}>{Locale.label("registration.back")}</Button>
      <Typography variant="caption" sx={{ display: "block", mt: 1, color: "text.secondary" }}>
        {formatMoney(subtotal, displayCurrency)} {Locale.label("registration.payment.subtotalNote")}
      </Typography>
    </Box>
  );
};

