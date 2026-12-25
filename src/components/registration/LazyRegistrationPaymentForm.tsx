"use client";
import dynamic from "next/dynamic";

export const RegistrationPaymentForm = dynamic(
  () => import("./RegistrationPaymentForm").then((module) => module.RegistrationPaymentForm),
  { ssr: false }
);
