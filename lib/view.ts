import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { api } from "../convex/_generated/api";
type Board = typeof api.board;
type Method = "add" | "edit" | "remove" | "request" | "act" | "trust";
export type Command = {
  [M in Method]: { method: M; args: FunctionArgs<Board[M]> };
}[Method];
export type Execute = (command: Command) => Promise<void>;
export type Workspace = FunctionReturnType<Board["workspace"]>;
export type Loan = Workspace["loans"][number];
export type Tool = Workspace["tools"][number];
export type Shelf = FunctionReturnType<Board["publicShelf"]>;
