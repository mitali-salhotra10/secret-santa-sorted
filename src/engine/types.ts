export type Assignment = Record<string, string>;

export interface RepairResult {
  success: boolean;
  assignments?: Assignment;
  changedGivers?: string[];
  reason?: string;
}

export type AllowedEdge = (giver: string, recipient: string) => boolean;
