"use client";

import { createContext, useContext } from "react";
import type { ReactNode } from "react";

const SignedIn = createContext(false);

/** Lets buttons deep in a grid send visitors to sign in without every list passing it down. */
export function SignedInProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <SignedIn.Provider value={value}>{children}</SignedIn.Provider>;
}

export const useSignedIn = () => useContext(SignedIn);
