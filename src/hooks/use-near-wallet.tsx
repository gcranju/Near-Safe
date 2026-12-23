import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { NearConnector } from "@hot-labs/near-connect";

// Wallet connection via NEAR Connect (@hot-labs/near-connect), which replaced the
// deprecated near-wallet-selector. Keeps the same hook shape the pages already use.

type CallFunctionParams = {
  contractId: string;
  method: string;
  args?: Record<string, unknown>;
  gas?: string;
  deposit?: string;
};

type NearWalletContextValue = {
  signedAccountId: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  callFunction: (params: CallFunctionParams) => Promise<unknown>;
};

const NearWalletContext = createContext<NearWalletContextValue | null>(null);

export const NearWalletProvider = ({ children }: { children: ReactNode }) => {
  const connector = useMemo(() => new NearConnector({ network: "mainnet" }), []);
  const [signedAccountId, setSignedAccountId] = useState<string | null>(null);

  useEffect(() => {
    const onSignIn = (e: { accounts: { accountId: string }[] }) =>
      setSignedAccountId(e.accounts[0]?.accountId ?? null);
    const onSignOut = () => setSignedAccountId(null);

    connector.on("wallet:signIn", onSignIn);
    connector.on("wallet:signOut", onSignOut);

    // Restore a session from an earlier visit; throws when nothing is connected.
    connector
      .getConnectedWallet()
      .then(({ accounts }) => setSignedAccountId(accounts[0]?.accountId ?? null))
      .catch(() => setSignedAccountId(null));

    return () => {
      connector.off("wallet:signIn", onSignIn);
      connector.off("wallet:signOut", onSignOut);
    };
  }, [connector]);

  const signIn = useCallback(async () => {
    await connector.connect();
  }, [connector]);

  const signOut = useCallback(async () => {
    await connector.disconnect();
    setSignedAccountId(null);
  }, [connector]);

  const callFunction = useCallback(
    async ({ contractId, method, args = {}, gas = "30000000000000", deposit = "0" }: CallFunctionParams) => {
      const wallet = await connector.wallet();
      return wallet.signAndSendTransaction({
        receiverId: contractId,
        actions: [{ type: "FunctionCall", params: { methodName: method, args, gas, deposit } }],
      });
    },
    [connector],
  );

  const value = useMemo(
    () => ({ signedAccountId, signIn, signOut, callFunction }),
    [signedAccountId, signIn, signOut, callFunction],
  );

  return <NearWalletContext.Provider value={value}>{children}</NearWalletContext.Provider>;
};

export const useNearWallet = () => {
  const ctx = useContext(NearWalletContext);
  if (!ctx) throw new Error("useNearWallet must be used inside NearWalletProvider");
  return ctx;
};
