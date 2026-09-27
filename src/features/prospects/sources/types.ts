// What every prospect source hands back, before it is stored.
export type FoundProspect = {
  externalId: string;
  name: string;
  category: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  vatNumber: string | null;
  foundedOn: string | null;
  mapsUrl: string | null;
  addressLine1: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
};

// One bounded slice of work. `cursor` is set when the source has more to
// fetch and wants to be called again on a later run.
export type SourceBatch = {
  found: FoundProspect[];
  cursor: Record<string, unknown> | null;
};

export class ProspectSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProspectSourceError";
  }
}
