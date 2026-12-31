export type ActivityEvent = {
  type: "follow" | "like" | "shirt" | "drawing";
  at: Date;
  isNew: boolean;
  /** Null when it was the studio, which has finished the picture of a shirt. */
  actor: { username: string; displayName: string } | null;
  shirt: { id: string; club: string; seasonStart: number; seasonEnd: number } | null;
};
