// ISO 3166-1 alpha-2 → English name used by DataV world GeoJSON
export const COUNTRY_NAME: Record<string, string> = {
  AF: "Afghanistan", AL: "Albania", DZ: "Algeria", AO: "Angola",
  AR: "Argentina", AM: "Armenia", AU: "Australia", AT: "Austria",
  AZ: "Azerbaijan", BD: "Bangladesh", BY: "Belarus", BE: "Belgium",
  BO: "Bolivia", BA: "Bosnia and Herz.", BR: "Brazil", BG: "Bulgaria",
  KH: "Cambodia", CM: "Cameroon", CA: "Canada", CL: "Chile",
  CN: "China", CO: "Colombia", CR: "Costa Rica", HR: "Croatia",
  CU: "Cuba", CY: "Cyprus", CZ: "Czech Rep.", DK: "Denmark",
  DO: "Dominican Rep.", EC: "Ecuador", EG: "Egypt", EE: "Estonia",
  ET: "Ethiopia", FI: "Finland", FR: "France", GE: "Georgia",
  DE: "Germany", GR: "Greece", GT: "Guatemala", HK: "Hong Kong",
  HU: "Hungary", IS: "Iceland", IN: "India", ID: "Indonesia",
  IR: "Iran", IQ: "Iraq", IE: "Ireland", IL: "Israel",
  IT: "Italy", JM: "Jamaica", JP: "Japan", JO: "Jordan",
  KZ: "Kazakhstan", KE: "Kenya", KR: "Korea", KW: "Kuwait",
  KG: "Kyrgyzstan", LA: "Lao PDR", LV: "Latvia", LB: "Lebanon",
  LT: "Lithuania", LU: "Luxembourg", MO: "Macao", MG: "Madagascar",
  MY: "Malaysia", MX: "Mexico", MD: "Moldova", MN: "Mongolia",
  ME: "Montenegro", MA: "Morocco", MM: "Myanmar", NP: "Nepal",
  NL: "Netherlands", NZ: "New Zealand", NG: "Nigeria", KP: "Dem. Rep. Korea",
  MK: "Macedonia", NO: "Norway", PK: "Pakistan", PS: "Palestine",
  PA: "Panama", PY: "Paraguay", PE: "Peru", PH: "Philippines",
  PL: "Poland", PT: "Portugal", PR: "Puerto Rico", QA: "Qatar",
  RO: "Romania", RU: "Russia", SA: "Saudi Arabia", RS: "Serbia",
  SG: "Singapore", SK: "Slovakia", SI: "Slovenia", ZA: "South Africa",
  ES: "Spain", LK: "Sri Lanka", SD: "Sudan", SE: "Sweden",
  CH: "Switzerland", SY: "Syria", TW: "Taiwan", TJ: "Tajikistan",
  TZ: "Tanzania", TH: "Thailand", TL: "Timor-Leste", TN: "Tunisia",
  TR: "Turkey", TM: "Turkmenistan", UG: "Uganda", UA: "Ukraine",
  AE: "United Arab Emirates", GB: "United Kingdom", US: "United States",
  UY: "Uruguay", UZ: "Uzbekistan", VE: "Venezuela", VN: "Vietnam",
  YE: "Yemen", ZM: "Zambia", ZW: "Zimbabwe",
};

export function countryCodeToName(code: string): string | undefined {
  return COUNTRY_NAME[code.toUpperCase()];
}
