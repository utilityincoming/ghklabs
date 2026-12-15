// IDs are notification interests, never bag SKUs. Enable capture only after
// provisioning and checking the corresponding Resend string property.
export const materials = [
  { id: "ghk-cu-acetate", name: "GHK-Cu Acetate", capture: false },
  { id: "ghk-cu-hydrochloride", name: "GHK-Cu Hydrochloride", capture: false },
  { id: "ghk2-cu", name: "GHK2-Cu", alias: "Bis-GHK-Cu", capture: false },
  { id: "ahk-cu", name: "AHK-Cu", capture: false }
];

export const interestProperty = id => "ghk_notify_" + id.replaceAll("-", "_") + "_source";
