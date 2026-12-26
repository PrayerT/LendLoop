"use client";
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import {
  ConvexReactClient,
  useConvexAuth,
  useQuery,
  useMutation,
} from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../convex/_generated/api";
import { Library, WorkspaceView, Loading } from "./views";
import type { Execute } from "../lib/view";

export default function Service() {
  const [client] = useState(
    () => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!),
  );
  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      <Connected />
    </ConvexProviderWithClerk>
  );
}
function Connected() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { isSignedIn, userId } = useAuth();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const tick = () => setRefresh(Math.floor(Date.now() / 86_400_000));
    tick();
    const handle = setInterval(tick, 60000);
    return () => clearInterval(handle);
  }, []);
  const shelf = useQuery(
    api.board.publicShelf,
    isAuthenticated ? "skip" : { refresh },
  );
  const data = useQuery(
    api.board.workspace,
    isAuthenticated ? { refresh } : "skip",
  );
  const add = useMutation(api.board.add),
    edit = useMutation(api.board.edit),
    remove = useMutation(api.board.remove);
  const request = useMutation(api.board.request),
    act = useMutation(api.board.act),
    trust = useMutation(api.board.trust);
  const execute: Execute = async (c) => {
    switch (c.method) {
      case "add":
        await add(c.args);
        break;
      case "edit":
        await edit(c.args);
        break;
      case "request":
        await request(c.args);
        break;
      case "remove":
        await remove(c.args);
        break;
      case "act":
        await act(c.args);
        break;
      case "trust":
        await trust(c.args);
        break;
    }
  };
  if (isLoading) return <Loading />;
  if (isAuthenticated && isSignedIn)
    return data ? (
      <WorkspaceView
        key={userId}
        data={data}
        execute={execute}
        account={<UserButton />}
      />
    ) : (
      <Loading />
    );
  if (isSignedIn && !isAuthenticated)
    return (
      <main className="shell setup">
        <h1>We couldn’t open the library</h1>
        <p>Check the Clerk and Convex connection or sign out to try again.</p>
        <UserButton />
      </main>
    );
  if (!shelf) return <Loading />;
  return (
    <Library
      tools={shelf}
      signin={
        <SignInButton mode="modal">
          <button className="primary">Sign in to lend or borrow</button>
        </SignInButton>
      }
    />
  );
}
