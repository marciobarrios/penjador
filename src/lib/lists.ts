import type { Visibility } from "./domain";
import type { ShirtCard } from "./shirt";

export type ListDetail = {
  id: string;
  title: string;
  description: string;
  visibility: Visibility;
  ownerId: string;
  owner: { username: string; displayName: string };
  count: number;
};

export type ListSummary = ListDetail & { covers: Array<ShirtCard> };

export type ListChoice = { id: string; title: string; visibility: Visibility; hasShirt: boolean };
