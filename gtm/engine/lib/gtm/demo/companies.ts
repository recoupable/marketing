export function demoCompanies(asOf: string) {
  const domain = "orchard.example";
  const accounts = [
    {
      name: "Orchard Rights",
      domain,
      segment: "rightsholders",
      fact: "Administers a catalog of sound recordings.",
      priority: true,
    },
    {
      name: "Moor Fund",
      domain: "moor.example",
      segment: "funds",
      fact: "Invests in music rights.",
    },
    {
      name: "Scale House",
      domain: "scale.example",
      segment: "executives",
      fact: "A regional services business.",
    },
    {
      name: "River Bureau",
      domain: "river.example",
      segment: "partners",
      fact: "Advises entertainment companies.",
    },
  ].map((a) => ({
    ...a,
    checked: asOf,
    source: "https://" + a.domain,
    status: "verified",
    country: "US",
  }));
  return accounts;
}
