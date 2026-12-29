export type ActivityEvent = {
  type: "follow" | "like" | "shirt";
  at: Date;
  isNew: boolean;
  actor: { username: string; displayName: string };
  shirt: { id: string; club: string; seasonStart: number; seasonEnd: number } | null;
};
