import type { Appointment } from "../../apiclient/appointments";

/**
 * Web'de surukle-birak sirasinda tasinan is. HTML5 dragover sirasinda dataTransfer
 * okunamadigi icin (tarayici kisiti) surukleme kaynagi burada tutulur.
 * - awaiting: "Planlanacak isler" listesinden takvime birakilan is
 * - planned: hafta gorunumunde baska hucreye tasinan plan
 */
export const dragState: { job: Appointment | null; kind: "awaiting" | "planned" | null } = {
  job: null,
  kind: null,
};

export const startDrag = (job: Appointment, kind: "awaiting" | "planned") => {
  dragState.job = job;
  dragState.kind = kind;
};

export const endDrag = () => {
  dragState.job = null;
  dragState.kind = null;
};
